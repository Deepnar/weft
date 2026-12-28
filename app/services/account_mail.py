"""The letters an account needs: confirm an email, choose a new password, and
word that the password changed.

The links carry a signed token instead of a stored one. A password link dies
with the password it was made for, and both expire.
"""
from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone

import jwt
from sqlalchemy.orm import Session

from app.config import settings
from app.models.admin import Admin
from app.services.mail_layout import Letter
from app.services.mail_service import deliver
from app.utils.auth import password_stamp

logger = logging.getLogger("timetable")

CONFIRM, RESET = "confirm-email", "new-password"
_LIFETIME = {CONFIRM: timedelta(days=3), RESET: timedelta(minutes=30)}


def can_send() -> bool:
    return bool(settings.SMTP_HOST and settings.SMTP_FROM and settings.WEB_URL)


def make_token(purpose: str, account: Admin) -> str:
    return jwt.encode(
        # An audience keeps these from ever working as a sign-in token.
        {"aud": purpose, "account": account.id, "email": account.email,
         "pw": password_stamp(account),
         "exp": datetime.now(timezone.utc) + _LIFETIME[purpose]},
        settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def read_token(purpose: str, token: str, db: Session) -> Admin | None:
    try:
        claims = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM],
                            audience=purpose, options={"require": ["exp", "aud"]})
    except jwt.InvalidTokenError:
        return None
    account = db.get(Admin, claims["account"])
    if account is None or not account.is_active or account.email != claims["email"]:
        return None
    if purpose == RESET and claims["pw"] != password_stamp(account):
        return None
    return account


def _send(account: Admin, letter: Letter) -> None:
    try:
        deliver(letter.to(account.email))
    except Exception:  # the caller's answer must not say whether it worked
        logger.exception("Could not send %r", letter.subject)


def _link(path: str, token: str = "") -> str:
    return f"{settings.WEB_URL.rstrip('/')}/{path}" + (f"#{token}" if token else "")


def send_confirmation(account: Admin) -> None:
    _send(account, Letter(
        "Confirm your email for Weft", "Is this your email?",
        ["Somebody made a Weft account with this address. If it was you, confirm it, "
         "so that a forgotten password can reach you."],
        button=("Confirm my email", _link(CONFIRM, make_token(CONFIRM, account))),
        after=["The link works for three days. If it was not you, ignore this message."]))


def send_reset(account: Admin) -> None:
    _send(account, Letter(
        "Choose a new password for Weft", "Choose a new password",
        ["Somebody asked for a new password for your Weft account."],
        button=("Choose a new password", _link(RESET, make_token(RESET, account))),
        after=["The link works once, for 30 minutes. If it was not you, ignore this message. "
               "Your password stays as it is."]))


def send_password_changed(account: Admin) -> None:
    """Tells the owner, who may not be the person that changed it."""
    if not can_send():
        return
    _send(account, Letter(
        "Your Weft password was changed", "Your password was changed",
        ["The password of your Weft account was just changed, and every other sign-in has ended.",
         "If that was you, or an administrator you asked, there is nothing to do."],
        button=("It was not me", _link("forgot-password")),
        after=["That page sends you a link for a new password, which locks the other person out."]))
