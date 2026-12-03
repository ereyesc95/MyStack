import asyncio
from pathlib import Path
import io
import re

import httpx
from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import crud
from app.config import settings
from app.database import get_db
from app.deps import get_current_user, get_nsfw_unlocked, get_optional_user, require_admin
from app.profiles import is_admin_role
from app.models import (
    Artist,
    ArtistParticipation,
    Band,
    EntityLink,
    EntityRelated,
    Playlist,
    User,
)
from app.music_dashboard import (
    artists_by_genre,
    build_dashboard,
    get_user_playlist_detail,
    list_album_cards,
    list_artist_cards,
    list_user_playlists,
    playlist_tracks,
)
from app.music_filters import filter_options, search_roster_artists, search_roster_bands
from app.services.musicbrainz import (
    lookup_artist,
    lookup_artist_form,
    search_artists,
)
from app.schemas import BandListOut, BandOut, PlaylistOut, ReleaseListOut, TrackOut

router = APIRouter(prefix="/api/music", tags=["music"])
_artist_import_tasks: dict[str, asyncio.Task] = {}
_MUSICBRAINZ_ARTIST_ID_RE = re.compile(
    r"\b[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-5][0-9a-fA-F]{3}-"
    r"[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}\b"
)


class ImportBandBody(BaseModel):
    mbid: str = ""
    name: str = ""
    import_id: str = ""
    write_user_guide: bool = False
    unregistered: bool = False
    update_existing: bool = False


class RefreshMetadataBody(BaseModel):
    include_bio: bool = False


class RefreshReleaseMetadataBody(BaseModel):
    include_wikipedia: bool = True


class FileTagValues(BaseModel):
    title: str | None = None
    artist: str | None = None
    album: str | None = None
    albumartist: str | None = None
    date: str | None = None
    tracknumber: str | None = None
    discnumber: str | None = None
    genre: str | None = None


class WriteFileTagsTrackIn(BaseModel):
    play_path: str
    selected: bool = True
    include_lyrics: bool = False
    tags: FileTagValues
    writers: str | None = None


class EditionCoverIn(BaseModel):
    edition_id: str
    cover_path: str | None = None


class WriteFileTagsBody(BaseModel):
    dry_run: bool = True
    include_cover: bool = False
    cover_path: str | None = None
    edition_covers: list[EditionCoverIn] | None = None
    tracks: list[WriteFileTagsTrackIn] | None = None


class PickCoverForFileTagsBody(BaseModel):
    edition_id: str | None = None


class AddPlaylistTrackBody(BaseModel):
    title: str
    artist: str
    release: str = ""
    path: str
    allow_duplicate: bool = False
    allow_wrapped_fill: bool = False
    # Module bucket for `{year} Wrapped` playlists (music/series/movies/books/games).
    module: str | None = None


class CreatePlaylistBody(BaseModel):
    name: str
    description: str | None = None


class FindInDiskBody(BaseModel):
    entry_id: int


class LinkPlaylistEntryBody(BaseModel):
    entry_id: int
    path: str


class QuizScoreBody(BaseModel):
    quiz_type: str
    score: int
    total: int
    time_ms: int = 0


class PatchBioBody(BaseModel):
    bio: str


class PatchReleaseBody(BaseModel):
    description: str | None = None
    producer: str | None = None
    label: str | None = None
    subgenres: list[str] | None = None


class PatchMediaItemBody(BaseModel):
    description: str | None = None
    director: str | None = None
    author: str | None = None
    publisher: str | None = None
    genres: list[str] | None = None
    content_category: str | None = None
    country_iso: str | None = None
    languages: list[str] | None = None


class PatchBandAboutBody(BaseModel):
    bio: str | None = None
    aliases: str | None = None
    origin_city: str | None = None
    country_id: int | None = None
    activity_start: str | None = None
    activity_end: str | None = None


class PatchArtistBody(BaseModel):
    name: str | None = None
    stage_name: str | None = None
    aliases: str | None = None
    birth_date: str | None = None
    birth_place: str | None = None
    birth_country_id: int | None = None
    death_date: str | None = None
    mbid: str | None = None
    # Member modal Links: wikipedia / musicbrainz / wikidata (empty clears)
    urls: dict[str, str] | None = None


class PatchParticipationBody(BaseModel):
    start: str | None = None
    end: str | None = None
    roles_text: str | None = None
    is_official: bool | None = None
    is_founding: bool | None = None
    is_former: bool | None = None
    is_touring: bool | None = None


class LinkBody(BaseModel):
    category: str
    label: str
    url: str
    logo_key: str | None = None


class PatchLinkBody(BaseModel):
    category: str | None = None
    label: str | None = None
    url: str | None = None
    logo_key: str | None = None
    clear_logo_upload: bool = False


class CreateParticipationBody(BaseModel):
    artist_id: int | None = None
    name: str | None = None
    mbid: str | None = None
    start: str | None = None
    end: str | None = None
    roles_text: str | None = None
    is_official: bool = True
    is_founding: bool = False
    is_former: bool = False
    is_touring: bool = False


class AddSimilarBody(BaseModel):
    name: str
    mbid: str | None = None


@router.get("/dashboard")
def music_dashboard(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    try:
        return build_dashboard(db, user.usr_id)
    except Exception:
        return {
            "top_tracks": [],
            "top_artists": [],
            "top_releases": [],
            "top_genres": [],
            "top_countries": [],
        }


@router.get("/dash-preview")
def music_dash_preview(
    kind: str = Query(...),
    path: str | None = Query(None),
    artist_id: int | None = Query(None),
    release_id: str | None = Query(None),
    folder_path: str | None = Query(None),
    genre_id: int | None = Query(None),
    country_id: int | None = Query(None),
    country_name: str | None = Query(None),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Lightweight hover-preview candidate (no play stats). Cached server-side briefly."""
    from app.music_dash_preview import resolve_music_dash_preview

    kind_n = (kind or "").strip().casefold()
    if kind_n not in {"track", "artist", "release", "genre", "country"}:
        raise HTTPException(400, "Invalid kind")
    result = resolve_music_dash_preview(
        db,
        kind=kind_n,  # type: ignore[arg-type]
        path=path,
        artist_id=artist_id,
        release_id=release_id,
        folder_path=folder_path,
        genre_id=genre_id,
        country_id=country_id,
        country_name=country_name,
    )
    if not result:
        return {"media_kind": None, "media_url": None}
    return result


@router.get("/listening/streaks")
def music_listening_streaks(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    from app.listening import build_streaks

    return build_streaks(db, user.usr_id)


@router.get("/listening/wrapped")
def music_listening_wrapped(
    year: int | None = Query(None, ge=1970, le=2100),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    from app.listening import build_wrapped

    return build_wrapped(db, user.usr_id, year=year)


@router.get("/filters/options")
def music_filter_options(
    db: Session = Depends(get_db),
    nsfw_unlocked: bool = Depends(get_nsfw_unlocked),
):
    from app.adult_content import filter_subgenre_groups
    from app.seed_music import ensure_music_lookup_data

    ensure_music_lookup_data(db)
    opts = filter_options(db)
    opts["subgenre_groups"] = filter_subgenre_groups(
        opts.get("subgenre_groups") or [], nsfw_unlocked=nsfw_unlocked
    )
    if "all_subgenre_groups" in opts:
        opts["all_subgenre_groups"] = filter_subgenre_groups(
            opts.get("all_subgenre_groups") or [], nsfw_unlocked=nsfw_unlocked
        )
    return opts


@router.get("/filters/roster-artists")
def music_roster_artists(
    db: Session = Depends(get_db),
    q: str = Query("", min_length=1),
    limit: int = Query(25, ge=1, le=50),
):
    return {"items": search_roster_artists(db, q, limit=limit)}


@router.get("/filters/roster-bands")
def music_roster_bands(
    db: Session = Depends(get_db),
    q: str = Query("", min_length=1),
    limit: int = Query(25, ge=1, le=50),
):
    return {"items": search_roster_bands(db, q, limit=limit)}


@router.get("/artist-cards")
def artist_cards(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
    search: str = "",
    letter: str = "",
    filter_mode: str = Query("name"),
    member_count: int | None = None,
    member: str = "",
    member_artist_id: int | None = None,
    continent_id: int | None = None,
    country_id: int | None = None,
    start_decade: int | None = None,
    end_decade: int | None = None,
    subgenre_id: int | None = None,
    gender: str = "",
    label: str = "",
    producer: str = "",
    orientation: str = Query(
        "landscape", pattern="^(landscape|portrait|banner|icons|round)$"
    ),
    page: int = Query(1, ge=1),
    page_size: int = Query(48, ge=1, le=200),
):
    items, total = list_artist_cards(
        db,
        user_id=user.usr_id,
        search=search,
        letter=letter,
        orientation=orientation,
        page=page,
        page_size=page_size,
        filter_mode=filter_mode,
        member_count=member_count,
        member=member,
        member_artist_id=member_artist_id,
        continent_id=continent_id,
        country_id=country_id,
        start_decade=start_decade,
        end_decade=end_decade,
        subgenre_id=subgenre_id,
        gender=gender,
        label=label,
        producer=producer,
    )
    return {"items": items, "total": total, "page": page, "page_size": page_size}


@router.get("/album-cards")
def album_cards(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
    search: str = "",
    letter: str = "",
    filter_mode: str = Query("name"),
    artist_id: int | None = None,
    continent_id: int | None = None,
    country_id: int | None = None,
    start_decade: int | None = None,
    subgenre_id: int | None = None,
    label: str = "",
    producer: str = "",
    category: str = "",
    exclude_category: str = "",
    layout: str = Query("cover", pattern="^(cover|banner)$"),
    orientation: str | None = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(48, ge=1, le=200),
):
    # Accept orientation as an alias for layout (catalog toggles may send either).
    card_layout = layout
    if orientation in ("cover", "banner"):
        card_layout = orientation
    items, total, letters, categories = list_album_cards(
        db,
        user_id=user.usr_id,
        search=search,
        letter=letter,
        filter_mode=filter_mode,
        artist_id=artist_id,
        continent_id=continent_id,
        country_id=country_id,
        start_decade=start_decade,
        subgenre_id=subgenre_id,
        label=label,
        producer=producer,
        category=category,
        exclude_category=exclude_category,
        layout=card_layout,
        page=page,
        page_size=page_size,
    )
    return {
        "items": items,
        "total": total,
        "page": page,
        "page_size": page_size,
        "letters": letters,
        "categories": categories,
    }


@router.get("/musicbrainz/search")
async def mb_search(q: str = Query(..., min_length=1)):
    value = q.strip()
    id_match = _MUSICBRAINZ_ARTIST_ID_RE.search(value)
    if id_match:
        try:
            item = await lookup_artist(id_match.group(0))
        except httpx.HTTPStatusError as exc:
            if exc.response.status_code == 404:
                return {"items": []}
            raise
        return {"items": [item] if item.get("mbid") else []}
    # Member / support-personnel picker shows top 3
    return {"items": await search_artists(value, limit=3)}


@router.get("/musicbrainz/artist/{mbid}")
async def mb_artist_detail(mbid: str):
    """MusicBrainz artist fields for member / support-personnel form autofill."""
    id_match = _MUSICBRAINZ_ARTIST_ID_RE.search((mbid or "").strip())
    if not id_match:
        raise HTTPException(400, "Invalid MusicBrainz artist id")
    try:
        return await lookup_artist_form(id_match.group(0))
    except httpx.HTTPStatusError as exc:
        if exc.response.status_code == 404:
            raise HTTPException(404, "Artist not found on MusicBrainz") from exc
        raise


@router.get("/bands/import-estimate/{mbid}")
async def estimate_band_import(
    mbid: str,
    update_existing: bool = Query(False),
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from app.artist_import import estimate_import

    try:
        return await estimate_import(
            db, mbid.strip(), update_existing=update_existing
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    except Exception as exc:
        raise HTTPException(502, f"MusicBrainz estimate error: {exc}") from exc


@router.post("/bands/import")
async def import_band_from_mb(
    body: ImportBandBody,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from app.artist_import import import_artist, import_unregistered_artist

    mbid = (body.mbid or "").strip()
    name = (body.name or "").strip()
    import_id = (body.import_id or "").strip()
    task = asyncio.current_task()
    if import_id and task:
        _artist_import_tasks[import_id] = task
    try:
        if body.unregistered or (name and not mbid):
            return import_unregistered_artist(
                db,
                name,
                write_user_guide=body.write_user_guide,
            )
        if not mbid:
            raise HTTPException(400, "mbid required")
        return await import_artist(
            db,
            mbid,
            write_user_guide=body.write_user_guide,
            update_existing=body.update_existing,
        )
    except asyncio.CancelledError as exc:
        db.rollback()
        raise HTTPException(409, "Artist creation cancelled") from exc
    except HTTPException:
        raise
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    except Exception as exc:
        raise HTTPException(502, f"Artist import error: {exc}") from exc
    finally:
        if import_id and _artist_import_tasks.get(import_id) is task:
            _artist_import_tasks.pop(import_id, None)


@router.post("/bands/import/{import_id}/cancel")
async def cancel_band_import(
    import_id: str,
    _admin: User = Depends(require_admin),
):
    task = _artist_import_tasks.get(import_id.strip())
    if not task or task.done():
        return {"cancelled": False}
    task.cancel()
    return {"cancelled": True}


@router.get("/bands", response_model=BandListOut)
def list_bands(
    db: Session = Depends(get_db),
    search: str = "",
    page: int = Query(1, ge=1),
    page_size: int = Query(48, ge=1, le=200),
):
    items, total = crud.list_bands(db, search=search, page=page, page_size=page_size)
    return BandListOut(items=items, total=total, page=page, page_size=page_size)


@router.get("/bands/{band_id}", response_model=BandOut)
def get_band(band_id: int, db: Session = Depends(get_db)):
    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    return crud.band_to_out(row)


@router.get("/bands/{band_id}/media/gallery")
def band_gallery_index(
    band_id: int,
    db: Session = Depends(get_db),
    nsfw_unlocked: bool = Depends(get_nsfw_unlocked),
):
    from app.gallery import build_gallery_index

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    root = Path(settings.media_root) if settings.media_root else None
    if not root or not root.is_dir():
        return {
            "photos": [],
            "branding": [],
            "logos": [],
            "icons": [],
            "has_exclusive_gallery": False,
        }
    payload = build_gallery_index(
        row.bnd_name,
        root,
        include_exclusive=nsfw_unlocked,
        db=db,
        band=row,
    )
    if nsfw_unlocked:
        from app.exclusive_links import merge_exclusive_links_into_gallery

        merge_exclusive_links_into_gallery(
            payload,
            db,
            media_type="music",
            entity_name=row.bnd_name,
            entity_id=str(band_id),
        )
    return payload


class AddExternalReleaseBody(BaseModel):
    """UI Audio category key (e.g. compilations) — destination for new .lnk files."""

    category: str


@router.post("/bands/{band_id}/media/audio/add-external")
async def band_add_external_release(
    band_id: int,
    body: AddExternalReleaseBody,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    """Admin: pick external Music release folder(s) → .lnk under this artist's category."""
    import asyncio

    from app.artist_external_release import link_external_releases_to_artist
    from app.band_library import AUDIO_CATEGORIES
    from app.folder_picker import pick_folders
    from app.media_index import refresh_audio_index_cache

    row = crud.get_band(db, band_id)
    if not row:
        return {"created": 0, "skipped": 0, "cancelled": True}
    category = (body.category or "").strip()
    if category not in AUDIO_CATEGORIES:
        return {"created": 0, "skipped": 0, "cancelled": True}

    root = settings.media_root
    if not root:
        return {"created": 0, "skipped": 0, "cancelled": True}
    media_root = Path(root).resolve()
    music_root = media_root / "Music"
    initial = str(music_root) if music_root.is_dir() else str(media_root)

    loop = asyncio.get_running_loop()
    try:
        selected = await loop.run_in_executor(
            None,
            lambda: pick_folders(
                title="Choose external Music release folder(s)",
                initial_dir=initial,
                allow_multiple=True,
            ),
        )
    except Exception:
        return {"created": 0, "skipped": 0, "cancelled": True}

    if not selected:
        return {"created": 0, "skipped": 0, "cancelled": True}

    result = link_external_releases_to_artist(
        host_artist_name=row.bnd_name or "",
        category_key=category,
        selected_folders=[Path(p) for p in selected],
        media_root=media_root,
    )
    if result.get("created"):
        try:
            refresh_audio_index_cache(db, band_id)
        except Exception:
            pass
    return {**result, "cancelled": False}


@router.get("/bands/{band_id}/media/audio")
def band_audio_index(
    band_id: int,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    force: bool = Query(False),
):
    from app.database import SessionLocal
    from app.media_index import get_audio_index, refresh_audio_index_cache

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    data = get_audio_index(db, row, force=force)
    if data.get("stale"):

        def _refresh() -> None:
            bg = SessionLocal()
            try:
                refresh_audio_index_cache(bg, band_id)
            finally:
                bg.close()

        background_tasks.add_task(_refresh)
    from app.release_banner_photos import enrich_items_with_banners

    enrich_items_with_banners(db, band_id, data.get("releases") or [])
    return data


@router.get("/bands/{band_id}/releases/{release_id}/overview")
async def release_overview(
    band_id: int,
    release_id: str,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    orientation: str = Query("landscape"),
    neighbor_band_id: int | None = Query(None),
):
    from app.release_overview import build_release_overview
    from app.release_metadata_refresh import refresh_release_metadata

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    from app.gallery import normalize_card_orientation

    card_orientation = normalize_card_orientation(orientation)
    context_band_id = neighbor_band_id if neighbor_band_id and neighbor_band_id != band_id else None
    data = build_release_overview(
        db,
        band_id,
        release_id,
        card_orientation=card_orientation,
        neighbor_band_id=context_band_id,
    )
    if not data:
        raise HTTPException(404, "Release not found")
    if data.get("needs_metadata_fetch"):

        async def _lazy_refresh() -> None:
            from app.database import SessionLocal

            bg = SessionLocal()
            try:
                await refresh_release_metadata(
                    bg, band_id, release_id, include_wikipedia=True
                )
            finally:
                bg.close()

        background_tasks.add_task(_lazy_refresh)
    return data


@router.get("/bands/{band_id}/releases/{release_id}/tracklist")
def release_tracklist(
    band_id: int,
    release_id: str,
    db: Session = Depends(get_db),
):
    from app.release_tracklist import build_release_tracklist

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    data = build_release_tracklist(db, band_id, release_id)
    if not data:
        raise HTTPException(404, "Tracklist not found")
    return data


class BonusLinkCreateBody(BaseModel):
    # add-bonus: this release is the host; other_* is the bonus source.
    # attach-to-release: this release is the bonus source; other_* is the host.
    direction: str
    other_release_id: str
    other_band_id: int | None = None


@router.get("/bands/{band_id}/releases/{release_id}/bonus-candidates")
def release_bonus_candidates(
    band_id: int,
    release_id: str,
    direction: str = Query(..., description="add-bonus | attach-to-release"),
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from app.release_bonus import BonusLinkError, candidates_payload

    try:
        return candidates_payload(db, band_id, release_id, direction)
    except BonusLinkError as exc:
        raise HTTPException(exc.status, exc.detail) from exc


@router.get("/bands/{band_id}/releases/{release_id}/bonus-links")
def release_bonus_links(
    band_id: int,
    release_id: str,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from app.release_bonus import BonusLinkError, links_payload

    try:
        return links_payload(db, band_id, release_id)
    except BonusLinkError as exc:
        raise HTTPException(exc.status, exc.detail) from exc


@router.post("/bands/{band_id}/releases/{release_id}/bonus-links")
def create_release_bonus_link(
    band_id: int,
    release_id: str,
    body: BonusLinkCreateBody,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from app.release_bonus import BonusLinkError, create_link, link_to_dict

    try:
        row, created = create_link(
            db,
            band_id=band_id,
            release_id=release_id,
            direction=body.direction,
            other_band_id=body.other_band_id,
            other_release_id=body.other_release_id,
        )
    except BonusLinkError as exc:
        raise HTTPException(exc.status, exc.detail) from exc
    return {"created": created, "link": link_to_dict(db, row)}


@router.delete("/bands/{band_id}/releases/{release_id}/bonus-links/{link_id}")
def delete_release_bonus_link(
    band_id: int,
    release_id: str,
    link_id: int,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from app.release_bonus import BonusLinkError, delete_link

    try:
        delete_link(db, band_id=band_id, release_id=release_id, link_id=link_id)
    except BonusLinkError as exc:
        raise HTTPException(exc.status, exc.detail) from exc
    return {"deleted": True}


@router.get("/bands/{band_id}/releases/{release_id}/gallery")
def release_gallery(
    band_id: int,
    release_id: str,
    db: Session = Depends(get_db),
):
    from app.release_gallery import build_release_gallery

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    data = build_release_gallery(db, band_id, release_id)
    if not data:
        raise HTTPException(404, "Gallery not found")
    return data


@router.get("/bands/{band_id}/releases/search")
def release_search(
    band_id: int,
    q: str = Query(..., min_length=2),
    db: Session = Depends(get_db),
):
    from app.release_search import search_artist_media

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    data = search_artist_media(db, band_id, q)
    if data is None:
        raise HTTPException(404, "Artist not found")
    return data


@router.get("/bands/{band_id}/releases/{release_id}/tracks/versions")
def release_track_versions(
    band_id: int,
    release_id: str,
    title: str = Query(..., min_length=1),
    play_path: str = Query(..., min_length=1),
    db: Session = Depends(get_db),
):
    from app.release_track_extras import find_track_versions

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    versions = find_track_versions(
        db,
        band_id,
        title=title,
        play_path=play_path,
        release_id=release_id,
    )
    return {"title": title, "versions": versions}


@router.get("/bands/{band_id}/releases/{release_id}/tracks/source-art")
def release_track_source_art(
    band_id: int,
    release_id: str,
    play_path: str = Query(..., min_length=1),
    db: Session = Depends(get_db),
):
    from app.config import settings
    from app.release_overview import resolve_release_content
    from app.release_playback_art import (
        artwork_gallery_for_play_path,
        playback_art_for_play_path,
        visualizer_extras_for_play_path,
    )
    from app.release_photocards import photocards_for_play_path

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    resolved = resolve_release_content(db, band_id, release_id)
    if not resolved:
        raise HTTPException(404, "Release not found")
    band_row, card, media_root, content = resolved
    if not settings.media_root:
        raise HTTPException(404, "Media root not configured")
    from app.release_playback_art import PlaybackArtContext
    from app.various_artists_hub import is_various_artists_release
    from app.media_index import parse_bracket_tags, entry_display_name

    ctx = PlaybackArtContext(
        release_content=content,
        release_title=card.get("title"),
        band_name=band_row.bnd_name,
    )
    folder_name = entry_display_name(content)
    _, folder_tags = parse_bracket_tags(folder_name)
    is_va = is_various_artists_release(
        band_id,
        source_artist_name=card.get("source_artist_name"),
        folder_source_artist=folder_tags.get("source_artist"),
    )
    playback = playback_art_for_play_path(media_root, play_path, ctx=ctx)
    if not playback:
        raise HTTPException(404, "Track not found")
    extras = visualizer_extras_for_play_path(
        media_root,
        play_path,
        ctx=ctx,
        is_various_artists=is_va,
        release_date_iso=card.get("date_iso"),
        release_title=card.get("title"),
        playback=playback,
    )
    # Keep playback logo_url as the release/album logo. Mirror era branding onto
    # playback artist_* fields so the overlay still has them if `visualizer` is
    # ignored by an older client cache.
    if extras.get("era_icon_url"):
        playback["artist_icon_url"] = extras["era_icon_url"]
    if extras.get("era_logo_url"):
        playback["artist_logo_url"] = extras["era_logo_url"]
    if extras.get("subject_artist"):
        playback["artist_name"] = extras["subject_artist"]
    return {
        "play_path": play_path,
        "playback": playback,
        "artwork": artwork_gallery_for_play_path(media_root, play_path, ctx=ctx),
        "photocards": photocards_for_play_path(
            media_root, play_path, ctx=ctx, is_various_artists=is_va
        ),
        "visualizer": extras,
    }


@router.post("/bands/{band_id}/releases/{release_id}/refresh-metadata")
async def release_refresh_metadata(
    band_id: int,
    release_id: str,
    body: RefreshReleaseMetadataBody,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from app.release_metadata_refresh import refresh_release_metadata

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    try:
        return await refresh_release_metadata(
            db,
            band_id,
            release_id,
            include_wikipedia=body.include_wikipedia,
        )
    except Exception as exc:  # noqa: BLE001
        # Never leak a bare 500 — the UI would show "Application not running".
        db.rollback()
        return {
            "ok": False,
            "error": f"Metadata refresh failed: {str(exc) or exc.__class__.__name__}",
        }


@router.post("/bands/{band_id}/releases/{release_id}/write-file-tags")
def release_write_file_tags(
    band_id: int,
    release_id: str,
    body: WriteFileTagsBody,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from app.release_tag_sync import sync_release_file_tags

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    result = sync_release_file_tags(
        db,
        band_id,
        release_id,
        dry_run=body.dry_run,
        include_cover=body.include_cover,
        cover_path=body.cover_path,
        edition_covers=(
            [e.model_dump() for e in body.edition_covers]
            if body.edition_covers
            else None
        ),
        tracks_input=(
            [t.model_dump() for t in body.tracks] if body.tracks else None
        ),
    )
    if not result.get("ok"):
        raise HTTPException(404, result.get("error") or "Release not found")
    return result


@router.post("/bands/{band_id}/releases/{release_id}/write-file-tags/pick-cover")
def release_pick_cover_for_file_tags(
    band_id: int,
    release_id: str,
    body: PickCoverForFileTagsBody | None = None,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from app.release_tag_sync import pick_release_cover_file

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    edition_id = body.edition_id if body else None
    result = pick_release_cover_file(
        db, band_id, release_id, edition_id=edition_id
    )
    if not result.get("ok"):
        raise HTTPException(404, result.get("error") or "Release not found")
    return result


@router.get("/bands/{band_id}/releases/{release_id}/write-file-tags/cover-preview")
def release_cover_preview_for_file_tags(
    band_id: int,
    release_id: str,
    token: str,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from fastapi.responses import FileResponse

    from app.release_tag_sync import cover_preview_file, _mime_for_image

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    try:
        path = cover_preview_file(token)
    except FileNotFoundError:
        raise HTTPException(404, "Cover image not found")
    except ValueError as exc:
        raise HTTPException(400, str(exc))
    return FileResponse(path, media_type=_mime_for_image(path))


@router.patch("/bands/{band_id}/releases/{release_id}/overview")
def patch_release_overview(
    band_id: int,
    release_id: str,
    body: PatchReleaseBody,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from app.release_admin import patch_release_overview

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    data = patch_release_overview(
        db,
        band_id,
        release_id,
        description=body.description,
        producer=body.producer,
        label=body.label,
        subgenres=body.subgenres,
    )
    if not data:
        raise HTTPException(404, "Release not found")
    from app.band_overview_cache import invalidate_overview_cache

    invalidate_overview_cache(band_id)
    return data


@router.post("/bands/{band_id}/releases/{release_id}/staff")
def add_release_staff(
    band_id: int,
    release_id: str,
    body: dict,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from app.release_admin import add_release_staff_member

    name = (body.get("name") or "").strip()
    if not name:
        raise HTTPException(400, "name required")
    member = add_release_staff_member(
        db,
        band_id,
        release_id,
        name=name,
        photo_url=body.get("photo_url"),
        roles=body.get("roles"),
    )
    if not member:
        raise HTTPException(404, "Release not found")
    return member


@router.patch("/bands/{band_id}/releases/{release_id}/staff/{member_id}")
def patch_release_staff(
    band_id: int,
    release_id: str,
    member_id: str,
    body: dict,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from app.release_admin import patch_release_staff_member

    member = patch_release_staff_member(
        db,
        band_id,
        release_id,
        member_id,
        name=body.get("name"),
        photo_url=body.get("photo_url"),
        roles=body.get("roles"),
    )
    if not member:
        raise HTTPException(404, "Staff member not found")
    return member


@router.delete("/bands/{band_id}/releases/{release_id}/staff/{member_id}")
def delete_release_staff(
    band_id: int,
    release_id: str,
    member_id: str,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from app.release_admin import remove_release_staff_member

    if not remove_release_staff_member(db, band_id, release_id, member_id):
        raise HTTPException(404, "Staff member not found")
    return {"ok": True}


@router.post("/bands/{band_id}/releases/{release_id}/lyrics/fetch")
async def release_fetch_lyrics(
    band_id: int,
    release_id: str,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
    force: bool = Query(False),
):
    from app.release_lyrics_fetch import fetch_release_lyrics

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    try:
        return await fetch_release_lyrics(db, band_id, release_id, force=force)
    except Exception as exc:
        return {
            "ok": False,
            "error": f"Lyrics fetch failed: {exc}",
            "fetched": 0,
            "skipped": 0,
            "failed": 0,
            "not_found": 0,
            "items": [],
        }


@router.post("/bands/{band_id}/releases/{release_id}/youtube/fetch")
async def release_fetch_youtube(
    band_id: int,
    release_id: str,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
    singles_only: bool = Query(False),
):
    from app.release_youtube_fetch import fetch_release_youtube_candidates

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    return await fetch_release_youtube_candidates(
        db,
        band_id,
        release_id,
        singles_only=singles_only,
    )


@router.get("/bands/{band_id}/releases/{release_id}/tracks/credits")
def release_track_credits(
    band_id: int,
    release_id: str,
    title: str = Query(..., min_length=1),
    db: Session = Depends(get_db),
):
    from app.release_track_credits import get_track_credits

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    return get_track_credits(db, band_id, release_id, title=title)


@router.get("/resolve-artist-name")
async def resolve_artist_name(
    name: str = Query(..., min_length=1),
    db: Session = Depends(get_db),
):
    from app.person_lookup import resolve_artist_name_navigation

    return await resolve_artist_name_navigation(db, name)


def _enrich_media_tab_banners(db: Session, band_id: int, data: dict) -> dict:
    from app.release_banner_photos import enrich_items_with_banners

    items: list[dict] = []
    for cat in data.get("categories") or []:
        items.extend(cat.get("items") or [])
    enrich_items_with_banners(db, band_id, items)
    return data


class SubjectMediaLinkBody(BaseModel):
    path: str
    reason: str | None = None
    module: str | None = None


@router.get("/bands/{band_id}/media/related")
def band_media_related(
    band_id: int,
    db: Session = Depends(get_db),
):
    """Cross-module Related media for a Music artist (franchise + subject links)."""
    from app.config import settings
    from app.routers.media import _enrich_buckets
    from app.subject_media import list_links, related_media_for_band, serialize_link

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    root = Path(settings.media_root or "")
    buckets = related_media_for_band(
        db,
        band_id=band_id,
        band_name=row.bnd_name,
        media_root=root if root.is_dir() else None,
    )
    enriched = _enrich_buckets(buckets, media_root=root if root.is_dir() else None)
    links = [serialize_link(r) for r in list_links(db, band_id)]
    return {
        "band_id": band_id,
        "artist": row.bnd_name,
        "movies": enriched.get("movies") or [],
        "series": enriched.get("series") or [],
        "books": enriched.get("books") or [],
        "games": enriched.get("games") or [],
        "music": enriched.get("music") or [],
        "subject_links": links,
        "counts": {
            "movies": len(enriched.get("movies") or []),
            "series": len(enriched.get("series") or []),
            "books": len(enriched.get("books") or []),
            "games": len(enriched.get("games") or []),
        },
    }


@router.post("/bands/{band_id}/media/related/subject")
def band_add_subject_link(
    band_id: int,
    body: SubjectMediaLinkBody,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    from app.band_overview_cache import invalidate_overview_cache
    from app.subject_media import add_link, serialize_link

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    try:
        link = add_link(
            db,
            band_id=band_id,
            folder_path=body.path,
            reason=body.reason,
            module=body.module,
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    invalidate_overview_cache(band_id)
    return {"ok": True, "link": serialize_link(link)}


@router.delete("/bands/{band_id}/media/related/subject/{link_id}")
def band_remove_subject_link(
    band_id: int,
    link_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    from app.band_overview_cache import invalidate_overview_cache
    from app.subject_media import remove_link

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    if not remove_link(db, band_id=band_id, link_id=link_id):
        raise HTTPException(404, "Link not found")
    invalidate_overview_cache(band_id)
    return {"ok": True}


@router.get("/bands/{band_id}/media/video")
def band_video_index(
    band_id: int,
    db: Session = Depends(get_db),
    force: bool = Query(False),
):
    from app.media_tabs_index import get_media_tab_index

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    data = get_media_tab_index(db, band_id, kind="video", force=force)
    if not data:
        raise HTTPException(404, "Video not found")
    return _enrich_media_tab_banners(db, band_id, data)


@router.get("/bands/{band_id}/media/library")
def band_library_index(
    band_id: int,
    db: Session = Depends(get_db),
    force: bool = Query(False),
):
    from app.media_tabs_index import get_media_tab_index

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    data = get_media_tab_index(db, band_id, kind="library", force=force)
    if not data:
        raise HTTPException(404, "Library not found")
    return _enrich_media_tab_banners(db, band_id, data)


@router.get("/bands/{band_id}/media/tours")
def band_tours_index(
    band_id: int,
    db: Session = Depends(get_db),
    sync: bool = Query(True),
):
    from app.tours_index import list_tour_cards

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    tours = list_tour_cards(db, row, sync=sync)
    return {"tours": tours, "band_id": band_id}


@router.get("/events")
def music_events(
    db: Session = Depends(get_db),
    act: str = Query("all", pattern="^(all|main|openers)$"),
    artist: str | None = Query(None),
    origin: str | None = Query(None),
    country: str | None = Query(None),
    venue: str | None = Query(None),
    genre: str | None = Query(None),
    year: int | None = Query(None),
    decade: int | None = Query(None),
    promoter: str | None = Query(None),
    ticketer: str | None = Query(None),
    refresh: bool = Query(False),
):
    """Global EVENTS tab — attended shows across all artists."""
    from app.events_index import list_event_cards

    return list_event_cards(
        db,
        act=act,
        artist=artist,
        origin=origin,
        country=country,
        venue=venue,
        genre=genre,
        year=year,
        decade=decade,
        promoter=promoter,
        ticketer=ticketer,
        refresh=refresh,
    )


@router.post("/bands/{band_id}/media/tours/sync")
def band_tours_sync(
    band_id: int,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from app.tours_index import sync_band_tours

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    return sync_band_tours(db, row)


@router.get("/bands/{band_id}/media/tours/{tour_key}")
def band_tour_detail(
    band_id: int,
    tour_key: str,
    db: Session = Depends(get_db),
    sync: bool = Query(False),
):
    from app.tours_index import get_tour_detail

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    data = get_tour_detail(db, row, tour_key, sync=sync)
    if not data:
        raise HTTPException(404, "Tour not found")
    return data


@router.get("/bands/{band_id}/media/tours/{tour_key}/shows/{show_key}")
def band_tour_show_detail(
    band_id: int,
    tour_key: str,
    show_key: str,
    db: Session = Depends(get_db),
    sync: bool = Query(False),
):
    from app.tours_index import get_show_detail

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    data = get_show_detail(db, row, tour_key, show_key, sync=sync)
    if not data:
        raise HTTPException(404, "Show not found")
    return data


@router.post("/bands/{band_id}/media/tours/{tour_key}/shows/{show_key}/sync")
def band_tour_show_sync(
    band_id: int,
    tour_key: str,
    show_key: str,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from app.tours_index import sync_show_folder

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    return sync_show_folder(db, row, tour_key, show_key)


@router.post("/bands/{band_id}/media/tours/{tour_key}/shows/{show_key}/sync-artists")
def band_tour_show_sync_artists(
    band_id: int,
    tour_key: str,
    show_key: str,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from app.tours_index import sync_show_artists

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    return sync_show_artists(db, row, tour_key, show_key)


@router.get("/bands/{band_id}/media/tours/{tour_key}/shows/{show_key}/setlist")
def band_tour_show_setlist(
    band_id: int,
    tour_key: str,
    show_key: str,
    db: Session = Depends(get_db),
    force: bool = Query(False),
):
    from app.tour_setlists import fetch_and_store_show_setlist
    from app.tours_index import get_tour_detail
    from app.models import TourShow

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    tour = get_tour_detail(db, row, tour_key, sync=False)
    if not tour:
        raise HTTPException(404, "Tour not found")
    show_card = next(
        (s for s in tour["shows"] if s["slug"] == show_key or str(s["id"]) == show_key),
        None,
    )
    if not show_card:
        raise HTTPException(404, "Show not found")
    show = db.get(TourShow, show_card["id"])
    if not show:
        raise HTTPException(404, "Show not found")
    api_key = crud.get_setlistfm_key(db) or ""
    return fetch_and_store_show_setlist(db, row, show, api_key=api_key, force=force)


@router.post("/bands/{band_id}/media/tours/{tour_key}/shows/{show_key}/setlist/refresh")
def band_tour_show_setlist_refresh(
    band_id: int,
    tour_key: str,
    show_key: str,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from app.tour_setlists import fetch_and_store_show_setlist
    from app.tours_index import get_tour_detail
    from app.models import TourShow

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    tour = get_tour_detail(db, row, tour_key, sync=False)
    if not tour:
        raise HTTPException(404, "Tour not found")
    show_card = next(
        (s for s in tour["shows"] if s["slug"] == show_key or str(s["id"]) == show_key),
        None,
    )
    if not show_card:
        raise HTTPException(404, "Show not found")
    show = db.get(TourShow, show_card["id"])
    if not show:
        raise HTTPException(404, "Show not found")
    api_key = crud.get_setlistfm_key(db) or ""
    if not api_key:
        raise HTTPException(404, "Setlist.fm API key not configured")
    return fetch_and_store_show_setlist(db, row, show, api_key=api_key, force=True)


@router.get("/bands/{band_id}/media/series")
def band_series_index(
    band_id: int,
    db: Session = Depends(get_db),
    force: bool = Query(False),
    nsfw_unlocked: bool = Depends(get_nsfw_unlocked),
):
    from app.adult_content import adult_subgenre_names_from_db, filter_adult_cards
    from app.media_tabs_index import get_media_tab_index
    from app.series_catalog_meta import enrich_catalog_metadata
    from app.series_index import build_series_catalog

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    data = get_media_tab_index(db, band_id, kind="series", force=force)
    if not data:
        raise HTTPException(404, "Series not found")
    data = _enrich_media_tab_banners(db, band_id, data)
    if nsfw_unlocked:
        return data

    # Attach leaf genres from Series catalog / images.subseries, then filter.
    catalog = enrich_catalog_metadata(db, build_series_catalog())
    by_path: dict[str, dict] = {}
    by_title: dict[str, dict] = {}
    by_id: dict[str, dict] = {}
    for fr in catalog.get("franchises") or []:
        if not isinstance(fr, dict):
            continue
        for sub in fr.get("subseries") or []:
            if not isinstance(sub, dict):
                continue
            sid = str(sub.get("id") or "").casefold()
            title = str(sub.get("title") or "").casefold()
            path = str(sub.get("folder_path") or "").replace("\\", "/").casefold()
            if sid:
                by_id[sid] = sub
            if title:
                by_title[title] = sub
            if path:
                by_path[path.rstrip("/")] = sub
        # Franchise root as leaf (standalone)
        fname = str(fr.get("name") or fr.get("id") or "").casefold()
        if fname and fr.get("genre_names"):
            by_title.setdefault(fname, fr)
            by_id.setdefault(str(fr.get("id") or "").casefold(), fr)

    extra = adult_subgenre_names_from_db(db)
    categories = []
    for cat in data.get("categories") or []:
        if not isinstance(cat, dict):
            categories.append(cat)
            continue
        items = []
        for it in cat.get("items") or []:
            if not isinstance(it, dict):
                items.append(it)
                continue
            row_it = dict(it)
            path = str(it.get("folder_path") or "").replace("\\", "/").casefold().rstrip("/")
            title = str(it.get("title") or "").casefold()
            hit = by_path.get(path) if path else None
            if hit is None and path:
                # Match Series/{L}/{Franchise}[/sub] trailing segment
                parts = [p for p in path.split("/") if p]
                if len(parts) >= 3:
                    hit = by_id.get(parts[-1].casefold()) or by_title.get(
                        parts[-1].casefold()
                    )
                    if hit is None and len(parts) >= 3:
                        hit = by_id.get(parts[2].casefold()) or by_title.get(
                            parts[2].casefold()
                        )
            if hit is None and title:
                hit = by_title.get(title)
            if hit:
                for key in ("genre_names", "genre_ids", "parent_genre_names"):
                    if hit.get(key) is not None:
                        row_it[key] = hit.get(key)
            items.append(row_it)
        filtered = filter_adult_cards(
            items, nsfw_unlocked=False, extra_adult_subgenres=extra
        )
        if filtered:
            categories.append({**cat, "items": filtered})
    data = {**data, "categories": categories}
    return data


@router.get("/bands/{band_id}/word-cloud")
def band_word_cloud(band_id: int, db: Session = Depends(get_db)):
    from app.artist_word_cloud import build_word_cloud

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    return build_word_cloud(db, row)


@router.post("/bands/{band_id}/word-cloud/prefetch")
async def band_word_cloud_prefetch(
    band_id: int,
    db: Session = Depends(get_db),
    max_tracks: int = Query(24, ge=1, le=60),
):
    from app.artist_word_cloud import build_word_cloud, prefetch_lyrics_for_cloud

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    cached = await prefetch_lyrics_for_cloud(db, row, max_tracks=max_tracks)
    cloud = build_word_cloud(db, row)
    return {"cached_tracks": cached, **cloud}


@router.get("/bands/{band_id}/media/playlists")
def band_playlist_index(
    band_id: int,
    db: Session = Depends(get_db),
    force: bool = Query(False),
    user: User | None = Depends(get_optional_user),
):
    from app.playlist_index import get_playlist_index

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    user_id = user.usr_id if user else 1
    return get_playlist_index(db, row, force=force, user_id=user_id)


@router.get("/bands/{band_id}/media/playlists/setlists/shows")
def band_setlist_shows(
    band_id: int,
    year: str = Query(..., min_length=4, max_length=4),
    force: bool = Query(False),
    db: Session = Depends(get_db),
):
    from app.setlist_playlists import load_shows_for_year

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    api_key = crud.get_setlistfm_key(db)
    if not api_key:
        raise HTTPException(404, "Setlist.fm API key not configured")
    mbid = (row.bnd_code or "").strip()
    if not mbid:
        raise HTTPException(404, "Artist MusicBrainz ID missing")
    shows = load_shows_for_year(row, year, api_key=api_key, force=force)
    return {"year": year, "shows": shows}


@router.get("/bands/{band_id}/media/playlists/setlists/{setlist_id}")
def band_setlist_tracks(
    band_id: int,
    setlist_id: str,
    db: Session = Depends(get_db),
):
    from app.setlist_playlists import build_setlist_tracklist

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    api_key = crud.get_setlistfm_key(db)
    if not api_key:
        raise HTTPException(404, "Setlist.fm API key not configured")
    root = Path(settings.media_root) if settings.media_root else None
    if not root or not root.is_dir():
        raise HTTPException(404, "Media root not found")
    payload = build_setlist_tracklist(db, row, root, setlist_id, api_key=api_key)
    if not payload:
        raise HTTPException(404, "Setlist not found")
    return payload


@router.get("/bands/{band_id}/media/playlists/{slug}")
def band_playlist_detail(
    band_id: int,
    slug: str,
    db: Session = Depends(get_db),
    user: User | None = Depends(get_optional_user),
):
    from app.playlist_index import get_playlist_detail

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    root = Path(settings.media_root) if settings.media_root else None
    if not root or not root.is_dir():
        raise HTTPException(404, "Playlist not found")

    user_id = user.usr_id if user else 1
    detail = get_playlist_detail(db, row, root, slug, user_id=user_id)
    if not detail:
        raise HTTPException(404, "Playlist not found")
    return detail


@router.get("/bands/{band_id}/media/{kind}/{item_id}")
def band_media_item(
    band_id: int,
    kind: str,
    item_id: str,
    db: Session = Depends(get_db),
):
    from app.media_item_overview import build_media_item_overview

    if kind not in ("video", "library"):
        raise HTTPException(404, "Not found")
    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    data = build_media_item_overview(db, band_id, kind, item_id)
    if not data:
        raise HTTPException(404, "Item not found")
    return data


@router.get("/media-genres")
def media_genres_for_kind(
    kind: str = Query(..., pattern="^(video|library)$"),
    db: Session = Depends(get_db),
    nsfw_unlocked: bool = Depends(get_nsfw_unlocked),
):
    from app.adult_content import filter_genre_entries
    from app.media_item_admin import LIBRARY_CONTENT_CATEGORIES, list_genres_for_kind

    out: dict = {
        "kind": kind,
        "genres": filter_genre_entries(
            list_genres_for_kind(db, kind), nsfw_unlocked=nsfw_unlocked
        ),
    }
    if kind == "library":
        out["content_categories"] = list(LIBRARY_CONTENT_CATEGORIES)
    return out


@router.get("/media-publishers")
def media_publishers_for_kind(
    kind: str = Query(..., pattern="^(video|library)$"),
    db: Session = Depends(get_db),
):
    from app.media_item_admin import list_publishers_for_kind

    return {"kind": kind, "publishers": list_publishers_for_kind(db, kind)}


@router.get("/media-directors")
def media_directors_for_kind(
    kind: str = Query(..., pattern="^(video|library)$"),
    db: Session = Depends(get_db),
):
    from app.media_item_admin import list_people_for_kind

    return {"kind": kind, "directors": list_people_for_kind(db, kind, "director")}


@router.get("/media-authors")
def media_authors_for_kind(
    kind: str = Query(..., pattern="^(video|library)$"),
    db: Session = Depends(get_db),
):
    from app.media_item_admin import list_people_for_kind

    return {"kind": kind, "authors": list_people_for_kind(db, kind, "author")}


@router.get("/bands/{band_id}/media/{kind}/{item_id}/gallery")
def band_media_item_gallery(
    band_id: int,
    kind: str,
    item_id: str,
    db: Session = Depends(get_db),
):
    from app.media_item_gallery import build_media_item_gallery

    if kind not in ("video", "library"):
        raise HTTPException(404, "Not found")
    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    data = build_media_item_gallery(db, band_id, kind, item_id)
    if not data:
        raise HTTPException(404, "Gallery not found")
    return data


@router.patch("/bands/{band_id}/media/{kind}/{item_id}")
def patch_band_media_item(
    band_id: int,
    kind: str,
    item_id: str,
    body: PatchMediaItemBody,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from app.media_item_admin import patch_media_item_overview

    if kind not in ("video", "library"):
        raise HTTPException(404, "Not found")
    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    data = patch_media_item_overview(
        db,
        band_id,
        kind,
        item_id,
        description=body.description,
        director=body.director,
        author=body.author,
        publisher=body.publisher,
        genres=body.genres,
        content_category=body.content_category,
        country_iso=body.country_iso,
        languages=body.languages,
    )
    if not data:
        if body.genres is not None:
            raise HTTPException(400, "One or more genres are not in the database")
        raise HTTPException(404, "Item not found")
    return data


@router.get("/bands/{band_id}/quiz/discography")
def quiz_discography(band_id: int, db: Session = Depends(get_db)):
    from app.artist_quiz import build_discography_quiz

    data = build_discography_quiz(db, band_id)
    if not data:
        raise HTTPException(404, "Band not found")
    return data


@router.get("/bands/{band_id}/quiz/availability")
def quiz_mode_availability(band_id: int, db: Session = Depends(get_db)):
    from app.artist_quiz import quiz_availability

    if not crud.get_band(db, band_id):
        raise HTTPException(404, "Band not found")
    return quiz_availability(db, band_id)


@router.get("/bands/{band_id}/quiz/lineup")
def quiz_lineup(band_id: int, db: Session = Depends(get_db)):
    from app.artist_quiz import build_lineup_quiz

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    root = Path(settings.media_root) if settings.media_root else Path()
    data = build_lineup_quiz(db, band_id, root)
    if not data:
        raise HTTPException(404, "Band not found")
    return data


@router.get("/bands/{band_id}/quiz/songs")
def quiz_songs(
    band_id: int,
    rounds: int = 10,
    db: Session = Depends(get_db),
):
    from app.artist_quiz import build_songs_quiz

    data = build_songs_quiz(db, band_id, rounds=max(1, min(rounds, 20)))
    if not data:
        raise HTTPException(404, "Band not found")
    return data


@router.get("/bands/{band_id}/quiz/scores")
def quiz_scores(
    band_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    from app.artist_quiz import load_scores

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    return load_scores(user.usr_id, band_id)


@router.post("/bands/{band_id}/quiz/scores")
def quiz_save_score(
    band_id: int,
    body: QuizScoreBody,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    from app.artist_quiz import save_score

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    return save_score(
        user.usr_id,
        band_id,
        quiz_type=body.quiz_type,
        score=body.score,
        total=body.total,
        time_ms=body.time_ms,
    )


@router.get("/bands/{band_id}/overview")
def band_overview(
    band_id: int,
    orientation: str = Query("landscape"),
    db: Session = Depends(get_db),
    user: User | None = Depends(get_optional_user),
):
    from app.band_overview import get_band_overview
    from app.crud import get_band

    row = get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    admin = is_admin_role(user.usr_role_id) if user else False
    from app.gallery import normalize_card_orientation

    card_orientation = normalize_card_orientation(orientation)
    data = get_band_overview(
        db, band_id, is_admin=admin, card_orientation=card_orientation
    )
    if not data:
        raise HTTPException(404, "Band not found")
    return data


@router.post("/bands/{band_id}/import-lineup")
async def band_import_lineup(
    band_id: int,
    db: Session = Depends(get_db),
):
    """First-visit MusicBrainz lineup import. Skips if already stored in DB."""
    from app.band_lineup_import import import_band_lineup
    from app.band_overview import _is_solo

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    if row.bnd_lineup_imported_at:
        return {
            "ok": True,
            "skipped": True,
            "imported_at": row.bnd_lineup_imported_at,
        }
    if not row.bnd_code:
        return {"ok": False, "error": "No MusicBrainz ID on band"}
    if _is_solo(db, row):
        return {"ok": False, "error": "Solo artist — no band lineup"}
    return await import_band_lineup(db, row, replace_non_manual=True)


@router.get("/artists/{artist_id}")
def get_artist_details(
    artist_id: int,
    band_id: int | None = Query(None),
    db: Session = Depends(get_db),
):
    from app.artist_details import build_artist_details

    root = Path(settings.media_root) if settings.media_root else None
    media_root = root if root and root.is_dir() else None
    data = build_artist_details(
        db, artist_id, media_root=media_root, band_id=band_id
    )
    if not data:
        raise HTTPException(404, "Artist not found")
    return data


@router.post("/artists/{artist_id}/photo")
async def upload_artist_photo(
    artist_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from app.artist_admin import save_artist_photo_file

    artist = db.get(Artist, artist_id)
    if not artist:
        raise HTTPException(404, "Artist not found")
    root = Path(settings.media_root) if settings.media_root else None
    if not root or not root.is_dir():
        raise HTTPException(400, "Media root not configured")
    raw = await file.read()
    if not raw or len(raw) > 5_000_000:
        raise HTTPException(400, "Image must be under 5 MB")
    content_type = (file.content_type or "").lower()
    ext = ".jpg"
    if "png" in content_type:
        ext = ".png"
    elif "webp" in content_type:
        ext = ".webp"
    elif "jpeg" in content_type:
        ext = ".jpeg"
    url = save_artist_photo_file(artist, root, raw, ext)
    artist.art_photo_url = url
    artist.art_photo_source = "local"
    artist.art_photo_manual = 1
    from datetime import datetime, timezone

    artist.art_photo_fetched_at = datetime.now(timezone.utc).isoformat()
    db.commit()
    return {"ok": True, "photo_url": url}


@router.patch("/artists/{artist_id}")
def patch_artist_endpoint(
    artist_id: int,
    body: PatchArtistBody,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from app.artist_admin import patch_artist

    artist = db.get(Artist, artist_id)
    if not artist:
        raise HTTPException(404, "Artist not found")
    patch_artist(
        db,
        artist,
        name=body.name,
        stage_name=body.stage_name,
        aliases=body.aliases,
        birth_date=body.birth_date,
        birth_place=body.birth_place,
        birth_country_id=body.birth_country_id,
        death_date=body.death_date,
        mbid=body.mbid,
        urls=body.urls,
    )
    return {"ok": True}


@router.get("/filters/instruments")
def music_instrument_options(db: Session = Depends(get_db)):
    from app.lineup_instruments import instrument_filter_options

    return {"groups": instrument_filter_options(db)}


@router.post("/bands/{band_id}/participations")
def create_participation_endpoint(
    band_id: int,
    body: CreateParticipationBody,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from app.artist_admin import create_participation

    band = crud.get_band(db, band_id)
    if not band:
        raise HTTPException(404, "Band not found")
    try:
        arp = create_participation(
            db,
            band,
            artist_id=body.artist_id,
            name=body.name,
            mbid=body.mbid,
            start=body.start,
            end=body.end,
            roles_text=body.roles_text,
            is_official=body.is_official,
            is_founding=body.is_founding,
            is_former=body.is_former,
            is_touring=body.is_touring,
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    from app.band_overview_cache import invalidate_overview_cache

    invalidate_overview_cache(band_id)
    return {"ok": True, "participation_id": arp.arp_id, "artist_id": arp.arp_fk_artists}


@router.post("/bands/{band_id}/projects")
def add_band_project_endpoint(
    band_id: int,
    body: dict,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from app.artist_admin import add_project_for_members
    from app.band_overview_cache import invalidate_overview_cache

    band = crud.get_band(db, band_id)
    if not band:
        raise HTTPException(404, "Band not found")
    member_ids = body.get("member_artist_ids") or body.get("artist_ids") or []
    if not isinstance(member_ids, list):
        raise HTTPException(400, "member_artist_ids must be a list")
    try:
        result = add_project_for_members(
            db,
            band,
            member_artist_ids=[int(x) for x in member_ids],
            project_name=(body.get("name") or body.get("project_name") or "").strip(),
            project_mbid=(body.get("mbid") or body.get("project_mbid") or None),
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    invalidate_overview_cache(band_id)
    return result


@router.patch("/bands/{band_id}/participations/{arp_id}")
def patch_participation_endpoint(
    band_id: int,
    arp_id: int,
    body: PatchParticipationBody,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from app.artist_admin import patch_participation

    arp = db.get(ArtistParticipation, arp_id)
    if not arp or arp.arp_fk_bands != band_id:
        raise HTTPException(404, "Participation not found")
    patch_participation(
        db,
        arp,
        start=body.start,
        end=body.end,
        roles_text=body.roles_text,
        is_official=body.is_official,
        is_founding=body.is_founding,
        is_former=body.is_former,
        is_touring=body.is_touring,
    )
    from app.band_overview_cache import invalidate_overview_cache

    invalidate_overview_cache(band_id)
    return {"ok": True}


@router.delete("/bands/{band_id}/participations/{arp_id}")
def delete_participation_endpoint(
    band_id: int,
    arp_id: int,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from app.artist_admin import delete_participation

    arp = db.get(ArtistParticipation, arp_id)
    if not arp or arp.arp_fk_bands != band_id:
        raise HTTPException(404, "Participation not found")
    delete_participation(db, arp)
    from app.band_overview_cache import invalidate_overview_cache

    invalidate_overview_cache(band_id)
    return {"ok": True}


@router.patch("/bands/{band_id}/about")
def patch_band_about_endpoint(
    band_id: int,
    body: PatchBandAboutBody,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from app.artist_admin import patch_band_about

    band = crud.get_band(db, band_id)
    if not band:
        raise HTTPException(404, "Band not found")
    patch_band_about(
        db,
        band,
        bio=body.bio,
        aliases=body.aliases,
        origin_city=body.origin_city,
        country_id=body.country_id,
        activity_start=body.activity_start,
        activity_end=body.activity_end,
    )
    from app.band_overview_cache import invalidate_overview_cache

    invalidate_overview_cache(band_id)
    return {"ok": True}


@router.post("/bands/{band_id}/refresh-lineup")
async def band_refresh_lineup(
    band_id: int,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from app.band_lineup_import import import_band_lineup

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    from app.band_overview_cache import invalidate_overview_cache

    result = await import_band_lineup(db, row, replace_non_manual=True)
    invalidate_overview_cache(band_id)
    return result


@router.get("/filters/link-catalog")
def link_catalog():
    from app.link_catalog import catalog_entries

    return {"items": catalog_entries()}


@router.post("/bands/{band_id}/refresh-links")
async def band_refresh_links(
    band_id: int,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from app.band_overview import _is_solo, _solo_performer
    from app.entity_links import refresh_artist_links_merge, refresh_band_links_merge

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    root = Path(settings.media_root) if settings.media_root else None
    media_root = root if root and root.is_dir() else None
    if _is_solo(db, row):
        perf = _solo_performer(db, row, media_root)
        if not perf:
            return {"ok": False, "error": "Solo performer not found"}
        return await refresh_artist_links_merge(db, perf["id"], None)
    return await refresh_band_links_merge(db, row)


@router.post("/bands/{band_id}/links")
def create_band_link(
    band_id: int,
    body: LinkBody,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from app.entity_links import create_link

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    try:
        link = create_link(
            db,
            band_id=band_id,
            category=body.category,
            label=body.label,
            url=body.url,
            logo_key=body.logo_key,
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    return {"ok": True, "id": link.lnk_id}


@router.patch("/bands/{band_id}/links/{link_id}")
def patch_band_link(
    band_id: int,
    link_id: int,
    body: PatchLinkBody,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from app.entity_links import patch_link

    link = db.get(EntityLink, link_id)
    if not link or link.lnk_fk_bands != band_id or link.lnk_hidden:
        raise HTTPException(404, "Link not found")
    try:
        patch_link(
            db,
            link,
            category=body.category,
            label=body.label,
            url=body.url,
            logo_key=body.logo_key,
            clear_logo_path=body.clear_logo_upload,
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    return {"ok": True}


@router.delete("/bands/{band_id}/links/{link_id}")
def delete_band_link(
    band_id: int,
    link_id: int,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from app.entity_links import hide_link

    link = db.get(EntityLink, link_id)
    if not link or link.lnk_fk_bands != band_id or link.lnk_hidden:
        raise HTTPException(404, "Link not found")
    hide_link(db, link)
    return {"ok": True}


@router.post("/bands/{band_id}/links/{link_id}/logo")
async def upload_band_link_logo(
    band_id: int,
    link_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from app.entity_links import save_link_logo_file

    link = db.get(EntityLink, link_id)
    if not link or link.lnk_fk_bands != band_id or link.lnk_hidden:
        raise HTTPException(404, "Link not found")
    root = Path(settings.media_root) if settings.media_root else None
    if not root or not root.is_dir():
        raise HTTPException(400, "Media root not configured")
    raw = await file.read()
    if not raw or len(raw) > 2_000_000:
        raise HTTPException(400, "Image must be under 2 MB")
    content_type = (file.content_type or "").lower()
    ext = ".png"
    if "svg" in content_type:
        ext = ".svg"
    elif "webp" in content_type:
        ext = ".webp"
    elif "jpeg" in content_type or "jpg" in content_type:
        ext = ".jpg"
    rel = save_link_logo_file(link, root, raw, ext)
    db.commit()
    return {"ok": True, "logo_path": rel}


@router.post("/artists/{artist_id}/links")
def create_artist_link(
    artist_id: int,
    body: LinkBody,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from app.entity_links import create_link

    if not db.get(Artist, artist_id):
        raise HTTPException(404, "Artist not found")
    try:
        link = create_link(
            db,
            artist_id=artist_id,
            category=body.category,
            label=body.label,
            url=body.url,
            logo_key=body.logo_key,
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    return {"ok": True, "id": link.lnk_id}


@router.patch("/artists/{artist_id}/links/{link_id}")
def patch_artist_link(
    artist_id: int,
    link_id: int,
    body: PatchLinkBody,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from app.entity_links import patch_link

    link = db.get(EntityLink, link_id)
    if not link or link.lnk_fk_artists != artist_id or link.lnk_hidden:
        raise HTTPException(404, "Link not found")
    try:
        patch_link(
            db,
            link,
            category=body.category,
            label=body.label,
            url=body.url,
            logo_key=body.logo_key,
            clear_logo_path=body.clear_logo_upload,
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    return {"ok": True}


@router.delete("/artists/{artist_id}/links/{link_id}")
def delete_artist_link(
    artist_id: int,
    link_id: int,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from app.entity_links import hide_link

    link = db.get(EntityLink, link_id)
    if not link or link.lnk_fk_artists != artist_id or link.lnk_hidden:
        raise HTTPException(404, "Link not found")
    hide_link(db, link)
    return {"ok": True}


@router.post("/artists/{artist_id}/links/{link_id}/logo")
async def upload_artist_link_logo(
    artist_id: int,
    link_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from app.entity_links import save_link_logo_file

    link = db.get(EntityLink, link_id)
    if not link or link.lnk_fk_artists != artist_id or link.lnk_hidden:
        raise HTTPException(404, "Link not found")
    root = Path(settings.media_root) if settings.media_root else None
    if not root or not root.is_dir():
        raise HTTPException(400, "Media root not configured")
    raw = await file.read()
    if not raw or len(raw) > 2_000_000:
        raise HTTPException(400, "Image must be under 2 MB")
    content_type = (file.content_type or "").lower()
    ext = ".png"
    if "svg" in content_type:
        ext = ".svg"
    elif "webp" in content_type:
        ext = ".webp"
    elif "jpeg" in content_type or "jpg" in content_type:
        ext = ".jpg"
    rel = save_link_logo_file(link, root, raw, ext)
    db.commit()
    return {"ok": True, "logo_path": rel}


def _solo_artist_for_band(db: Session, band: Band) -> Artist | None:
    from app.band_overview import _is_solo, _solo_performer

    if not _is_solo(db, band):
        return None
    root = Path(settings.media_root) if settings.media_root else None
    media_root = root if root and root.is_dir() else None
    perf = _solo_performer(db, band, media_root)
    if not perf:
        return None
    return db.get(Artist, perf["id"])


@router.post("/bands/{band_id}/resolve-related-photos")
async def band_resolve_related_photos(
    band_id: int,
    db: Session = Depends(get_db),
    user: User | None = Depends(get_optional_user),
):
    from app.entity_related import resolve_related_photos

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    solo = _solo_artist_for_band(db, row)
    return await resolve_related_photos(db, band=row, artist=solo)


@router.post("/bands/{band_id}/resolve-va-contributor-photos")
async def band_resolve_va_contributor_photos(
    band_id: int,
    orientation: str = Query("landscape"),
    db: Session = Depends(get_db),
    user: User | None = Depends(get_optional_user),
):
    from app.band_overview_cache import invalidate_overview_cache
    from app.gallery import normalize_card_orientation
    from app.various_artists_hub import is_various_artists_band, resolve_va_contributor_photos

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    if not is_various_artists_band(band_id):
        raise HTTPException(400, "Not a Various Artists band")
    root = Path(settings.media_root) if settings.media_root else None
    media_root = root if root and root.is_dir() else None
    result = await resolve_va_contributor_photos(
        db,
        row,
        media_root,
        orientation=normalize_card_orientation(orientation),
    )
    invalidate_overview_cache(band_id)
    return result


@router.post("/bands/{band_id}/fetch-related")
async def band_fetch_related(
    band_id: int,
    db: Session = Depends(get_db),
    user: User | None = Depends(get_optional_user),
):
    from app.entity_related import ensure_related_fetched

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    solo = _solo_artist_for_band(db, row)
    return await ensure_related_fetched(db, band=row, artist=solo)


@router.post("/bands/{band_id}/refresh-related-similar")
async def band_refresh_related_similar(
    band_id: int,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from app.band_overview_cache import invalidate_overview_cache
    from app.entity_related import refresh_similar_for_artist, refresh_similar_for_band

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    solo = _solo_artist_for_band(db, row)
    result = (
        await refresh_similar_for_artist(db, solo)
        if solo
        else await refresh_similar_for_band(db, row, first_fetch=False)
    )
    invalidate_overview_cache(band_id)
    return result


@router.post("/bands/{band_id}/refresh-related-participations")
async def band_refresh_related_participations(
    band_id: int,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from app.band_overview_cache import invalidate_overview_cache
    from app.entity_related import (
        refresh_participations_for_artist,
        refresh_participations_for_band,
    )

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    solo = _solo_artist_for_band(db, row)
    result = (
        await refresh_participations_for_artist(db, solo)
        if solo
        else await refresh_participations_for_band(db, row)
    )
    invalidate_overview_cache(band_id)
    return result


@router.post("/bands/{band_id}/related/similar")
async def band_add_similar(
    band_id: int,
    body: AddSimilarBody,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from app.band_overview_cache import invalidate_overview_cache
    from app.entity_related import add_similar_manual

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    solo = _solo_artist_for_band(db, row)
    erl = await add_similar_manual(
        db,
        band_id=None if solo else band_id,
        artist_id=solo.art_id if solo else None,
        name=body.name.strip(),
        mbid=body.mbid,
    )
    invalidate_overview_cache(band_id)
    return {"ok": True, "id": erl.erl_id}


@router.delete("/bands/{band_id}/related/{erl_id}")
def band_delete_related(
    band_id: int,
    erl_id: int,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from app.band_overview_cache import invalidate_overview_cache
    from app.entity_related import hide_related

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    erl = db.get(EntityRelated, erl_id)
    if not erl or erl.erl_hidden:
        raise HTTPException(404, "Related entry not found")
    solo = _solo_artist_for_band(db, row)
    if solo:
        if erl.erl_fk_artists != solo.art_id:
            raise HTTPException(404, "Related entry not found")
    elif erl.erl_fk_bands != band_id:
        raise HTTPException(404, "Related entry not found")
    hide_related(db, erl)
    invalidate_overview_cache(band_id)
    return {"ok": True}


@router.post("/bands/{band_id}/refresh-photos")
async def band_refresh_photos(
    band_id: int,
    force: bool = Query(False),
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from pathlib import Path

    from app.artist_photo import refresh_band_member_photos
    from app.config import settings
    from app.models import ArtistParticipation

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    root = Path(settings.media_root) if settings.media_root else None
    media_root = root if root and root.is_dir() else None
    member_ids = {
        arp.arp_fk_artists
        for arp in db.scalars(
            select(ArtistParticipation).where(
                ArtistParticipation.arp_fk_bands == band_id
            )
        ).all()
        if arp.arp_fk_artists
    }
    resolved = await refresh_band_member_photos(
        db, member_ids, media_root=media_root, force=force
    )
    return {"ok": True, "resolved": resolved}


@router.post("/bands/{band_id}/refresh-metadata")
async def band_refresh_metadata(
    band_id: int,
    body: RefreshMetadataBody,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from app.band_refresh import refresh_band_metadata

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    return await refresh_band_metadata(db, row, include_bio=body.include_bio)


@router.post("/bands/{band_id}/rescan-library")
def band_rescan_library(
    band_id: int,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from app.band_refresh import rescan_band_library

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    return rescan_band_library(db, row)


@router.post("/bands/{band_id}/update-folders")
async def band_update_folders_from_mb(
    band_id: int,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    """Admin: create missing release folders from MusicBrainz (additive)."""
    from app.artist_import import import_artist

    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    mbid = (row.bnd_code or "").strip()
    if not mbid or mbid.startswith("local-"):
        raise HTTPException(
            400,
            "This artist has no MusicBrainz ID — register or import from MusicBrainz first",
        )
    try:
        return await import_artist(
            db,
            mbid,
            write_user_guide=False,
            update_existing=True,
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    except Exception as exc:
        raise HTTPException(502, f"MusicBrainz update error: {exc}") from exc


@router.delete("/bands/{band_id}")
def band_delete(
    band_id: int,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from app.band_delete import delete_band_without_folder

    from sqlalchemy.exc import OperationalError

    root = Path(settings.media_root) if settings.media_root else None
    try:
        delete_band_without_folder(db, band_id, root)
    except LookupError as exc:
        raise HTTPException(404, str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    except OperationalError as exc:
        raise HTTPException(
            503, "Database is busy. Please try removing the artist again."
        ) from exc
    return {"ok": True, "id": band_id}


@router.patch("/bands/{band_id}/bio")
def band_patch_bio(
    band_id: int,
    body: PatchBioBody,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    row = crud.get_band(db, band_id)
    if not row:
        raise HTTPException(404, "Band not found")
    row.bnd_fk_images = body.bio.strip()
    row.bnd_bio_manual = 1
    row.bnd_bio_source = "manual"
    db.commit()
    return {"ok": True}


@router.get("/bands/{band_id}/releases", response_model=ReleaseListOut)
def band_releases(band_id: int, db: Session = Depends(get_db)):
    if not crud.get_band(db, band_id):
        raise HTTPException(404, "Band not found")
    items = crud.list_releases_for_band(db, band_id)
    return ReleaseListOut(items=items, total=len(items))


@router.get("/bands/{band_id}/tracks", response_model=list[TrackOut])
def band_tracks(
    band_id: int,
    limit: int = Query(100, ge=1, le=500),
    db: Session = Depends(get_db),
):
    if not crud.get_band(db, band_id):
        raise HTTPException(404, "Band not found")
    return crud.list_tracks_for_band(db, band_id, limit=limit)


@router.get("/genres/{genre_name}/artists")
def genre_artists(genre_name: str, db: Session = Depends(get_db)):
    return {"items": artists_by_genre(db, genre_name)}


@router.get("/countries/{country_name}/artists")
def country_artists(country_name: str, db: Session = Depends(get_db)):
    from sqlalchemy import select

    from app.models import Band, Country

    rows = db.scalars(select(Band).order_by(Band.bnd_name)).all()
    from app.gallery import resolve_artist_card
    from app.music_dashboard import _parse_country_id

    items = []
    for b in rows:
        cid = _parse_country_id(b.bnd_fk_countries)
        if not cid:
            continue
        row = db.get(Country, cid)
        cname = row.cou_name if row else None
        if cname and cname.lower() == country_name.lower():
            card = resolve_artist_card(b.bnd_name, orientation="landscape")
            items.append(
                {
                    "id": b.bnd_id,
                    "name": b.bnd_name,
                    "photo_url": card.photo_url,
                    "logo_url": card.logo_url,
                    "icon_url": card.icon_url,
                    "era_year": card.era_year,
                    "show_name_on_hover": card.show_name_on_hover,
                }
            )
    return {"items": items}


@router.get("/playlists/library", response_model=list[PlaylistOut])
def playlists(
    playlist_type: int = Query(201),
    db: Session = Depends(get_db),
):
    return crud.list_playlists(db, playlist_type=playlist_type)


@router.get("/playlists")
def user_playlists(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    return {
        "items": list_user_playlists(
            db,
            user_id=user.usr_id,
            is_admin=is_admin_role(user.usr_role_id),
        )
    }


@router.post("/playlists")
async def create_playlist(
    name: str = Form(...),
    description: str = Form(""),
    cover: UploadFile | None = File(None),
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    from app.user_playlist import create_user_playlist, save_playlist_cover_file

    result = create_user_playlist(
        db,
        name=name,
        description=description or None,
        source="local",
    )
    if not result.get("ok"):
        raise HTTPException(400, result.get("error") or "Failed")

    playlist_id = int(result["id"])
    if cover and cover.filename:
        raw = await cover.read()
        if raw and len(raw) <= 5_000_000:
            content_type = (cover.content_type or "").lower()
            ext = ".jpg"
            if "png" in content_type:
                ext = ".png"
            elif "webp" in content_type:
                ext = ".webp"
            url = save_playlist_cover_file(playlist_id, raw, ext)
            playlist = db.get(Playlist, playlist_id)
            if playlist:
                playlist.pla_cover_path = url
                db.commit()
                result["cover_url"] = url
    return result


@router.get("/playlists/subgenres")
def playlist_subgenres(
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    from app.playlist_snapshot import list_subgenre_names

    return {"items": list_subgenre_names(db)}


@router.post("/playlists/import-csv")
async def import_playlist_csv(
    file: UploadFile = File(...),
    name: str = Form(""),
    description: str = Form(""),
    cover: UploadFile | None = File(None),
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    from app.playlist_snapshot import (
        import_snapshot_tracks,
        parse_exportify_csv,
        playlist_name_from_filename,
    )
    from app.user_playlist import create_user_playlist, save_playlist_cover_file

    if not settings.media_root:
        raise HTTPException(400, "Media root not configured")
    media_root = Path(settings.media_root)
    if not media_root.is_dir():
        raise HTTPException(400, "Media root not configured")

    raw = await file.read()
    if not raw:
        raise HTTPException(400, "CSV file is empty")
    if len(raw) > 20_000_000:
        raise HTTPException(400, "CSV file is too large")

    tracks = parse_exportify_csv(raw)
    if not tracks:
        raise HTTPException(400, "No tracks found in CSV")

    playlist_name = name.strip() or playlist_name_from_filename(file.filename or "playlist.csv")
    created = create_user_playlist(
        db,
        name=playlist_name,
        description=description or None,
        source="file",
        kind="snapshot",
    )
    if not created.get("ok"):
        raise HTTPException(400, created.get("error") or "Failed to create playlist")

    playlist_id = int(created["id"])
    if cover and cover.filename:
        cover_raw = await cover.read()
        if cover_raw and len(cover_raw) <= 5_000_000:
            content_type = (cover.content_type or "").lower()
            ext = ".jpg"
            if "png" in content_type:
                ext = ".png"
            elif "webp" in content_type:
                ext = ".webp"
            url = save_playlist_cover_file(playlist_id, cover_raw, ext)
            playlist = db.get(Playlist, playlist_id)
            if playlist:
                playlist.pla_cover_path = url
                db.commit()
                created["cover_url"] = url

    stats = import_snapshot_tracks(
        db, media_root, playlist_id=playlist_id, tracks=tracks
    )
    if not stats.get("ok"):
        raise HTTPException(400, stats.get("error") or "Import failed")
    return {
        "ok": True,
        "playlist_id": playlist_id,
        "name": created.get("name"),
        "cover_url": created.get("cover_url"),
        **stats,
    }


@router.post("/playlists/{playlist_id}/reimport-csv")
async def reimport_playlist_csv(
    playlist_id: int,
    file: UploadFile = File(...),
    mode: str = Form("append"),
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    """Reimport Exportify CSV into an existing CSV snapshot playlist.

    Filename stem must match the playlist name or the playlist is left unchanged.
    mode=overwrite replaces all tracks; mode=append adds only new songs.
    """
    from app.playlist_snapshot import parse_exportify_csv, reimport_snapshot_csv
    from app.user_playlist import _is_editable_user_playlist

    if not settings.media_root:
        raise HTTPException(400, "Media root not configured")
    media_root = Path(settings.media_root)
    if not media_root.is_dir():
        raise HTTPException(400, "Media root not configured")

    playlist = db.get(Playlist, playlist_id)
    if not playlist or playlist.pla_type != 200:
        raise HTTPException(404, "Playlist not found")
    if not _is_editable_user_playlist(playlist):
        raise HTTPException(400, "This playlist cannot be reimported")

    raw = await file.read()
    if not raw:
        raise HTTPException(400, "CSV file is empty")
    if len(raw) > 20_000_000:
        raise HTTPException(400, "CSV file is too large")

    tracks = parse_exportify_csv(raw)
    if not tracks:
        raise HTTPException(400, "No tracks found in CSV")

    result = reimport_snapshot_csv(
        db,
        media_root,
        playlist_id=playlist_id,
        tracks=tracks,
        csv_filename=file.filename or "playlist.csv",
        mode=mode,
    )
    if not result.get("ok"):
        status = 400
        raise HTTPException(status, result.get("error") or "Reimport failed")
    return result


@router.get("/playlists/search-tracks")
def search_tracks_for_playlist(
    q: str = Query(..., min_length=1),
    limit: int = Query(25, ge=1, le=50),
    _user: User = Depends(get_current_user),
):
    if not settings.media_root:
        raise HTTPException(400, "Media root not configured")
    media_root = Path(settings.media_root)
    if not media_root.is_dir():
        raise HTTPException(400, "Media root not configured")
    from app.user_playlist import search_library_tracks

    return {"items": search_library_tracks(media_root, q, limit=limit)}


@router.get("/playlists/{playlist_id}/cover")
def playlist_cover(playlist_id: int):
    from app.user_playlist import cover_file_for_playlist
    from fastapi.responses import FileResponse

    path = cover_file_for_playlist(playlist_id)
    if not path:
        raise HTTPException(404, "Cover not found")
    return FileResponse(path)


@router.post("/playlists/{playlist_id}/cover")
async def upload_playlist_cover(
    playlist_id: int,
    cover: UploadFile = File(...),
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    from app.user_playlist import save_playlist_cover_file

    playlist = db.get(Playlist, playlist_id)
    if not playlist or playlist.pla_type != 200:
        raise HTTPException(404, "Playlist not found")
    raw = await cover.read()
    if not raw or len(raw) > 5_000_000:
        raise HTTPException(400, "Image must be under 5 MB")
    content_type = (cover.content_type or "").lower()
    ext = ".jpg"
    if "png" in content_type:
        ext = ".png"
    elif "webp" in content_type:
        ext = ".webp"
    elif "jpeg" in content_type:
        ext = ".jpeg"
    url = save_playlist_cover_file(playlist_id, raw, ext)
    playlist.pla_cover_path = url
    db.commit()
    return {"ok": True, "cover_url": url}


@router.post("/playlists/{playlist_id}/tracks")
def add_playlist_track(
    playlist_id: int,
    body: AddPlaylistTrackBody,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    from app.user_playlist import add_track_to_playlist

    result = add_track_to_playlist(
        db,
        playlist_id,
        title=body.title,
        artist=body.artist,
        release=body.release,
        path=body.path,
        allow_duplicate=body.allow_duplicate,
        allow_wrapped_fill=body.allow_wrapped_fill,
        module=body.module,
    )
    if not result.get("ok"):
        raise HTTPException(404, result.get("error") or "Failed")
    return result


@router.get("/playlists/global/live-shows")
def global_live_shows_playlist(
    db: Session = Depends(get_db),
    user: User | None = Depends(get_optional_user),
):
    del user
    from app.global_live_shows_playlists import build_global_live_shows_detail

    root = Path(settings.media_root) if settings.media_root else None
    detail = build_global_live_shows_detail(db, root)
    if not detail:
        raise HTTPException(404, "Playlist not found")
    return detail


@router.get("/playlists/global/live-shows/card")
def global_live_shows_playlist_card(
    db: Session = Depends(get_db),
    user: User | None = Depends(get_optional_user),
):
    del user
    from app.global_live_shows_playlists import build_global_live_shows_card

    card = build_global_live_shows_card(db)
    if not card:
        raise HTTPException(404, "Playlist not found")
    return card


@router.get("/playlists/{playlist_id}")
def user_playlist_detail(
    playlist_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    media_root = Path(settings.media_root)
    detail = get_user_playlist_detail(
        db,
        media_root,
        playlist_id,
        user_id=user.usr_id,
        is_admin=is_admin_role(user.usr_role_id),
    )
    if not detail:
        raise HTTPException(404, "Playlist not found")
    return detail


@router.post("/playlists/{playlist_id}/tracks/find-in-disk")
def find_playlist_track_in_disk(
    playlist_id: int,
    body: FindInDiskBody,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    from app.user_playlist import find_track_in_disk

    if not settings.media_root:
        raise HTTPException(400, "Media root not configured")
    result = find_track_in_disk(
        db,
        Path(settings.media_root),
        playlist_id=playlist_id,
        entry_id=body.entry_id,
    )
    if not result.get("ok"):
        raise HTTPException(404, result.get("error") or "Failed")
    return result


@router.post("/playlists/{playlist_id}/tracks/link")
def link_playlist_track(
    playlist_id: int,
    body: LinkPlaylistEntryBody,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    from app.user_playlist import link_entry_to_path

    if not settings.media_root:
        raise HTTPException(400, "Media root not configured")
    result = link_entry_to_path(
        db,
        playlist_id=playlist_id,
        entry_id=body.entry_id,
        path=body.path,
        media_root=Path(settings.media_root),
    )
    if not result.get("ok"):
        raise HTTPException(400, result.get("error") or "Failed")
    return result


@router.get("/playlists/{playlist_id}/tracks")
def get_playlist_tracks(
    playlist_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    items = playlist_tracks(db, playlist_id, user_id=user.usr_id)
    if not items:
        from app.models import Playlist

        if not db.get(Playlist, playlist_id):
            raise HTTPException(404, "Playlist not found")
    return {"items": items}


class PlaylistUpdateBody(BaseModel):
    name: str | None = None
    description: str | None = None


class PlaylistReorderBody(BaseModel):
    entry_ids: list[int]


class SnapshotMetadataBody(BaseModel):
    genres: str | None = None
    record_label: str | None = None


@router.patch("/playlists/{playlist_id}/tracks/{entry_id}/snapshot")
def patch_snapshot_metadata(
    playlist_id: int,
    entry_id: int,
    body: SnapshotMetadataBody,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    from app.playlist_snapshot import update_snapshot_metadata

    result = update_snapshot_metadata(
        db,
        playlist_id=playlist_id,
        entry_id=entry_id,
        genres=body.genres,
        record_label=body.record_label,
    )
    if not result.get("ok"):
        raise HTTPException(400, result.get("error") or "Update failed")
    return result


@router.patch("/playlists/{playlist_id}")
def patch_user_playlist(
    playlist_id: int,
    body: PlaylistUpdateBody,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    from app.user_playlist import update_user_playlist

    result = update_user_playlist(
        db,
        playlist_id,
        name=body.name,
        description=body.description,
    )
    if not result.get("ok"):
        raise HTTPException(400, result.get("error") or "Update failed")
    return result


@router.delete("/playlists/{playlist_id}")
def delete_user_playlist_route(
    playlist_id: int,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    from app.user_playlist import delete_user_playlist

    result = delete_user_playlist(db, playlist_id)
    if not result.get("ok"):
        raise HTTPException(400, result.get("error") or "Delete failed")
    return result


@router.delete("/playlists/{playlist_id}/tracks/{entry_id}")
def delete_playlist_track(
    playlist_id: int,
    entry_id: int,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    from app.user_playlist import remove_playlist_entry

    result = remove_playlist_entry(db, playlist_id, entry_id)
    if not result.get("ok"):
        raise HTTPException(400, result.get("error") or "Remove failed")
    return result


@router.put("/playlists/{playlist_id}/tracks/order")
def reorder_playlist_tracks_route(
    playlist_id: int,
    body: PlaylistReorderBody,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    from app.user_playlist import reorder_playlist_entries

    result = reorder_playlist_entries(db, playlist_id, body.entry_ids)
    if not result.get("ok"):
        raise HTTPException(400, result.get("error") or "Reorder failed")
    return result


# --- Physical music collection (per profile) ---


class CollectionUpsertBody(BaseModel):
    artist: str
    title: str
    edition: str | None = "Standard Edition"
    release_type: str | None = None
    original_date: str | None = None
    edition_date: str | None = None
    media_type: str | None = None
    version: str | None = None
    genres: list[str] | None = None
    country: str | None = None
    country_iso: str | None = None
    animation: list[str] | None = None
    canvas: list[str] | None = None
    autographs: list[str] | None = None
    pending_extra: list[str] | None = None
    pending_cleared: list[str] | None = None
    folder_path: str | None = None
    release_folder_path: str | None = None
    band_id: int | None = None
    release_id: str | None = None
    notes: str | None = None
    match_key: str | None = None


class CollectionImportCommitBody(BaseModel):
    rows: list[dict]


@router.get("/collection")
def collection_list(
    q: str | None = None,
    subfilter: str | None = None,
    media: str | None = None,
    animation: str | None = None,
    canvas: str | None = None,
    genre: str | None = None,
    country: str | None = None,
    continent: str | None = None,
    letter: str | None = None,
    sort: str = "artist",
    order: str = "asc",
    view: str = "table",
    page: int = Query(1, ge=1),
    page_size: int = Query(30, ge=1, le=10000),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    from app.music_collection import group_for_cards, group_for_table, list_items

    items = list_items(
        db,
        user.usr_id,
        q=q,
        subfilter=subfilter,
        media=media,
        animation=animation,
        canvas=canvas,
        genre=genre,
        country=country,
        continent=continent,
        letter=letter,
        sort=sort,
        order=order,
    )
    if view == "cards":
        grouped = group_for_cards(items)
    else:
        grouped = group_for_table(items)

    # Count owned edition leaves (never group-header chrome).
    total = len(items)
    if page_size >= 10000:
        page_items = grouped
        page = 1
    else:
        start = (page - 1) * page_size
        page_items = grouped[start : start + page_size]
    # Guard: if a legacy build still emits group headers, don't count them.
    if any(r.get("row_kind") == "group" for r in page_items):
        total = sum(1 for r in grouped if r.get("row_kind") != "group")
        page_items = [r for r in page_items if r.get("row_kind") != "group"]
    return {
        "items": page_items,
        "total": total,
        "page": page,
        "page_size": page_size,
        "view": view,
    }


@router.get("/collection/facets")
def collection_facets_endpoint(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    from app.music_collection import collection_facets

    return collection_facets(db, user.usr_id)


@router.post("/collection/pick-folder")
async def collection_pick_folder(
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    """Native folder picker + validate as a collection-linkable leaf."""
    import asyncio

    from app.folder_picker import pick_folder
    from app.music_collection import (
        build_preview_from_folder,
        validate_collection_source_folder,
        _find_band_by_name,
    )

    loop = asyncio.get_running_loop()
    try:
        path = await loop.run_in_executor(
            None,
            lambda: pick_folder(title="Choose release / edition / version folder"),
        )
    except Exception as exc:
        raise HTTPException(500, f"Could not open folder picker: {exc}") from exc
    if not path:
        return {"ok": False, "cancelled": True}
    result = validate_collection_source_folder(path)
    if not result.get("ok"):
        return result
    band = _find_band_by_name(db, result.get("artist_name") or "")
    band_id = band.bnd_id if band else None
    preview = None
    if band_id:
        try:
            preview = build_preview_from_folder(
                db, band_id=band_id, folder_path=result["folder_path"]
            )
        except ValueError:
            preview = None
    return {
        **result,
        "band_id": band_id,
        "preview": preview,
    }


@router.get("/collection/preview/from-folder")
def collection_preview_folder(
    band_id: int = Query(...),
    folder_path: str = Query(...),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    from app.music_collection import build_preview_from_folder, lookup_status

    try:
        data = build_preview_from_folder(db, band_id=band_id, folder_path=folder_path)
    except ValueError as exc:
        raise HTTPException(404, str(exc)) from exc
    status = lookup_status(
        db,
        user.usr_id,
        folder_path=data.get("folder_path"),
        match={
            "artist": data.get("artist"),
            "title": data.get("title"),
            "edition": data.get("edition"),
            "media_type": data.get("media_type"),
            "original_date": data.get("original_release_date"),
            "release_type": data.get("release_type"),
        },
    )
    data.update(status)
    return data


@router.get("/collection/status")
def collection_status(
    folder_path: str | None = None,
    artist: str | None = None,
    title: str | None = None,
    edition: str | None = None,
    media_type: str | None = None,
    original_date: str | None = None,
    release_type: str | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    from app.music_collection import lookup_status

    return lookup_status(
        db,
        user.usr_id,
        folder_path=folder_path,
        match={
            "artist": artist,
            "title": title,
            "edition": edition,
            "media_type": media_type,
            "original_date": original_date,
            "release_type": release_type,
        },
    )


@router.get("/collection/matches")
def collection_matches(
    artist: str = Query(...),
    title: str = Query(""),
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    from app.music_collection import fuzzy_matches

    return {"items": fuzzy_matches(db, artist=artist, title=title)}


@router.get("/collection/export.xlsx")
def collection_export(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    from app.collection_excel import export_collection_xlsx

    data = export_collection_xlsx(db, user.usr_id)
    return Response(
        content=data,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": 'attachment; filename="Collection.xlsx"'},
    )


@router.post("/collection/import/preview")
async def collection_import_preview(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    from app.collection_excel import preview_import

    raw = await file.read()
    result = preview_import(db, user.usr_id, io.BytesIO(raw))
    if not result.get("ok"):
        raise HTTPException(400, result.get("error") or "Import failed")
    return result


@router.post("/collection/import/commit")
def collection_import_commit(
    body: CollectionImportCommitBody,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    from app.collection_excel import commit_import

    return commit_import(db, user.usr_id, body.rows)


@router.post("/collection")
def collection_create(
    body: CollectionUpsertBody,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    from app.music_collection import serialize_item, upsert_item

    row = upsert_item(db, user.usr_id, body.model_dump())
    return {"ok": True, "item": serialize_item(db, row)}


@router.get("/collection/{item_id}")
def collection_get(
    item_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    from app.music_collection import get_item, serialize_item

    row = get_item(db, user.usr_id, item_id)
    if not row:
        raise HTTPException(404, "Collection item not found")
    return serialize_item(db, row)


@router.put("/collection/{item_id}")
def collection_update(
    item_id: int,
    body: CollectionUpsertBody,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    from app.music_collection import get_item, serialize_item, upsert_item

    existing = get_item(db, user.usr_id, item_id)
    if not existing:
        raise HTTPException(404, "Collection item not found")
    row = upsert_item(db, user.usr_id, body.model_dump())
    return {"ok": True, "item": serialize_item(db, row)}


@router.delete("/collection/{item_id}")
def collection_delete(
    item_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    from app.music_collection import delete_item

    if not delete_item(db, user.usr_id, item_id):
        raise HTTPException(404, "Collection item not found")
    return {"ok": True}


class CollectionDeleteBatchBody(BaseModel):
    ids: list[int]


@router.post("/collection/delete-batch")
def collection_delete_batch(
    body: CollectionDeleteBatchBody,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    from app.music_collection import delete_items

    ids = [i for i in (body.ids or []) if isinstance(i, int) and i > 0]
    if not ids:
        raise HTTPException(400, "No items selected")
    removed = delete_items(db, user.usr_id, ids)
    return {"ok": True, "removed": removed}


# --- MERCH (Souvenirs across all shows; profile-independent) ---


class MerchCategoryBody(BaseModel):
    label: str
    orientation: str = "square"
    sort: int | None = None


class MerchCategoryUpdateBody(BaseModel):
    label: str | None = None
    orientation: str | None = None
    sort: int | None = None


@router.get("/merch")
def merch_list(
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    from app.merch_index import list_merch_items

    return list_merch_items(db)


@router.get("/merch/export.xlsx")
def merch_export(
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    from app.merch_excel import export_merch_xlsx

    data = export_merch_xlsx(db)
    return Response(
        content=data,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": 'attachment; filename="Merch.xlsx"'},
    )


@router.get("/merch/categories")
def merch_categories_list(
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    from app.merch_index import list_merch_categories

    return {"categories": list_merch_categories(db)}


@router.post("/merch/categories")
def merch_categories_create(
    body: MerchCategoryBody,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from app.merch_index import create_merch_category

    try:
        return create_merch_category(
            db,
            label=body.label,
            orientation=body.orientation,
            sort=body.sort,
        )
    except ValueError as e:
        raise HTTPException(400, str(e)) from e


@router.put("/merch/categories/{category_id}")
def merch_categories_update(
    category_id: int,
    body: MerchCategoryUpdateBody,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from app.merch_index import update_merch_category

    try:
        result = update_merch_category(
            db,
            category_id,
            label=body.label,
            orientation=body.orientation,
            sort=body.sort,
        )
    except ValueError as e:
        raise HTTPException(400, str(e)) from e
    if not result:
        raise HTTPException(404, "Category not found")
    return result


@router.delete("/merch/categories/{category_id}")
def merch_categories_delete(
    category_id: int,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from app.merch_index import delete_merch_category

    if not delete_merch_category(db, category_id):
        raise HTTPException(404, "Category not found")
    return {"ok": True}
