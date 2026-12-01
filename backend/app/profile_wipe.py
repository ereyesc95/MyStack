"""Reset guest profile cosmetics + per-profile activity/data (not media files)."""
from __future__ import annotations

from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.models import (
    CollectionItem,
    HobbyCollection,
    HobbyFieldOption,
    HobbyItem,
    LeafOwnership,
    ListeningDayPlay,
    ModuleActivityDay,
    Reproduction,
    SpotifyProfileAuth,
    User,
)
from app.paths import DATA_DIR
from app.profiles import (
    GUEST_ROLE_ID,
    is_guest_slot,
    slot_default_name,
)


def wipe_guest_profile(db: Session, user_id: int) -> dict:
    if not is_guest_slot(user_id):
        raise ValueError("Only guest profiles can be wiped")
    user = db.get(User, user_id)
    if not user:
        raise ValueError("Profile not found")

    # Hobby items + field options before collections (FK-ish cleanup).
    db.execute(delete(HobbyItem).where(HobbyItem.hbi_user_id == user_id))
    db.execute(
        delete(HobbyFieldOption).where(HobbyFieldOption.hfo_user_id == user_id)
    )
    db.execute(
        delete(HobbyCollection).where(HobbyCollection.hbc_user_id == user_id)
    )
    db.execute(
        delete(CollectionItem).where(CollectionItem.col_user_id == user_id)
    )
    db.execute(
        delete(LeafOwnership).where(LeafOwnership.lfo_user_id == user_id)
    )
    db.execute(
        delete(ListeningDayPlay).where(ListeningDayPlay.ldp_user_id == user_id)
    )
    db.execute(
        delete(ModuleActivityDay).where(ModuleActivityDay.mad_user_id == user_id)
    )
    db.execute(
        delete(Reproduction).where(Reproduction.rep_user_id == user_id)
    )
    db.execute(
        delete(SpotifyProfileAuth).where(SpotifyProfileAuth.spa_user_id == user_id)
    )

    # Avatar files on disk.
    av_dir = DATA_DIR / "avatars"
    if av_dir.is_dir():
        for ext in (".jpg", ".jpeg", ".png", ".webp"):
            p = av_dir / f"{user_id}{ext}"
            if p.is_file():
                try:
                    p.unlink()
                except OSError:
                    pass

    default_name = slot_default_name(user_id)
    user.usr_name = default_name
    user.usr_image = None
    user.usr_role_id = GUEST_ROLE_ID
    db.commit()
    db.refresh(user)
    return {
        "user_id": user.usr_id,
        "username": default_name,
        "is_admin": False,
        "avatar": None,
    }
