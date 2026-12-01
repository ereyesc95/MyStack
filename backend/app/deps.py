from __future__ import annotations

from fastapi import Depends, Header, HTTPException
from sqlalchemy.orm import Session

from app.auth_session import (
    resolve_session,
    resolve_session_record,
    session_is_profile_mgmt,
    session_nsfw_unlocked,
)
from app.database import get_db
from app.models import User
from app.profiles import get_profile_user, is_admin_role, is_primary_admin


def _bearer_token(authorization: str | None) -> str | None:
    if not authorization:
        return None
    parts = authorization.split(" ", 1)
    if len(parts) == 2 and parts[0].lower() == "bearer":
        return parts[1].strip() or None
    return None


def get_nsfw_unlocked(
    authorization: str | None = Header(None),
) -> bool:
    token = _bearer_token(authorization)
    if session_is_profile_mgmt(token):
        return False
    return session_nsfw_unlocked(token)


def get_current_user(
    authorization: str | None = Header(None),
    db: Session = Depends(get_db),
) -> User:
    token = _bearer_token(authorization)
    if session_is_profile_mgmt(token):
        raise HTTPException(403, "Profile management session cannot access the app")
    user_id = resolve_session(token)
    if user_id is None:
        raise HTTPException(401, "Profile not selected")
    user = get_profile_user(db, user_id)
    if not user:
        raise HTTPException(401, "Invalid profile")
    return user


def get_optional_user(
    authorization: str | None = Header(None),
    db: Session = Depends(get_db),
) -> User | None:
    token = _bearer_token(authorization)
    if session_is_profile_mgmt(token):
        return None
    user_id = resolve_session(token)
    if user_id is None:
        return None
    return get_profile_user(db, user_id)


def require_admin(user: User = Depends(get_current_user)) -> User:
    if not is_admin_role(user.usr_role_id):
        raise HTTPException(403, "Admin profile required")
    return user


def require_profile_mgmt(
    authorization: str | None = Header(None),
    db: Session = Depends(get_db),
) -> User:
    """Logo + admin password session — guest profile management only."""
    token = _bearer_token(authorization)
    rec = resolve_session_record(token)
    if not rec or not rec.profile_mgmt_only:
        raise HTTPException(403, "Profile management access required")
    user = get_profile_user(db, rec.user_id)
    if not user or not is_primary_admin(user.usr_id):
        raise HTTPException(403, "Profile management access required")
    return user
