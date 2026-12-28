"""Creating, exporting and deleting a college as a whole."""
from __future__ import annotations

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.database import Base, college_session
from app.engine.constraint_registry import DEFAULT_INSTITUTIONAL_CONFIGS
from app.models.admin import Admin, AdminRole
from app.models.college import College
from app.models.constraints import HardConstraint
from app.services.settings_service import get_settings
from app.tenancy import EVERY_COLLEGE, OwnedByCollege
from app.utils.auth import hash_password

# Never handed out, not even to the college's own administrator.
_SECRET = {"password"}


class EmailTaken(ValueError):
    """An account with this email exists, in this college or another."""


def email_taken(email: str) -> bool:
    """Sign-in asks for an email only, so one email is one account everywhere."""
    db = college_session(EVERY_COLLEGE)
    try:
        return db.scalar(select(func.count(Admin.id)).where(
            func.lower(Admin.email) == email.lower())) > 0
    finally:
        db.close()


def add_account(db: Session, *, name: str, email: str, password: str,
                role: AdminRole) -> Admin:
    if email_taken(email):
        raise EmailTaken("There is already an account with this email")
    account = Admin(name=name.strip(), email=email.lower(), role=role,
                    password=hash_password(password))
    db.add(account)
    return account


def create_college(name: str, *, admin_name: str, email: str, password: str) -> int:
    """A new college with its rules, settings and first administrator."""
    if email_taken(email):
        raise EmailTaken("There is already an account with this email")
    db = college_session(EVERY_COLLEGE)
    try:
        college = College(name=name.strip())
        db.add(college)
        db.flush()
        db.info["college"] = college.id
        for rule, config in DEFAULT_INSTITUTIONAL_CONFIGS.items():
            db.add(HardConstraint(profile_id=None, constraint_type=rule,
                                  config_json=dict(config)))
        db.add(Admin(name=admin_name.strip(), email=email.lower(), role=AdminRole.ADMIN,
                     password=hash_password(password)))
        get_settings(db)  # commits all of it
        return college.id
    finally:
        db.close()


def owned_models() -> list[type]:
    """Every table with a college's data, those that refer to others last."""
    by_table = {m.local_table: m.class_ for m in Base.registry.mappers}
    return [by_table[t] for t in Base.metadata.sorted_tables
            if t in by_table and issubclass(by_table[t], OwnedByCollege)]


def export_college(db: Session, college: College) -> dict:
    """Everything stored about the college, table by table."""
    tables = {}
    for model in owned_models():
        columns = [c.key for c in model.__mapper__.column_attrs
                   if c.key not in _SECRET and c.key != "college_id"]
        tables[model.__tablename__] = [
            {c: getattr(row, c) for c in columns}
            for row in db.scalars(select(model).order_by(*model.__mapper__.primary_key))]
    return {"college": {"name": college.name, "created_at": college.created_at},
            "tables": tables}


def delete_college(db: Session, college: College) -> None:
    """Remove the college and all it owns. There is no way back."""
    for model in reversed(owned_models()):
        db.execute(delete(model))
    db.delete(college)
    db.commit()
