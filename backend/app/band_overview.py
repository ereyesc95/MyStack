"""Build artist overview page payload from DB + local gallery."""
from __future__ import annotations

import re
from datetime import datetime
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.band_library import match_top_tracks
from app.media_index import media_visibility_flags
from app.media_index import VARIOUS_ARTISTS_DEFAULT_ID
from app.config import settings
from app.gallery import (
    EraBrand,
    GalleryPhoto,
    _artist_dir,
    _gallery_subdir,
    _list_era_brands,
    _list_photos,
    _media_url,
)
from app.models import (
    Artist,
    ArtistParticipation,
    ArtistType,
    Band,
    Country,
    Genre,
    Subgenre,
)
from app.music_dashboard import _parse_country_id, _resolve_subgenre_name
from app.label_assets import label_logo_url
from app.music_filters import _parse_ids, is_catalog_label

LINK_CATEGORIES: dict[str, tuple[str, ...]] = {
    "databases": (
        "discogs",
        "wikidata",
        "allmusic",
        "musicbrainz",
        "metal-archives",
        "rateyourmusic",
        "secondhandsongs",
        "other databases",
        "imdb",
        "viaf",
        "worldcat",
        "bbc music",
    ),
    "social": (
        "facebook",
        "twitter",
        "instagram",
        "social network",
        "myspace",
        "youtube",
        "reddit",
        "songkick",
        "bandsintown",
        "soundcloud",
    ),
    "stores": (
        "purchase for download",
        "purchase for mail-order",
        "bandcamp",
        "itunes",
        "apple music",
        "official store",
        "streaming",
        "free streaming",
    ),
    "lyrics": ("lyrics", "genius", "az", "musixmatch", "muzikum"),
    "downloads": ("rutracker", "the pirate bay", "download"),
    "other": (),
}


def _display_name(name: str | None) -> str:
    if not name:
        return "Unknown"
    return name.replace("■", ",").replace("█", "'").strip()


def _normalize_bio(text: str) -> str:
    """Unescape legacy stored escapes (\\", \\n) for display."""
    return text.replace("\\n", "\n").replace('\\"', '"')


def _parse_origin(origin: str | None) -> tuple[str | None, str | None]:
    if not origin:
        return None, None
    city = origin.split("[")[0].strip()
    return city or None, city or None


def _parse_activity_periods(
    starts: str | None, ends: str | None
) -> list[dict[str, str | None]]:
    start_parts = [p.strip() for p in (starts or "").split(";") if p.strip()]
    end_parts = [p.strip() for p in (ends or "").split(";") if p.strip()]
    if not start_parts and not end_parts:
        return []
    periods: list[dict[str, str | None]] = []
    count = max(len(start_parts), len(end_parts), 1)
    for i in range(count):
        s = start_parts[i] if i < len(start_parts) else start_parts[-1] if start_parts else None
        e = end_parts[i] if i < len(end_parts) else None
        if e:
            label_end = e[:4] if len(e) >= 4 else e
        else:
            label_end = "present"
        label_start = (s or "")[:4] if s else "?"
        periods.append(
            {
                "start": s,
                "end": e,
                "label": f"{label_start}–{label_end}" if s else str(label_end),
            }
        )
    return periods


def _parse_websites(raw: str | None) -> list[dict[str, str]]:
    if not raw:
        return []
    out: list[dict[str, str]] = []
    for chunk in raw.split("];"):
        chunk = chunk.strip().strip("]")
        if not chunk.startswith("["):
            continue
        chunk = chunk[1:]
        if "■" not in chunk:
            continue
        typ, url = chunk.split("■", 1)
        out.append({"type": typ.strip(), "url": url.strip()})
    return out


def _categorize_links(links: list[dict[str, str]]) -> dict[str, list[dict[str, str]]]:
    buckets: dict[str, list[dict[str, str]]] = {
        k: [] for k in ("databases", "social", "stores", "lyrics", "downloads", "other")
    }
    for link in links:
        typ = link["type"].lower()
        placed = False
        for cat, keys in LINK_CATEGORIES.items():
            if cat == "other":
                continue
            if any(k in typ for k in keys):
                buckets[cat].append(link)
                placed = True
                break
        if not placed:
            buckets["other"].append(link)
    return {k: v for k, v in buckets.items() if v}


def _photo_for_orientation(photos: list[GalleryPhoto], year: int, want: str) -> GalleryPhoto | None:
    pool = [p for p in photos if p.year == year and p.orientation == want]
    if pool:
        return sorted(pool, key=lambda p: p.path.name.lower())[0]
    return None


def _pick_brand_for_year_deterministic(
    brands: list[EraBrand], year: int, kind: str
) -> EraBrand | None:
    from app.gallery import _brands_of_kind

    matches = [
        b
        for b in _brands_of_kind(brands, kind, collapsed=False)
        if b.start <= year <= b.end
    ]
    if not matches:
        return None
    return sorted(matches, key=lambda b: (-b.end, b.path.name.lower()))[0]


def list_era_slides(artist_name: str | None, media_root: Path) -> list[dict]:
    """About carousel: one slide per release (Standard Photo - *), newest first."""
    artist_dir = _artist_dir(media_root, artist_name)
    if not artist_dir:
        return []
    from app.release_photo_art import list_release_photo_slides

    return list_release_photo_slides(artist_dir, media_root)


def _member_photo_url(artist: Artist, media_root: Path | None) -> str | None:
    from app.artist_photo import member_photo_url

    return member_photo_url(artist, media_root)


def _format_years(start: str | None, end: str | None) -> str | None:
    s = (start or "").strip()
    e = (end or "").strip()
    if not s and not e:
        return None
    sy = s[:4] if len(s) >= 4 else s or "?"
    ey = e[:4] if len(e) >= 4 else ("present" if not e else e)
    return f"{sy}–{ey}"


def _band_breakup_date(band: Band) -> str | None:
    """Final breakup date when the band has ended, else None."""
    periods = _parse_activity_periods(
        band.bnd_starting_dates, band.bnd_ending_dates
    )
    if not periods:
        return None
    last_end = (periods[-1].get("end") or "").strip()
    return last_end or None


def _norm_date_for_match(raw: str | None) -> str:
    s = (raw or "").strip()
    if ";" in s:
        parts = [p.strip() for p in s.split(";") if p.strip()]
        s = parts[-1] if parts else ""
    return s.replace("-", ".").replace("/", ".")


def _end_matches_breakup(member_end: str, band_end: str | None) -> bool:
    """True when member's end date matches the band breakup date (same year or YYYY.MM.DD)."""
    if not member_end or not band_end:
        return False
    m = _norm_date_for_match(member_end)
    b = _norm_date_for_match(band_end)
    if not m or not b:
        return False
    if m == b:
        return True
    return (
        len(m) >= 4
        and len(b) >= 4
        and m[:4].isdigit()
        and b[:4].isdigit()
        and m[:4] == b[:4]
    )


def _participation_flags(
    arp: ArtistParticipation,
    founding_year: int | None,
    band_end: str | None = None,
) -> dict[str, bool]:
    start = (arp.arp_start_dates or "").strip()
    end = (arp.arp_end_dates or "").strip()
    type_ids = _parse_ids(arp.arp_fk_participation_types)
    is_active = not end
    ended_with_band = bool(end) and _end_matches_breakup(end, band_end)
    is_founding = 1 in type_ids
    if not is_founding and founding_year and start[:4].isdigit():
        is_founding = int(start[:4]) <= founding_year + 2
    is_former = bool(end) or 3 in type_ids
    is_touring = 2 in type_ids
    # "Current" / Official = still active official (or unmarked), OR stayed
    # until the band's breakup date (same year or YYYY.MM.DD) — not touring.
    # Type 0 alone must not keep a departed member on the current tab.
    is_official = not is_touring and (
        (is_active and (0 in type_ids or not type_ids))
        or ended_with_band
    )
    return {
        "is_active": is_active,
        "is_founding": is_founding,
        "is_former": is_former,
        "is_touring": is_touring,
        "is_official": is_official,
    }


def _lineup_entry(
    db: Session,
    arp: ArtistParticipation,
    artist: Artist,
    media_root: Path | None,
    artist_dir: Path | None,
    founding_year: int | None,
    band_end: str | None = None,
) -> dict:
    from app.lineup_instruments import instrument_label

    name = _display_name(artist.art_stage_name or artist.art_name)
    start = (arp.arp_start_dates or "").strip() or None
    end = (arp.arp_end_dates or "").strip() or None
    inst_raw = arp.arp_fk_instruments or ""
    inst_ids = _parse_ids(inst_raw)
    roles: list[str] = []
    if inst_ids:
        for iid in inst_ids:
            label = instrument_label(db, iid)
            if label:
                roles.append(label)
    flags = _participation_flags(arp, founding_year, band_end=band_end)
    deceased = bool((artist.art_death_date or "").strip())
    from app.gallery import member_signature_url

    return {
        "id": artist.art_id,
        "participation_id": arp.arp_id,
        "name": name,
        "photo_url": _member_photo_url(artist, media_root),
        "signature_url": member_signature_url(artist_dir, name, media_root),
        "start": start,
        "end": end,
        "years": _format_years(start, end),
        "roles": roles,
        "instrument_ids_raw": inst_raw,
        "is_deceased": deceased,
        **flags,
    }


def _build_lineup(db: Session, band: Band, media_root: Path | None) -> dict:
    from app.lineup_sort import sort_lineup_members

    rows = db.scalars(
        select(ArtistParticipation).where(ArtistParticipation.arp_fk_bands == band.bnd_id)
    ).all()
    band_start = (band.bnd_starting_dates or "").split(";")[0].strip()[:4]
    founding_year = int(band_start) if band_start.isdigit() else None
    band_end = _band_breakup_date(band)
    artist_dir = _artist_dir(media_root, band.bnd_name) if media_root else None

    from app.artist_admin import _is_band_mirror_artist

    all_entries: list[dict] = []
    for arp in rows:
        artist = db.get(Artist, arp.arp_fk_artists) if arp.arp_fk_artists else None
        if not artist:
            continue
        # Related-project band rows must not appear as lineup members.
        if _is_band_mirror_artist(db, artist, band_id=band.bnd_id):
            continue
        all_entries.append(
            _lineup_entry(
                db,
                arp,
                artist,
                media_root,
                artist_dir,
                founding_year,
                band_end=band_end,
            )
        )

    sorted_entries = sort_lineup_members(all_entries)
    official = [e for e in sorted_entries if e.get("is_official")]
    founding = [e for e in sorted_entries if e.get("is_founding")]
    former = [e for e in sorted_entries if e.get("is_former")]
    touring = [e for e in sorted_entries if e.get("is_touring")]

    return {
        "all": sorted_entries,
        "current": official,
        "founding": founding,
        "former": former,
        "touring": touring,
        "lineup_imported_at": band.bnd_lineup_imported_at,
        "importing": False,
    }


def _resolve_country(db: Session, band: Band) -> dict | None:
    cid = _parse_country_id(band.bnd_fk_countries)
    if not cid:
        return None
    row = db.get(Country, cid)
    if not row:
        return None
    return {
        "id": cid,
        "name": row.cou_name,
        "iso": (row.cou_iso or "").lower() or None,
    }


def _resolve_subgenres(db: Session, band: Band) -> list[dict]:
    parent_names = {
        (name or "").strip().casefold()
        for name in db.scalars(select(Genre.gen_name)).all()
        if (name or "").strip()
    }
    rows = {
        (row.sgn_name or "").strip().casefold(): row
        for row in db.scalars(select(Subgenre)).all()
        if (row.sgn_name or "").strip()
    }
    counts: dict[int, int] = {}
    saw_release_genres = False
    root = Path(settings.media_root) if settings.media_root else None
    if root and root.is_dir():
        from app.media_index import scan_audio_releases
        from app.release_admin import load_release_override
        from app.release_overview import _match_db_release

        for card in scan_audio_releases(db, band, root):
            if card.get("navigate_band_id") not in (None, band.bnd_id):
                continue
            release_id = str(card.get("navigate_release_id") or card.get("id") or "")
            override = load_release_override(band.bnd_id, release_id)
            if "subgenres" in override:
                saw_release_genres = True
                for name in override.get("subgenres") or []:
                    row = rows.get(str(name).strip().casefold())
                    if row and row.sgn_id and row.sgn_name:
                        counts[row.sgn_id] = counts.get(row.sgn_id, 0) + 1
                continue
            release = _match_db_release(db, band.bnd_id, str(card.get("title") or ""))
            if not release:
                continue
            ids = _parse_ids(release.rel_fk_subgenres)
            if ids:
                saw_release_genres = True
            for sid in ids:
                row = db.get(Subgenre, sid)
                if row and row.sgn_name:
                    counts[sid] = counts.get(sid, 0) + 1

    if saw_release_genres:
        resolved = [
            {"id": sid, "name": _resolve_subgenre_name(db, sid), "count": count}
            for sid, count in counts.items()
        ]
        return [
            {"id": item["id"], "name": item["name"]}
            for item in sorted(
                (
                    item
                    for item in resolved
                    if item["name"]
                    and str(item["name"]).strip().casefold() not in parent_names
                ),
                key=lambda item: (-int(item["count"]), str(item["name"]).casefold()),
            )
        ]

    out: list[dict] = []
    for sid in _parse_ids(band.bnd_fk_subgenres):
        name = _resolve_subgenre_name(db, sid)
        if name and name.strip().casefold() not in parent_names:
            out.append({"id": sid, "name": name})
    return out


def _resolve_labels(db: Session, band_id: int) -> list[str]:
    from app.models import Release

    labels: set[str] = set()
    needle = str(band_id)
    for rel in db.scalars(select(Release)).all():
        fk = rel.rel_fk_bands or ""
        if fk != needle and needle not in fk.split(";"):
            continue
        lab = (rel.rel_fk_companies or "").strip()
        if lab and is_catalog_label(lab):
            labels.add(lab)
    return sorted(labels, key=str.lower)


def _is_band_entity_artist(db: Session, artist: Artist, *, solo_band_id: int) -> bool:
    """True when the artist row mirrors a band entity (e.g. HIM), not a person."""
    from app.artist_admin import _is_band_mirror_artist

    return _is_band_mirror_artist(db, artist, band_id=solo_band_id)


def _solo_performer(
    db: Session, band: Band, media_root: Path | None
) -> dict | None:
    if not _is_solo(db, band):
        return None
    from app.artist_admin import _artist_looks_like_person

    part_rows = db.scalars(
        select(ArtistParticipation)
        .where(ArtistParticipation.arp_fk_bands == band.bnd_id)
        .order_by(ArtistParticipation.arp_id)
    ).all()
    non_mirror_parts: list[tuple[ArtistParticipation, Artist]] = []
    non_touring_member_ids: set[int] = set()
    for row in part_rows:
        if not row.arp_fk_artists:
            continue
        cand = db.get(Artist, row.arp_fk_artists)
        if not cand or _is_band_entity_artist(
            db, cand, solo_band_id=band.bnd_id
        ):
            continue
        non_mirror_parts.append((row, cand))
        type_ids = _parse_ids(row.arp_fk_participation_types)
        if 2 not in type_ids:
            non_touring_member_ids.add(cand.art_id)

    has_multi_member_history = len(non_touring_member_ids) > 1
    if has_multi_member_history:
        return None

    band_name_cf = _display_name(band.bnd_name).casefold()
    artist: Artist | None = None
    arp: ArtistParticipation | None = None
    band_code = (band.bnd_code or "").strip()

    if band_code:
        candidate = db.scalars(
            select(Artist).where(Artist.art_code == band.bnd_code)
        ).first()
        if candidate and not _is_band_entity_artist(
            db, candidate, solo_band_id=band.bnd_id
        ):
            cand_name_cf = _display_name(
                candidate.art_stage_name or candidate.art_name
            ).casefold()
            is_self_mirror = (
                bool(band_name_cf)
                and cand_name_cf == band_name_cf
                and not _artist_looks_like_person(candidate)
                and len({a.art_id for _r, a in non_mirror_parts}) > 1
            )
            if not is_self_mirror:
                artist = candidate
                arp = db.scalars(
                    select(ArtistParticipation).where(
                        ArtistParticipation.arp_fk_bands == band.bnd_id,
                        ArtistParticipation.arp_fk_artists == artist.art_id,
                    )
                ).first()

    if not artist:
        for row, candidate in non_mirror_parts:
            artist = candidate
            arp = row
            break

    if not artist:
        return None

    if arp:
        start = (arp.arp_start_dates or "").strip() or None
        end = (arp.arp_end_dates or "").strip() or None
    else:
        start = (band.bnd_starting_dates or "").split(";")[0].strip() or None
        end = (band.bnd_ending_dates or "").split(";")[0].strip() or None
    name = _display_name(artist.art_stage_name or artist.art_name)
    deceased = bool((artist.art_death_date or "").strip())
    from app.gallery import member_signature_url

    artist_dir = _artist_dir(media_root, band.bnd_name) if media_root else None
    return {
        "id": artist.art_id,
        "name": name,
        "photo_url": _member_photo_url(artist, media_root),
        "signature_url": member_signature_url(artist_dir, name, media_root),
        "start": start,
        "end": end,
        "years": _format_years(start, end),
        "roles": [],
        "is_deceased": deceased,
    }


def _is_solo(db: Session, band: Band) -> bool:
    if not band.bnd_fk_artisttypes:
        return False
    for tid in _parse_ids(band.bnd_fk_artisttypes):
        t = db.get(ArtistType, tid)
        if t and t.aty_name and t.aty_name.lower() in ("person", "solo"):
            return True
    return False


def build_band_overview(
    db: Session,
    band_id: int,
    *,
    is_admin: bool = False,
    card_orientation: str = "landscape",
) -> dict | None:
    band = db.get(Band, band_id)
    if not band:
        return None

    media_root = Path(settings.media_root) if settings.media_root else None
    root = media_root if media_root and media_root.is_dir() else None

    city, _ = _parse_origin(band.bnd_origin_place)
    country = _resolve_country(db, band)
    bio_raw = band.bnd_fk_images or ""
    bio = (
        _normalize_bio(bio_raw.replace("■", ".").replace("█", "'"))
        if bio_raw
        else None
    )

    top_tracks: list[dict] = []
    media = {
        "has_audio": False,
        "has_video": False,
        "has_series": False,
        "has_library": False,
        "has_tours": False,
        "has_gallery": False,
        "has_playlists": False,
        "audio_categories": [],
    }
    eras: list[dict] = []

    if root:
        eras = list_era_slides(band.bnd_name, root)
        top_tracks = match_top_tracks(
            band.bnd_name,
            root,
            top_paths=band.bnd_top_tracks,
            top_titles=band.bnd_top_100,
            limit=5,
        )
        from app.media_index import release_id_from_path

        for track in top_tracks:
            folder = track.get("album_folder")
            if folder:
                track["navigate_release_id"] = release_id_from_path(folder)
                track["navigate_band_id"] = band.bnd_id
        media = media_visibility_flags(band.bnd_name, root, db=db, band=band)

    lineup = _build_lineup(db, band, root)
    solo_typed = _is_solo(db, band)
    is_various = band_id == VARIOUS_ARTISTS_DEFAULT_ID
    lineup_all = lineup.get("all") or []
    lineup_founding = lineup.get("founding") or []
    lineup_former = lineup.get("former") or []
    lineup_touring = lineup.get("touring") or []
    history_member_ids = {
        e.get("id")
        for e in (*lineup_all, *lineup_founding, *lineup_former)
        if e.get("id") is not None
    }
    has_multi_member_history = (
        len(history_member_ids) > 1
        or len(lineup_all) > 1
        or len(lineup_founding) > 1
        or len(lineup_former) > 1
    )
    # Artist-type "Person/Solo" must not override a real multi-member band
    # (e.g. HIM miscategorized after members all received end dates).
    solo = bool(solo_typed) and not has_multi_member_history
    needs_lineup_import = bool(
        band.bnd_code
        and not band.bnd_code.startswith("local-")
        and not band.bnd_lineup_imported_at
        and not solo
        and not is_various
    )
    show_lineup = (
        not is_various
        and (
            bool(lineup_all)
            or needs_lineup_import
            or has_multi_member_history
            or bool(lineup_touring)
        )
        and (not solo or has_multi_member_history or bool(lineup_touring))
    )
    solo_performer = (
        _solo_performer(db, band, root) if (solo and not show_lineup) else None
    )

    from app.entity_links import links_payload_for_band
    from app.entity_related import related_payload

    solo_artist_id = solo_performer["id"] if solo_performer else None
    links = links_payload_for_band(
        db, band, is_admin=is_admin, solo_artist_id=solo_artist_id
    )
    related = related_payload(
        db,
        band=band,
        solo_artist_id=solo_artist_id,
        orientation=card_orientation,
    )

    related_media_counts: dict[str, int] = {
        "movies": 0,
        "series": 0,
        "books": 0,
        "games": 0,
    }
    try:
        from app.subject_media import related_media_counts as _rm_counts

        related_media_counts = _rm_counts(
            db,
            band_id=band.bnd_id,
            band_name=band.bnd_name,
            media_root=root,
        )
    except Exception:
        pass

    various_artists_hub = None
    if is_various and root:
        from app.various_artists_hub import (
            VARIOUS_ARTISTS_BIO,
            build_various_artists_hub,
        )

        various_artists_hub = build_various_artists_hub(
            db, band, root, orientation=card_orientation
        )
        if not (band.bnd_bio_manual or 0):
            bio = VARIOUS_ARTISTS_BIO

    aliases = [
        a.strip()
        for a in (band.bnd_other_names or "").replace("█", "'").split(";")
        if a.strip()
    ]

    artist_dir = _artist_dir(root, band.bnd_name) if root and band.bnd_name else None
    branding: list[dict] = []
    if artist_dir and root:
        branding = [
            {
                "kind": brand.kind,
                "start": brand.start,
                "end": brand.end,
                "url": _media_url(brand.path, root),
            }
            for brand in _list_era_brands(
                _gallery_subdir(artist_dir, "Branding")
            )
            if not brand.collapsed
        ]

    return {
        "id": band.bnd_id,
        "name": _display_name(band.bnd_name),
        "code": band.bnd_code,
        "bio": bio,
        "bio_manual": bool(band.bnd_bio_manual or 0),
        "bio_source": band.bnd_bio_source,
        "city": city,
        "country": country,
        "aliases": aliases,
        "activity_periods": _parse_activity_periods(
            band.bnd_starting_dates, band.bnd_ending_dates
        ),
        "subgenres": _resolve_subgenres(db, band),
        "labels": (
            label_names := _resolve_labels(db, band.bnd_id)
        ),
        "label_logos": {name: label_logo_url(name) for name in label_names},
        "eras": eras,
        "branding": branding,
        "top_tracks": top_tracks,
        "links": links,
        "lineup": lineup,
        "show_lineup": show_lineup,
        "solo_performer": solo_performer,
        "is_solo": solo,
        "is_various_artists": is_various,
        "various_artists_hub": various_artists_hub,
        "related": related,
        "related_media": related_media_counts,
        "media": media,
        "has_local_folder": bool(artist_dir and artist_dir.is_dir()),
        "metadata_refreshed_at": band.bnd_metadata_refreshed_at,
        "library_scanned_at": band.bnd_library_scanned_at,
        "needs_lineup_import": needs_lineup_import,
    }


def _dir_mtime(path: Path) -> float:
    if not path.is_dir():
        return 0.0
    try:
        return path.stat().st_mtime
    except OSError:
        return 0.0


def _overview_media_mtimes(
    band: Band, root: Path | None
) -> tuple[float, float, float, float]:
    gallery_mtime = 0.0
    audio_mtime = 0.0
    video_mtime = 0.0
    library_mtime = 0.0
    if not root:
        return gallery_mtime, audio_mtime, video_mtime, library_mtime
    artist_dir = _artist_dir(root, band.bnd_name)
    if not artist_dir:
        return gallery_mtime, audio_mtime, video_mtime, library_mtime
    from app.gallery import _resolve_child_dir
    from app.media_index import _audio_mtime

    audio_mtime = _audio_mtime(artist_dir)
    photos = _gallery_subdir(artist_dir, "Gallery")
    branding = _gallery_subdir(artist_dir, "Branding")
    gallery_mtime = max(_dir_mtime(photos), _dir_mtime(branding), audio_mtime)
    video_mtime = _dir_mtime(_resolve_child_dir(artist_dir, "Video"))
    library_mtime = _dir_mtime(_resolve_child_dir(artist_dir, "Library"))
    return gallery_mtime, audio_mtime, video_mtime, library_mtime


def get_band_overview(
    db: Session,
    band_id: int,
    *,
    is_admin: bool = False,
    card_orientation: str = "landscape",
) -> dict | None:
    from app.band_overview_cache import (
        cache_fingerprint,
        load_cached_overview,
        save_cached_overview,
    )

    band = db.get(Band, band_id)
    if not band:
        return None

    media_root = Path(settings.media_root) if settings.media_root else None
    root = media_root if media_root and media_root.is_dir() else None
    gallery_mtime, audio_mtime, video_mtime, library_mtime = _overview_media_mtimes(
        band, root
    )
    fingerprint = cache_fingerprint(
        library_scanned_at=band.bnd_library_scanned_at,
        metadata_refreshed_at=band.bnd_metadata_refreshed_at,
        lineup_imported_at=band.bnd_lineup_imported_at,
        gallery_mtime=gallery_mtime,
        audio_mtime=audio_mtime,
        video_mtime=video_mtime,
        library_mtime=library_mtime,
    )

    cached = load_cached_overview(
        band_id, card_orientation, fingerprint=fingerprint
    )
    if cached is not None and "branding" in cached:
        cached = dict(cached)
        eras = cached.get("eras")
        if isinstance(eras, list) and eras:
            # Upgrade legacy era payloads that predate banner_url.
            by_year_banner: dict[int, str] = {}
            upgraded: list[dict] = []
            for e in eras:
                if not isinstance(e, dict):
                    continue
                e = dict(e)
                slide = e.get("slide_url") or ""
                if e.get("orientation") == "banner" and slide and not e.get("banner_url"):
                    e["banner_url"] = slide
                if (
                    not e.get("banner_url")
                    and isinstance(slide, str)
                    and "banner" in slide.lower()
                ):
                    e["banner_url"] = slide
                year = e.get("year")
                if e.get("banner_url") and isinstance(year, int):
                    by_year_banner.setdefault(year, e["banner_url"])
                upgraded.append(e)
            for e in upgraded:
                year = e.get("year")
                if (
                    not e.get("banner_url")
                    and isinstance(year, int)
                    and year in by_year_banner
                ):
                    e["banner_url"] = by_year_banner[year]
            cached["eras"] = upgraded
            # Legacy gallery eras were one orientation per year triple; release
            # photo slides (relphoto_*) must stay one-per-edition/release.
            is_release_photo = any(
                isinstance(e.get("id"), str) and str(e["id"]).startswith("relphoto_")
                for e in upgraded
            )
            if (
                not is_release_photo
                and len(upgraded) > 3
                and any(e.get("orientation") == "banner" for e in upgraded)
            ):
                by_year: dict[int, dict] = {}
                for e in upgraded:
                    year = e.get("year")
                    if not isinstance(year, int):
                        continue
                    prev = by_year.get(year)
                    if prev is None or (
                        e.get("banner_url") and not prev.get("banner_url")
                    ):
                        by_year[year] = e
                if by_year:
                    cached["eras"] = [
                        by_year[y] for y in sorted(by_year.keys(), reverse=True)
                    ]
        cached["cached"] = True
        return cached

    data = build_band_overview(
        db,
        band_id,
        is_admin=is_admin,
        card_orientation=card_orientation,
    )
    if data is None:
        return None
    data = dict(data)
    data["cached"] = False
    save_cached_overview(
        band_id,
        card_orientation,
        fingerprint=fingerprint,
        data=data,
    )
    return data
