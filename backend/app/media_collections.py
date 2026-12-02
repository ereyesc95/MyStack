"""Media collections — HobbyStack inventories surfaced inside media modules.

Contract (2026-12):
- Created in HobbyStack with media_module + view_kind (catalog|gallery).
- Per-profile; private requires mystacknsfw unlock.
- Music Records/Merch migrate into named media collections backed by existing
  collection_items / merch backends until a unified item store lands.
- Movies/Series/Books/Games Physical collections bridge leaf_ownership
  (backend=ownership) until a unified item store lands.
- Module Collections tab/subtabs appear only when a collection has items.
"""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import CollectionItem, HobbyCollection

MEDIA_MODULES = (
    "music",
    "series",
    "movies",
    "books",
    "games",
)

VIEW_KINDS = ("catalog", "gallery")

# Built-in backends during migrate / bridge period.
BACKEND_RECORDS = "records"
BACKEND_MERCH = "merch"
BACKEND_OWNERSHIP = "ownership"  # leaf_ownership for movies/series/books/games
BACKEND_NATIVE = "native"

_OWNERSHIP_MODULES = frozenset({"movies", "series", "books", "games"})

_LEGACY_LINK_TO_MEDIA: dict[tuple[str, str], dict[str, Any]] = {
    ("music", "collection"): {
        "name": "Records",
        "module": "music",
        "view_kind": "catalog",
        "backend": BACKEND_RECORDS,
        "pin_order": 10,
    },
    ("music", "merch"): {
        "name": "Merch",
        "module": "music",
        "view_kind": "gallery",
        "backend": BACKEND_MERCH,
        "pin_order": 20,
    },
}


def _parse_meta(row: HobbyCollection) -> dict:
    raw = getattr(row, "hbc_meta_json", None)
    if not raw:
        return {}
    try:
        data = json.loads(raw)
    except (TypeError, json.JSONDecodeError):
        return {}
    return data if isinstance(data, dict) else {}


def _dump_meta(meta: dict) -> str:
    return json.dumps(meta, ensure_ascii=False)


def normalize_media_spec(
    *,
    module: str | None,
    view_kind: str | None = None,
    pin_order: int | None = None,
    backend: str | None = None,
) -> dict[str, Any]:
    mod = (module or "").strip().casefold()
    if mod not in MEDIA_MODULES:
        raise ValueError("Media collections require a module (music/series/movies/books/games)")
    kind = (view_kind or "catalog").strip().casefold()
    if kind not in VIEW_KINDS:
        kind = "catalog"
    order = 100
    if pin_order is not None:
        try:
            order = int(pin_order)
        except (TypeError, ValueError):
            order = 100
    back = (backend or BACKEND_NATIVE).strip().casefold()
    allowed = {BACKEND_RECORDS, BACKEND_MERCH, BACKEND_OWNERSHIP, BACKEND_NATIVE}
    if back not in allowed:
        back = BACKEND_NATIVE
    if mod in _OWNERSHIP_MODULES and back == BACKEND_NATIVE and kind == "catalog":
        # Default non-music catalog inventories to ownership bridge.
        back = BACKEND_OWNERSHIP
    return {
        "module": mod,
        "view_kind": kind,
        "pin_order": order,
        "backend": back,
    }


def media_spec_from_row(row: HobbyCollection) -> dict[str, Any] | None:
    meta = _parse_meta(row)
    media = meta.get("media")
    if isinstance(media, dict) and media.get("module"):
        try:
            return normalize_media_spec(
                module=str(media.get("module") or ""),
                view_kind=str(media.get("view_kind") or "catalog"),
                pin_order=media.get("pin_order"),
                backend=str(media.get("backend") or BACKEND_NATIVE),
            )
        except ValueError:
            return None
    # Legacy linked → treat as media when we know the mapping.
    link = meta.get("link") if isinstance(meta.get("link"), dict) else None
    if row.hbc_preset == "linked" or link:
        mod = str((link or {}).get("module") or "").casefold()
        tab = str((link or {}).get("tab") or "").casefold()
        mapped = _LEGACY_LINK_TO_MEDIA.get((mod, tab))
        if mapped:
            return normalize_media_spec(
                module=mapped["module"],
                view_kind=mapped["view_kind"],
                pin_order=mapped["pin_order"],
                backend=mapped["backend"],
            )
    return None


def is_media_collection(row: HobbyCollection) -> bool:
    if row.hbc_preset == "media":
        return True
    return media_spec_from_row(row) is not None


def apply_media_to_meta(
    meta: dict | None,
    spec: dict[str, Any],
) -> dict:
    out = dict(meta or {})
    out["media"] = dict(spec)
    # Drop legacy link when media is set.
    out.pop("link", None)
    return out


def count_backend_items(
    db: Session,
    user_id: int,
    backend: str,
    *,
    module: str | None = None,
) -> int:
    back = (backend or "").casefold()
    if back == BACKEND_RECORDS:
        n = db.scalar(
            select(func.count())
            .select_from(CollectionItem)
            .where(CollectionItem.col_user_id == user_id)
        )
        return int(n or 0)
    if back == BACKEND_MERCH:
        try:
            from app.merch_index import list_merch_items

            data = list_merch_items(db)
            items = data.get("items") if isinstance(data, dict) else None
            return len(items) if isinstance(items, list) else 0
        except Exception:
            return 0
    if back == BACKEND_OWNERSHIP:
        mod = (module or "").casefold()
        if mod not in _OWNERSHIP_MODULES:
            return 0
        from app.leaf_ownership import list_module

        data = list_module(db, user_id=user_id, module=mod)
        return int((data.get("counts") or {}).get("owned") or 0) + int(
            (data.get("counts") or {}).get("signed") or 0
        )
    return 0


def count_media_collection_items(
    db: Session, user_id: int, row: HobbyCollection
) -> int:
    spec = media_spec_from_row(row)
    if not spec:
        return 0
    back = spec.get("backend") or BACKEND_NATIVE
    if back in {BACKEND_RECORDS, BACKEND_MERCH, BACKEND_OWNERSHIP}:
        return count_backend_items(
            db, user_id, str(back), module=str(spec.get("module") or "")
        )
    from app.models import HobbyItem

    n = db.scalar(
        select(func.count())
        .select_from(HobbyItem)
        .where(HobbyItem.hbi_collection_id == row.hbc_id)
    )
    return int(n or 0)


def find_media_collection(
    db: Session,
    user_id: int,
    *,
    module: str,
    backend: str | None = None,
    name: str | None = None,
) -> HobbyCollection | None:
    mod = module.casefold()
    back = (backend or "").casefold() or None
    want_name = (name or "").strip().casefold() or None
    rows = db.scalars(
        select(HobbyCollection).where(HobbyCollection.hbc_user_id == user_id)
    ).all()
    for row in rows:
        spec = media_spec_from_row(row)
        if not spec or spec["module"] != mod:
            continue
        if back and spec.get("backend") != back:
            continue
        if want_name and row.hbc_name.strip().casefold() != want_name:
            continue
        return row
    return None


def _write_media_row(
    db: Session,
    user_id: int,
    *,
    name: str,
    spec: dict[str, Any],
    private: bool = False,
    existing: HobbyCollection | None = None,
) -> HobbyCollection:
    from app.hobbies import _now_iso

    now = _now_iso()
    meta = apply_media_to_meta({}, spec)
    if existing:
        existing.hbc_name = name
        existing.hbc_preset = "media"
        existing.hbc_meta_json = _dump_meta(meta)
        existing.hbc_fields_json = "[]"
        existing.hbc_custom_fields_json = "[]"
        existing.hbc_limited = 0
        existing.hbc_collection_total = None
        if private:
            existing.hbc_private = True
        existing.hbc_updated_at = now
        db.flush()
        return existing
    row = HobbyCollection(
        hbc_user_id=user_id,
        hbc_name=name,
        hbc_preset="media",
        hbc_private=1 if private else 0,
        hbc_fields_json="[]",
        hbc_custom_fields_json="[]",
        hbc_limited=0,
        hbc_collection_total=None,
        hbc_meta_json=_dump_meta(meta),
        hbc_created_at=now,
        hbc_updated_at=now,
    )
    db.add(row)
    db.flush()
    try:
        from app.hobby_assets import ensure_collection_folder

        ensure_collection_folder(name)
    except Exception:
        pass
    return row


def migrate_linked_music_to_media(db: Session, user_id: int) -> list[HobbyCollection]:
    """Convert legacy linked Music Collection/Merch cards into media collections."""
    changed: list[HobbyCollection] = []
    deleted = False
    rows = db.scalars(
        select(HobbyCollection).where(HobbyCollection.hbc_user_id == user_id)
    ).all()
    for row in rows:
        meta = _parse_meta(row)
        link = meta.get("link") if isinstance(meta.get("link"), dict) else None
        if row.hbc_preset != "linked" and not link:
            continue
        mod = str((link or {}).get("module") or "").casefold()
        tab = str((link or {}).get("tab") or "").casefold()
        name_key = (row.hbc_name or "").strip().casefold()
        # Old "Music" portal cards often linked to music/collection (or omitted tab).
        if mod == "music" and not tab and name_key in {"music", "records", "merch"}:
            tab = "merch" if name_key == "merch" else "collection"
        mapped = _LEGACY_LINK_TO_MEDIA.get((mod, tab))
        if not mapped:
            # Still drop a bare Music→MusicStack portal once Records exists.
            if (
                mod == "music"
                and name_key == "music"
                and find_media_collection(
                    db, user_id, module="music", backend=BACKEND_RECORDS
                )
            ):
                db.delete(row)
                deleted = True
            continue
        # Skip if a proper media row for this backend already exists (other than self).
        other = find_media_collection(
            db, user_id, module="music", backend=mapped["backend"]
        )
        if other and other.hbc_id != row.hbc_id:
            # Drop redundant linked card.
            db.delete(row)
            deleted = True
            continue
        spec = normalize_media_spec(
            module=mapped["module"],
            view_kind=mapped["view_kind"],
            pin_order=mapped["pin_order"],
            backend=mapped["backend"],
        )
        changed.append(
            _write_media_row(
                db,
                user_id,
                name=mapped["name"],
                spec=spec,
                private=bool(row.hbc_private),
                existing=row,
            )
        )
    if changed or deleted:
        db.commit()
    return changed


def ensure_music_media_collections(db: Session, user_id: int) -> list[dict]:
    """Ensure Records/Merch media cards exist when the profile has items.

    Does not create empty collections.
    """
    migrate_linked_music_to_media(db, user_id)
    created: list[HobbyCollection] = []

    records_n = count_backend_items(db, user_id, BACKEND_RECORDS)
    if records_n > 0 and not find_media_collection(
        db, user_id, module="music", backend=BACKEND_RECORDS
    ):
        created.append(
            _write_media_row(
                db,
                user_id,
                name="Records",
                spec=normalize_media_spec(
                    module="music",
                    view_kind="catalog",
                    pin_order=10,
                    backend=BACKEND_RECORDS,
                ),
            )
        )

    merch_n = count_backend_items(db, user_id, BACKEND_MERCH)
    if merch_n > 0 and not find_media_collection(
        db, user_id, module="music", backend=BACKEND_MERCH
    ):
        created.append(
            _write_media_row(
                db,
                user_id,
                name="Merch",
                spec=normalize_media_spec(
                    module="music",
                    view_kind="gallery",
                    pin_order=20,
                    backend=BACKEND_MERCH,
                ),
            )
        )

    if created:
        db.commit()
    return [serialize_media_collection(db, user_id, r) for r in created]


def ensure_module_physical_collection(
    db: Session, user_id: int, module: str
) -> HobbyCollection | None:
    """Ensure a Physical media card when the profile owns leaves in ``module``.

    Does not create empty collections. Returns the row (existing or new).
    """
    mod = (module or "").strip().casefold()
    if mod not in _OWNERSHIP_MODULES:
        return None
    n = count_backend_items(db, user_id, BACKEND_OWNERSHIP, module=mod)
    existing = find_media_collection(
        db, user_id, module=mod, backend=BACKEND_OWNERSHIP
    )
    if n <= 0:
        return existing
    if existing:
        return existing
    row = _write_media_row(
        db,
        user_id,
        name="Physical",
        spec=normalize_media_spec(
            module=mod,
            view_kind="catalog",
            pin_order=10,
            backend=BACKEND_OWNERSHIP,
        ),
    )
    db.commit()
    return row


def subject_from_ownership_folder(
    module: str, folder_path: str
) -> dict[str, str | None]:
    """Parse franchise/subject + leaf title/year from an ownership folder path."""
    from app.franchise_index import parse_dated_folder_name
    from app.leaf_ownership import normalize_folder_path

    mod = (module or "").casefold()
    parts = [p for p in normalize_folder_path(folder_path).split("/") if p]
    franchise = ""
    leaf_name = parts[-1] if parts else "Unknown"
    if mod == "games" and len(parts) >= 4:
        # Games/{Platform}/{Letter}/{Franchise}/[{date}. {Game}]
        franchise = parts[3]
        if len(parts) >= 5:
            leaf_name = parts[4]
    elif len(parts) >= 3:
        # Movies|Series|Books/{Letter}/{Franchise}/[{date}. {Title}]
        franchise = parts[2]
        if len(parts) >= 4:
            leaf_name = parts[3]
    if not franchise:
        franchise = leaf_name
    date_iso, title = parse_dated_folder_name(leaf_name)
    year = (date_iso or "")[:4] or None
    return {
        "franchise": franchise,
        "title": title or leaf_name,
        "year": year,
        "date_iso": date_iso,
        "leaf_folder": leaf_name,
    }


_AUTOGRAPH_IMAGE_EXTS = frozenset({".jpg", ".jpeg", ".png", ".webp", ".avif", ".gif"})


def _scan_leaf_autographs(leaf_dir: Path | None) -> list[str]:
    if not leaf_dir or not leaf_dir.is_dir():
        return []
    dirs = [
        leaf_dir,
        leaf_dir / "[Artwork]",
        leaf_dir / "Gallery",
        leaf_dir / "[Artwork]" / "Gallery",
        leaf_dir / "Gallery" / "Autographs",
    ]
    labels: list[str] = []
    seen: set[str] = set()
    for folder in dirs:
        if not folder.is_dir():
            continue
        try:
            entries = sorted(folder.iterdir(), key=lambda p: p.name.casefold())
        except OSError:
            continue
        for child in entries:
            if not child.is_file():
                continue
            if child.suffix.lower() not in _AUTOGRAPH_IMAGE_EXTS:
                continue
            stem = child.stem.strip()
            if not stem.casefold().startswith("autograph - "):
                continue
            label = stem[len("autograph - ") :].strip()
            if label and label.casefold() not in seen:
                seen.add(label.casefold())
                labels.append(label)
    return labels


def _extract_genre_names(raw: Any) -> list[str]:
    if not isinstance(raw, list):
        return []
    out: list[str] = []
    seen: set[str] = set()
    for g in raw:
        name = ""
        if isinstance(g, dict):
            name = str(g.get("name") or "").strip()
        elif isinstance(g, str):
            name = g.strip()
        if name and name.casefold() not in seen:
            seen.add(name.casefold())
            out.append(name)
    return out


def _movie_leaf_genres(
    db: Session,
    franchise_slug: str,
    leaf_id: str | None,
    folder_path: str,
    work_meta_cache: dict[str, dict],
) -> list[str]:
    if franchise_slug not in work_meta_cache:
        meta: dict = {}
        try:
            from app.movies_refresh import find_movie_work

            row = find_movie_work(db, franchise_slug)
            if row and row.mwk_metadata_json:
                parsed = json.loads(row.mwk_metadata_json)
                if isinstance(parsed, dict):
                    meta = parsed
        except Exception:
            meta = {}
        work_meta_cache[franchise_slug] = meta

    meta = work_meta_cache.get(franchise_slug) or {}
    films = meta.get("films") if isinstance(meta.get("films"), dict) else {}
    film_meta: dict | None = None
    if leaf_id and isinstance(films.get(leaf_id), dict):
        film_meta = films[leaf_id]
    if film_meta is None and folder_path:
        try:
            from app.movies_index import _film_id

            fid = _film_id(folder_path)
            if isinstance(films.get(fid), dict):
                film_meta = films[fid]
        except Exception:
            pass
    genres = _extract_genre_names((film_meta or {}).get("genres"))
    if not genres:
        genres = _extract_genre_names(meta.get("genres"))
    return genres


def _ownership_leaf_art(
    mod: str,
    leaf_dir: Path | None,
    franchise: str,
    media_root: Path | None,
) -> tuple[str | None, str | None, str | None]:
    if not leaf_dir or not media_root or not leaf_dir.is_dir():
        return None, None, None
    cover_url: str | None = None
    banner_url: str | None = None
    logo_url: str | None = None
    try:
        from app.series_index import (
            _folder_cover,
            _series_folder_banner,
            _series_folder_cover,
        )
        from app.series_paths import find_logo_file

        cover_url = _series_folder_cover(leaf_dir, media_root) or _folder_cover(
            leaf_dir, media_root
        )
        banner_url = _series_folder_banner(leaf_dir, media_root)
        logo_url, _icon = find_logo_file(leaf_dir, media_root)
    except Exception:
        pass
    if mod == "movies" and (not cover_url or not banner_url) and franchise:
        try:
            from app.franchise_identity import fill_missing_art_from_franchise_home

            tmp = {"cover_url": cover_url, "banner_url": banner_url}
            local_work = leaf_dir.parent if leaf_dir.parent.is_dir() else None
            fill_missing_art_from_franchise_home(
                tmp,
                franchise,
                media_root,
                local_franchise_dir=local_work,
            )
            cover_url = tmp.get("cover_url") or cover_url
            banner_url = tmp.get("banner_url") or banner_url
        except Exception:
            pass
    return cover_url, banner_url, logo_url


def list_ownership_display_items(
    db: Session, user_id: int, module: str
) -> list[dict]:
    """Owned/signed leaves with display fields for Physical browse / Excel."""
    from app.config import settings
    from app.franchise_index import normalize_franchise_slug
    from app.leaf_ownership import list_module, normalize_folder_path

    mod = (module or "").casefold()
    data = list_module(db, user_id=user_id, module=mod)
    raw_root = settings.media_root
    media_root = Path(raw_root) if raw_root and Path(raw_root).is_dir() else None
    work_meta_cache: dict[str, dict] = {}
    out: list[dict] = []
    for it in data.get("items") or []:
        folder_path = normalize_folder_path(str(it.get("folder_path") or ""))
        parsed = subject_from_ownership_folder(mod, folder_path)
        franchise = str(parsed["franchise"] or "")
        franchise_id = (
            normalize_franchise_slug(franchise) or franchise.casefold()
            if franchise
            else None
        )
        leaf_dir: Path | None = None
        if media_root and folder_path:
            candidate = media_root.joinpath(*folder_path.split("/"))
            if candidate.is_dir():
                leaf_dir = candidate
        cover_url, banner_url, logo_url = _ownership_leaf_art(
            mod, leaf_dir, franchise, media_root
        )
        autographs = _scan_leaf_autographs(leaf_dir)
        genres: list[str] = []
        if mod == "movies" and franchise_id:
            genres = _movie_leaf_genres(
                db,
                franchise_id,
                it.get("leaf_id"),
                folder_path,
                work_meta_cache,
            )
        out.append(
            {
                "id": it.get("id"),
                "module": mod,
                "folder_path": it.get("folder_path"),
                "leaf_id": it.get("leaf_id"),
                "owned": bool(it.get("owned")),
                "signed": bool(it.get("signed")),
                "title": parsed["title"],
                "year": parsed["year"],
                "franchise": parsed["franchise"],
                "franchise_id": franchise_id,
                "subtitle": parsed["franchise"],
                "cover_url": cover_url,
                "banner_url": banner_url,
                "logo_url": logo_url,
                "genres": genres,
                "autographs": autographs,
            }
        )
    out.sort(
        key=lambda row: (
            str(row.get("franchise") or "").casefold(),
            str(row.get("year") or "0000"),
            str(row.get("title") or "").casefold(),
        )
    )
    return out


def serialize_media_collection(
    db: Session,
    user_id: int,
    row: HobbyCollection,
    *,
    nsfw_unlocked: bool = False,
) -> dict[str, Any]:
    from app.hobbies import collection_is_private, serialize_collection

    spec = media_spec_from_row(row) or {}
    item_count = count_media_collection_items(db, user_id, row)
    base = serialize_collection(row, item_count=item_count)
    base.update(
        {
            "media": True,
            "media_module": spec.get("module"),
            "view_kind": spec.get("view_kind") or "catalog",
            "pin_order": int(spec.get("pin_order") or 100),
            "media_backend": spec.get("backend") or BACKEND_NATIVE,
            "item_count": item_count,
            # Linked compat for older UI paths during transition.
            "linked": False,
            "link_module": spec.get("module"),
            "link_tab": (
                "collection"
                if spec.get("backend") == BACKEND_RECORDS
                else "merch"
                if spec.get("backend") == BACKEND_MERCH
                else "physical"
                if spec.get("backend") == BACKEND_OWNERSHIP
                else None
            ),
        }
    )
    if collection_is_private(row) and not nsfw_unlocked:
        # Caller should filter; keep flag honest.
        base["private"] = True
    return base


def list_media_collections(
    db: Session,
    user_id: int,
    *,
    module: str | None = None,
    nsfw_unlocked: bool = False,
    only_with_items: bool = False,
) -> list[dict]:
    mod = (module or "").strip().casefold() or None
    if mod == "music":
        ensure_music_media_collections(db, user_id)
    elif mod in _OWNERSHIP_MODULES:
        migrate_linked_music_to_media(db, user_id)
        ensure_module_physical_collection(db, user_id, mod)
    else:
        migrate_linked_music_to_media(db, user_id)
        if mod is None:
            ensure_music_media_collections(db, user_id)
            for own_mod in sorted(_OWNERSHIP_MODULES):
                ensure_module_physical_collection(db, user_id, own_mod)

    from app.hobbies import collection_is_private

    rows = db.scalars(
        select(HobbyCollection).where(HobbyCollection.hbc_user_id == user_id)
    ).all()
    out: list[dict] = []
    for row in rows:
        if collection_is_private(row) and not nsfw_unlocked:
            continue
        spec = media_spec_from_row(row)
        if not spec:
            continue
        if mod and spec["module"] != mod:
            continue
        payload = serialize_media_collection(
            db, user_id, row, nsfw_unlocked=nsfw_unlocked
        )
        if only_with_items and int(payload.get("item_count") or 0) <= 0:
            continue
        out.append(payload)
    out.sort(
        key=lambda c: (
            int(c.get("pin_order") or 100),
            (c.get("name") or "").casefold(),
        )
    )
    return out


def create_media_collection(
    db: Session,
    user_id: int,
    *,
    name: str,
    module: str,
    view_kind: str = "catalog",
    pin_order: int | None = None,
    backend: str | None = None,
    private: bool = False,
) -> dict:
    title = (name or "").strip()
    if not title:
        raise ValueError("Name is required")
    spec = normalize_media_spec(
        module=module,
        view_kind=view_kind,
        pin_order=pin_order,
        backend=backend,
    )
    # One Records / Merch / Physical (ownership) backend card per profile+module.
    if spec["backend"] in {BACKEND_RECORDS, BACKEND_MERCH, BACKEND_OWNERSHIP}:
        existing = find_media_collection(
            db, user_id, module=spec["module"], backend=spec["backend"]
        )
        if existing:
            raise ValueError(
                f"A {spec['backend']} media collection already exists for this profile"
            )
    row = _write_media_row(
        db, user_id, name=title, spec=spec, private=private
    )
    db.commit()
    db.refresh(row)
    return serialize_media_collection(db, user_id, row, nsfw_unlocked=True)


def update_media_fields(
    db: Session,
    row: HobbyCollection,
    *,
    module: str | None = None,
    view_kind: str | None = None,
    pin_order: int | None = None,
    backend: str | None = None,
) -> HobbyCollection:
    from app.hobbies import _now_iso

    current = media_spec_from_row(row) or normalize_media_spec(
        module=module or "music",
        view_kind=view_kind or "catalog",
        pin_order=pin_order,
        backend=backend,
    )
    spec = normalize_media_spec(
        module=module or current["module"],
        view_kind=view_kind or current["view_kind"],
        pin_order=current["pin_order"] if pin_order is None else pin_order,
        backend=backend or current["backend"],
    )
    meta = apply_media_to_meta(_parse_meta(row), spec)
    row.hbc_preset = "media"
    row.hbc_meta_json = _dump_meta(meta)
    row.hbc_updated_at = _now_iso()
    db.flush()
    return row


def list_franchise_subjects(
    db: Session,
    user_id: int,
    *,
    module: str,
    nsfw_unlocked: bool = False,
) -> list[dict]:
    """Franchises picker: subjects that have ≥1 visible media-collection item."""
    mod = module.casefold()
    cols = list_media_collections(
        db, user_id, module=mod, nsfw_unlocked=nsfw_unlocked, only_with_items=True
    )
    if not cols:
        return []

    subjects: dict[str, dict] = {}

    def add(key: str, label: str, *, collection_name: str) -> None:
        k = key.casefold().strip()
        if not k:
            return
        slot = subjects.get(k)
        if not slot:
            subjects[k] = {
                "id": key,
                "label": label,
                "item_count": 0,
                "collections": set(),
            }
            slot = subjects[k]
        slot["item_count"] = int(slot["item_count"]) + 1
        slot["collections"].add(collection_name)

    for col in cols:
        back = (col.get("media_backend") or "").casefold()
        cname = col.get("name") or "Collection"
        if mod == "music" and back == BACKEND_RECORDS:
            rows = db.scalars(
                select(CollectionItem).where(CollectionItem.col_user_id == user_id)
            ).all()
            for row in rows:
                name = (row.col_artist or "").strip() or "Unknown"
                add(name, name, collection_name=cname)
        elif mod == "music" and back == BACKEND_MERCH:
            try:
                from app.merch_index import list_merch_items

                data = list_merch_items(db)
                for item in data.get("items") or []:
                    name = str(item.get("band_name") or "").strip() or "Unknown"
                    add(name, name, collection_name=cname)
            except Exception:
                pass
        elif back == BACKEND_OWNERSHIP and mod in _OWNERSHIP_MODULES:
            for item in list_ownership_display_items(db, user_id, mod):
                name = str(item.get("franchise") or "").strip() or "Unknown"
                add(name, name, collection_name=cname)
        # Native / other modules: use hobby item theme/title later.

    out = []
    for slot in subjects.values():
        out.append(
            {
                "id": slot["id"],
                "label": slot["label"],
                "item_count": slot["item_count"],
                "collections": sorted(slot["collections"]),
            }
        )
    out.sort(key=lambda s: s["label"].casefold())
    return out


def list_franchise_items(
    db: Session,
    user_id: int,
    *,
    module: str,
    franchise: str,
    nsfw_unlocked: bool = False,
) -> list[dict]:
    """Mixed items for Franchises → module → subject, with Collection column."""
    mod = module.casefold()
    want = (franchise or "").strip().casefold()
    if not want:
        return []
    cols = list_media_collections(
        db, user_id, module=mod, nsfw_unlocked=nsfw_unlocked, only_with_items=True
    )
    items: list[dict] = []
    for col in cols:
        back = (col.get("media_backend") or "").casefold()
        cname = col.get("name") or "Collection"
        cid = col.get("id")
        if mod == "music" and back == BACKEND_RECORDS:
            from app.music_collection import serialize_item

            rows = db.scalars(
                select(CollectionItem).where(CollectionItem.col_user_id == user_id)
            ).all()
            for row in rows:
                artist = (row.col_artist or "").strip()
                if artist.casefold() != want:
                    continue
                ser = serialize_item(db, row, include_previews=True)
                items.append(
                    {
                        "id": f"records-{row.col_id}",
                        "title": row.col_title,
                        "subtitle": row.col_edition or row.col_media_type,
                        "year": (row.col_edition_date or row.col_original_date or "")[:4]
                        or None,
                        "signed": bool(row.col_autographs_json),
                        "collection_id": cid,
                        "collection_name": cname,
                        "view_kind": "catalog",
                        "media_backend": BACKEND_RECORDS,
                        "artist": artist,
                        "band_id": row.col_band_id,
                        "release_id": row.col_release_id,
                        "cover_url": ser.get("cover_url"),
                    }
                )
        elif mod == "music" and back == BACKEND_MERCH:
            try:
                from app.merch_index import list_merch_items

                data = list_merch_items(db)
                for item in data.get("items") or []:
                    artist = str(item.get("band_name") or "").strip()
                    if artist.casefold() != want:
                        continue
                    items.append(
                        {
                            "id": f"merch-{item.get('id') or item.get('path')}",
                            "title": item.get("title") or item.get("label") or "Merch",
                            "subtitle": item.get("category_label"),
                            "year": None,
                            "signed": False,
                            "collection_id": cid,
                            "collection_name": cname,
                            "view_kind": "gallery",
                            "media_backend": BACKEND_MERCH,
                            "artist": artist,
                            "band_id": item.get("band_id"),
                            "cover_url": item.get("image_url") or item.get("cover_url"),
                        }
                    )
            except Exception:
                pass
        elif back == BACKEND_OWNERSHIP and mod in _OWNERSHIP_MODULES:
            for item in list_ownership_display_items(db, user_id, mod):
                franchise = str(item.get("franchise") or "").strip()
                if franchise.casefold() != want:
                    continue
                items.append(
                    {
                        "id": f"ownership-{item.get('id') or item.get('folder_path')}",
                        "title": item.get("title"),
                        "subtitle": item.get("franchise"),
                        "year": item.get("year"),
                        "signed": bool(item.get("signed")),
                        "collection_id": cid,
                        "collection_name": cname,
                        "view_kind": "catalog",
                        "media_backend": BACKEND_OWNERSHIP,
                        "folder_path": item.get("folder_path"),
                        "leaf_id": item.get("leaf_id"),
                        "franchise": franchise,
                    }
                )
    items.sort(
        key=lambda it: (
            str(it.get("year") or "0000"),
            str(it.get("title") or "").casefold(),
        ),
        reverse=True,
    )
    return items
