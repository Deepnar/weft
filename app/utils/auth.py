import hashlib
import hmac
from datetime import datetime, timedelta
import bcrypt
import jwt
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPBearer
from sqlalchemy.orm import Session
from sqlalchemy import select
from ..config import settings
from ..models import Admin

security = HTTPBearer()

# bcrypt operates on the first 72 bytes of a password. Older passlib used to
# truncate silently; bcrypt>=4.1 raises instead, so we truncate explicitly.
_BCRYPT_MAX_BYTES = 72


def hash_password(password: str) -> str:
    pwd = password.encode("utf-8")[:_BCRYPT_MAX_BYTES]
    return bcrypt.hashpw(pwd, bcrypt.gensalt()).decode("utf-8")

def verify_password(plain: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(
            plain.encode("utf-8")[:_BCRYPT_MAX_BYTES],
            hashed.encode("utf-8"),
        )
    except (ValueError, TypeError):
        return False

# Checked when the email is unknown, so both failures take equally long.
_NO_ACCOUNT_HASH = hash_password("no such account")


def check_login(admin: Admin | None, password: str) -> bool:
    """Whether the password opens this (possibly missing) active account."""
    matches = verify_password(password, admin.password if admin else _NO_ACCOUNT_HASH)
    return bool(admin and admin.is_active and matches)


def _password_stamp(admin: Admin) -> str:
    """Changes with the password, which ends every session opened before."""
    return hashlib.sha256(admin.password.encode()).hexdigest()[:16]


def create_access_token(admin: Admin) -> str:
    """A signed token naming the account. It carries no role: the role is read
    from the database on every request, so a demotion applies at once."""
    expire = datetime.utcnow() + timedelta(
        minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    return jwt.encode(
        {"admin_id": admin.id, "pw": _password_stamp(admin), "exp": expire},
        settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def authenticate_token(token: str, db: Session) -> Admin | None:
    """Validate a bearer token and return the active account, or ``None``."""
    try:
        payload = jwt.decode(
            token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM],
            options={"require": ["exp"]})
    except jwt.InvalidTokenError:
        return None
    admin_id = payload.get("admin_id")
    if admin_id is None:
        return None
    admin = db.scalars(select(Admin).where(Admin.id == admin_id)).first()
    if admin is None or not admin.is_active:
        return None
    if not hmac.compare_digest(str(payload.get("pw", "")), _password_stamp(admin)):
        return None
    return admin


def get_current_admin(request: Request, _token=Depends(security)) -> Admin:
    """The account the auth middleware identified for this request."""
    admin = getattr(request.state, "admin", None)
    if admin is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return admin


def require_roles(*allowed: str):
    """Dependency factory: 403 unless the caller's role is in ``allowed``.

    For endpoints narrower than their area in ``app/utils/access.py``.
    """
    def dep(admin: Admin = Depends(get_current_admin)) -> None:
        if getattr(admin.role, "value", admin.role) not in allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient permissions for this role",
            )
    return dep
