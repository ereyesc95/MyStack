"""Bonus tracks: DB-only host release <- bonus source release links.

Rules (locked):
- Bonus sources are flat standalone Singles (``.../Singles/{Single}``) or
  Extended Plays. A single nested under ``Singles/{Host Album}/`` is B-sides only.
- Hosts are Albums / Extended Plays / Compilations.
- One bonus source attaches to at most one host.
- Release ids are the path-based ``rel_*`` ids from the audio index card ``id``.
"""
from __future__ import annotations

from datetime import datetime, timezone
from pathlib import PurePosixPath

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Band, ReleaseBonusLink

DIRECTION_ADD_BONUS = "add-bonus"
DIRECTION_ATTACH_TO_RELEASE = "attach-to-release"
DIRECTIONS = (DIRECTION_ADD_BONUS, DIRECTION_ATTACH_TO_RELEASE)

HOST_CATEGORIES = ("albums", "extended_plays", "compilations")
BONUS_SOURCE_CATEGORIES = ("singles", "extended_plays")

# Candidate lists for add-bonus: flat Singles + EPs of the same artist.
ADD_BONUS_CANDIDATE_CATEGORIES = ("extended_plays", "singles")
# Candidate lists for attach-to-release: Albums, EPs, and (explicit) Compilations.
ATTACH_CANDIDATE_CATEGORIES = ("albums", "extended_plays", "compilations")

CATEGORY_LABELS = {
    "albums": "Albums",
    "extended_plays": "Extended Plays",
    "singles": "Singles",
    "compilations": "Compilations",
    "remixes": "Remixes",
    "demos": "Demos",
    "live_albums": "Live Albums",
    "soundtracks": "Soundtracks",
}
GROUP_ORDER = (
    "albums",
    "extended_plays",
    "singles",
    "compilations",
    "remixes",
    "demos",
    "live_albums",
    "soundtracks",
)


class BonusLinkError(Exception):
    def __init__(self, status: int, detail: str):
        super().__init__(detail)
        self.status = status
        self.detail = detail


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def is_flat_single_card(card: dict) -> bool:
    """True for a standalone single directly under the Singles category folder."""
    if (card.get("category") or "") != "singles":
        return False
    parts = PurePosixPath(str(card.get("folder_path") or "").replace("\\", "/")).parts
    return len(parts) >= 2 and parts[-2].casefold() == "singles"


def is_bonus_source_card(card: dict) -> bool:
    category = card.get("category") or ""
    if category == "extended_plays":
        return True
    return is_flat_single_card(card)


def is_host_card(card: dict) -> bool:
    return (card.get("category") or "") in HOST_CATEGORIES


def find_card(db: Session, band_id: int, release_id: str) -> tuple[Band, dict] | None:
    from app.media_index import get_audio_index
    from app.release_overview import find_release_card

    band = db.get(Band, band_id)
    if not band:
        return None
    data = get_audio_index(db, band, force=False)
    card = find_release_card(data.get("releases") or [], release_id)
    if not card:
        return None
    return band, card


def links_for_host(db: Session, band_id: int, release_id: str) -> list[ReleaseBonusLink]:
    rows = db.scalars(
        select(ReleaseBonusLink)
        .where(
            ReleaseBonusLink.rbl_host_band_id == band_id,
            ReleaseBonusLink.rbl_host_release_id == release_id,
        )
        .order_by(ReleaseBonusLink.rbl_id)
    )
    return list(rows)


def link_for_bonus(db: Session, band_id: int, release_id: str) -> ReleaseBonusLink | None:
    return db.scalar(
        select(ReleaseBonusLink).where(
            ReleaseBonusLink.rbl_bonus_band_id == band_id,
            ReleaseBonusLink.rbl_bonus_release_id == release_id,
        )
    )


def _card_summary(db: Session, band_id: int, release_id: str) -> dict:
    found = find_card(db, band_id, release_id)
    if not found:
        return {"title": None, "category": None, "cover_url": None}
    _band, card = found
    return {
        "title": card.get("title"),
        "category": card.get("category"),
        "date_iso": card.get("date_iso"),
        "display_date": card.get("display_date"),
        "cover_url": card.get("cover_url"),
        "navigate_band_id": card.get("navigate_band_id") or band_id,
        "navigate_release_id": card.get("navigate_release_id") or release_id,
    }


def link_to_dict(db: Session, row: ReleaseBonusLink, *, with_titles: bool = True) -> dict:
    out = {
        "id": row.rbl_id,
        "host_band_id": row.rbl_host_band_id,
        "host_release_id": row.rbl_host_release_id,
        "bonus_band_id": row.rbl_bonus_band_id,
        "bonus_release_id": row.rbl_bonus_release_id,
        "created_at": row.rbl_created_at,
    }
    if with_titles:
        out["host"] = _card_summary(db, row.rbl_host_band_id, row.rbl_host_release_id)
        out["bonus"] = _card_summary(db, row.rbl_bonus_band_id, row.rbl_bonus_release_id)
    return out


def links_payload(db: Session, band_id: int, release_id: str) -> dict:
    found = find_card(db, band_id, release_id)
    if not found:
        raise BonusLinkError(404, "Release not found")
    _band, card = found
    rid = card.get("id") or release_id
    as_host = [link_to_dict(db, r) for r in links_for_host(db, band_id, rid)]
    bonus_row = link_for_bonus(db, band_id, rid)
    return {
        "release_id": rid,
        "category": card.get("category"),
        "can_host": is_host_card(card),
        "can_be_bonus": is_bonus_source_card(card),
        "as_host": as_host,
        "as_bonus": link_to_dict(db, bonus_row) if bonus_row else None,
    }


def _sort_key(card: dict) -> tuple[str, str]:
    return (str(card.get("date_iso") or "9999"), str(card.get("title") or "").casefold())


def candidates_payload(
    db: Session,
    band_id: int,
    release_id: str,
    direction: str,
) -> dict:
    from app.media_index import get_audio_index

    if direction not in DIRECTIONS:
        raise BonusLinkError(400, f"direction must be one of: {', '.join(DIRECTIONS)}")
    found = find_card(db, band_id, release_id)
    if not found:
        raise BonusLinkError(404, "Release not found")
    band, this_card = found
    this_id = this_card.get("id") or release_id

    if direction == DIRECTION_ADD_BONUS:
        if not is_host_card(this_card):
            raise BonusLinkError(400, "Only Albums, EPs, and Compilations can host bonus tracks")
        wanted = ADD_BONUS_CANDIDATE_CATEGORIES
    else:
        if not is_bonus_source_card(this_card):
            raise BonusLinkError(400, "Only flat Singles and EPs can be attached as bonus tracks")
        wanted = ATTACH_CANDIDATE_CATEGORIES

    # Link state for this release (either side).
    hosted = {r.rbl_bonus_release_id: r for r in links_for_host(db, band_id, this_id)}
    own_bonus_link = link_for_bonus(db, band_id, this_id)

    all_bonus_rows = {
        (r.rbl_bonus_band_id, r.rbl_bonus_release_id): r
        for r in db.scalars(select(ReleaseBonusLink))
    }

    index = get_audio_index(db, band, force=False)
    by_category: dict[str, list[dict]] = {}
    for card in index.get("releases") or []:
        cid = card.get("id")
        category = card.get("category") or ""
        if not cid or cid == this_id or category not in wanted:
            continue
        if direction == DIRECTION_ADD_BONUS:
            if not is_bonus_source_card(card):
                continue  # nested singles (B-sides only) never qualify
            # Skip a source that already hosts this release (would be a cycle).
            if own_bonus_link and own_bonus_link.rbl_host_release_id == cid:
                continue
            link = all_bonus_rows.get((band_id, cid))
            linked_to_this = cid in hosted
        else:
            if not is_host_card(card):
                continue
            if cid in hosted:
                continue  # this release already hosts it (would be a cycle)
            link = own_bonus_link
            linked_to_this = bool(
                own_bonus_link
                and own_bonus_link.rbl_host_band_id == band_id
                and own_bonus_link.rbl_host_release_id == cid
            )
        linked_elsewhere = False
        linked_host = None
        if direction == DIRECTION_ADD_BONUS and link and not linked_to_this:
            linked_elsewhere = True
            linked_host = _card_summary(db, link.rbl_host_band_id, link.rbl_host_release_id)
            linked_host["band_id"] = link.rbl_host_band_id
            linked_host["release_id"] = link.rbl_host_release_id
        by_category.setdefault(category, []).append(
            {
                "band_id": band_id,
                "release_id": cid,
                "navigate_band_id": card.get("navigate_band_id") or band_id,
                "navigate_release_id": card.get("navigate_release_id") or cid,
                "title": card.get("title"),
                "category": category,
                "date_iso": card.get("date_iso"),
                "display_date": card.get("display_date"),
                "cover_url": card.get("cover_url"),
                "linked_to_this": linked_to_this,
                "linked_elsewhere": linked_elsewhere,
                "linked_host": linked_host,
                "_sort": _sort_key(card),
            }
        )

    groups: list[dict] = []
    for category in GROUP_ORDER:
        rows = by_category.get(category)
        if not rows:
            continue
        rows.sort(key=lambda r: r["_sort"])
        for r in rows:
            r.pop("_sort", None)
        groups.append(
            {
                "category": category,
                "label": CATEGORY_LABELS.get(category, category.replace("_", " ").title()),
                "releases": rows,
            }
        )
    return {
        "direction": direction,
        "release_id": this_id,
        "category": this_card.get("category"),
        "groups": groups,
        "current_host": (
            link_to_dict(db, own_bonus_link)
            if direction == DIRECTION_ATTACH_TO_RELEASE and own_bonus_link
            else None
        ),
    }


def create_link(
    db: Session,
    *,
    band_id: int,
    release_id: str,
    direction: str,
    other_band_id: int | None,
    other_release_id: str,
) -> tuple[ReleaseBonusLink, bool]:
    """Create (or return existing) link. Returns (row, created)."""
    if direction not in DIRECTIONS:
        raise BonusLinkError(400, f"direction must be one of: {', '.join(DIRECTIONS)}")
    this_found = find_card(db, band_id, release_id)
    if not this_found:
        raise BonusLinkError(404, "Release not found")
    other_band = other_band_id or band_id
    other_found = find_card(db, other_band, other_release_id)
    if not other_found:
        raise BonusLinkError(404, "Other release not found")
    _b1, this_card = this_found
    _b2, other_card = other_found

    if direction == DIRECTION_ADD_BONUS:
        host_band, host_card = band_id, this_card
        bonus_band, bonus_card = other_band, other_card
    else:
        host_band, host_card = other_band, other_card
        bonus_band, bonus_card = band_id, this_card

    host_id = host_card.get("id")
    bonus_id = bonus_card.get("id")
    if not host_id or not bonus_id or (host_band == bonus_band and host_id == bonus_id):
        raise BonusLinkError(400, "A release cannot be its own bonus source")
    if not is_host_card(host_card):
        raise BonusLinkError(400, "Only Albums, EPs, and Compilations can host bonus tracks")
    if not is_bonus_source_card(bonus_card):
        raise BonusLinkError(
            400,
            "Only flat Singles and EPs can be bonus sources "
            "(singles nested under an album stay B-sides)",
        )

    existing = link_for_bonus(db, bonus_band, bonus_id)
    if existing:
        if existing.rbl_host_band_id == host_band and existing.rbl_host_release_id == host_id:
            return existing, False
        raise BonusLinkError(409, "That release is already attached as bonus tracks to another release")

    # Reject direct cycles (host is already a bonus source of the bonus release).
    reverse = link_for_bonus(db, host_band, host_id)
    if reverse and reverse.rbl_host_band_id == bonus_band and reverse.rbl_host_release_id == bonus_id:
        raise BonusLinkError(409, "That release already hosts this one as bonus tracks")

    row = ReleaseBonusLink(
        rbl_host_band_id=host_band,
        rbl_host_release_id=host_id,
        rbl_bonus_band_id=bonus_band,
        rbl_bonus_release_id=bonus_id,
        rbl_created_at=_now(),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row, True


def delete_link(db: Session, *, band_id: int, release_id: str, link_id: int) -> None:
    row = db.get(ReleaseBonusLink, link_id)
    if not row:
        raise BonusLinkError(404, "Link not found")
    found = find_card(db, band_id, release_id)
    rid = (found[1].get("id") if found else None) or release_id
    on_host = row.rbl_host_band_id == band_id and row.rbl_host_release_id == rid
    on_bonus = row.rbl_bonus_band_id == band_id and row.rbl_bonus_release_id == rid
    if not (on_host or on_bonus):
        raise BonusLinkError(404, "Link not found for this release")
    db.delete(row)
    db.commit()
