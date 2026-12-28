"""Make a college with its first administrator, or reset somebody's password.

Anybody can do this on the sign-up page. This is for an installation where that
is closed (SIGN_UP=closed), and for an administrator who is locked out:

    uv run python -m scripts.create_admin you@college.edu --name "Your Name" --college "Your College"

The password is asked for, or read from ``ADMIN_PASSWORD``.
"""
from __future__ import annotations

import argparse
import getpass
import os
import sys

from pydantic import ValidationError
from sqlalchemy import select

from app.database import college_session
from app.models.admin import Admin, AdminRole
from app.schemas.admin import SignUp
from app.services.college_service import create_college
from app.tenancy import EVERY_COLLEGE
from app.utils.auth import hash_password


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("email")
    parser.add_argument("--name", default="Administrator")
    parser.add_argument("--college", default="My college")
    parser.add_argument("--if-missing", action="store_true",
                        help="do nothing when the account already exists")
    args = parser.parse_args()
    email = args.email.lower()

    db = college_session(EVERY_COLLEGE)
    try:
        account = db.scalars(select(Admin).where(Admin.email == email)).first()
        if account and args.if_missing:
            return 0
        password = os.environ.get("ADMIN_PASSWORD") or getpass.getpass("Password: ")
        try:
            SignUp(college=args.college, name=args.name, email=email, password=password)
        except ValidationError as exc:
            print("; ".join(f"{e['loc'][0]}: {e['msg']}" for e in exc.errors()))
            return 1
        if account is None:
            create_college(args.college, admin_name=args.name, email=email, password=password)
        else:
            account.password = hash_password(password)
            account.role = AdminRole.ADMIN
            account.is_active = True
            db.commit()
        print(f"{email} can now sign in as an administrator")
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    sys.exit(main())
