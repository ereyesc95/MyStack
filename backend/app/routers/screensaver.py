"""Screensaver playlist API."""
from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user, get_nsfw_unlocked
from app.models import User
from app.screensaver import POOL_LIMIT, build_screensaver_playlist

router = APIRouter(prefix="/api/screensaver", tags=["screensaver"])


@router.get("/playlist")
def screensaver_playlist(
    module: str = Query(..., min_length=1),
    scope: str = Query("home"),
    orientation: str = Query("landscape"),
    band_id: int | None = Query(None),
    franchise: str | None = Query(None),
    limit: int = Query(POOL_LIMIT, ge=1, le=24),
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
    nsfw_unlocked: bool = Depends(get_nsfw_unlocked),
):
    portrait = (orientation or "").casefold().startswith("p")
    slides = build_screensaver_playlist(
        db,
        module=module,
        scope=scope,
        portrait=portrait,
        nsfw_unlocked=nsfw_unlocked,
        band_id=band_id,
        franchise=franchise,
        limit=limit,
    )
    return {
        "module": module,
        "scope": scope,
        "orientation": "portrait" if portrait else "landscape",
        "slides": slides,
        "total": len(slides),
    }
