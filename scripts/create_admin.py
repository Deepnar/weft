"""Create the first administrator, or reset an administrator's password.

Registration only makes student accounts, so a new installation needs this once:

    uv run python -m scripts.create_admin you@college.edu --name "Your Name"

The password is asked for, or read from ``ADMIN_PASSWORD``.
"""
from __future__ import annotations

import argparse
import getpass
import os
import sys

from pydantic import ValidationError
from sqlalchemy import select

from app.database import SessionLocal
from app.models.admin import Admin, AdminRole
from app.schemas.admin import RegisterRequest
from app.utils.auth import hash_password


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("email")
    parser.add_argument("--name", default="Administrator")
    parser.add_argument("--if-missing", action="store_true",
                        help="do nothing when the account already exists")
    args = parser.parse_args()

    db = SessionLocal()
    try:
        account = db.scalars(select(Admin).where(Admin.email == args.email)).first()
        if account and args.if_missing:
            return 0
        password = os.environ.get("ADMIN_PASSWORD") or getpass.getpass("Password: ")
        try:
            RegisterRequest(name=args.name, email=args.email, password=password)
        except ValidationError as exc:
            print("; ".join(f"{e['loc'][0]}: {e['msg']}" for e in exc.errors()))
            return 1
        if account is None:
            account = Admin(email=args.email, name=args.name)
            db.add(account)
        account.password = hash_password(password)
        account.role = AdminRole.ADMIN
        account.is_active = True
        db.commit()
        print(f"{args.email} can now sign in as an administrator")
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    sys.exit(main())
