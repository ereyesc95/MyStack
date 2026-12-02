"""Cross-module related media API."""

from __future__ import annotations

import asyncio
import io
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.deps import get_current_user, require_admin
from app.folder_picker import pick_folders
from app.franchise_index import (
    build_franchise_index,
    franchise_slug_for_path,
    load_franchise_index,
    normalize_franchise_slug,
    related_for_path,
    save_franchise_index,
)
from app.leaf_audio_link import link_music_releases_to_leaf
from app.models import User

router = APIRouter(prefix="/api/media", tags=["media"])


class LeafAudioAddBody(BaseModel):
    folder_path: str


class LeafOwnershipBody(BaseModel):
    module: str
    folder_path: str
    leaf_id: str | None = None
    owned: bool | None = None
    signed: bool | None = None
    title: str | None = None
    franchise: str | None = None
    year: str | None = None
    edition: str | None = None
    format: str | None = None
    genres: list[str] | None = None
    autographs: list[str] | None = None
    notes: str | None = None


class OwnershipImportCommitBody(BaseModel):
    module: str
    rows: list[dict]


def _ensure_index():
    from app.franchise_index import ensure_franchise_index

    root = settings.media_root
    if not root:
        raise HTTPException(400, "Set MYSTACK_MEDIA_ROOT")
    return ensure_franchise_index(Path(root))


def _enrich_buckets(
    related: dict[str, list],
    *,
    media_root: Path | None = None,
) -> dict[str, list]:
    """Attach cover/banner/logo URLs onto related entry cards."""
    root = media_root
    if root is None:
        raw = settings.media_root
        if not raw:
            return related
        root = Path(raw)
    if not root.is_dir():
        return related
    from app.series_overview import _enrich_related_cards

    out: dict[str, list] = {}
    for bucket, entries in related.items():
        if not isinstance(entries, list) or not entries:
            out[bucket] = list(entries or [])
            continue
        # Ensure kind is present for enricher (bucket name → singular).
        kind = {
            "movies": "movie",
            "series": "series",
            "books": "book",
            "games": "game",
            "music": "music",
        }.get(bucket, bucket.rstrip("s"))
        stamped = []
        for e in entries:
            if not isinstance(e, dict):
                continue
            row = dict(e)
            row.setdefault("kind", kind)
            stamped.append(row)
        out[bucket] = _enrich_related_cards(stamped, root)
    return out


@router.get("/ownership/summary")
def ownership_summary(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    from app.leaf_ownership import counts_by_module

    return {"modules": counts_by_module(db, user_id=user.usr_id)}


@router.get("/ownership")
def ownership_list(
    module: str = Query(..., min_length=1),
    enriched: bool = Query(False),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    from app.leaf_ownership import list_module, normalize_module

    if not normalize_module(module):
        raise HTTPException(400, "Invalid module")
    if enriched:
        from app.media_collections import list_ownership_display_items

        items = list_ownership_display_items(db, user.usr_id, module)
        owned_n = sum(1 for it in items if it.get("owned"))
        signed_n = sum(1 for it in items if it.get("signed"))
        return {
            "module": module.casefold(),
            "items": items,
            "counts": {"owned": owned_n, "signed": signed_n},
        }
    return list_module(db, user_id=user.usr_id, module=module)


@router.get("/ownership/status")
def ownership_status(
    module: str = Query(..., min_length=1),
    folder_path: str = Query(..., min_length=1),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    from app.leaf_ownership import get_status, normalize_module

    if not normalize_module(module):
        raise HTTPException(400, "Invalid module")
    return get_status(
        db, user_id=user.usr_id, module=module, folder_path=folder_path
    )


@router.get("/ownership/item")
def ownership_item_detail(
    module: str = Query(..., min_length=1),
    folder_path: str = Query(..., min_length=1),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    from app.leaf_ownership import normalize_module
    from app.media_collections import get_ownership_item_detail

    if not normalize_module(module):
        raise HTTPException(400, "Invalid module")
    detail = get_ownership_item_detail(
        db, user.usr_id, module=module, folder_path=folder_path
    )
    if not detail:
        raise HTTPException(404, "Collection item not found")
    return detail


@router.get("/ownership/sync")
def ownership_sync_local(
    module: str = Query(..., min_length=1),
    folder_path: str = Query(..., min_length=1),
    leaf_id: str | None = Query(None),
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    from app.leaf_ownership import normalize_module
    from app.media_collections import sync_ownership_leaf_local

    if not normalize_module(module):
        raise HTTPException(400, "Invalid module")
    try:
        return sync_ownership_leaf_local(
            db, module=module, folder_path=folder_path, leaf_id=leaf_id
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc


@router.put("/ownership")
def ownership_upsert(
    body: LeafOwnershipBody,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    from app.leaf_ownership import UNSET, normalize_module, upsert

    if not normalize_module(body.module):
        raise HTTPException(400, "Invalid module")
    fields = body.model_fields_set
    try:
        return upsert(
            db,
            user_id=user.usr_id,
            module=body.module,
            folder_path=body.folder_path,
            leaf_id=body.leaf_id,
            owned=body.owned,
            signed=body.signed,
            title=body.title if "title" in fields else UNSET,
            franchise=body.franchise if "franchise" in fields else UNSET,
            year=body.year if "year" in fields else UNSET,
            edition=body.edition if "edition" in fields else UNSET,
            format=body.format if "format" in fields else UNSET,
            genres=body.genres if "genres" in fields else UNSET,
            autographs=body.autographs if "autographs" in fields else UNSET,
            notes=body.notes if "notes" in fields else UNSET,
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc


@router.get("/ownership/export.xlsx")
def ownership_export(
    module: str = Query(..., min_length=1),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    from app.leaf_ownership import normalize_module
    from app.ownership_excel import export_ownership_xlsx

    if not normalize_module(module):
        raise HTTPException(400, "Invalid module")
    data = export_ownership_xlsx(db, user.usr_id, module)
    filename = f"{module.capitalize()}-Physical.xlsx"
    return Response(
        content=data,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.post("/ownership/import/preview")
async def ownership_import_preview(
    module: str = Query(..., min_length=1),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    from app.leaf_ownership import normalize_module
    from app.ownership_excel import preview_import

    if not normalize_module(module):
        raise HTTPException(400, "Invalid module")
    raw = await file.read()
    try:
        return preview_import(db, user.usr_id, module, io.BytesIO(raw))
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc


@router.post("/ownership/import/commit")
def ownership_import_commit(
    body: OwnershipImportCommitBody,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    from app.leaf_ownership import normalize_module
    from app.ownership_excel import commit_import

    if not normalize_module(body.module):
        raise HTTPException(400, "Invalid module")
    try:
        return commit_import(db, user.usr_id, body.module, body.rows)
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc


@router.post("/leaf-audio/add")
async def add_leaf_audio(
    body: LeafAudioAddBody,
    _admin: User = Depends(require_admin),
):
    """Admin: pick Music release folder(s) and create Audio/.lnk under a leaf.

    Silent on cancel / invalid picks — returns created/skipped counts only.
    """
    root = settings.media_root
    if not root:
        return {"created": 0, "skipped": 0, "cancelled": True}
    media_root = Path(root).resolve()
    cleaned = (body.folder_path or "").replace("\\", "/").strip().lstrip("/")
    if not cleaned or ".." in cleaned.split("/"):
        return {"created": 0, "skipped": 0, "cancelled": True}
    leaf = (media_root / cleaned).resolve()
    try:
        leaf.relative_to(media_root)
    except ValueError:
        return {"created": 0, "skipped": 0, "cancelled": True}
    if not leaf.is_dir():
        return {"created": 0, "skipped": 0, "cancelled": True}

    music_root = media_root / "Music"
    initial = str(music_root) if music_root.is_dir() else str(media_root)
    loop = asyncio.get_running_loop()
    try:
        selected = await loop.run_in_executor(
            None,
            lambda: pick_folders(
                title="Choose Music release folder(s)",
                initial_dir=initial,
                allow_multiple=True,
            ),
        )
    except Exception:
        return {"created": 0, "skipped": 0, "cancelled": True}

    if not selected:
        return {"created": 0, "skipped": 0, "cancelled": True}

    result = link_music_releases_to_leaf(
        leaf_folder=leaf,
        selected_folders=[Path(p) for p in selected],
        media_root=media_root,
    )
    return {**result, "cancelled": False}


@router.post("/open-local")
def open_local_media(path: str = Query(..., min_length=1)):
    """Open a media file with the OS default application (e.g. ROM emulator)."""
    import os
    import sys

    root = settings.media_root
    if not root:
        raise HTTPException(400, "Set MYSTACK_MEDIA_ROOT")
    media_root = Path(root).resolve()
    cleaned = path.replace("\\", "/").lstrip("/")
    if ".." in cleaned.split("/"):
        raise HTTPException(400, "Invalid path")
    target = (media_root / cleaned).resolve()
    try:
        target.relative_to(media_root)
    except ValueError as exc:
        raise HTTPException(400, "Path escapes media root") from exc
    if not target.is_file():
        raise HTTPException(404, "File not found")
    try:
        if sys.platform == "win32":
            os.startfile(str(target))  # type: ignore[attr-defined]
        elif sys.platform == "darwin":
            import subprocess

            subprocess.Popen(["open", str(target)], close_fds=True)
        else:
            import subprocess

            subprocess.Popen(["xdg-open", str(target)], close_fds=True)
    except OSError as exc:
        raise HTTPException(
            400,
            f"No application is associated with this file type ({target.suffix}).",
        ) from exc
    return {"ok": True, "path": cleaned}


@router.get("/related")
def media_related(
    path: str = Query(..., min_length=1),
    subseries: str | None = Query(
        None,
        description="Optional subseries title filter (e.g. Dragon Ball Z)",
    ),
):
    index = _ensure_index()
    slug = franchise_slug_for_path(index, path)
    related = related_for_path(index, path, subseries=subseries)
    related = _enrich_buckets(related)
    group = index.franchises.get(slug) if slug else None
    return {
        "franchise": (
            {"slug": slug, "display_name": group.display_name}
            if slug and group
            else None
        ),
        "from_path": path.replace("\\", "/"),
        "movies": related.get("movies", []),
        "series": related.get("series", []),
        "books": related.get("books", []),
        "games": related.get("games", []),
        "music": related.get("music", []),
    }


@router.get("/franchise/{slug}/related")
def franchise_related(
    slug: str,
    subseries: str | None = Query(
        None,
        description="Optional subseries title filter (e.g. Dragon Ball Z)",
    ),
):
    index = _ensure_index()
    group = index.franchises.get(normalize_franchise_slug(slug))
    if not group:
        raise HTTPException(404, "Franchise not found")
    entries: dict[str, list] = {
        "movies": [],
        "series": [],
        "books": [],
        "games": [],
        "music": [],
    }
    want_sub = (subseries or "").strip().casefold() or None
    for entry in group.entries:
        if want_sub:
            entry_sub = (entry.subseries or "").strip().casefold()
            if entry_sub and entry_sub != want_sub:
                continue
        bucket = f"{entry.kind}s"
        if entry.kind == "series":
            bucket = "series"
        elif entry.kind == "movie":
            bucket = "movies"
        elif entry.kind == "book":
            bucket = "books"
        elif entry.kind == "game":
            bucket = "games"
        elif entry.kind == "music":
            bucket = "music"
        entries.setdefault(bucket, []).append(
            {
                "kind": entry.kind,
                "path": entry.path,
                "title": entry.title,
                "date_iso": entry.date_iso,
                "letter": entry.letter,
                "platform": entry.platform,
                "subseries": entry.subseries,
                "franchise_display": entry.franchise_display,
            }
        )
    entries = _enrich_buckets(entries)
    return {
        "franchise": {"slug": group.slug, "display_name": group.display_name},
        **entries,
    }
