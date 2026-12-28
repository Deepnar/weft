"""The two letters an account needs: confirm an email, choose a new password.

The links carry a signed token instead of a stored one. A password link dies
with the password it was made for, and both expire.
"""
from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage

import jwt
from sqlalchemy.orm import Session

from app.config import settings
from app.models.admin import Admin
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


def _send(account: Admin, subject: str, lines: list[str]) -> None:
    message = EmailMessage()
    message["Subject"] = subject
    message["From"] = settings.SMTP_FROM
    message["To"] = account.email
    message.set_content("\n\n".join(lines) + "\n")
    try:
        deliver(message)
    except Exception:  # the caller's answer must not say whether it worked
        logger.exception("Could not send %r", subject)


def send_confirmation(account: Admin) -> None:
    link = f"{settings.WEB_URL.rstrip('/')}/confirm-email#{make_token(CONFIRM, account)}"
    _send(account, "Confirm your email for Weft", [
        "Somebody made a Weft account with this email address.",
        f"If it was you, open this link to confirm it:\n{link}",
        "If it was not, ignore this message."])


def send_reset(account: Admin) -> None:
    link = f"{settings.WEB_URL.rstrip('/')}/new-password#{make_token(RESET, account)}"
    _send(account, "Choose a new password for Weft", [
        f"Open this link within 30 minutes to choose a new password:\n{link}",
        "If you did not ask for this, ignore this message. Your password stays as it is."])
