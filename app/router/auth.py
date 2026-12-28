from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session
from sqlalchemy import func, select
from app.config import settings
from app.database import get_db
from app.models.admin import Admin, AdminRole
from app.schemas.admin import (
    AdminCreate, AdminResponse, AdminLogin, AdminUpdate, MeResponse,
    PasswordChange, RegisterRequest, Token,
)
from app.utils.auth import (
    check_login, create_access_token, get_current_admin, hash_password,
    verify_password,
)
from app.services import rate_limit

router = APIRouter(prefix="/auth", tags=["Auth"])

# Attempts per address and minute.
_AUTH_LOGIN_LIMIT = 5
_AUTH_REGISTER_LIMIT = 3
_AUTH_WINDOW = 60
# Attempts per account, against guessing one password from many addresses.
_ACCOUNT_LIMIT = 10
_ACCOUNT_WINDOW = 15 * 60


def _address(request: Request) -> str:
    # On Vercel every request arrives from its proxy, which writes the visitor's
    # address into this header itself. Anywhere else a caller could forge it.
    if settings.VERCEL and (forwarded := request.headers.get("x-vercel-forwarded-for")):
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def _rate_limit(scope: str, limit: int, window: int):
    """Dependency: 429 when the caller's IP exceeds ``limit`` requests per
    ``window`` seconds."""
    def dep(request: Request) -> None:
        if not rate_limit.allow(scope, _address(request), limit, window):
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many requests, please try again later",
            )
    return dep

@router.post("/register", response_model=AdminResponse,
             status_code=status.HTTP_201_CREATED,
             dependencies=[Depends(_rate_limit("register", _AUTH_REGISTER_LIMIT, _AUTH_WINDOW))])
def register_admin(admin: RegisterRequest, db: Session = Depends(get_db)):
    existing = db.scalars(
        select(Admin).where(Admin.email == admin.email)
    ).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email already registered"
        )
    # Public self-registration creates a STUDENT account only (C-1, DD-028):
    # the request has no role field and this is hardcoded to the least
    # privilege. Elevated roles are provisioned by an admin via /auth/users.
    new_admin = Admin(
        email=admin.email,
        password=hash_password(admin.password),
        name=admin.name,
        role=AdminRole.STUDENT,
    )
    db.add(new_admin)
    db.commit()
    db.refresh(new_admin)
    return new_admin

@router.post("/users", response_model=AdminResponse,
             status_code=status.HTTP_201_CREATED)
def create_user(admin: AdminCreate, db: Session = Depends(get_db)):
    """Admin-only: create a user with a specific role (hod/teacher/student).

    Self-registration only ever creates students; every other login is
    handed out here.
    """
    existing = db.scalars(
        select(Admin).where(Admin.email == admin.email)
    ).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email already registered"
        )
    new_admin = Admin(
        email=admin.email,
        password=hash_password(admin.password),
        name=admin.name,
        role=admin.role,
    )
    db.add(new_admin)
    db.commit()
    db.refresh(new_admin)
    return new_admin

@router.post("/login", response_model=Token,
             dependencies=[Depends(_rate_limit("login", _AUTH_LOGIN_LIMIT, _AUTH_WINDOW))])
def login(credentials: AdminLogin, request: Request, db: Session = Depends(get_db)):
    email = credentials.email.lower()
    admin = db.scalars(
        select(Admin).where(func.lower(Admin.email) == email)
    ).first()
    # Counted before the password is looked at, and equally for unknown
    # emails, so the answer never says whether an account exists.
    # A public demo prints its passwords; there the limit could only be used to
    # lock everybody out.
    if not settings.PUBLIC_DEMO and not rate_limit.allow("account", email, _ACCOUNT_LIMIT, _ACCOUNT_WINDOW):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many sign-in attempts for this account. "
                   "Try again in 15 minutes.",
        )
    if not check_login(admin, credentials.password):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid credentials"
        )
    # Only wrong guesses count: a whole college can share one address.
    rate_limit.undo("account", email, _ACCOUNT_WINDOW)
    rate_limit.undo("login", _address(request), _AUTH_WINDOW)
    return {"access_token": create_access_token(admin), "token_type": "bearer"}


@router.get("/users", response_model=list[AdminResponse])
def list_users(db: Session = Depends(get_db)):
    """Admin-only: every account, by name."""
    return db.scalars(select(Admin).order_by(Admin.name)).all()


@router.patch("/users/{user_id}", response_model=AdminResponse)
def update_user(user_id: int, changes: AdminUpdate, db: Session = Depends(get_db),
                current: Admin = Depends(get_current_admin)):
    """Admin-only: change a role, switch an account off, or set a password.

    Nobody may demote or switch off themselves, so there is always an admin.
    """
    user = db.get(Admin, user_id)
    if user is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"User {user_id} not found")
    if user.id == current.id and (
            changes.is_active is False
            or changes.role not in (None, AdminRole.ADMIN)):
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "You cannot remove your own admin access. Ask another admin.")
    if changes.role is not None:
        user.role = changes.role
    if changes.is_active is not None:
        user.is_active = changes.is_active
    if changes.password is not None:
        user.password = hash_password(changes.password)
    db.commit()
    db.refresh(user)
    return user


@router.post("/password", response_model=Token)
def change_password(body: PasswordChange, db: Session = Depends(get_db),
                    current: Admin = Depends(get_current_admin)):
    """Change your own password. Other sessions end; this one gets a new token."""
    if not verify_password(body.current_password, current.password):
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST, "Your current password is not correct")
    current.password = hash_password(body.new_password)
    db.commit()
    return {"access_token": create_access_token(current), "token_type": "bearer"}


@router.get("/me", response_model=MeResponse)
def me(current: Admin = Depends(get_current_admin)):
    """The authenticated caller's identity + role (for the frontend shell)."""
    return current