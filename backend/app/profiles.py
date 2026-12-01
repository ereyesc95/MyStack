"""Fixed local profiles: hidden Admin + Guest 1–4 picker slots."""
from __future__ import annotations

from sqlalchemy.orm import Session

from app.models import User

ADMIN_ROLE_ID = 2
GUEST_ROLE_ID = 3
ADMIN_USER_ID = 1
ADMIN_DISPLAY_NAME = "Admin"

# Picker shows guests only. Admin (id=1) is logo-login only.
GUEST_SLOTS: tuple[dict[str, str | int], ...] = (
    {"id": 2, "name": "Guest 1", "role_id": GUEST_ROLE_ID},
    {"id": 3, "name": "Guest 2", "role_id": GUEST_ROLE_ID},
    {"id": 4, "name": "Guest 3", "role_id": GUEST_ROLE_ID},
    {"id": 5, "name": "Guest 4", "role_id": GUEST_ROLE_ID},
)

PROFILE_SLOTS: tuple[dict[str, str | int], ...] = (
    {"id": ADMIN_USER_ID, "name": ADMIN_DISPLAY_NAME, "role_id": ADMIN_ROLE_ID},
    *GUEST_SLOTS,
)


def is_admin_role(role_id: int | None) -> bool:
    return role_id == ADMIN_ROLE_ID


def is_primary_admin(user_id: int | None) -> bool:
    return user_id == ADMIN_USER_ID


def is_guest_slot(user_id: int) -> bool:
    return any(int(s["id"]) == user_id for s in GUEST_SLOTS)


def ensure_profiles(db: Session) -> None:
    """Create missing slots. Never overwrite guest elevation; Admin stays admin."""
    changed = False
    for slot in PROFILE_SLOTS:
        uid = int(slot["id"])
        row = db.get(User, uid)
        if row is None:
            row = User(
                usr_id=uid,
                usr_name=str(slot["name"]),
                usr_role_id=int(slot["role_id"]),
            )
            db.add(row)
            changed = True
            continue
        if uid == ADMIN_USER_ID:
            if row.usr_role_id != ADMIN_ROLE_ID:
                row.usr_role_id = ADMIN_ROLE_ID
                changed = True
            if (row.usr_name or "").strip() != ADMIN_DISPLAY_NAME:
                row.usr_name = ADMIN_DISPLAY_NAME
                changed = True
            # Do not reset guest roles — elevation is intentional.
    if changed:
        db.commit()


def profile_display_name(row: User, slot_name: str) -> str:
    if row.usr_id == ADMIN_USER_ID:
        return ADMIN_DISPLAY_NAME
    return (row.usr_name or "").strip() or slot_name


def slot_default_name(user_id: int) -> str:
    for slot in PROFILE_SLOTS:
        if int(slot["id"]) == user_id:
            return str(slot["name"])
    return "Guest"


def _avatar_for(row: User) -> str | None:
    from app.paths import DATA_DIR

    avatar = row.usr_image
    if avatar == "photo":
        av_dir = DATA_DIR / "avatars"
        if not any(
            (av_dir / f"{row.usr_id}{ext}").is_file()
            for ext in (".jpg", ".jpeg", ".png", ".webp")
        ):
            return None
    return avatar


def _serialize_profile(row: User, slot_name: str) -> dict:
    role_id = row.usr_role_id
    return {
        "user_id": row.usr_id,
        "username": profile_display_name(row, slot_name),
        "role_id": role_id,
        "is_admin": is_admin_role(role_id),
        "is_primary_admin": is_primary_admin(row.usr_id),
        "avatar": _avatar_for(row),
    }


def list_profiles(db: Session, *, picker: bool = False) -> list[dict]:
    """All slots, or picker-visible guests only when *picker* is True."""
    ensure_profiles(db)
    slots = GUEST_SLOTS if picker else PROFILE_SLOTS
    out: list[dict] = []
    for slot in slots:
        uid = int(slot["id"])
        row = db.get(User, uid)
        if not row:
            continue
        out.append(_serialize_profile(row, str(slot["name"])))
    return out


def list_guest_profiles(db: Session) -> list[dict]:
    """Guest 1–4 for Profiles and URLs (rename + elevate)."""
    return list_profiles(db, picker=True)


def get_profile_user(db: Session, user_id: int) -> User | None:
    ensure_profiles(db)
    row = db.get(User, user_id)
    if not row:
        return None
    allowed = {int(s["id"]) for s in PROFILE_SLOTS}
    if row.usr_id not in allowed:
        return None
    return row


def set_guest_admin_access(db: Session, user_id: int, *, enabled: bool) -> User:
    """Elevate or demote a guest slot. Cannot target the hidden Admin."""
    if not is_guest_slot(user_id):
        raise ValueError("Only guest profiles can be granted admin access")
    ensure_profiles(db)
    user = db.get(User, user_id)
    if not user:
        raise ValueError("Profile not found")
    user.usr_role_id = ADMIN_ROLE_ID if enabled else GUEST_ROLE_ID
    db.commit()
    db.refresh(user)
    return user
