"""Scan release folder layout into edition / disc / track payloads."""
from __future__ import annotations

import hashlib
import re
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.band_library import (
    AUDIO_CATEGORIES,
    AUDIO_EXTS,
    DATE_PREFIX_RE,
    TRACK_PREFIX_RE,
    _album_title_from_folder,
    _audio_root,
    _find_audio_by_title,
    _normalize_title_for_match,
    _parse_folder_date,
    _resolve_child_dir,
    _strip_bracket_suffix,
    display_track_title_from_path,
    title_case_track_title,
    _track_title_from_filename,
)
from app.config import settings
from app.media_index import (
    DISC_DIR_RE,
    _disc_sort_key,
    _find_release_under_artist,
    _is_edition_dir,
    _is_edition_folder,
    _is_edition_content_dir,
    _is_group_subdir_name,
    _release_dir_from_content_folder,
    format_display_date,
    get_audio_index,
    is_box_set_name,
    parse_bracket_tags,
    release_id_from_path,
)
from app.media_paths_util import (
    entry_display_name,
    read_windows_lnk_target,
    resolve_media_entry,
    safe_relative,
)
from app.models import Band, Track
from app.gallery import IMAGE_EXTS, _artist_dir, _media_url
from app.release_overview import (
    _artwork_urls,
    _find_artwork_subdir,
    _find_singles_parent_folder,
    _normalize_release_match,
    _resolve_standard_edition,
    _singles_category_dir,
    _single_title_from_folder,
    _standard_artwork_dir,
    resolve_release_content,
)
from app.lyrics_storage import has_stored_lyrics
from app.release_playback_art import PlaybackArtContext, resolve_disc_url_for_group
from app.release_track_extras import find_track_versions
from app.track_youtube import attach_release_youtube_urls

ARTWORK_DIR = "[artwork]"
TRACK_NUM_RE = re.compile(r"^(\d+)\.")
VINYL_SIDE_STEM_RE = re.compile(r"^([A-Z])(\d+)", re.I)
SIDE_RE = re.compile(r"^\d+\.\s*Side\s+", re.I)
TAPE_RE = re.compile(r"^\d+\.\s*(Tape|Cassette)\s+", re.I)
DISC_LOOSE_RE = re.compile(r"^Disc\s+(\d+)", re.I)
SIDE_LOOSE_RE = re.compile(r"^Side\s+[A-Z]\b", re.I)
TAPE_LOOSE_RE = re.compile(r"^Tape\s+[A-Z]\b", re.I)
CASSETTE_LOOSE_RE = re.compile(r"^Cassette\s+[A-Z]\b", re.I)
BRACKET_SUFFIX_RE = re.compile(r"\s*\[([^\]]+)\]\s*$")
LNK_LOOKUP_CATEGORIES = (
    "albums",
    "extended_plays",
    "singles",
    "compilations",
    "remixes",
    "demos",
    "live_albums",
)


def _group_sort_key(folder: Path) -> tuple[int, str]:
    loose = DISC_LOOSE_RE.match(folder.name)
    if loose:
        return (int(loose.group(1)), folder.name.casefold())
    return _disc_sort_key(folder)


def _track_id(play_path: str) -> str:
    digest = hashlib.sha256(play_path.casefold().encode("utf-8")).hexdigest()[:12]
    return f"trk_{digest}"


def _edition_id(rel_path: str) -> str:
    digest = hashlib.sha256(rel_path.casefold().encode("utf-8")).hexdigest()[:12]
    return f"ed_{digest}"


def _normalize_title(title: str) -> str:
    t = title.strip()
    t = re.sub(r"\s*\[.*\]\s*$", "", t)
    return t.casefold()


def _format_duration(seconds: float | None) -> str | None:
    if seconds is None or seconds <= 0:
        return None
    total = int(round(seconds))
    return f"{total // 60}:{total % 60:02d}"


def _duration_from_file(path: Path) -> float | None:
    try:
        from mutagen import File as MutagenFile

        audio = MutagenFile(path)
        if audio is not None and getattr(audio, "info", None) is not None:
            length = getattr(audio.info, "length", None)
            if length and length > 0:
                return float(length)
    except Exception:
        pass
    return None


def _parse_db_duration(raw: str | None) -> float | None:
    if not raw:
        return None
    text = raw.strip()
    if ":" in text:
        parts = text.split(":")
        try:
            if len(parts) == 2:
                return int(parts[0]) * 60 + int(parts[1])
            if len(parts) == 3:
                return int(parts[0]) * 3600 + int(parts[1]) * 60 + int(parts[2])
        except ValueError:
            return None
    try:
        return float(text)
    except ValueError:
        return None


def _db_duration_map(db: Session) -> dict[str, float]:
    out: dict[str, float] = {}
    for row in db.scalars(select(Track)).all():
        name = (row.tra_name or "").strip()
        if not name:
            continue
        sec = _parse_db_duration(row.tra_duration)
        if sec:
            out[_normalize_title(name)] = sec
    return out


def _is_audio_file(path: Path) -> bool:
    return path.is_file() and path.suffix.lower() in AUDIO_EXTS


def _video_exts() -> set[str]:
    from app.media_item_overview import VIDEO_EXTS

    return VIDEO_EXTS


def _is_video_file(path: Path) -> bool:
    return path.is_file() and path.suffix.lower() in _video_exts()


def _lnk_has_video_suffix(lnk_stem: str) -> bool:
    bm = BRACKET_SUFFIX_RE.search(lnk_stem.strip())
    return bool(bm and bm.group(1).casefold().strip() == "video")


def _first_video_in_folder(folder: Path) -> Path | None:
    if not folder.is_dir():
        return None
    try:
        children = sorted(folder.iterdir(), key=lambda p: p.name.casefold())
    except OSError:
        return None
    videos = [c for c in children if _is_video_file(c)]
    if videos:
        return videos[0]
    for child in children:
        if not child.is_dir() or child.name.casefold() == ARTWORK_DIR:
            continue
        nested = _first_video_in_folder(child)
        if nested:
            return nested
    return None


def _find_track_video_by_title(
    db: Session,
    band_id: int,
    media_root: Path,
    track_title: str,
) -> Path | None:
    """Locate a video file under the artist's Video folder by folder/file title."""
    if not track_title.strip():
        return None
    band = db.get(Band, band_id)
    if not band:
        return None
    artist_dir = _artist_dir(media_root, band.bnd_name)
    if not artist_dir:
        return None
    video_root = _resolve_child_dir(artist_dir, "Video")
    if not video_root.is_dir():
        return None
    from app.media_tabs_index import _title_from_folder

    want = _normalize_title_for_match(track_title)
    candidates: list[Path] = []
    try:
        children = list(video_root.iterdir())
    except OSError:
        return None
    for child in children:
        if child.name.casefold() == ARTWORK_DIR:
            continue
        if child.is_dir():
            # Flat item or category folder
            try:
                nested = list(child.iterdir())
            except OSError:
                nested = []
            has_video = any(_is_video_file(p) for p in nested) or any(
                p.is_dir() and p.name.casefold() != ARTWORK_DIR for p in nested
            )
            # Prefer treating as item when it looks like a dated release folder
            if DATE_PREFIX_RE.match(entry_display_name(child).strip()) or has_video:
                candidates.append(child)
            for sub in nested:
                if sub.is_dir() and sub.name.casefold() != ARTWORK_DIR:
                    candidates.append(sub)
        elif _is_video_file(child):
            if _normalize_title_for_match(
                _parse_lnk_track_lookup_title(child.stem)
            ) == want:
                return child

    for folder in candidates:
        folder_title = _title_from_folder(entry_display_name(folder))
        if _normalize_title_for_match(folder_title) != want:
            continue
        found = _first_video_in_folder(folder)
        if found:
            return found
    return None


def _resolve_lnk_video_file(
    db: Session,
    band_id: int,
    media_root: Path,
    lnk: Path,
    lnk_stem: str,
) -> Path | None:
    target = read_windows_lnk_target(lnk)
    if target:
        try:
            resolved = target.resolve()
        except OSError:
            resolved = target
        if _is_video_file(resolved):
            return resolved
        if resolved.is_dir():
            found = _first_video_in_folder(resolved)
            if found:
                return found
        parent = resolved.parent if resolved.exists() else None
        if parent and parent.is_dir():
            found = _first_video_in_folder(parent)
            if found:
                return found
    folder = resolve_media_entry(lnk, media_root=media_root)
    if folder and folder.is_dir():
        found = _first_video_in_folder(folder)
        if found:
            return found
    return _find_track_video_by_title(
        db, band_id, media_root, _parse_lnk_track_lookup_title(lnk_stem)
    )


def _build_video_track(
    *,
    lnk_stem: str,
    video_file: Path,
    media_root: Path,
    index: int,
) -> dict | None:
    from app.media_item_overview import _file_url, _video_duration_sec

    play_path = safe_relative(video_file, media_root)
    if not play_path:
        return None
    play_path = play_path.replace("\\", "/")
    title = title_case_track_title(_parse_lnk_track_lookup_title(lnk_stem))
    duration_sec = _video_duration_sec(video_file)
    open_url = _file_url(video_file, media_root)
    return {
        "id": _track_id(play_path),
        "number": _track_number(lnk_stem, index),
        "title": title or display_track_title_from_path(video_file),
        "play_path": play_path,
        "duration_sec": duration_sec,
        "duration": _format_duration(duration_sec),
        "has_lrc": False,
        "has_synced_lrc": False,
        "is_link": True,
        "is_video": True,
        "is_exclusive": False,
        "open_url": open_url,
        "cover_url": None,
        "cover_animation_url": None,
        "canvas_url": None,
        "disc_url": None,
        "background_layers": [],
    }


def _has_direct_audio(folder: Path) -> bool:
    if not folder.is_dir():
        return False
    for child in folder.iterdir():
        if _is_audio_file(child):
            return True
    return False


def _audio_group_subdirs(folder: Path) -> list[Path]:
    return [
        c
        for c in sorted(folder.iterdir(), key=lambda p: p.name.casefold())
        if c.is_dir()
        and c.name.casefold() != ARTWORK_DIR
        and _has_direct_audio(c)
    ]


def _group_subdirs(folder: Path) -> list[Path]:
    named = [
        c
        for c in folder.iterdir()
        if c.is_dir()
        and c.name.casefold() != ARTWORK_DIR
        and _is_group_subdir_name(c.name)
    ]
    if named:
        return sorted(named, key=_group_sort_key)
    audio_groups = _audio_group_subdirs(folder)
    if len(audio_groups) >= 2:
        return audio_groups
    return []


def _has_group_subdirs(folder: Path) -> bool:
    if not folder.is_dir():
        return False
    return bool(_group_subdirs(folder))


def _group_kind(name: str) -> str:
    if SIDE_RE.match(name) or SIDE_LOOSE_RE.match(name):
        return "side"
    if (
        TAPE_RE.match(name)
        or TAPE_LOOSE_RE.match(name)
        or CASSETTE_LOOSE_RE.match(name)
    ):
        return "tape"
    if DISC_DIR_RE.match(name) or DISC_LOOSE_RE.match(name):
        return "disc"
    return "disc"


def _synced_lrc_for_path(db: Session, play_path: str) -> str | None:
    from app.release_lyrics_shared import synced_lrc_for_path

    return synced_lrc_for_path(db, play_path)


def _attach_has_lrc(db: Session, editions: list[dict]) -> None:
    from app.media_paths import path_to_local_file

    synced_keys: set[str] = set()
    entries: list[tuple[dict, str]] = []

    for edition in editions:
        for group in edition.get("groups") or []:
            for track in group.get("tracks") or []:
                play_path = (track.get("play_path") or "").strip()
                title = (track.get("title") or "").strip()
                main_key = _normalize_title(title)
                local = path_to_local_file(play_path) if play_path else None
                track["has_lrc"] = bool(local and has_stored_lyrics(db, local))
                entries.append((track, main_key))
                if play_path and _synced_lrc_for_path(db, play_path):
                    synced_keys.add(main_key)

    for track, main_key in entries:
        track["has_synced_lrc"] = main_key in synced_keys


def _track_number(filename: str, fallback: int) -> int:
    stem = Path(filename).stem.strip()
    after_prefix = TRACK_PREFIX_RE.sub("", stem).strip()
    vinyl = VINYL_SIDE_STEM_RE.match(after_prefix)
    if vinyl:
        try:
            return int(vinyl.group(2))
        except ValueError:
            pass
    m = TRACK_NUM_RE.match(filename)
    if m:
        try:
            return int(m.group(1))
        except ValueError:
            pass
    return fallback


def _vinyl_side_letter(filename: str) -> str | None:
    stem = Path(filename).stem.strip()
    after_prefix = TRACK_PREFIX_RE.sub("", stem).strip()
    m = VINYL_SIDE_STEM_RE.match(after_prefix)
    if not m:
        return None
    return m.group(1).upper()


def _vinyl_side_label(letter: str) -> str:
    return f"Side {letter}"


def _vinyl_side_groups_from_dir(
    directory: Path,
    media_root: Path,
    *,
    db_durations: dict[str, float],
    edition_artwork: Path | None = None,
    art_ctx: PlaybackArtContext | None = None,
) -> list[dict] | None:
    side_tracks: dict[str, list[dict]] = {}
    other_count = 0
    entries = sorted(directory.iterdir(), key=lambda p: p.name.casefold())
    index = 0
    for entry in entries:
        audio_file: Path | None = None
        if _is_audio_file(entry):
            audio_file = entry
        elif entry.suffix.casefold() == ".lnk":
            target = resolve_media_entry(entry)
            if target and _is_audio_file(target):
                audio_file = target
        if not audio_file:
            continue
        index += 1
        side = _vinyl_side_letter(audio_file.name)
        track = _build_track(
            audio_file,
            media_root,
            db_durations=db_durations,
            index=index,
            art_ctx=art_ctx,
        )
        if not track:
            continue
        if side:
            side_tracks.setdefault(side, []).append(track)
        else:
            other_count += 1

    if len(side_tracks) < 2:
        return None
    total = sum(len(v) for v in side_tracks.values()) + other_count
    if other_count and other_count > total / 2:
        return None

    groups: list[dict] = []
    for letter in sorted(side_tracks.keys()):
        label = _vinyl_side_label(letter)
        tracks = sorted(
            side_tracks[letter],
            key=lambda t: (t.get("number") or 0, (t.get("title") or "").casefold()),
        )
        groups.append(
            {
                "id": _edition_id(
                    f"{safe_relative(directory, media_root) or directory.name}:{label}"
                ),
                "kind": "side",
                "label": label,
                "disc_url": _disc_url_for_group(
                    edition_artwork,
                    None,
                    media_root,
                    label,
                    art_ctx=art_ctx,
                ),
                "tracks": tracks,
            }
        )
    return groups


def _track_playback_art(
    audio_file: Path,
    media_root: Path,
    *,
    ctx: PlaybackArtContext | None = None,
) -> dict[str, str | list[str] | None]:
    from app.release_playback_art import playback_art_for_audio_file

    return playback_art_for_audio_file(audio_file, media_root, ctx=ctx)


def _build_track(
    audio_file: Path,
    media_root: Path,
    *,
    db_durations: dict[str, float],
    index: int,
    art_ctx: PlaybackArtContext | None = None,
) -> dict | None:
    play_path = safe_relative(audio_file, media_root)
    if not play_path:
        return None
    title = display_track_title_from_path(audio_file)
    norm = _normalize_title(title)
    duration_sec = _duration_from_file(audio_file)
    if duration_sec is None:
        duration_sec = db_durations.get(norm)
    art = _track_playback_art(audio_file, media_root, ctx=art_ctx)
    return {
        "id": _track_id(play_path),
        "number": _track_number(audio_file.name, index),
        "title": title,
        "play_path": play_path,
        "duration_sec": duration_sec,
        "duration": _format_duration(duration_sec),
        "has_lrc": False,
        "has_synced_lrc": False,
        "is_link": False,
        "is_exclusive": False,
        "cover_url": art.get("cover_url"),
        "cover_back_url": art.get("cover_back_url"),
        "cover_animation_url": art.get("cover_animation_url"),
        "canvas_url": art.get("canvas_url"),
        "disc_url": art.get("disc_url"),
        "background_layers": art.get("background_layers") or [],
    }


def _scan_tracks_in_dir(
    directory: Path,
    media_root: Path,
    *,
    db_durations: dict[str, float],
    art_ctx: PlaybackArtContext | None = None,
    db: Session | None = None,
    band_id: int | None = None,
) -> list[dict]:
    tracks: list[dict] = []
    sibling_videos: list[Path] = []
    entries = sorted(directory.iterdir(), key=lambda p: p.name.casefold())
    index = 0
    for entry in entries:
        if entry.suffix.casefold() == ".lnk":
            lnk_stem = entry_display_name(entry)
            if (
                _lnk_has_video_suffix(lnk_stem)
                and db is not None
                and band_id is not None
            ):
                video_file = _resolve_lnk_video_file(
                    db, band_id, media_root, entry, lnk_stem
                )
                if video_file:
                    index += 1
                    track = _build_video_track(
                        lnk_stem=lnk_stem,
                        video_file=video_file,
                        media_root=media_root,
                        index=index,
                    )
                    if track:
                        tracks.append(track)
                continue
            # Resolve shortcut target, else nearest title match under this artist
            # (same as compilation / B-side .lnk handling).
            if db is not None and band_id is not None:
                audio_file = _resolve_lnk_audio_file(
                    db, band_id, media_root, entry, lnk_stem
                )
                if audio_file:
                    index += 1
                    band_name = (
                        art_ctx.band_name
                        if art_ctx and art_ctx.band_name
                        else ""
                    )
                    if not band_name:
                        from app.models import Band

                        band_row = db.get(Band, band_id)
                        band_name = band_row.bnd_name if band_row else ""
                    track = _build_link_track(
                        lnk_stem=lnk_stem,
                        audio_file=audio_file,
                        media_root=media_root,
                        band_name=band_name or "Artist",
                        band_id=band_id,
                        db_durations=db_durations,
                        index=index,
                    )
                    if track:
                        # Keep order/number/title from the .lnk name, not the target file
                        track["number"] = _track_number(lnk_stem, index)
                        track["title"] = (
                            display_track_title_from_path(entry) or track.get("title")
                        )
                        tracks.append(track)
                continue
            target = resolve_media_entry(entry)
            if target and _is_audio_file(target):
                index += 1
                track = _build_track(
                    target,
                    media_root,
                    db_durations=db_durations,
                    index=index,
                    art_ctx=art_ctx,
                )
                if track:
                    tracks.append(track)
            continue
        if _is_audio_file(entry):
            index += 1
            track = _build_track(
                entry,
                media_root,
                db_durations=db_durations,
                index=index,
                art_ctx=art_ctx,
            )
            if track:
                tracks.append(track)
            continue
        if _is_video_file(entry):
            sibling_videos.append(entry)

    # Music videos beside audio (matching track titles) stay off the tracklist;
    # other videos become extra rows.
    if sibling_videos:
        from app.artist_video_collection import parse_music_video_filename
        from app.release_track_extras import _youtube_title_keys

        audio_keys: set[str] = set()
        for track in tracks:
            if track.get("is_video"):
                continue
            for key in _youtube_title_keys(str(track.get("title") or "")):
                audio_keys.add(key)
        for video_file in sibling_videos:
            meta = parse_music_video_filename(video_file.name)
            title = str(meta.get("title") or "").strip()
            keys = _youtube_title_keys(title)
            if keys and any(k in audio_keys for k in keys):
                continue
            index += 1
            track = _build_video_track(
                lnk_stem=video_file.stem,
                video_file=video_file,
                media_root=media_root,
                index=index,
            )
            if track:
                tracks.append(track)
    return tracks


def _disc_url_for_group(
    edition_artwork: Path | None,
    group_dir: Path | None,
    media_root: Path,
    group_label: str | None,
    *,
    art_ctx: PlaybackArtContext | None = None,
) -> str | None:
    return resolve_disc_url_for_group(
        edition_artwork,
        group_dir,
        media_root,
        group_label,
        release_content=art_ctx.release_content if art_ctx else None,
    )


def _scan_resolved_folder(
    folder: Path,
    media_root: Path,
    *,
    db_durations: dict[str, float],
    label: str,
    kind: str,
    edition_artwork: Path | None = None,
    art_ctx: PlaybackArtContext | None = None,
    db: Session | None = None,
    band_id: int | None = None,
) -> dict:
    if _has_group_subdirs(folder):
        groups: list[dict] = []
        subdirs = _group_subdirs(folder)
        for sub in subdirs:
            tracks = _scan_tracks_in_dir(
                sub,
                media_root,
                db_durations=db_durations,
                art_ctx=art_ctx,
                db=db,
                band_id=band_id,
            )
            if tracks:
                groups.append(
                    {
                        "id": _edition_id(safe_relative(sub, media_root) or sub.name),
                        "kind": _group_kind(sub.name),
                        "label": sub.name,
                        "disc_url": _disc_url_for_group(
                            edition_artwork,
                            sub,
                            media_root,
                            sub.name,
                            art_ctx=art_ctx,
                        ),
                        "tracks": tracks,
                    }
                )
        return {"kind": kind, "label": label, "groups": groups}

    vinyl_groups = _vinyl_side_groups_from_dir(
        folder,
        media_root,
        db_durations=db_durations,
        edition_artwork=edition_artwork,
        art_ctx=art_ctx,
    )
    if vinyl_groups:
        return {"kind": kind, "label": label, "groups": vinyl_groups}

    tracks = _scan_tracks_in_dir(
        folder,
        media_root,
        db_durations=db_durations,
        art_ctx=art_ctx,
        db=db,
        band_id=band_id,
    )
    if tracks:
        return {
            "kind": kind,
            "label": label,
            "groups": [
                {
                    "id": _edition_id(safe_relative(folder, media_root) or label),
                    "kind": "flat",
                    "label": None,
                    "tracks": tracks,
                }
            ],
        }
    return {"kind": kind, "label": label, "groups": []}


def _scan_lnk_group(lnk: Path, media_root: Path, *, db_durations: dict[str, float]) -> dict | None:
    target = resolve_media_entry(lnk)
    label = entry_display_name(lnk)
    if not target or not target.is_dir():
        return None
    inner = _scan_resolved_folder(
        target, media_root, db_durations=db_durations, label=label, kind="link"
    )
    if not inner["groups"]:
        return None
    for group in inner["groups"]:
        for track in group.get("tracks") or []:
            track["is_link"] = True
    return inner


def _edition_label(folder: Path) -> str:
    name = folder.name
    m = DATE_PREFIX_RE.match(name.strip())
    if m:
        y, mo, d = m.group(1), m.group(2), m.group(3)
        date_part = y
        if mo:
            date_part += f".{mo}"
        if d:
            date_part += f".{d}"
        rest = name[m.end() :].lstrip(". ").strip()
        if rest:
            return f"{date_part}. {rest}"
        return date_part
    return name


def _content_has_top_lnks(content: Path) -> bool:
    return any(c.suffix.casefold() == ".lnk" for c in content.iterdir())


def _edition_hint_from_bracket(raw: str) -> str | None:
    low = raw.casefold().strip()
    if low in ("box set", "unofficial"):
        return None
    if low.startswith("by ") or low.startswith("with ") or low.startswith("of "):
        return None
    if "cover" in low and "edition" not in low:
        return None
    if re.search(r"\bedition\b|\bstandard\b|\bdeluxe\b|\blimited\b|\bremaster\b", low):
        return raw.strip()
    return None


def _parse_lnk_track_lookup_title(lnk_stem: str) -> str:
    name = lnk_stem.strip()
    rest = TRACK_PREFIX_RE.sub("", name).strip()
    bm = BRACKET_SUFFIX_RE.search(rest)
    if bm:
        rest = rest[: bm.start()].strip()
    return rest.strip() or name


def _audio_files_under_release(release_dir: Path) -> list[Path]:
    files: list[Path] = []
    if not release_dir.is_dir():
        return files
    for path in release_dir.rglob("*"):
        if _is_audio_file(path):
            files.append(path)
    return files


def _find_track_audio_by_title(
    db: Session,
    band_id: int,
    media_root: Path,
    track_title: str,
) -> Path | None:
    if not track_title.strip():
        return None
    band = db.get(Band, band_id)
    if not band:
        return None
    artist_dir = _artist_dir(media_root, band.bnd_name)
    if not artist_dir:
        return None
    audio_root = _audio_root(artist_dir)
    if not audio_root.is_dir():
        return None

    for cat_key in LNK_LOOKUP_CATEGORIES:
        folder_name = AUDIO_CATEGORIES.get(cat_key)
        if not folder_name:
            continue
        cat_dir = _resolve_child_dir(audio_root, folder_name)
        if not cat_dir.is_dir():
            continue
        for release_dir in sorted(cat_dir.iterdir(), key=lambda p: p.name.casefold()):
            if not release_dir.is_dir():
                continue
            matched = _find_audio_by_title(
                _audio_files_under_release(release_dir), track_title
            )
            if matched:
                return matched

    from app.band_library import _collect_audio_files

    return _find_audio_by_title(_collect_audio_files(artist_dir), track_title)


def _is_standard_edition_label(label: str) -> bool:
    low = label.casefold().strip()
    return low in ("standard edition", "standard")


def _is_disc_or_group_label(label: str) -> bool:
    from app.media_index import _is_group_subdir_name

    return _is_group_subdir_name(label.strip())


def _source_edition_dir_for_audio(release_dir: Path, audio_file: Path) -> Path:
    """Edition folder for source display — skips disc/side/tape group folders."""
    cur = audio_file.parent
    found = release_dir
    while cur != release_dir and cur != cur.parent:
        if _is_edition_dir(cur):
            core = _edition_label_core(cur)
            name = entry_display_name(cur)
            if not _is_disc_or_group_label(core) and not _is_disc_or_group_label(name):
                found = cur
        cur = cur.parent
    return found


def _source_album_display(release_dir: Path, edition_dir: Path) -> tuple[str, str, str | None]:
    release_title = _strip_bracket_suffix(
        _album_title_from_folder(entry_display_name(release_dir))
    )
    edition_core = _strip_bracket_suffix(_edition_label_core(edition_dir))
    if edition_dir.resolve() == release_dir.resolve():
        return release_title, release_title, None
    if _is_disc_or_group_label(edition_core):
        return release_title, release_title, None
    if edition_core.casefold() == release_title.casefold():
        return release_title, release_title, None
    if _is_standard_edition_label(edition_core):
        return release_title, release_title, edition_core
    return f"{release_title}: {edition_core}", release_title, edition_core


def _source_metadata_from_audio(
    band_id: int,
    media_root: Path,
    audio_file: Path,
) -> dict:
    release_dir = _release_dir_from_content_folder(audio_file.parent)
    edition_dir = _source_edition_dir_for_audio(release_dir, audio_file)
    album_display, release_title, edition_title = _source_album_display(
        release_dir, edition_dir
    )
    release_rel = safe_relative(release_dir, media_root)
    navigate_id = release_id_from_path(release_rel) if release_rel else ""
    date_iso = _parse_folder_date(release_dir.name) or _parse_folder_date(edition_dir.name)
    return {
        "source_album_title": album_display,
        "source_release_title": release_title,
        "source_edition_title": edition_title,
        "navigate_release_id": navigate_id,
        "navigate_band_id": band_id,
        "source_date_iso": date_iso,
        "source_display_date": format_display_date(date_iso),
    }


def _build_link_track(
    *,
    lnk_stem: str,
    audio_file: Path,
    media_root: Path,
    band_name: str,
    band_id: int,
    db_durations: dict[str, float],
    index: int,
) -> dict | None:
    edition_dir = audio_file.parent
    release_dir = _release_dir_from_content_folder(edition_dir)
    source_meta = _source_metadata_from_audio(band_id, media_root, audio_file)
    source_ctx = PlaybackArtContext(
        release_content=release_dir,
        release_title=source_meta["source_release_title"],
        band_name=band_name,
    )
    track = _build_track(
        audio_file,
        media_root,
        db_durations=db_durations,
        index=index,
        art_ctx=source_ctx,
    )
    if not track:
        return None
    track["is_link"] = True
    track.update(source_meta)
    return track


def _resolve_lnk_audio_file(
    db: Session,
    band_id: int,
    media_root: Path,
    lnk: Path,
    lnk_stem: str,
) -> Path | None:
    target = resolve_media_entry(lnk)
    if target and _is_audio_file(target):
        return target
    track_title = _parse_lnk_track_lookup_title(lnk_stem)
    return _find_track_audio_by_title(db, band_id, media_root, track_title)


def _single_track_link_edition(
    *,
    lnk_stem: str,
    section_label: str,
    audio_file: Path,
    media_root: Path,
    band_name: str,
    band_id: int,
    db_durations: dict[str, float],
) -> dict | None:
    edition_dir = audio_file.parent
    edition_artwork = _find_artwork_subdir(edition_dir) or _find_artwork_subdir(
        _release_dir_from_content_folder(edition_dir)
    )
    urls = _artwork_urls(edition_artwork, media_root) if edition_artwork else {}
    track = _build_link_track(
        lnk_stem=lnk_stem,
        audio_file=audio_file,
        media_root=media_root,
        band_name=band_name,
        band_id=band_id,
        db_durations=db_durations,
        index=_track_number(lnk_stem, 1),
    )
    if not track:
        return None
    bg_layers = [
        u
        for u in (
            urls.get("cover_inner_url"),
            urls.get("cover_back_url"),
            urls.get("cover_front_url"),
        )
        if u
    ]
    return {
        "id": _edition_id(lnk_stem),
        "label": section_label,
        "kind": "link",
        "date_iso": track.get("source_date_iso"),
        "display_date": track.get("source_display_date"),
        "is_link": True,
        "unresolved": False,
        "cover_url": urls.get("cover_front_url"),
        "cover_back_url": urls.get("cover_back_url"),
        "cover_animation_url": urls.get("cover_animation_url"),
        "canvas_url": urls.get("canvas_url"),
        "disc_url": urls.get("disc_url"),
        "background_layers": bg_layers,
        "groups": [
            {
                "id": _edition_id(f"{lnk_stem}:flat"),
                "kind": "flat",
                "label": None,
                "tracks": [track],
            }
        ],
    }


def _parse_lnk_label(lnk_stem: str) -> tuple[str, str | None, str]:
    name = lnk_stem.strip()
    m = TRACK_PREFIX_RE.match(name)
    order_prefix = name[: m.end()] if m else ""
    rest = name[m.end() :].strip() if m else name
    bm = BRACKET_SUFFIX_RE.search(rest)
    edition_hint: str | None = None
    main = rest
    if bm:
        main = rest[: bm.start()].strip()
        edition_hint = _edition_hint_from_bracket(bm.group(1))
    release_title = _album_title_from_folder(main)
    if edition_hint:
        section_label = f"{order_prefix}{main}: {edition_hint}"
    else:
        section_label = f"{order_prefix}{main}" if order_prefix else main
    return section_label, edition_hint, release_title


def _edition_label_core(folder: Path) -> str:
    label = _edition_label(folder)
    m = DATE_PREFIX_RE.match(label.strip())
    if m:
        return label[m.end() :].lstrip(". ").strip()
    clean, _ = parse_bracket_tags(label)
    return clean


def _resolve_named_edition(release_content: Path, edition_hint: str | None) -> Path | None:
    if not release_content.is_dir():
        return None
    if not edition_hint or edition_hint.casefold() in ("standard edition", "standard"):
        return _resolve_standard_edition(release_content)
    hint = edition_hint.casefold()
    matches: list[Path] = []
    for child in sorted(release_content.iterdir(), key=lambda p: p.name.casefold()):
        if not child.is_dir() or child.name.casefold() == ARTWORK_DIR:
            continue
        if not (
            _is_edition_content_dir(child)
            or DATE_PREFIX_RE.match(entry_display_name(child).strip())
        ):
            continue
        core = _edition_label_core(child).casefold()
        if hint in core or core.endswith(hint) or hint in child.name.casefold():
            matches.append(child)
    if matches:
        return matches[0]
    return None


def _find_release_content_by_title(
    db: Session,
    band_id: int,
    media_root: Path,
    title: str,
) -> Path | None:
    target = _normalize_release_match(title)
    if not target:
        return None
    band = db.get(Band, band_id)
    if not band:
        return None
    index = get_audio_index(db, band, force=False)
    matches: list[tuple[int, dict]] = []
    for row in index.get("releases") or []:
        cat = row.get("category") or ""
        if cat not in LNK_LOOKUP_CATEGORIES:
            continue
        if _normalize_release_match(row.get("title") or "") != target:
            continue
        matches.append((LNK_LOOKUP_CATEGORIES.index(cat), row))
    if matches:
        matches.sort(key=lambda x: x[0])
        card = matches[0][1]
        rid = card.get("navigate_release_id") or card.get("id")
        nav_band = card.get("navigate_band_id") or band_id
        resolved = resolve_release_content(db, nav_band, rid)
        if resolved:
            return resolved[3]
    artist_dir = _artist_dir(media_root, band.bnd_name)
    if artist_dir:
        found = _find_release_under_artist(artist_dir, title, media_root=media_root)
        if found and found.is_dir():
            return found
    return None


def _build_flat_compilation_edition(
    db: Session,
    band: Band,
    band_id: int,
    content: Path,
    media_root: Path,
    *,
    db_durations: dict[str, float],
    art_ctx: PlaybackArtContext,
) -> dict | None:
    """One ordered tracklist from top-level audio + track .lnk files (non-box-set compilations)."""
    tracks: list[dict] = []
    rel = safe_relative(content, media_root) or content.name
    edition_artwork = _find_artwork_subdir(content)
    urls = _artwork_urls(edition_artwork, media_root) if edition_artwork else {}
    index = 0

    for child in sorted(content.iterdir(), key=lambda p: p.name.casefold()):
        if child.name.casefold() == ARTWORK_DIR or child.is_dir():
            continue
        if _is_audio_file(child):
            index += 1
            track = _build_track(
                child,
                media_root,
                db_durations=db_durations,
                index=index,
                art_ctx=art_ctx,
            )
            if track:
                tracks.append(track)
            continue
        if child.suffix.casefold() != ".lnk":
            continue
        lnk_stem = entry_display_name(child)
        if _lnk_has_video_suffix(lnk_stem):
            video_file = _resolve_lnk_video_file(
                db, band_id, media_root, child, lnk_stem
            )
            if not video_file:
                continue
            index += 1
            track = _build_video_track(
                lnk_stem=lnk_stem,
                video_file=video_file,
                media_root=media_root,
                index=index,
            )
            if track:
                tracks.append(track)
            continue
        audio_file = _resolve_lnk_audio_file(db, band_id, media_root, child, lnk_stem)
        if not audio_file:
            continue
        index += 1
        track = _build_link_track(
            lnk_stem=lnk_stem,
            audio_file=audio_file,
            media_root=media_root,
            band_name=band.bnd_name,
            band_id=band_id,
            db_durations=db_durations,
            index=index,
        )
        if track:
            tracks.append(track)

    link_count = sum(1 for t in tracks if t.get("is_link") and not t.get("is_video"))
    local_count = len(tracks) - sum(1 for t in tracks if t.get("is_link"))
    mark_exclusive = link_count > local_count and local_count > 0
    for track in tracks:
        track["is_exclusive"] = bool(
            mark_exclusive and not track.get("is_link") and not track.get("is_video")
        )

    for i, track in enumerate(tracks, 1):
        track["number"] = i

    if not tracks:
        return None

    bg_layers = [
        u
        for u in (
            urls.get("cover_inner_url"),
            urls.get("cover_back_url"),
            urls.get("cover_front_url"),
        )
        if u
    ]
    return {
        "id": _edition_id(rel),
        "label": _edition_label(content),
        "kind": "edition",
        "date_iso": _parse_folder_date(content.name),
        "display_date": format_display_date(_parse_folder_date(content.name)),
        "folder_path": rel,
        "cover_url": urls.get("cover_front_url"),
        "cover_back_url": urls.get("cover_back_url"),
        "cover_animation_url": urls.get("cover_animation_url"),
        "canvas_url": urls.get("canvas_url"),
        "disc_url": urls.get("disc_url"),
        "background_layers": bg_layers,
        "groups": [
            {
                "id": _edition_id(f"{rel}:flat"),
                "kind": "flat",
                "label": None,
                "tracks": tracks,
            }
        ],
    }


def _is_flat_compilation(content: Path, category: str | None) -> bool:
    if category != "compilations":
        return False
    if is_box_set_name(entry_display_name(content)):
        return False
    return _content_has_top_lnks(content)


def _append_lnk_editions(
    db: Session,
    band: Band,
    band_id: int,
    content: Path,
    media_root: Path,
    *,
    db_durations: dict[str, float],
    art_ctx: PlaybackArtContext,
    editions_out: list[dict],
) -> None:
    content_name = entry_display_name(content)
    is_box_set = is_box_set_name(content_name)
    if not is_box_set:
        return

    for child in sorted(content.iterdir(), key=lambda p: p.name.casefold()):
        if child.suffix.casefold() != ".lnk":
            continue
        lnk_stem = entry_display_name(child)
        if _lnk_has_video_suffix(lnk_stem):
            video_file = _resolve_lnk_video_file(
                db, band_id, media_root, child, lnk_stem
            )
            if video_file:
                track = _build_video_track(
                    lnk_stem=lnk_stem,
                    video_file=video_file,
                    media_root=media_root,
                    index=1,
                )
                if track:
                    editions_out.append(
                        {
                            "id": _edition_id(lnk_stem),
                            "label": _parse_lnk_track_lookup_title(lnk_stem),
                            "kind": "link",
                            "date_iso": None,
                            "is_link": True,
                            "unresolved": False,
                            "groups": [
                                {
                                    "id": _edition_id(f"{lnk_stem}:video"),
                                    "kind": "flat",
                                    "label": None,
                                    "tracks": [track],
                                }
                            ],
                        }
                    )
                    continue
        section_label, edition_hint, lookup_title = _parse_lnk_label(lnk_stem)
        target = resolve_media_entry(child)
        groups: list[dict] = []
        urls: dict[str, str | None] = {}
        edition_dir: Path | None = None

        if target and _is_audio_file(target):
            edition = _single_track_link_edition(
                lnk_stem=lnk_stem,
                section_label=section_label,
                audio_file=target,
                media_root=media_root,
                band_name=band.bnd_name,
                band_id=band_id,
                db_durations=db_durations,
            )
            if edition:
                editions_out.append(edition)
            else:
                editions_out.append(
                    {
                        "id": _edition_id(lnk_stem),
                        "label": section_label,
                        "kind": "link",
                        "date_iso": None,
                        "is_link": True,
                        "unresolved": True,
                        "groups": [],
                    }
                )
            continue

        if is_box_set:
            release_content = (
                target
                if target and target.is_dir()
                else _find_release_content_by_title(
                    db, band_id, media_root, lookup_title
                )
            )
            edition_dir = (
                _resolve_named_edition(release_content, edition_hint)
                if release_content
                else None
            )
            if edition_dir and release_content:
                edition_artwork = _find_artwork_subdir(edition_dir)
                urls = (
                    _artwork_urls(edition_artwork, media_root)
                    if edition_artwork
                    else {}
                )
                source_ctx = PlaybackArtContext(
                    release_content=release_content,
                    release_title=_album_title_from_folder(
                        entry_display_name(release_content)
                    ),
                    band_name=band.bnd_name,
                )
                scanned = _scan_resolved_folder(
                    edition_dir,
                    media_root,
                    db_durations=db_durations,
                    label=section_label,
                    kind="link",
                    edition_artwork=edition_artwork,
                    art_ctx=source_ctx,
                    db=db,
                    band_id=band_id,
                )
                groups = _dedupe_tracks(scanned.get("groups") or [])
                album_display, _, _ = _source_album_display(release_content, edition_dir)
                release_rel = safe_relative(release_content, media_root)
                navigate_id = release_id_from_path(release_rel) if release_rel else ""
                date_iso = _parse_folder_date(release_content.name)
                for group in groups:
                    for track in group.get("tracks") or []:
                        track["is_link"] = True
                        track["source_album_title"] = album_display
                        track["navigate_release_id"] = navigate_id
                        track["navigate_band_id"] = band_id
                        track["source_date_iso"] = date_iso
                        track["source_display_date"] = format_display_date(date_iso)
        bg_layers = [
            u
            for u in (
                urls.get("cover_inner_url"),
                urls.get("cover_back_url"),
                urls.get("cover_front_url"),
            )
            if u
        ]
        editions_out.append(
            {
                "id": _edition_id(lnk_stem),
                "label": section_label,
                "kind": "link",
                "date_iso": None,
                "is_link": True,
                "unresolved": edition_dir is None,
                "cover_url": urls.get("cover_front_url"),
                "cover_back_url": urls.get("cover_back_url"),
                "cover_animation_url": urls.get("cover_animation_url"),
                "canvas_url": urls.get("canvas_url"),
                "disc_url": urls.get("disc_url"),
                "background_layers": bg_layers,
                "groups": groups,
            }
        )


def _list_edition_dirs(content: Path) -> list[Path]:
    from app.release_versions import list_version_dirs

    # Release root is itself a version set (CD + LP under the album folder).
    if list_version_dirs(content):
        return [content]

    editions: list[Path] = []
    for child in sorted(content.iterdir(), key=lambda p: p.name.casefold()):
        if child.suffix.casefold() == ".lnk":
            continue
        if not child.is_dir() or child.name.casefold() == ARTWORK_DIR:
            continue
        if _is_edition_content_dir(child):
            editions.append(child)
    if not editions and (_has_direct_audio(content) or _has_group_subdirs(content)):
        return [content]
    return editions


def _build_edition_versions(
    edition_dir: Path,
    media_root: Path,
    *,
    db_durations: dict[str, float],
    art_ctx: PlaybackArtContext | None,
    db: Session | None,
    band_id: int | None,
) -> list[dict] | None:
    """Build version payloads when edition_dir hosts a format version set."""
    from app.release_versions import list_version_dirs, version_meta_for_folder

    version_dirs = list_version_dirs(edition_dir)
    if not version_dirs:
        return None

    versions_out: list[dict] = []
    for vdir in version_dirs:
        meta = version_meta_for_folder(vdir) or {}
        rel = safe_relative(vdir, media_root) or vdir.name
        label = meta.get("tab_label") or strip_version_name_prefixes(vdir.name)
        edition_artwork = _find_artwork_subdir(vdir)
        urls = _artwork_urls(edition_artwork, media_root) if edition_artwork else {}
        scanned = _scan_resolved_folder(
            vdir,
            media_root,
            db_durations=db_durations,
            label=label,
            kind="version",
            edition_artwork=edition_artwork,
            art_ctx=art_ctx,
            db=db,
            band_id=band_id,
        )
        groups = _dedupe_tracks(scanned.get("groups") or [])
        # Stamp version label on tracks for now-playing / left panel
        for group in groups:
            for track in group.get("tracks") or []:
                track["version_label"] = label
                track["version_id"] = _edition_id(rel)
                track["version_format"] = meta.get("format_key")
        bg_layers = [
            u
            for u in (
                urls.get("cover_inner_url"),
                urls.get("cover_back_url"),
                urls.get("cover_front_url"),
            )
            if u
        ]
        versions_out.append(
            {
                "id": _edition_id(rel),
                "label": label,
                "format": meta.get("format_key") or "other",
                "variant": meta.get("variant"),
                "date_iso": _parse_folder_date(vdir.name),
                "display_date": format_display_date(_parse_folder_date(vdir.name)),
                "folder_path": rel,
                "cover_url": urls.get("cover_front_url"),
                "cover_back_url": urls.get("cover_back_url"),
                "cover_animation_url": urls.get("cover_animation_url"),
                "canvas_url": urls.get("canvas_url"),
                "disc_url": urls.get("disc_url"),
                "background_layers": bg_layers,
                "groups": groups,
            }
        )
    return versions_out


def strip_version_name_prefixes(name: str) -> str:
    from app.release_versions import strip_version_name_prefixes as _strip

    return _strip(name)


def _dedupe_tracks(groups: list[dict]) -> list[dict]:
    seen: set[str] = set()
    out_groups: list[dict] = []
    for group in groups:
        tracks: list[dict] = []
        for track in group.get("tracks") or []:
            key = (track.get("play_path") or "").casefold()
            if not key or key in seen:
                continue
            seen.add(key)
            tracks.append(track)
        if tracks:
            out_groups.append({**group, "tracks": tracks})
    return out_groups


def _scan_single_release_groups(
    single_dir: Path,
    media_root: Path,
    *,
    db_durations: dict[str, float],
) -> tuple[list[dict], Path | None]:
    edition_dirs = _list_edition_dirs(single_dir)
    if not edition_dirs:
        edition_dirs = [_resolve_standard_edition(single_dir)]
    art_edition = _resolve_standard_edition(single_dir)
    edition_artwork = _standard_artwork_dir(art_edition)
    groups: list[dict] = []
    for ed_dir in edition_dirs:
        scanned = _scan_resolved_folder(
            ed_dir,
            media_root,
            db_durations=db_durations,
            label=_edition_label(ed_dir),
            kind="flat",
            edition_artwork=edition_artwork,
        )
        for group in scanned.get("groups") or []:
            if group.get("tracks"):
                groups.append(group)
    return groups, edition_artwork


def _bside_source_title(single_dir: Path, edition_dir: Path) -> str:
    single_title = _single_title_from_folder(single_dir, entry_display_name(single_dir))
    if edition_dir.resolve() == single_dir.resolve():
        return single_title
    edition_part = _edition_label(edition_dir)
    m = DATE_PREFIX_RE.match(edition_part.strip())
    if m:
        edition_part = edition_part[m.end() :].lstrip(". ").strip()
    if not edition_part or edition_part.casefold() == single_title.casefold():
        return single_title
    return f"{single_title}: {edition_part}"


def _edition_date_iso(edition_dir: Path, fallback_dir: Path) -> str | None:
    return _parse_folder_date(edition_dir.name) or _parse_folder_date(fallback_dir.name)


def _strip_folder_date_prefix(label: str) -> str:
    text = (label or "").strip()
    m = DATE_PREFIX_RE.match(text)
    if m:
        text = text[m.end() :].lstrip(". ").strip()
    return text


def _edition_from_display(edition: str) -> str:
    """Drop the word Edition from From labels (`Deluxe Edition` → `Deluxe`)."""
    text = re.sub(r"\bedition\b", "", edition or "", flags=re.I)
    return re.sub(r"\s{2,}", " ", text).strip(" ·-")


def _from_label(release_title: str, edition_title: str | None) -> str:
    """Compact From cell: `Release` or `Release · Deluxe` (skip Standard)."""
    base = (release_title or "").strip()
    edition = _strip_folder_date_prefix(edition_title or "").strip()
    if not base:
        return _edition_from_display(edition)
    if (
        not edition
        or _is_standard_edition_label(edition)
        or edition.casefold() == base.casefold()
    ):
        return base
    short = _edition_from_display(edition)
    if not short or short.casefold() == base.casefold():
        return base
    return f"{base} · {short}"


def _bracket_parts_from_title(title: str) -> list[str]:
    match = BRACKET_SUFFIX_RE.search((title or "").strip())
    if not match:
        return []
    parts: list[str] = []
    for chunk in re.split(r"[;:]+", match.group(1)):
        piece = chunk.strip()
        if piece:
            parts.append(piece)
    return parts


def _typed_section_key(parts: list[str]) -> str | None:
    """Exclusive bucket: remix/mix > demo > acoustic > live."""
    has_remix = False
    has_demo = False
    has_acoustic = False
    has_live = False
    for part in parts:
        low = part.casefold().strip()
        if not low:
            continue
        if "remix" in low or low == "mix" or low.endswith(" mix") or " mix " in f" {low} ":
            has_remix = True
        if "demo" in low:
            has_demo = True
        if "acoustic" in low:
            has_acoustic = True
        if re.search(r"\blive\b", low):
            has_live = True
    if has_remix:
        return "remixes"
    if has_demo:
        return "demos"
    if has_acoustic:
        return "acoustic"
    if has_live:
        return "live"
    return None


TYPED_SECTION_META: tuple[tuple[str, str], ...] = (
    ("demos", "Demos"),
    ("remixes", "Remixes"),
    ("acoustic", "Acoustic"),
    ("live", "Live"),
)


def _flatten_related_edition(edition: dict) -> None:
    """Collapse nested single/edition groups into one flat track list with from_label."""
    groups = edition.get("groups") or []
    if not groups:
        return
    flat_tracks: list[dict] = []
    number = 0
    for group in groups:
        single_title = (group.get("single_title") or "").strip()
        raw_label = (group.get("label") or "").strip()
        edition_core = _strip_folder_date_prefix(raw_label)
        if not single_title:
            # Folder-style B-sides under the release itself
            single_title = edition_core or (edition.get("label") or "B-sides")
            edition_core = ""
        elif edition_core.casefold() == single_title.casefold():
            edition_core = ""
        from_label = _from_label(single_title, edition_core or None)
        nav_id = (group.get("navigate_release_id") or "").strip() or None
        nav_band_id = group.get("navigate_band_id")
        source_is_single = group.get("source_is_single")
        source_title = (group.get("source_single_title") or "").strip() or from_label
        date_iso = group.get("date_iso")
        display_date = group.get("display_date")
        for track in group.get("tracks") or []:
            number += 1
            track["number"] = number
            track["from_label"] = from_label
            if nav_id:
                track["navigate_release_id"] = nav_id
            if nav_band_id:
                track["navigate_band_id"] = nav_band_id
            if source_is_single is not None:
                track["source_is_single"] = bool(source_is_single)
            track["source_album_title"] = source_title
            if date_iso:
                track["source_date_iso"] = date_iso
            if display_date:
                track["source_display_date"] = display_date
            flat_tracks.append(track)
    edition["groups"] = [
        {
            "id": f"{edition.get('id') or 'related'}:flat",
            "kind": "flat",
            "label": None,
            "tracks": flat_tracks,
        }
    ]


def _edition_play_paths(editions_out: list[dict]) -> set[str]:
    paths: set[str] = set()
    for edition in editions_out:
        for group in edition.get("groups") or []:
            for track in group.get("tracks") or []:
                paths.add(track.get("play_path") or "")
        for version in edition.get("versions") or []:
            for group in version.get("groups") or []:
                for track in group.get("tracks") or []:
                    paths.add(track.get("play_path") or "")
    paths.discard("")
    return paths


def _bonus_source_title(base_title: str, source_dir: Path, edition_dir: Path) -> str:
    base = (base_title or "").strip() or entry_display_name(source_dir)
    if edition_dir.resolve() == source_dir.resolve():
        return base
    edition_part = _strip_folder_date_prefix(_edition_label(edition_dir))
    if not edition_part or edition_part.casefold() == base.casefold():
        return base
    return f"{base}: {edition_part}"


def _append_bonus_groups(
    db: Session,
    band_id: int,
    host_release_id: str,
    *,
    db_durations: dict[str, float],
    editions_out: list[dict],
) -> None:
    """Append a 'Bonus tracks' edition from DB links (flat Singles / EPs).

    Editions win: tracks already on a host edition are omitted. Nested singles
    (``Singles/{Host Album}/…``) never qualify and are silently dropped.
    """
    from app.release_bonus import is_bonus_source_card, is_flat_single_card, links_for_host

    links = links_for_host(db, band_id, host_release_id)
    if not links:
        return

    seen_paths = _edition_play_paths(editions_out)

    sources: list[tuple[dict, Path, Path, int, str]] = []
    for link in links:
        if (
            link.rbl_bonus_band_id == band_id
            and link.rbl_bonus_release_id == host_release_id
        ):
            continue
        resolved = resolve_release_content(
            db, link.rbl_bonus_band_id, link.rbl_bonus_release_id
        )
        if not resolved:
            continue
        _band, card, src_media_root, src_content = resolved
        if not is_bonus_source_card(card):
            continue
        sources.append(
            (card, src_media_root, src_content, link.rbl_bonus_band_id, link.rbl_bonus_release_id)
        )
    sources.sort(
        key=lambda s: (str(s[0].get("date_iso") or "9999"), str(s[0].get("title") or "").casefold())
    )

    bonus_groups: list[dict] = []
    bonus_artwork: Path | None = None
    bonus_urls: dict[str, str | None] = {}
    bonus_media_root: Path | None = None

    for card, media_root, source_dir, src_band_id, src_release_id in sources:
        source_rel = safe_relative(source_dir, media_root) or source_dir.name
        nav_release_id = (card.get("navigate_release_id") or card.get("id") or "").strip()
        nav_band_id = card.get("navigate_band_id") or src_band_id
        is_single = is_flat_single_card(card)
        source_title = (card.get("title") or "").strip() or _single_title_from_folder(
            source_dir, entry_display_name(source_dir)
        )

        edition_dirs = _list_edition_dirs(source_dir) or [source_dir]
        art_edition = _resolve_standard_edition(source_dir)
        edition_artwork = _standard_artwork_dir(art_edition)
        if edition_artwork and not bonus_artwork:
            bonus_artwork = edition_artwork
            bonus_media_root = media_root
            bonus_urls = _artwork_urls(edition_artwork, media_root)

        seen_titles: set[str] = set()
        for ed_dir in edition_dirs:
            scanned = _scan_resolved_folder(
                ed_dir,
                media_root,
                db_durations=db_durations,
                label=_edition_label(ed_dir),
                kind="flat",
                edition_artwork=edition_artwork,
            )
            tracks: list[dict] = []
            for group in scanned.get("groups") or []:
                for track in group.get("tracks") or []:
                    path = track.get("play_path") or ""
                    if not path or path in seen_paths:
                        continue
                    title_key = (track.get("title") or "").strip().casefold()
                    if title_key and title_key in seen_titles:
                        continue
                    seen_paths.add(path)
                    if title_key:
                        seen_titles.add(title_key)
                    tracks.append(track)
            if not tracks:
                continue
            for i, track in enumerate(tracks, 1):
                track["number"] = i
            date_iso = _edition_date_iso(ed_dir, source_dir) or card.get("date_iso")
            bonus_groups.append(
                {
                    "id": _edition_id(f"bonus:{source_rel}:{ed_dir.name}"),
                    "kind": "single" if is_single else "flat",
                    "label": _edition_label(ed_dir),
                    "single_title": source_title,
                    "date_iso": date_iso,
                    "display_date": format_display_date(date_iso),
                    "source_single_title": _bonus_source_title(
                        source_title, source_dir, ed_dir
                    ),
                    "navigate_release_id": nav_release_id or None,
                    "navigate_band_id": nav_band_id if nav_band_id != band_id else None,
                    "source_is_single": is_single,
                    "disc_url": bonus_urls.get("disc_url"),
                    "tracks": tracks,
                }
            )

    if not bonus_groups:
        return

    if not bonus_urls and bonus_artwork and bonus_media_root:
        bonus_urls = _artwork_urls(bonus_artwork, bonus_media_root)
    bg_layers = [
        u
        for u in (
            bonus_urls.get("cover_inner_url"),
            bonus_urls.get("cover_back_url"),
            bonus_urls.get("cover_front_url"),
        )
        if u
    ]
    edition = {
        "id": _edition_id(f"bonus:{band_id}:{host_release_id}"),
        "label": "Bonus tracks",
        "kind": "bonus",
        "date_iso": None,
        "cover_url": bonus_urls.get("cover_front_url"),
        "cover_back_url": bonus_urls.get("cover_back_url"),
        "cover_animation_url": bonus_urls.get("cover_animation_url"),
        "canvas_url": bonus_urls.get("canvas_url"),
        "disc_url": bonus_urls.get("disc_url"),
        "background_layers": bg_layers,
        "groups": bonus_groups,
    }
    _flatten_related_edition(edition)
    editions_out.append(edition)


def _append_bside_groups(
    db: Session,
    band,
    content: Path,
    media_root: Path,
    *,
    db_durations: dict[str, float],
    release_title: str,
    editions_out: list[dict],
) -> None:
    from app.gallery import _artist_dir

    artist_dir = _artist_dir(media_root, band.bnd_name)
    if not artist_dir:
        return
    singles_cat = _singles_category_dir(artist_dir)
    if not singles_cat:
        return
    parent = _find_singles_parent_folder(
        singles_cat, release_title=release_title, content=content
    )
    if not parent:
        return

    seen_paths: set[str] = set()
    for edition in editions_out:
        for group in edition.get("groups") or []:
            for track in group.get("tracks") or []:
                seen_paths.add(track.get("play_path") or "")

    bside_groups: list[dict] = []
    bside_artwork: Path | None = None
    bside_urls: dict[str, str | None] = {}

    for child in sorted(parent.iterdir(), key=lambda p: p.name.casefold()):
        if not child.is_dir() or child.name.casefold() == ARTWORK_DIR:
            continue
        single_dir = child
        single_rel = safe_relative(single_dir, media_root)
        if not single_rel:
            continue
        navigate_id = release_id_from_path(single_rel)
        edition_dirs = _list_edition_dirs(single_dir)
        if not edition_dirs:
            edition_dirs = [single_dir]
        art_edition = _resolve_standard_edition(single_dir)
        edition_artwork = _standard_artwork_dir(art_edition)
        if edition_artwork and not bside_artwork:
            bside_artwork = edition_artwork
            bside_urls = _artwork_urls(edition_artwork, media_root)

        for ed_dir in edition_dirs:
            scanned = _scan_resolved_folder(
                ed_dir,
                media_root,
                db_durations=db_durations,
                label=_edition_label(ed_dir),
                kind="flat",
                edition_artwork=edition_artwork,
            )
            tracks: list[dict] = []
            for group in scanned.get("groups") or []:
                for track in group.get("tracks") or []:
                    path = track.get("play_path") or ""
                    if not path or path in seen_paths:
                        continue
                    seen_paths.add(path)
                    tracks.append(track)
            if not tracks:
                continue
            for i, track in enumerate(tracks, 1):
                track["number"] = i
            date_iso = _edition_date_iso(ed_dir, single_dir)
            single_title = _single_title_from_folder(
                single_dir, entry_display_name(single_dir)
            )
            group_label = (
                _edition_label(ed_dir) if ed_dir != single_dir else _edition_label(single_dir)
            )
            bside_groups.append(
                {
                    "id": _edition_id(f"{single_rel}:{ed_dir.name}"),
                    "kind": "single",
                    "label": group_label,
                    "single_title": single_title,
                    "date_iso": date_iso,
                    "display_date": format_display_date(date_iso),
                    "source_single_title": _bside_source_title(single_dir, ed_dir),
                    "navigate_release_id": navigate_id,
                    "disc_url": bside_urls.get("disc_url"),
                    "tracks": tracks,
                }
            )

    for child in sorted(content.iterdir(), key=lambda p: p.name.casefold()):
        if not child.is_dir() or child.name.casefold() == ARTWORK_DIR:
            continue
        low = child.name.casefold()
        if not re.search(r"\bb[- ]?sides?\b|\bbonus\b", low):
            continue
        edition_artwork = _find_artwork_subdir(child)
        scanned = _scan_resolved_folder(
            child,
            media_root,
            db_durations=db_durations,
            label=child.name,
            kind="bside",
            edition_artwork=edition_artwork,
        )
        tracks: list[dict] = []
        for group in scanned.get("groups") or []:
            for track in group.get("tracks") or []:
                path = track.get("play_path") or ""
                if not path or path in seen_paths:
                    continue
                seen_paths.add(path)
                tracks.append(track)
        if tracks:
            for i, track in enumerate(tracks, 1):
                track["number"] = i
            bside_groups.append(
                {
                    "id": _edition_id(safe_relative(child, media_root) or child.name),
                    "kind": "folder",
                    "label": child.name,
                    "date_iso": _parse_folder_date(child.name),
                    "disc_url": _artwork_urls(edition_artwork, media_root).get("disc_url")
                    if edition_artwork
                    else None,
                    "tracks": tracks,
                }
            )

    if bside_groups:
        if not bside_urls and bside_artwork:
            bside_urls = _artwork_urls(bside_artwork, media_root)
        bg_layers = [
            u
            for u in (
                bside_urls.get("cover_inner_url"),
                bside_urls.get("cover_back_url"),
                bside_urls.get("cover_front_url"),
            )
            if u
        ]
        edition = {
            "id": _edition_id(f"bsides:{safe_relative(parent, media_root) or parent.name}"),
            "label": "B-sides",
            "kind": "bside",
            "date_iso": None,
            "cover_url": bside_urls.get("cover_front_url"),
            "cover_back_url": bside_urls.get("cover_back_url"),
            "cover_animation_url": bside_urls.get("cover_animation_url"),
            "canvas_url": bside_urls.get("canvas_url"),
            "disc_url": bside_urls.get("disc_url"),
            "background_layers": bg_layers,
            "groups": bside_groups,
        }
        _flatten_related_edition(edition)
        editions_out.append(edition)


def _seed_titles_from_editions(editions_out: list[dict]) -> list[str]:
    titles: list[str] = []
    for edition in editions_out:
        kind = (edition.get("kind") or "edition").casefold()
        if kind in {"bside", "demos", "remixes", "acoustic", "live"}:
            continue
        for group in edition.get("groups") or []:
            for track in group.get("tracks") or []:
                title = (track.get("title") or "").strip()
                if title:
                    titles.append(title)
        for version in edition.get("versions") or []:
            for group in version.get("groups") or []:
                for track in group.get("tracks") or []:
                    title = (track.get("title") or "").strip()
                    if title:
                        titles.append(title)
    return titles


# In-process cache: artist path → (mtime_ns, typed candidates). Avoids re-walking
# the whole artist tree on every release tracklist first paint.
_TYPED_CANDIDATE_CACHE: dict[str, tuple[int, list[tuple]]] = {}


def _typed_candidates_for_artist(artist_dir: Path) -> list[tuple]:
    """Bracketed Demo/Remix/Acoustic/Live audio only — skip clean studio files.

    Walks Audio category folders only (not Gallery/Video/Library) and caches
    by a cheap fingerprint so first paint after process start is the only
    full scan for that artist.
    """
    from app.band_library import AUDIO_CATEGORIES, AUDIO_EXTS, _audio_root
    from app.gallery import _resolve_child_dir
    from app.release_track_extras import _normalize_title as _xt_normalize_title
    from app.release_track_extras import _of_title_from_parts, _split_bracket_parts

    audio_root = _audio_root(artist_dir)
    # Fingerprint category folder mtimes (nested file adds update parent dirs
    # inconsistently; stamp each category root + artist root).
    stamp = 0
    cat_dirs: list[Path] = []
    for folder_name in AUDIO_CATEGORIES.values():
        cat_dir = _resolve_child_dir(audio_root, folder_name)
        if not cat_dir.is_dir():
            continue
        cat_dirs.append(cat_dir)
        try:
            stamp ^= cat_dir.stat().st_mtime_ns
        except OSError:
            pass
    try:
        stamp ^= artist_dir.stat().st_mtime_ns
    except OSError:
        pass

    cache_key = str(artist_dir.resolve()) if artist_dir.exists() else str(artist_dir)
    cached = _TYPED_CANDIDATE_CACHE.get(cache_key)
    if cached and cached[0] == stamp:
        return cached[1]

    out: list[tuple] = []
    for cat_dir in cat_dirs:
        try:
            walker = cat_dir.rglob("*")
        except OSError:
            continue
        for audio_file in walker:
            # Fast rejects before any stat / title parsing.
            if "[" not in audio_file.name:
                continue
            if audio_file.suffix.lower() not in AUDIO_EXTS:
                continue
            try:
                if not audio_file.is_file():
                    continue
            except OSError:
                continue
            file_title = _track_title_from_filename(audio_file)
            _, parts = _split_bracket_parts(file_title)
            if not parts:
                continue
            section = _typed_section_key(parts)
            if not section:
                continue
            out.append(
                (
                    audio_file,
                    file_title,
                    _xt_normalize_title(file_title),
                    _of_title_from_parts(parts),
                    section,
                )
            )
    _TYPED_CANDIDATE_CACHE[cache_key] = (stamp, out)
    if len(_TYPED_CANDIDATE_CACHE) > 64:
        # Drop an arbitrary old entry to bound memory.
        _TYPED_CANDIDATE_CACHE.pop(next(iter(_TYPED_CANDIDATE_CACHE)), None)
    return out


def _append_typed_version_sections(
    db: Session,
    band,
    media_root: Path,
    *,
    db_durations: dict[str, float],
    editions_out: list[dict],
) -> None:
    """Empty-hidden Demos / Remixes / Acoustic / Live indexes for songs on this release.

    Optimized for first paint: only scans bracket-tagged files, skips mutagen /
    full playback-art resolution, and skips whole-DB title-alias adjacency.
    """
    from app.gallery import _artist_dir
    from app.release_track_extras import (
        _normalize_title as _xt_normalize_title,
        _version_source_context,
    )

    seed_titles = _seed_titles_from_editions(editions_out)
    if not seed_titles:
        return
    artist_dir = _artist_dir(media_root, band.bnd_name)
    if not artist_dir:
        return

    candidates = _typed_candidates_for_artist(artist_dir)
    if not candidates:
        return

    seed_keys = {_xt_normalize_title(t) for t in seed_titles if _xt_normalize_title(t)}
    if not seed_keys:
        return

    # Light work-key expansion via [of …] links among candidates only (no DB scan).
    work_keys = set(seed_keys)
    changed = True
    while changed:
        changed = False
        for _path, _title, norm, of_norm, _section in candidates:
            if norm in work_keys and of_norm and of_norm not in work_keys:
                work_keys.add(of_norm)
                changed = True
            if of_norm and of_norm in work_keys and norm not in work_keys:
                work_keys.add(norm)
                changed = True

    buckets: dict[str, list[dict]] = {key: [] for key, _ in TYPED_SECTION_META}
    seen_in_bucket: dict[str, set[str]] = {key: set() for key, _ in TYPED_SECTION_META}

    for audio_file, file_title, norm, of_norm, section in candidates:
        if norm not in work_keys and (not of_norm or of_norm not in work_keys):
            continue
        play_path = safe_relative(audio_file, media_root)
        if not play_path or play_path in seen_in_bucket[section]:
            continue
        seen_in_bucket[section].add(play_path)

        # Cheap track payload — db duration only (no mutagen); cover from source ctx.
        duration_sec = db_durations.get(norm)
        album_title, edition_title, album_path, cover_url, date_iso = _version_source_context(
            audio_file, media_root
        )
        release_title = (album_title or "").strip()
        from_label = _from_label(release_title, edition_title)
        navigate_id = release_id_from_path(album_path) if album_path else None
        track = {
            "id": _track_id(play_path),
            "number": len(buckets[section]) + 1,
            "title": display_track_title_from_path(audio_file) or file_title,
            "play_path": play_path,
            "duration_sec": duration_sec,
            "duration": _format_duration(duration_sec),
            "has_lrc": False,
            "has_synced_lrc": False,
            "is_link": False,
            "is_exclusive": False,
            "cover_url": cover_url,
            "from_label": from_label,
            "source_album_title": (
                f"{release_title}: {edition_title}"
                if release_title
                and edition_title
                and not _is_standard_edition_label(edition_title)
                and edition_title.casefold() != release_title.casefold()
                else release_title or from_label
            ),
            "navigate_release_id": navigate_id,
            "navigate_band_id": band.bnd_id,
            "source_date_iso": date_iso,
            "source_display_date": format_display_date(date_iso),
            "background_layers": [cover_url] if cover_url else [],
        }
        buckets[section].append(track)

    for key, label in TYPED_SECTION_META:
        tracks = buckets[key]
        if not tracks:
            continue
        for i, track in enumerate(tracks, 1):
            track["number"] = i
        cover = tracks[0].get("cover_url")
        editions_out.append(
            {
                "id": _edition_id(f"typed:{key}:{band.bnd_id}"),
                "label": label,
                "kind": key,
                "date_iso": None,
                "cover_url": cover,
                "cover_back_url": None,
                "cover_animation_url": None,
                "canvas_url": None,
                "disc_url": None,
                "background_layers": tracks[0].get("background_layers") or [],
                "groups": [
                    {
                        "id": _edition_id(f"typed:{key}:flat"),
                        "kind": "flat",
                        "label": None,
                        "tracks": tracks,
                    }
                ],
            }
        )


def _build_live_performance_track(
    *,
    video_row: dict,
    media_root: Path,
    number: int,
) -> dict | None:
    from urllib.parse import quote

    from app.media_item_overview import _video_duration_sec
    from app.media_paths import path_to_local_file

    play_path = (video_row.get("play_path") or "").strip().replace("\\", "/")
    if not play_path:
        return None
    title = (video_row.get("title") or "").strip()
    if not title:
        return None
    date_iso = (video_row.get("date_iso") or "").strip() or None
    display_date = (video_row.get("display_date") or "").strip() or format_display_date(
        date_iso
    )
    open_url = video_row.get("open_url")
    if not open_url:
        open_url = f"/api/media/file?path={quote(play_path, safe='/')}"
    video_file = path_to_local_file(play_path)
    duration_sec = None
    if video_file and video_file.is_file():
        duration_sec = _video_duration_sec(video_file)
    return {
        "id": _track_id(f"live-perf:{play_path}"),
        "number": number,
        "title": title,
        "play_path": play_path,
        "duration_sec": duration_sec,
        "duration": _format_duration(duration_sec) if duration_sec is not None else None,
        "has_lrc": False,
        "has_synced_lrc": False,
        "is_link": False,
        "is_video": True,
        "is_live_performance": True,
        "is_exclusive": False,
        "open_url": open_url,
        "source_date_iso": date_iso,
        "source_display_date": display_date,
        "cover_url": None,
        "cover_animation_url": None,
        "canvas_url": None,
        "disc_url": None,
        "background_layers": [],
    }


def _attach_live_performance_videos(
    editions: list[dict],
    *,
    band_name: str,
    media_root: Path,
    release_title: str,
    release_content: Path,
) -> None:
    from app.artist_video_collection import match_live_performances_for_release

    release_date = _parse_folder_date(release_content.name) or _parse_folder_date(
        entry_display_name(release_content)
    )
    matches = match_live_performances_for_release(
        band_name=band_name,
        media_root=media_root,
        release_title=release_title,
        release_date_iso=release_date,
    )
    if not matches:
        # Retry with folder title (may include [Unofficial] which matcher strips)
        folder_title = _album_title_from_folder(release_content.name)
        if folder_title and folder_title != release_title:
            matches = match_live_performances_for_release(
                band_name=band_name,
                media_root=media_root,
                release_title=folder_title,
                release_date_iso=release_date,
            )
    if not matches or not editions:
        return

    # Append after the last track of the last group in the last edition.
    edition = editions[-1]
    groups = edition.get("groups") or []
    if not groups:
        return
    group = groups[-1]
    tracks = group.get("tracks") or []
    last_num = 0
    for track in tracks:
        try:
            last_num = max(last_num, int(track.get("number") or 0))
        except (TypeError, ValueError):
            continue
    next_num = last_num + 1
    for row in matches:
        video_track = _build_live_performance_track(
            video_row=row,
            media_root=media_root,
            number=next_num,
        )
        if not video_track:
            continue
        tracks.append(video_track)
        next_num += 1
    group["tracks"] = tracks


def build_release_tracklist(
    db: Session,
    band_id: int,
    release_id: str,
) -> dict | None:
    resolved = resolve_release_content(db, band_id, release_id)
    if not resolved:
        return None
    band, card, media_root, content = resolved
    db_durations = _db_duration_map(db)
    release_title = card.get("title") or _album_title_from_folder(content.name)
    art_ctx = PlaybackArtContext(
        release_content=content,
        release_title=release_title,
        band_name=band.bnd_name,
    )

    editions_out: list[dict] = []
    category = card.get("category") or ""
    flat_compilation = _is_flat_compilation(content, category)

    if flat_compilation:
        flat = _build_flat_compilation_edition(
            db,
            band,
            band_id,
            content,
            media_root,
            db_durations=db_durations,
            art_ctx=art_ctx,
        )
        if flat:
            editions_out.append(flat)
    else:
        edition_dirs = _list_edition_dirs(content)
        for edition_dir in edition_dirs:
            rel = safe_relative(edition_dir, media_root) or edition_dir.name
            label = _edition_label(edition_dir)
            versions = _build_edition_versions(
                edition_dir,
                media_root,
                db_durations=db_durations,
                art_ctx=art_ctx,
                db=db,
                band_id=band_id,
            )
            if versions:
                default = versions[0]
                editions_out.append(
                    {
                        "id": _edition_id(rel),
                        "label": label,
                        "kind": "edition",
                        "date_iso": _parse_folder_date(edition_dir.name),
                        "display_date": format_display_date(
                            _parse_folder_date(edition_dir.name)
                        ),
                        "folder_path": rel,
                        "cover_url": default.get("cover_url"),
                        "cover_back_url": default.get("cover_back_url"),
                        "cover_animation_url": default.get("cover_animation_url"),
                        "canvas_url": default.get("canvas_url"),
                        "disc_url": default.get("disc_url"),
                        "background_layers": default.get("background_layers") or [],
                        "groups": default.get("groups") or [],
                        "versions": versions,
                    }
                )
                continue

            edition_artwork = _find_artwork_subdir(edition_dir)
            if not edition_artwork:
                from app.release_versions import resolve_artwork_dir_preferring_cd_version

                edition_artwork = resolve_artwork_dir_preferring_cd_version(edition_dir)
            urls = _artwork_urls(edition_artwork, media_root) if edition_artwork else {}
            scanned = _scan_resolved_folder(
                edition_dir,
                media_root,
                db_durations=db_durations,
                label=label,
                kind="edition",
                edition_artwork=edition_artwork,
                art_ctx=art_ctx,
                db=db,
                band_id=band_id,
            )
            groups = _dedupe_tracks(scanned.get("groups") or [])
            if groups:
                bg_layers = [
                    u
                    for u in (
                        urls.get("cover_inner_url"),
                        urls.get("cover_back_url"),
                        urls.get("cover_front_url"),
                    )
                    if u
                ]
                editions_out.append(
                    {
                        "id": _edition_id(rel),
                        "label": label,
                        "kind": "edition",
                        "date_iso": _parse_folder_date(edition_dir.name),
                        "display_date": format_display_date(
                            _parse_folder_date(edition_dir.name)
                        ),
                        "folder_path": rel,
                        "cover_url": urls.get("cover_front_url"),
                        "cover_back_url": urls.get("cover_back_url"),
                        "cover_animation_url": urls.get("cover_animation_url"),
                        "canvas_url": urls.get("canvas_url"),
                        "disc_url": urls.get("disc_url"),
                        "background_layers": bg_layers,
                        "groups": groups,
                    }
                )

    _append_bonus_groups(
        db,
        band_id,
        card.get("id") or release_id,
        db_durations=db_durations,
        editions_out=editions_out,
    )
    _append_bside_groups(
        db,
        band,
        content,
        media_root,
        db_durations=db_durations,
        release_title=release_title,
        editions_out=editions_out,
    )
    _append_typed_version_sections(
        db,
        band,
        media_root,
        db_durations=db_durations,
        editions_out=editions_out,
    )

    if _content_has_top_lnks(content) and not flat_compilation:
        _append_lnk_editions(
            db,
            band,
            band_id,
            content,
            media_root,
            db_durations=db_durations,
            art_ctx=art_ctx,
            editions_out=editions_out,
        )

    if not editions_out:
        return None

    if category == "live_albums":
        _attach_live_performance_videos(
            editions_out,
            band_name=band.bnd_name,
            media_root=media_root,
            release_title=release_title,
            release_content=content,
        )

    attach_release_youtube_urls(
        db,
        band_id,
        editions_out,
        media_root=media_root,
        release_content=content,
        release_title=release_title,
        band_name=band.bnd_name,
    )
    _attach_has_lrc(db, editions_out)

    return {
        "release_id": card.get("id") or release_id,
        "title": card.get("title") or _album_title_from_folder(content.name),
        "artist_name": band.bnd_name,
        "editions": editions_out,
    }
