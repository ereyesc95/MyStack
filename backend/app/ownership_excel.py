"""Excel import/export for Physical (leaf_ownership) media collections."""
from __future__ import annotations

import io
from typing import Any, BinaryIO

from openpyxl import Workbook, load_workbook
from sqlalchemy.orm import Session

HEADERS = (
    "MODULE",
    "FOLDER PATH",
    "FRANCHISE",
    "TITLE",
    "YEAR",
    "OWNED",
    "SIGNED",
    "LEAF ID",
    "EDITION",
    "FORMAT",
    "AUTOGRAPHS",
    "NOTES",
)


def _yn(val: Any) -> str:
    return "Y" if val else "N"


def _parse_bool(raw: Any, *, default: bool = False) -> bool:
    if raw is None:
        return default
    text = str(raw).strip().casefold()
    if not text:
        return default
    if text in {"y", "yes", "true", "1", "owned", "signed"}:
        return True
    if text in {"n", "no", "false", "0"}:
        return False
    return default


def export_ownership_xlsx(db: Session, user_id: int, module: str) -> bytes:
    from app.media_collections import list_ownership_display_items

    items = list_ownership_display_items(db, user_id, module)
    wb = Workbook()
    ws = wb.active
    ws.title = "Physical"
    ws.append(list(HEADERS))
    for it in items:
        ws.append(
            [
                it.get("module"),
                it.get("folder_path"),
                it.get("franchise"),
                it.get("title"),
                it.get("year"),
                _yn(it.get("owned")),
                _yn(it.get("signed")),
                it.get("leaf_id") or "",
                it.get("edition") or "",
                it.get("format") or "",
                ", ".join(it.get("autographs") or []),
                it.get("notes") or "",
            ]
        )
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def preview_import(db: Session, user_id: int, module: str, file: BinaryIO) -> dict:
    from app.leaf_ownership import leaf_folder_exists, normalize_folder_path, normalize_module

    mod = normalize_module(module)
    if not mod:
        raise ValueError("Invalid module")
    wb = load_workbook(file, read_only=True, data_only=True)
    ws = wb.active
    rows_iter = ws.iter_rows(values_only=True)
    header = next(rows_iter, None)
    if not header:
        return {"ok": True, "counts": {"add": 0, "update": 0, "skip": 0}, "rows": [], "total": 0}

    col = {str(h or "").strip().casefold(): i for i, h in enumerate(header)}

    def cell(row: tuple, *names: str) -> Any:
        for name in names:
            idx = col.get(name.casefold())
            if idx is not None and idx < len(row):
                return row[idx]
        return None

    from app.leaf_ownership import get_status

    preview_rows: list[dict] = []
    counts = {"add": 0, "update": 0, "skip": 0}
    for raw in rows_iter:
        if not raw or all(v is None or str(v).strip() == "" for v in raw):
            continue
        folder = normalize_folder_path(str(cell(raw, "FOLDER PATH", "folder_path") or ""))
        if not folder:
            counts["skip"] += 1
            continue
        row_mod = normalize_module(str(cell(raw, "MODULE", "module") or mod)) or mod
        if row_mod != mod:
            counts["skip"] += 1
            continue
        if not leaf_folder_exists(mod, folder):
            counts["skip"] += 1
            preview_rows.append(
                {
                    "action": "skip",
                    "folder_path": folder,
                    "reason": "folder not found",
                }
            )
            continue
        owned = _parse_bool(cell(raw, "OWNED", "owned"), default=True)
        signed = _parse_bool(cell(raw, "SIGNED", "signed"), default=False)
        leaf_id = str(cell(raw, "LEAF ID", "leaf_id") or "").strip() or None
        status = get_status(db, user_id=user_id, module=mod, folder_path=folder)
        action = "update" if (status.get("owned") or status.get("signed")) else "add"
        counts[action] = int(counts.get(action) or 0) + 1
        edition_raw = cell(raw, "EDITION", "edition")
        format_raw = cell(raw, "FORMAT", "format")
        autographs_raw = cell(raw, "AUTOGRAPHS", "autographs")
        notes_raw = cell(raw, "NOTES", "notes")
        autographs_list = (
            [p.strip() for p in str(autographs_raw).split(",") if p.strip()]
            if autographs_raw is not None and str(autographs_raw).strip()
            else None
        )
        preview_rows.append(
            {
                "action": action,
                "module": mod,
                "folder_path": folder,
                "owned": owned,
                "signed": signed,
                "leaf_id": leaf_id,
                "title": cell(raw, "TITLE", "title"),
                "franchise": cell(raw, "FRANCHISE", "franchise"),
                "year": cell(raw, "YEAR", "year"),
                "edition": str(edition_raw).strip() if edition_raw is not None and str(edition_raw).strip() else None,
                "format": str(format_raw).strip() if format_raw is not None and str(format_raw).strip() else None,
                "autographs": autographs_list,
                "notes": str(notes_raw).strip() if notes_raw is not None and str(notes_raw).strip() else None,
            }
        )
    return {
        "ok": True,
        "counts": counts,
        "rows": preview_rows,
        "total": len(preview_rows),
    }


def commit_import(db: Session, user_id: int, module: str, rows: list[dict]) -> dict:
    from app.leaf_ownership import UNSET, normalize_module, upsert
    from app.media_collections import ensure_module_physical_collection

    mod = normalize_module(module)
    if not mod:
        raise ValueError("Invalid module")
    added = 0
    updated = 0
    for row in rows:
        if not isinstance(row, dict):
            continue
        if str(row.get("action") or "").casefold() == "skip":
            continue
        folder = str(row.get("folder_path") or "").strip()
        if not folder:
            continue
        before = str(row.get("action") or "").casefold()
        try:
            upsert(
                db,
                user_id=user_id,
                module=mod,
                folder_path=folder,
                leaf_id=row.get("leaf_id"),
                owned=bool(row.get("owned", True)),
                signed=bool(row.get("signed", False)),
                edition=row.get("edition") if row.get("edition") is not None else UNSET,
                format=row.get("format") if row.get("format") is not None else UNSET,
                autographs=row.get("autographs") if row.get("autographs") is not None else UNSET,
                notes=row.get("notes") if row.get("notes") is not None else UNSET,
            )
        except ValueError:
            continue
        if before == "update":
            updated += 1
        else:
            added += 1
    ensure_module_physical_collection(db, user_id, mod)
    return {"ok": True, "added": added, "updated": updated, "total": added + updated}
