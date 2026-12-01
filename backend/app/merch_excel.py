"""Excel export for Music Merch (filesystem Souvenirs inventory).

Import is not supported — merch cards are scanned from tour show Souvenirs
folders on disk; use Manage categories in the Merch UI to rename prefixes.
"""
from __future__ import annotations

import io

from openpyxl import Workbook
from sqlalchemy.orm import Session

HEADERS = (
    "ARTIST",
    "LABEL",
    "CATEGORY",
    "TOUR",
    "SHOW",
    "DATE",
    "VENUE",
    "CITY",
    "PATH ID",
)


def export_merch_xlsx(db: Session) -> bytes:
    from app.merch_index import list_merch_items

    data = list_merch_items(db)
    items = data.get("items") if isinstance(data, dict) else []
    wb = Workbook()
    ws = wb.active
    ws.title = "Merch"
    ws.append(list(HEADERS))
    for it in items or []:
        ws.append(
            [
                it.get("band_name"),
                it.get("label"),
                it.get("category_label"),
                it.get("tour_title"),
                it.get("event_label"),
                it.get("date_iso"),
                it.get("venue"),
                it.get("city"),
                it.get("id"),
            ]
        )
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()
