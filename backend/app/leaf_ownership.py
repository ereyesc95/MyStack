"""Per-profile owned/signed markers and physical metadata for non-music leaf folders."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.models import LeafOwnership

MODULES = frozenset({"books", "movies", "series", "games"})
SIGNED_MODULES = MODULES

_MODULE_ROOT = {
    "books": "Books",
    "movies": "Movies",
    "series": "Series",
    "games": "Games",
}

UNSET: Any = object()


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _parse_json_list(raw: str | None) -> list[str] | None:
    """Return list[str] when stored (even empty), or None when unset."""
    if raw is None:
        return None
    try:
        data = json.loads(raw)
    except (TypeError, json.JSONDecodeError):
        return None
    if isinstance(data, list):
        return [str(x).strip() for x in data if str(x).strip()]
    return None


def _dump_json_list(items: list[str] | None) -> str | None:
    if items is None:
        return None
    cleaned: list[str] = []
    seen: set[str] = set()
    for x in items:
        s = str(x or "").strip()
        if not s or s.casefold() in seen:
            continue
        seen.add(s.casefold())
        cleaned.append(s)
    return json.dumps(cleaned, ensure_ascii=False)


def _clean_text(value: str | None) -> str | None:
    s = (value or "").strip()
    return s or None


def normalize_folder_path(folder_path: str | None) -> str:
    return (folder_path or "").replace("\\", "/").strip().strip("/")


def normalize_module(module: str | None) -> str | None:
    m = (module or "").strip().casefold()
    return m if m in MODULES else None


def _media_root() -> Path | None:
    raw = settings.media_root
    if not raw:
        return None
    root = Path(raw)
    return root if root.is_dir() else None


def leaf_folder_exists(module: str, folder_path: str) -> bool:
    """Require an on-disk leaf folder under the module root (no ghost owns)."""
    root = _media_root()
    rel = normalize_folder_path(folder_path)
    if not root or not rel:
        return False
    parts = rel.split("/")
    want = _MODULE_ROOT.get(module, "").casefold()
    if not want or not parts or parts[0].casefold() != want:
        return False
    path = root.joinpath(*parts)
    try:
        return path.is_dir()
    except OSError:
        return False


def serialize(row: LeafOwnership) -> dict:
    return {
        "id": row.lfo_id,
        "module": row.lfo_module,
        "folder_path": row.lfo_folder_path,
        "leaf_id": row.lfo_leaf_id,
        "owned": bool(row.lfo_owned),
        "signed": bool(row.lfo_signed),
        "title_override": row.lfo_title,
        "franchise_override": row.lfo_franchise,
        "year_override": row.lfo_year,
        "edition": row.lfo_edition,
        "format": row.lfo_format,
        "genres_override": _parse_json_list(row.lfo_genres_json),
        "autographs_override": _parse_json_list(row.lfo_autographs_json),
        "notes": row.lfo_notes,
        "updated_at": row.lfo_updated_at,
    }


def get_row(
    db: Session, *, user_id: int, module: str, folder_path: str
) -> LeafOwnership | None:
    mod = normalize_module(module)
    rel = normalize_folder_path(folder_path)
    if not mod or not rel:
        return None
    return db.scalar(
        select(LeafOwnership).where(
            LeafOwnership.lfo_user_id == user_id,
            LeafOwnership.lfo_module == mod,
            LeafOwnership.lfo_folder_path == rel,
        )
    )


def get_by_id(
    db: Session, *, user_id: int, item_id: int
) -> LeafOwnership | None:
    return db.scalar(
        select(LeafOwnership).where(
            LeafOwnership.lfo_user_id == user_id,
            LeafOwnership.lfo_id == item_id,
        )
    )


def get_status(
    db: Session, *, user_id: int, module: str, folder_path: str
) -> dict:
    mod = normalize_module(module)
    rel = normalize_folder_path(folder_path)
    if not mod or not rel:
        return {"owned": False, "signed": False, "folder_path": rel}
    row = get_row(db, user_id=user_id, module=mod, folder_path=rel)
    if not row:
        return {"owned": False, "signed": False, "folder_path": rel}
    return {
        "owned": bool(row.lfo_owned),
        "signed": bool(row.lfo_signed),
        "folder_path": rel,
    }


def list_module(
    db: Session, *, user_id: int, module: str
) -> dict:
    mod = normalize_module(module)
    if not mod:
        return {
            "module": module,
            "items": [],
            "counts": {"owned": 0, "signed": 0},
        }
    rows = db.scalars(
        select(LeafOwnership).where(
            LeafOwnership.lfo_user_id == user_id,
            LeafOwnership.lfo_module == mod,
        )
    ).all()
    items = [serialize(r) for r in rows if r.lfo_owned or r.lfo_signed]
    owned_n = sum(1 for it in items if it["owned"])
    signed_n = sum(1 for it in items if it["signed"])
    return {
        "module": mod,
        "items": items,
        "counts": {"owned": owned_n, "signed": signed_n},
    }


def counts_by_module(db: Session, *, user_id: int) -> dict[str, dict[str, int]]:
    out = {m: {"owned": 0, "signed": 0} for m in sorted(MODULES)}
    rows = db.scalars(
        select(LeafOwnership).where(LeafOwnership.lfo_user_id == user_id)
    ).all()
    for row in rows:
        mod = row.lfo_module
        if mod not in out:
            continue
        if row.lfo_owned:
            out[mod]["owned"] += 1
        if row.lfo_signed:
            out[mod]["signed"] += 1
    return out


def upsert(
    db: Session,
    *,
    user_id: int,
    module: str,
    folder_path: str,
    leaf_id: str | None = None,
    owned: bool | None = None,
    signed: bool | None = None,
    title: str | None | Any = UNSET,
    franchise: str | None | Any = UNSET,
    year: str | None | Any = UNSET,
    edition: str | None | Any = UNSET,
    format: str | None | Any = UNSET,
    genres: list[str] | None | Any = UNSET,
    autographs: list[str] | None | Any = UNSET,
    notes: str | None | Any = UNSET,
) -> dict:
    mod = normalize_module(module)
    rel = normalize_folder_path(folder_path)
    if not mod or not rel:
        raise ValueError("Invalid module or folder_path")

    row = get_row(db, user_id=user_id, module=mod, folder_path=rel)
    is_removing = owned is False and not bool(signed)
    if not is_removing and row is None and not leaf_folder_exists(mod, rel):
        raise ValueError("Leaf folder not found — ownership requires a local folder")

    allow_signed = mod in SIGNED_MODULES
    if row is None:
        if is_removing:
            return {"owned": False, "signed": False, "folder_path": rel}
        row = LeafOwnership(
            lfo_user_id=user_id,
            lfo_module=mod,
            lfo_folder_path=rel,
            lfo_leaf_id=(leaf_id or None),
            lfo_owned=0,
            lfo_signed=0,
        )
        db.add(row)

    if leaf_id:
        row.lfo_leaf_id = leaf_id

    next_owned = bool(row.lfo_owned) if owned is None else bool(owned)
    next_signed = bool(row.lfo_signed) if signed is None else bool(signed)
    if not allow_signed:
        next_signed = False
    # Signed always implies owned; clearing owned clears signed.
    if next_signed:
        next_owned = True
    if not next_owned:
        next_signed = False

    row.lfo_owned = 1 if next_owned else 0
    row.lfo_signed = 1 if next_signed else 0

    if title is not UNSET:
        row.lfo_title = _clean_text(title)
    if franchise is not UNSET:
        row.lfo_franchise = _clean_text(franchise)
    if year is not UNSET:
        row.lfo_year = _clean_text(year)
    if edition is not UNSET:
        row.lfo_edition = _clean_text(edition)
    if format is not UNSET:
        row.lfo_format = _clean_text(format)
    if genres is not UNSET:
        row.lfo_genres_json = _dump_json_list(genres)
    if autographs is not UNSET:
        row.lfo_autographs_json = _dump_json_list(autographs)
    if notes is not UNSET:
        row.lfo_notes = _clean_text(notes)

    row.lfo_updated_at = _now()

    if not row.lfo_owned and not row.lfo_signed:
        db.delete(row)
        db.commit()
        return {"owned": False, "signed": False, "folder_path": rel}

    db.commit()
    db.refresh(row)
    # Bridge: ensure HobbyStack Physical media collection when leaves are owned.
    try:
        from app.media_collections import ensure_module_physical_collection

        ensure_module_physical_collection(db, user_id, mod)
    except Exception:
        pass
    return {
        "id": row.lfo_id,
        "owned": bool(row.lfo_owned),
        "signed": bool(row.lfo_signed),
        "folder_path": rel,
    }
