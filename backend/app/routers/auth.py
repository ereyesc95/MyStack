import re
from pathlib import Path

from fastapi import APIRouter, Depends, File, Header, HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app import crud
from app.auth_session import create_session, resolve_session, revoke_session, session_nsfw_unlocked
from app.config import settings
from app.database import get_db
from app.deps import _bearer_token, get_current_user, require_profile_mgmt
from app.models import User
from app.paths import DATA_DIR, ensure_data_dir
from app.profile_wipe import wipe_guest_profile
from app.profiles import (
    ADMIN_DISPLAY_NAME,
    ADMIN_USER_ID,
    get_profile_user,
    is_admin_role,
    is_guest_slot,
    is_primary_admin,
    list_guest_profiles,
    list_profiles,
    profile_display_name,
    slot_default_name,
)
from app.schemas import (
    AdminGateRequest,
    AdminGateResponse,
    LoginRequest,
    LoginResponse,
    ProfileOut,
    RegisterRequest,
    SelectProfileRequest,
    SessionOut,
    UpdateProfileRequest,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])

AVATAR_PHOTO_MARKER = "photo"
_EMOJI_RE = re.compile(
    r"^[\U0001F300-\U0001FAFF\U00002600-\U000027BF\U0000FE00-\U0000FE0F"
    r"a-zA-Z0-9]{1,4}$"
)
_ICON_RE = re.compile(r"^icon:[a-z][a-z0-9-]{0,24}$")
_AVATAR_ICON_IDS = frozenset(
    {
        "admin",
        "mystack",
        "music",
        "games",
        "books",
        "universe",
        "star",
        "headphones",
        "heart",
        "disc",
        # Legacy tokens still render if already saved
        "movies",
        "series",
        "books",
    }
)


def avatars_dir() -> Path:
    d = DATA_DIR / "avatars"
    d.mkdir(parents=True, exist_ok=True)
    return d


def avatar_file(user_id: int) -> Path:
    for ext in (".jpg", ".jpeg", ".png", ".webp"):
        p = avatars_dir() / f"{user_id}{ext}"
        if p.is_file():
            return p
    return avatars_dir() / f"{user_id}.jpg"


def _user_out(user: User) -> LoginResponse:
    default = slot_default_name(user.usr_id)
    avatar = user.usr_image
    if avatar == AVATAR_PHOTO_MARKER and not avatar_file(user.usr_id).is_file():
        avatar = None
    return LoginResponse(
        user_id=user.usr_id,
        username=profile_display_name(user, default),
        role_id=user.usr_role_id,
        is_admin=is_admin_role(user.usr_role_id),
        is_primary_admin=is_primary_admin(user.usr_id),
        avatar=avatar,
    )


def _validate_guest_avatar(value: str | None) -> str | None:
    if value is None:
        return None
    v = value.strip()
    if not v:
        return None
    if v == AVATAR_PHOTO_MARKER:
        return AVATAR_PHOTO_MARKER
    if v.startswith("#") and len(v) in (4, 7):
        return v
    if _ICON_RE.match(v):
        icon_id = v[5:]
        if icon_id not in _AVATAR_ICON_IDS:
            raise HTTPException(400, "Invalid avatar icon")
        return v
    if _EMOJI_RE.match(v):
        return v
    raise HTTPException(400, "Invalid avatar value")


def _require_admin_password(password: str | None) -> None:
    pwd = (password or "").strip()
    allowed = {settings.admin_password, settings.admin_nsfw_password}
    if pwd not in allowed:
        raise HTTPException(403, "Incorrect admin password")


def _profile_mgmt_password() -> str:
    return (settings.admin_profile_password or "admin").strip()


def _apply_profile_update(
    user: User,
    *,
    display_name: str | None,
    avatar: str | None,
    set_avatar: bool,
) -> None:
    """Mutate user in-place. Admin name is always locked to Admin."""
    if user.usr_id == ADMIN_USER_ID:
        user.usr_name = ADMIN_DISPLAY_NAME
    elif display_name is not None:
        name = display_name.strip()
        if not name or len(name) > 32:
            raise HTTPException(400, "Display name must be 1–32 characters")
        user.usr_name = name
    if set_avatar:
        user.usr_image = _validate_guest_avatar(avatar)


async def _save_avatar_upload(user: User, file: UploadFile) -> None:
    raw = await file.read()
    if not raw or len(raw) > 2_000_000:
        raise HTTPException(400, "Image must be under 2 MB")
    content_type = (file.content_type or "").lower()
    ext = ".jpg"
    if "png" in content_type:
        ext = ".png"
    elif "webp" in content_type:
        ext = ".webp"
    ensure_data_dir()
    dest = avatars_dir() / f"{user.usr_id}{ext}"
    for old in avatars_dir().glob(f"{user.usr_id}.*"):
        if old != dest:
            old.unlink(missing_ok=True)
    dest.write_bytes(raw)
    user.usr_image = AVATAR_PHOTO_MARKER


@router.get("/profiles", response_model=list[ProfileOut])
def profiles(db: Session = Depends(get_db)):
    """Picker tiles: Guest 1–4 only (hidden Admin is logo-login)."""
    return list_profiles(db, picker=True)


@router.post("/admin-gate", response_model=AdminGateResponse)
def admin_gate(body: AdminGateRequest, db: Session = Depends(get_db)):
    """Logo password: admin → profile manage; mystack / mystacknsfw → app session."""
    pwd = (body.password or "").strip()
    user = get_profile_user(db, ADMIN_USER_ID)
    if not user:
        raise HTTPException(404, "Admin profile not found")
    if pwd == _profile_mgmt_password():
        token = create_session(user.usr_id, profile_mgmt_only=True)
        return AdminGateResponse(mode="manage", token=token, nsfw_unlocked=False)
    if pwd == settings.admin_password:
        token = create_session(user.usr_id, nsfw_unlocked=False)
        return AdminGateResponse(
            mode="app",
            token=token,
            nsfw_unlocked=False,
            user=_user_out(user).model_copy(
                update={"token": token, "nsfw_unlocked": False}
            ),
        )
    if pwd == settings.admin_nsfw_password:
        token = create_session(user.usr_id, nsfw_unlocked=True)
        return AdminGateResponse(
            mode="app",
            token=token,
            nsfw_unlocked=True,
            user=_user_out(user).model_copy(
                update={"token": token, "nsfw_unlocked": True}
            ),
        )
    raise HTTPException(403, "Incorrect admin password")


@router.post("/profile", response_model=LoginResponse)
def select_profile(body: SelectProfileRequest, db: Session = Depends(get_db)):
    user = get_profile_user(db, body.user_id)
    if not user:
        raise HTTPException(404, "Profile not found")
    if user.usr_id == ADMIN_USER_ID:
        pwd = (body.password or "").strip()
        if pwd == _profile_mgmt_password():
            raise HTTPException(
                403, "Use logo sign-in for profile management"
            )
        allowed = {settings.admin_password, settings.admin_nsfw_password}
        if pwd not in allowed:
            raise HTTPException(403, "Incorrect admin password")
        nsfw = pwd == settings.admin_nsfw_password
        token = create_session(user.usr_id, nsfw_unlocked=nsfw)
        return _user_out(user).model_copy(
            update={"token": token, "nsfw_unlocked": nsfw}
        )
    # Elevated guests never unlock NSFW — only hidden Admin + mystacknsfw.
    token = create_session(user.usr_id, nsfw_unlocked=False)
    return _user_out(user).model_copy(update={"token": token, "nsfw_unlocked": False})


@router.get("/profile-mgmt/profiles", response_model=list[ProfileOut])
def profile_mgmt_list(
    db: Session = Depends(get_db),
    _mgmt: User = Depends(require_profile_mgmt),
):
    return list_guest_profiles(db)


@router.patch("/profile-mgmt/profiles/{user_id}", response_model=ProfileOut)
def profile_mgmt_update(
    user_id: int,
    body: UpdateProfileRequest,
    db: Session = Depends(get_db),
    _mgmt: User = Depends(require_profile_mgmt),
):
    if not is_guest_slot(user_id):
        raise HTTPException(400, "Only guest profiles can be edited here")
    user = get_profile_user(db, user_id)
    if not user:
        raise HTTPException(404, "Profile not found")
    fields = body.model_dump(exclude_unset=True)
    _apply_profile_update(
        user,
        display_name=fields.get("display_name"),
        avatar=fields.get("avatar"),
        set_avatar="avatar" in fields,
    )
    db.commit()
    db.refresh(user)
    return _user_out(user)


@router.post("/profile-mgmt/profiles/{user_id}/avatar", response_model=ProfileOut)
async def profile_mgmt_avatar(
    user_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    _mgmt: User = Depends(require_profile_mgmt),
):
    if not is_guest_slot(user_id):
        raise HTTPException(400, "Only guest profiles can be edited here")
    user = get_profile_user(db, user_id)
    if not user:
        raise HTTPException(404, "Profile not found")
    await _save_avatar_upload(user, file)
    db.commit()
    db.refresh(user)
    return _user_out(user)


@router.post("/profile-mgmt/profiles/{user_id}/wipe", response_model=ProfileOut)
def profile_mgmt_wipe(
    user_id: int,
    db: Session = Depends(get_db),
    _mgmt: User = Depends(require_profile_mgmt),
):
    try:
        wiped = wipe_guest_profile(db, user_id)
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    return ProfileOut(
        user_id=wiped["user_id"],
        username=wiped["username"],
        is_admin=False,
        is_primary_admin=False,
        avatar=None,
    )


@router.patch("/profiles/{user_id}", response_model=LoginResponse)
def update_profile_slot(
    user_id: int,
    body: UpdateProfileRequest,
    db: Session = Depends(get_db),
):
    """Update a local profile slot (picker / switcher; no session required)."""
    user = get_profile_user(db, user_id)
    if not user:
        raise HTTPException(404, "Profile not found")
    if user.usr_id == ADMIN_USER_ID:
        _require_admin_password(body.password)
    fields = body.model_dump(exclude_unset=True)
    _apply_profile_update(
        user,
        display_name=fields.get("display_name"),
        avatar=fields.get("avatar"),
        set_avatar="avatar" in fields,
    )
    db.commit()
    db.refresh(user)
    return _user_out(user)


@router.post("/profiles/{user_id}/avatar", response_model=LoginResponse)
async def upload_profile_slot_avatar(
    user_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    user = get_profile_user(db, user_id)
    if not user:
        raise HTTPException(404, "Profile not found")
    await _save_avatar_upload(user, file)
    db.commit()
    db.refresh(user)
    return _user_out(user)


@router.patch("/profile", response_model=LoginResponse)
def update_profile(
    body: UpdateProfileRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if user.usr_id == ADMIN_USER_ID:
        _require_admin_password(body.password)
    fields = body.model_dump(exclude_unset=True)
    _apply_profile_update(
        user,
        display_name=fields.get("display_name"),
        avatar=fields.get("avatar"),
        set_avatar="avatar" in fields,
    )
    db.commit()
    db.refresh(user)
    return _user_out(user)


@router.post("/profile/avatar", response_model=LoginResponse)
async def upload_profile_avatar(
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    await _save_avatar_upload(user, file)
    db.commit()
    db.refresh(user)
    return _user_out(user)


@router.get("/avatars/{user_id}")
def serve_avatar(user_id: int):
    if user_id not in {1, 2, 3, 4}:
        raise HTTPException(404, "Avatar not found")
    path = avatar_file(user_id)
    if not path.is_file():
        raise HTTPException(404, "Avatar not found")
    return FileResponse(path)


@router.post("/logout")
def logout(authorization: str | None = Header(None)):
    revoke_session(_bearer_token(authorization))
    return {"ok": True}


@router.get("/session", response_model=SessionOut)
def session(
    authorization: str | None = Header(None),
    db: Session = Depends(get_db),
):
    token = _bearer_token(authorization)
    user_id = resolve_session(token)
    user_out = None
    if user_id is not None:
        user = get_profile_user(db, user_id)
        if user:
            user_out = _user_out(user).model_copy(
                update={"nsfw_unlocked": session_nsfw_unlocked(token)}
            )
    return SessionOut(
        device_id=None,
        user=user_out,
        current_module=None,
        media_server_url=settings.media_server_url,
        token=token if user_out else None,
    )


@router.post("/login", response_model=LoginResponse)
def login(body: LoginRequest, db: Session = Depends(get_db)):
    user = crud.authenticate_user(db, body.username, body.password)
    if not user:
        raise HTTPException(401, "Invalid username or password")
    return _user_out(user)


@router.post("/register", response_model=LoginResponse)
def register(body: RegisterRequest, db: Session = Depends(get_db)):
    try:
        user = crud.register_user(
            db, body.username, body.password, email=body.email
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    return _user_out(user)


@router.get("/me", response_model=LoginResponse)
def me(user: User = Depends(get_current_user)):
    return _user_out(user)
