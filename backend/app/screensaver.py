"""Idle screensaver slide playlists (lightweight, scoped by route)."""
from __future__ import annotations

import random
import re
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.artwork_stems import VIDEO_EXTS
from app.config import settings
from app.gallery import (
    IMAGE_EXTS,
    _artist_dir,
    _gallery_subdir,
    _list_era_brands,
    _media_url,
    _pick_brand_for_year,
)
from app.models import Band

POOL_LIMIT = 12
MAX_MEDIA_PER_ENTITY = 6

_SKIP_DIR = frozenset(
    {
        "exclusive",
        "library",
        "episodes",
        "node_modules",
        ".git",
        "files",
        "video",
        "audio",
    }
)
_ARTWORK_NAMES = frozenset({"[artwork]", "artwork"})
_GALLERY_NAMES = frozenset({"gallery", "covers"})


def _stem_prefix_matches(
    folder: Path,
    prefixes: tuple[str, ...],
    *,
    allow_video: bool = True,
    allow_image: bool = True,
) -> list[Path]:
    if not folder.is_dir():
        return []
    wants = tuple(p.casefold() for p in prefixes)
    exts: set[str] = set()
    if allow_image:
        exts |= IMAGE_EXTS
    if allow_video:
        exts |= VIDEO_EXTS
    out: list[Path] = []
    try:
        children = list(folder.iterdir())
    except OSError:
        return []
    for path in children:
        if not path.is_file():
            continue
        if path.suffix.lower() not in exts:
            continue
        name = path.name.casefold()
        if "_small" in name:
            continue
        stem = path.stem.casefold()
        if any(stem == w or stem.startswith(w + " ") or stem.startswith(w + "-") for w in wants):
            out.append(path)
    return sorted(out, key=lambda p: p.name.casefold())


def _exact_stem_file(folder: Path, stem: str) -> Path | None:
    hits = _stem_prefix_matches(
        folder, (stem,), allow_video=False, allow_image=True
    )
    want = stem.casefold()
    for h in hits:
        if h.stem.casefold() == want:
            return h
    return None


def _collect_search_dirs(root: Path) -> list[Path]:
    """[Artwork] and Gallery(/Covers) under a franchise/leaf/release folder."""
    found: list[Path] = []
    if not root.is_dir():
        return found

    def maybe_add(p: Path) -> None:
        if p.is_dir() and p not in found:
            found.append(p)

    for name in ("[Artwork]", "Artwork"):
        maybe_add(root / name)
    for name in ("Gallery", "gallery"):
        g = root / name
        if g.is_dir():
            maybe_add(g)
            maybe_add(g / "Covers")
            maybe_add(g / "covers")
    return found


def _iter_nested_artwork(release_or_artist: Path, *, max_depth: int = 6) -> list[Path]:
    found: list[Path] = []

    def walk(dir_path: Path, depth: int) -> None:
        if depth > max_depth:
            return
        try:
            children = list(dir_path.iterdir())
        except OSError:
            return
        for child in children:
            if not child.is_dir():
                continue
            cf = child.name.casefold()
            if cf in _SKIP_DIR or "exclusive" in cf:
                continue
            if cf in _ARTWORK_NAMES:
                found.append(child)
                # Also Gallery under artwork parent
                continue
            if cf in _GALLERY_NAMES:
                found.append(child)
                covers = child / "Covers"
                if covers.is_dir():
                    found.append(covers)
                continue
            walk(child, depth + 1)

    walk(release_or_artist, 0)
    return found


def _pick_motion_or_still(
    folders: list[Path],
    *,
    portrait: bool,
    prefer_photo: bool,
) -> list[Path]:
    """Visualizer/Canvas globs first, then orientation stills."""
    motion_prefix = "photo - canvas" if (prefer_photo and portrait) else (
        "photo - visualizer" if prefer_photo else (
            "cover - canvas" if portrait else "cover - visualizer"
        )
    )
    # Also accept Cover/Photo paired with the other family as secondary prefixes.
    if prefer_photo:
        motion_prefixes = (
            ("photo - canvas", "cover - canvas")
            if portrait
            else ("photo - visualizer", "cover - visualizer")
        )
        still_stem = "photo - portrait" if portrait else "photo - landscape"
        still_alt = "cover - portrait" if portrait else "cover - landscape"
    else:
        motion_prefixes = (
            ("cover - canvas",)
            if portrait
            else ("cover - visualizer",)
        )
        still_stem = "cover - portrait" if portrait else "cover - landscape"
        still_alt = "photo - portrait" if portrait else "photo - landscape"

    motion: list[Path] = []
    for folder in folders:
        for pref in motion_prefixes:
            motion.extend(_stem_prefix_matches(folder, (pref,), allow_video=True, allow_image=True))
    if motion:
        return motion[:MAX_MEDIA_PER_ENTITY]

    stills: list[Path] = []
    for folder in folders:
        for stem in (still_stem, still_alt):
            stills.extend(
                _stem_prefix_matches(
                    folder, (stem,), allow_video=False, allow_image=True
                )
            )
    # Deduplicate while preserving order
    seen: set[str] = set()
    unique: list[Path] = []
    for p in stills:
        key = p.as_posix().casefold()
        if key in seen:
            continue
        seen.add(key)
        unique.append(p)
    return unique[:MAX_MEDIA_PER_ENTITY]


def _branding_for_artist(
    artist_name: str,
    media_root: Path,
    *,
    year: int | None = None,
) -> tuple[str | None, str | None, str]:
    artist_dir = _artist_dir(media_root, artist_name)
    label = artist_name
    if not artist_dir:
        return None, None, label
    brands = _list_era_brands(_gallery_subdir(artist_dir, "Branding"))
    y = year or 2000
    icon = _pick_brand_for_year(brands, y, "icon", seed=artist_name)
    logo = _pick_brand_for_year(brands, y, "logo", seed=artist_name)
    if not icon and not logo and brands:
        # Any non-collapsed icon/logo
        from app.gallery import _brands_of_kind

        icons = _brands_of_kind(brands, "icon", collapsed=False)
        logos = _brands_of_kind(brands, "logo", collapsed=False)
        icon = icons[0] if icons else None
        logo = logos[0] if logos else None
    return (
        _media_url(icon.path, media_root) if icon else None,
        _media_url(logo.path, media_root) if logo else None,
        label,
    )


def _slide(
    path: Path,
    media_root: Path,
    *,
    icon_url: str | None,
    logo_url: str | None,
    label: str,
    module: str,
) -> dict:
    ext = path.suffix.lower()
    kind = "video" if ext in VIDEO_EXTS else "image"
    return {
        "id": path.as_posix(),
        "url": _media_url(path, media_root),
        "kind": kind,
        "label": label,
        "icon_url": icon_url,
        "logo_url": logo_url,
        "module": module,
        "filename": path.name,
    }


def _music_artist_release_dirs(artist_dir: Path) -> list[Path]:
    """Top-level category folders → release folders (and singles nests)."""
    cats = (
        "Albums",
        "Extended Plays",
        "Compilations",
        "Remixes",
        "Demos",
        "Live Albums",
        "Soundtracks",
        "Singles",
        "Audio",
    )
    releases: list[Path] = []
    for cat in cats:
        cdir = artist_dir / cat
        if not cdir.is_dir():
            continue
        try:
            children = [p for p in cdir.iterdir() if p.is_dir()]
        except OSError:
            continue
        for child in children:
            releases.append(child)
            # Singles often nest dated editions
            try:
                nested = [p for p in child.iterdir() if p.is_dir()]
            except OSError:
                nested = []
            for n in nested:
                if n.name.casefold() in _ARTWORK_NAMES | _GALLERY_NAMES | _SKIP_DIR:
                    continue
                releases.append(n)
    return releases


def _media_candidates_for_artist(
    artist_dir: Path,
    *,
    portrait: bool,
) -> list[Path]:
    releases = _music_artist_release_dirs(artist_dir)
    # Also artist-level Gallery / [Artwork]
    roots = list(releases) + [artist_dir]
    found: list[Path] = []
    seen: set[str] = set()
    for rel in roots:
        folders = _collect_search_dirs(rel) + _iter_nested_artwork(rel, max_depth=4)
        hits = _pick_motion_or_still(folders, portrait=portrait, prefer_photo=True)
        for hit in hits:
            key = hit.as_posix().casefold()
            if key in seen:
                continue
            seen.add(key)
            found.append(hit)
    random.shuffle(found)
    return found


def _one_media_for_artist(
    artist_dir: Path,
    media_root: Path,
    *,
    portrait: bool,
    exclude: set[str] | None = None,
) -> Path | None:
    del media_root  # unused; kept for call-site symmetry
    skip = exclude or set()
    for hit in _media_candidates_for_artist(artist_dir, portrait=portrait):
        if hit.as_posix().casefold() in skip:
            continue
        return hit
    return None


def playlist_music_home(
    db: Session,
    media_root: Path,
    *,
    portrait: bool,
    nsfw_unlocked: bool,
    limit: int = POOL_LIMIT,
) -> list[dict]:
    bands = list(db.scalars(select(Band).order_by(Band.bnd_name)).all())
    random.shuffle(bands)
    slides: list[dict] = []
    used_paths: set[str] = set()

    def try_add(band: Band) -> bool:
        if len(slides) >= limit:
            return False
        name = (band.bnd_name or "").strip()
        if not name:
            return False
        artist_dir = _artist_dir(media_root, name)
        if not artist_dir:
            return False
        media = _one_media_for_artist(
            artist_dir, media_root, portrait=portrait, exclude=used_paths
        )
        if not media:
            return False
        key = media.as_posix().casefold()
        if "exclusive" in key and not nsfw_unlocked:
            return False
        used_paths.add(key)
        icon, logo, label = _branding_for_artist(name, media_root)
        slides.append(
            _slide(
                media,
                media_root,
                icon_url=icon,
                logo_url=logo,
                label=label,
                module="music",
            )
        )
        return True

    # Pass 1: one slide per artist
    for band in bands:
        if len(slides) >= limit:
            break
        try_add(band)

    # Pass 2: pad pool when the library is thin (few artists with art)
    if len(slides) < limit:
        random.shuffle(bands)
        for band in bands:
            if len(slides) >= limit:
                break
            try_add(band)

    return slides


def playlist_music_artist(
    db: Session,
    media_root: Path,
    band_id: int,
    *,
    portrait: bool,
    nsfw_unlocked: bool,
) -> list[dict]:
    band = db.get(Band, band_id)
    if not band or not band.bnd_name:
        return []
    name = band.bnd_name.strip()
    artist_dir = _artist_dir(media_root, name)
    if not artist_dir:
        return []
    icon, logo, label = _branding_for_artist(name, media_root)
    slides: list[dict] = []
    releases = _music_artist_release_dirs(artist_dir)
    random.shuffle(releases)
    for rel in releases:
        folders = _collect_search_dirs(rel) + _iter_nested_artwork(rel, max_depth=4)
        hits = _pick_motion_or_still(folders, portrait=portrait, prefer_photo=True)
        for hit in hits:
            if "exclusive" in hit.as_posix().casefold() and not nsfw_unlocked:
                continue
            slides.append(
                _slide(
                    hit,
                    media_root,
                    icon_url=icon,
                    logo_url=logo,
                    label=label,
                    module="music",
                )
            )
            if len(slides) >= POOL_LIMIT * 2:
                return slides
    return slides


def playlist_music_artist_releases(
    db: Session,
    media_root: Path,
    band_id: int,
    *,
    portrait: bool,
    nsfw_unlocked: bool,
) -> list[dict]:
    """Cover motion/stills across the artist's releases (release-page scope)."""
    band = db.get(Band, band_id)
    if not band or not band.bnd_name:
        return []
    name = band.bnd_name.strip()
    artist_dir = _artist_dir(media_root, name)
    if not artist_dir:
        return []
    icon, logo, label = _branding_for_artist(name, media_root)
    slides: list[dict] = []
    releases = _music_artist_release_dirs(artist_dir)
    random.shuffle(releases)
    for rel in releases:
        folders = _collect_search_dirs(rel) + _iter_nested_artwork(rel, max_depth=4)
        hits = _pick_motion_or_still(folders, portrait=portrait, prefer_photo=False)
        if not hits:
            continue
        hit = random.choice(hits)
        if "exclusive" in hit.as_posix().casefold() and not nsfw_unlocked:
            continue
        # Prefer release folder title as label when distinct
        rel_label = re.sub(r"^\d{4}(\.\d{2}(\.\d{2})?)?\.\s*", "", rel.name).strip() or label
        slides.append(
            _slide(
                hit,
                media_root,
                icon_url=icon,
                logo_url=logo,
                label=rel_label,
                module="music",
            )
        )
        if len(slides) >= POOL_LIMIT:
            break
    return slides


def _scan_letter_module_leaves(
    module_root: Path,
    media_root: Path,
    *,
    module: str,
    portrait: bool,
    nsfw_unlocked: bool,
    limit: int,
    franchise_name: str | None = None,
) -> list[dict]:
    """Series/Movies/Books style: Module/{Letter}/{Franchise}/{Leaf}."""
    if not module_root.is_dir():
        return []
    slides: list[dict] = []
    try:
        letters = [p for p in module_root.iterdir() if p.is_dir()]
    except OSError:
        return []
    random.shuffle(letters)
    entities: list[tuple[Path, Path]] = []  # (franchise, leaf_or_fran)
    for letter in letters:
        try:
            franchises = [p for p in letter.iterdir() if p.is_dir()]
        except OSError:
            continue
        for fran in franchises:
            if franchise_name and fran.name.casefold() != franchise_name.casefold():
                continue
            try:
                kids = [p for p in fran.iterdir() if p.is_dir()]
            except OSError:
                kids = []
            leaves = [
                k
                for k in kids
                if k.name.casefold()
                not in _ARTWORK_NAMES
                | _GALLERY_NAMES
                | _SKIP_DIR
                | {"seasons", "episodes"}
            ]
            if leaves:
                for leaf in leaves:
                    entities.append((fran, leaf))
            else:
                entities.append((fran, fran))
    random.shuffle(entities)
    seen_labels: set[str] = set()
    for fran, leaf in entities:
        if len(slides) >= limit:
            break
        label = leaf.name if leaf != fran else fran.name
        label = re.sub(r"^\d{4}(\.\d{2}(\.\d{2})?)?\.\s*", "", label).strip() or label
        # 1 per franchise/leaf title on home
        key = label.casefold()
        if key in seen_labels and franchise_name is None:
            continue
        folders = _collect_search_dirs(leaf) + _collect_search_dirs(fran)
        if "exclusive" in leaf.as_posix().casefold() and not nsfw_unlocked:
            continue
        hits = _pick_motion_or_still(folders, portrait=portrait, prefer_photo=False)
        if not hits:
            continue
        hit = random.choice(hits)
        if "exclusive" in hit.as_posix().casefold() and not nsfw_unlocked:
            continue
        # Branding from franchise [Artwork]/Branding or leaf
        icon_url = logo_url = None
        for brand_root in (fran, leaf):
            branding = brand_root / "[Artwork]" / "Branding"
            if not branding.is_dir():
                branding = brand_root / "Gallery" / "Branding"
            if branding.is_dir():
                brands = _list_era_brands(branding)
                if brands:
                    icon = _pick_brand_for_year(brands, 2000, "icon", seed=label)
                    logo = _pick_brand_for_year(brands, 2000, "logo", seed=label)
                    icon_url = _media_url(icon.path, media_root) if icon else None
                    logo_url = _media_url(logo.path, media_root) if logo else None
                    break
            # Fallback Logo.png / Icon.png in artwork
            art = brand_root / "[Artwork]"
            if art.is_dir():
                logo_f = _exact_stem_file(art, "logo")
                icon_f = _exact_stem_file(art, "icon")
                if logo_f or icon_f:
                    logo_url = _media_url(logo_f, media_root) if logo_f else None
                    icon_url = _media_url(icon_f, media_root) if icon_f else None
                    break
        slides.append(
            _slide(
                hit,
                media_root,
                icon_url=icon_url,
                logo_url=logo_url,
                label=label,
                module=module,
            )
        )
        seen_labels.add(key)
    return slides


def _scan_games(
    media_root: Path,
    *,
    portrait: bool,
    nsfw_unlocked: bool,
    limit: int,
    franchise_name: str | None = None,
) -> list[dict]:
    games = media_root / "Games"
    if not games.is_dir():
        return []
    slides: list[dict] = []
    try:
        platforms = [p for p in games.iterdir() if p.is_dir()]
    except OSError:
        return []
    entities: list[tuple[Path, Path]] = []
    for plat in platforms:
        try:
            letters = [p for p in plat.iterdir() if p.is_dir()]
        except OSError:
            continue
        for letter in letters:
            try:
                frans = [p for p in letter.iterdir() if p.is_dir()]
            except OSError:
                continue
            for fran in frans:
                if franchise_name and fran.name.casefold() != franchise_name.casefold():
                    continue
                try:
                    leaves = [
                        p
                        for p in fran.iterdir()
                        if p.is_dir()
                        and p.name.casefold()
                        not in _ARTWORK_NAMES | _GALLERY_NAMES | _SKIP_DIR
                    ]
                except OSError:
                    leaves = []
                if leaves:
                    for leaf in leaves:
                        entities.append((fran, leaf))
                else:
                    entities.append((fran, fran))
    random.shuffle(entities)
    seen: set[str] = set()
    for fran, leaf in entities:
        if len(slides) >= limit:
            break
        label = re.sub(
            r"^\d{4}(\.\d{2}(\.\d{2})?)?\.\s*", "", leaf.name
        ).strip() or leaf.name
        if franchise_name is None and label.casefold() in seen:
            continue
        folders = _collect_search_dirs(leaf) + _collect_search_dirs(fran)
        hits = _pick_motion_or_still(folders, portrait=portrait, prefer_photo=False)
        if not hits:
            continue
        hit = random.choice(hits)
        if "exclusive" in hit.as_posix().casefold() and not nsfw_unlocked:
            continue
        icon_url = logo_url = None
        art = fran / "[Artwork]"
        if art.is_dir():
            logo_f = _exact_stem_file(art, "logo")
            icon_f = _exact_stem_file(art, "icon")
            logo_url = _media_url(logo_f, media_root) if logo_f else None
            icon_url = _media_url(icon_f, media_root) if icon_f else None
        slides.append(
            _slide(
                hit,
                media_root,
                icon_url=icon_url,
                logo_url=logo_url,
                label=label,
                module="games",
            )
        )
        seen.add(label.casefold())
    return slides


def _scan_photos_files(
    root: Path,
    media_root: Path,
    *,
    module: str,
    nsfw_unlocked: bool,
    limit: int,
) -> list[dict]:
    if not root.is_dir():
        return []
    files: list[Path] = []

    def walk(dir_path: Path, depth: int) -> None:
        if depth > 8 or len(files) >= limit * 8:
            return
        try:
            children = list(dir_path.iterdir())
        except OSError:
            return
        for child in children:
            cf = child.name.casefold()
            if child.is_dir():
                if cf == "exclusive" and not nsfw_unlocked:
                    continue
                if cf in {".git", "node_modules"}:
                    continue
                walk(child, depth + 1)
                continue
            if child.suffix.lower() not in IMAGE_EXTS | VIDEO_EXTS:
                continue
            if "_small" in cf:
                continue
            if "exclusive" in child.as_posix().casefold() and not nsfw_unlocked:
                continue
            files.append(child)

    walk(root, 0)
    random.shuffle(files)
    slides: list[dict] = []
    for path in files:
        if len(slides) >= limit:
            break
        slides.append(
            _slide(
                path,
                media_root,
                icon_url=None,
                logo_url=None,
                label=path.stem,
                module=module,
            )
        )
    return slides


def _scan_hobbies(
    media_root: Path,
    *,
    portrait: bool,
    limit: int,
) -> list[dict]:
    hobbies = media_root / "Hobbies"
    if not hobbies.is_dir():
        return []
    try:
        collections = [p for p in hobbies.iterdir() if p.is_dir()]
    except OSError:
        return []
    random.shuffle(collections)
    slides: list[dict] = []
    for col in collections:
        if len(slides) >= limit:
            break
        folders = [col]
        hits = _pick_motion_or_still(folders, portrait=portrait, prefer_photo=False)
        if not hits:
            # Fallback Cover - Landscape/Portrait already tried; try any Cover
            cover = _exact_stem_file(col, "cover - front") or _exact_stem_file(
                col, "cover"
            )
            hits = [cover] if cover else []
        if not hits:
            continue
        hit = random.choice(hits)
        logo_f = _exact_stem_file(col, "logo")
        icon_f = _exact_stem_file(col, "icon")
        slides.append(
            _slide(
                hit,
                media_root,
                icon_url=_media_url(icon_f, media_root) if icon_f else None,
                logo_url=_media_url(logo_f, media_root) if logo_f else None,
                label=col.name,
                module="hobbies",
            )
        )
    return slides


def build_screensaver_playlist(
    db: Session,
    *,
    module: str,
    scope: str,
    portrait: bool,
    nsfw_unlocked: bool,
    band_id: int | None = None,
    franchise: str | None = None,
    limit: int = POOL_LIMIT,
) -> list[dict]:
    root = Path(settings.media_root) if settings.media_root else None
    if not root or not root.is_dir():
        return []
    mod = (module or "").casefold()
    sc = (scope or "home").casefold()

    if mod == "music":
        if sc in {"artist", "band"} and band_id:
            return playlist_music_artist(
                db, root, band_id, portrait=portrait, nsfw_unlocked=nsfw_unlocked
            )
        if sc in {"release", "releases"} and band_id:
            return playlist_music_artist_releases(
                db, root, band_id, portrait=portrait, nsfw_unlocked=nsfw_unlocked
            )
        return playlist_music_home(
            db, root, portrait=portrait, nsfw_unlocked=nsfw_unlocked, limit=limit
        )

    if mod == "series":
        return _scan_letter_module_leaves(
            root / "Series",
            root,
            module="series",
            portrait=portrait,
            nsfw_unlocked=nsfw_unlocked,
            limit=limit,
            franchise_name=franchise if sc in {"franchise", "universe", "leaf", "series"} else None,
        )
    if mod == "movies":
        return _scan_letter_module_leaves(
            root / "Movies",
            root,
            module="movies",
            portrait=portrait,
            nsfw_unlocked=nsfw_unlocked,
            limit=limit,
            franchise_name=franchise if sc in {"franchise", "universe", "leaf", "movie"} else None,
        )
    if mod == "books":
        return _scan_letter_module_leaves(
            root / "Books",
            root,
            module="books",
            portrait=portrait,
            nsfw_unlocked=nsfw_unlocked,
            limit=limit,
            franchise_name=franchise if sc in {"franchise", "universe", "leaf", "book"} else None,
        )
    if mod == "games":
        return _scan_games(
            root,
            portrait=portrait,
            nsfw_unlocked=nsfw_unlocked,
            limit=limit,
            franchise_name=franchise if sc in {"franchise", "universe", "leaf", "game"} else None,
        )
    if mod == "photos":
        return _scan_photos_files(
            root / "Photos",
            root,
            module="photos",
            nsfw_unlocked=nsfw_unlocked,
            limit=limit,
        )
    if mod == "files":
        return _scan_photos_files(
            root / "Files",
            root,
            module="files",
            nsfw_unlocked=nsfw_unlocked,
            limit=limit,
        )
    if mod == "hobbies":
        return _scan_hobbies(root, portrait=portrait, limit=limit)
    return []
