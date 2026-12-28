import time
from datetime import datetime

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session
from sqlalchemy import func, select
from app.config import settings
from app.database import get_db
from app.models.admin import Admin, AdminRole
from app.schemas.admin import (
    AdminCreate, AdminResponse, AdminLogin, AdminUpdate, MeResponse,
    EmailOnly, Join, JoinInvitation, NewPassword, OwnPassword, PasswordChange,
    SignInOptions, SignUp, Token, TokenOnly,
)
from app.utils.auth import (
    check_login, create_access_token, get_current_admin, hash_password,
    verify_password,
)
from app.models.college import College
from app.services import account_mail, rate_limit
from app.services.college_service import EmailTaken, add_account, create_college
from app.services.sample_college import add_sample
from app.tenancy import EVERY_COLLEGE

router = APIRouter(prefix="/auth", tags=["Auth"])

# Attempts per address and minute.
_AUTH_LOGIN_LIMIT = 5
_AUTH_WINDOW = 60
# Attempts per account, against guessing one password from many addresses.
_ACCOUNT_LIMIT = 10
_ACCOUNT_WINDOW = 15 * 60
# How long asking for a password link takes where the mail is sent first.
_FORGOT_SECONDS = 2.5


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

def _any_college(db: Session = Depends(get_db)) -> Session:
    """For people who have not signed in: their college is not known yet."""
    db.info["college"] = EVERY_COLLEGE
    return db


def _signed_in(admin: Admin) -> dict:
    return {"access_token": create_access_token(admin), "token_type": "bearer"}


@router.get("/options", response_model=SignInOptions)
def options():
    return {"sign_up": settings.SIGN_UP == "open", "email": account_mail.can_send(),
            "plans_per_day": settings.PLANS_PER_DAY, "max_records": settings.MAX_RECORDS}


@router.post("/sign-up", response_model=Token, status_code=status.HTTP_201_CREATED,
             dependencies=[Depends(_rate_limit("sign-up", 3, _AUTH_WINDOW)),
                           Depends(_rate_limit("sign-up-day", 10, 24 * 3600))])
def sign_up(body: SignUp, db: Session = Depends(_any_college)):
    """A new college, with the caller as its administrator."""
    if settings.SIGN_UP != "open":
        raise HTTPException(status.HTTP_403_FORBIDDEN,
                            "New colleges cannot be made here. Ask whoever runs this site.")
    try:
        college_id = create_college(body.college, admin_name=body.name,
                                    email=body.email, password=body.password)
    except EmailTaken as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, str(exc))
    db.info["college"] = college_id
    admin = db.scalars(select(Admin)).one()
    if body.sample:
        add_sample(db, admin)
    if account_mail.can_send():
        account_mail.send_confirmation(admin)
    return _signed_in(admin)


def _college_for(code: str, db: Session) -> College:
    college = db.scalars(select(College).where(
        College.join_code == code.strip().upper())).first()
    if college is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND,
                            "This link does not belong to a college. It may have been replaced.")
    return college


@router.get("/join/{code}", response_model=JoinInvitation,
            dependencies=[Depends(_rate_limit("join", 60, _AUTH_WINDOW))])
def invitation(code: str, db: Session = Depends(_any_college)):
    """Which college a student link leads to."""
    return {"college": _college_for(code, db).name}


@router.post("/join", response_model=Token, status_code=status.HTTP_201_CREATED,
             dependencies=[Depends(_rate_limit("join", 60, _AUTH_WINDOW))])
def join(body: Join, db: Session = Depends(_any_college)):
    """A student account, made by the student with the college's link.

    Whole classes do this at once from one campus address, hence the wide limit;
    the code is what keeps strangers out.
    """
    college = _college_for(body.code, db)
    db.info["college"] = college.id
    try:
        account = add_account(db, name=body.name, email=body.email,
                              password=body.password, role=AdminRole.STUDENT)
    except EmailTaken as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, str(exc))
    db.commit()
    if account_mail.can_send():
        account_mail.send_confirmation(account)
    return _signed_in(account)


@router.post("/forgot-password", status_code=status.HTTP_202_ACCEPTED,
             dependencies=[Depends(_rate_limit("forgot", 5, _AUTH_WINDOW))])
def forgot_password(body: EmailOnly, background: BackgroundTasks,
                    db: Session = Depends(_any_college)) -> dict:
    """Send a link for choosing a new password. The answer is always the same,
    so it does not tell who has an account."""
    started = time.monotonic()
    email = body.email.lower()
    account = db.scalars(select(Admin).where(func.lower(Admin.email) == email)).first()
    if (account and account.is_active and account_mail.can_send()
            and rate_limit.allow("forgot-account", email, 3, 3600)):
        db.expunge(account)
        if settings.VERCEL:  # see start_batch: work after the answer may never run
            account_mail.send_reset(account)
        else:
            background.add_task(account_mail.send_reset, account)
    if settings.VERCEL:  # sending takes a second, and that must not tell either
        time.sleep(max(0.0, _FORGOT_SECONDS - (time.monotonic() - started)))
    return {"sent": True}


@router.post("/new-password", response_model=Token,
             dependencies=[Depends(_rate_limit("new-password", 10, _AUTH_WINDOW))])
def new_password(body: NewPassword, db: Session = Depends(_any_college)):
    """Set a password with the link from the email. Every open session ends."""
    account = account_mail.read_token(account_mail.RESET, body.token, db)
    if account is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST,
                            "This link has expired or was already used. Ask for a new one.")
    account.password = hash_password(body.password)
    account.email_confirmed_at = account.email_confirmed_at or datetime.utcnow()
    db.commit()
    account_mail.send_password_changed(account)
    return _signed_in(account)


@router.post("/confirm-email",
             dependencies=[Depends(_rate_limit("confirm", 10, _AUTH_WINDOW))])
def confirm_email(body: TokenOnly, db: Session = Depends(_any_college)) -> dict:
    account = account_mail.read_token(account_mail.CONFIRM, body.token, db)
    if account is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST,
                            "This link has expired. Sign in and ask for a new one.")
    account.email_confirmed_at = account.email_confirmed_at or datetime.utcnow()
    db.commit()
    return {"email": account.email}


@router.post("/send-confirmation", status_code=status.HTTP_202_ACCEPTED,
             dependencies=[Depends(_rate_limit("confirm-send", 3, 3600))])
def send_confirmation(current: Admin = Depends(get_current_admin)) -> dict:
    if account_mail.can_send() and current.email_confirmed_at is None:
        account_mail.send_confirmation(current)
    return {"sent": True}


@router.post("/users", response_model=AdminResponse,
             status_code=status.HTTP_201_CREATED)
def create_user(admin: AdminCreate, db: Session = Depends(get_db)):
    """Admin-only: an account with any role, in the caller's own college."""
    try:
        account = add_account(db, name=admin.name, email=admin.email,
                              password=admin.password, role=admin.role)
    except EmailTaken as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, str(exc))
    db.commit()
    db.refresh(account)
    return account

@router.post("/login", response_model=Token,
             dependencies=[Depends(_rate_limit("login", _AUTH_LOGIN_LIMIT, _AUTH_WINDOW))])
def login(credentials: AdminLogin, request: Request, db: Session = Depends(_any_college)):
    email = credentials.email.lower()
    admin = db.scalars(
        select(Admin).where(func.lower(Admin.email) == email)
    ).first()
    # Counted before the password is looked at, and equally for unknown
    # emails, so the answer never says whether an account exists.
    if not rate_limit.allow("account", email, _ACCOUNT_LIMIT, _ACCOUNT_WINDOW):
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
    return _signed_in(admin)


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
    if changes.password is not None:
        account_mail.send_password_changed(user)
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
    account_mail.send_password_changed(current)
    return _signed_in(current)


@router.get("/me", response_model=MeResponse)
def me(current: Admin = Depends(get_current_admin), db: Session = Depends(get_db)):
    """The caller, their role and their college (for the frontend shell)."""
    return {
        "id": current.id, "name": current.name, "email": current.email,
        "role": current.role, "college": db.get(College, current.college_id).name,
        "email_confirmed": bool(current.email_confirmed_at) or not account_mail.can_send(),
    }


@router.delete("/me", status_code=status.HTTP_204_NO_CONTENT)
def delete_own_account(body: OwnPassword, db: Session = Depends(get_db),
                       current: Admin = Depends(get_current_admin)) -> None:
    """Delete your own account. The timetables you made stay with the college."""
    if not verify_password(body.password, current.password):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Your password is not correct")
    others = db.scalar(select(func.count(Admin.id)).where(
        Admin.role == AdminRole.ADMIN, Admin.is_active.is_(True), Admin.id != current.id))
    if current.role == AdminRole.ADMIN and not others:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "You are the only administrator. Make somebody else one first, or delete the college.")
    db.delete(current)
    db.commit()
