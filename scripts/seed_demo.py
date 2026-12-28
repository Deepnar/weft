"""Make Fernhill College: invented, with accounts and a published timetable.

    uv run python -m scripts.seed_demo            # once
    uv run python -m scripts.seed_demo --reset    # start it again

For development and screenshots. Its password is printed in this repository, so
do not run it on an installation other people can reach. ``--reset`` deletes
Fernhill and leaves every other college alone.
"""
from __future__ import annotations

import argparse
import sys

from sqlalchemy import select

from app.database import college_session
from app.engine.batch import create_batch, run_batch
from app.models.admin import Admin, AdminRole
from app.models.college import College
from app.models.faculty import Faculty
from app.models.generation import (
    TimetableBatch, TimetableGeneration, TimetableInstance, VariationMode,
)
from app.models.groups import StudentGroup
from app.models.profiles import TimetableProfile
from app.services.college_service import (
    add_account, create_college, delete_college, email_taken,
)
from app.services.publishing import publish
from app.services.sample_college import ACADEMIC_YEAR, DOMAIN, add_sample
from app.tenancy import EVERY_COLLEGE

PASSWORD = "fernhill-demo"
ADMIN_EMAIL = f"admin@{DOMAIN}"


def reset() -> None:
    db = college_session(EVERY_COLLEGE)
    try:
        admin = db.scalars(select(Admin).where(Admin.email == ADMIN_EMAIL)).first()
        if admin is not None:
            college = db.get(College, admin.college_id)
            db.info["college"] = college.id
            delete_college(db, college)
    finally:
        db.close()


def seed() -> dict:
    college_id = create_college("Fernhill College", admin_name="Robin Ashdown",
                                email=ADMIN_EMAIL, password=PASSWORD)
    db = college_session(college_id)
    try:
        admin = db.scalars(select(Admin)).one()
        add_sample(db, admin)
        # One teacher and one class can sign in and see their own week.
        teacher = db.scalars(select(Faculty).order_by(Faculty.id)).first()
        student = f"student@{DOMAIN}"
        for name, email, role in (("Noor Haldane", f"hod@{DOMAIN}", AdminRole.HOD),
                                  ("Class CS-3A", student, AdminRole.STUDENT),
                                  (teacher.name, teacher.email, AdminRole.TEACHER)):
            add_account(db, name=name, email=email, password=PASSWORD, role=role)
        db.scalars(select(StudentGroup).where(
            StudentGroup.name == "CS-3A")).one().student_email = student
        db.commit()

        profiles = list(db.scalars(select(TimetableProfile.id).order_by(TimetableProfile.id)))
        batch = create_batch(db, profiles, ACADEMIC_YEAR, 2, VariationMode.RANDOM, admin.id)
        print(f"Planning {len(profiles)} classes…")
        run_batch(batch.id, college_id)
        db.expire_all()
        batch = db.get(TimetableBatch, batch.id)
        if batch.status != "COMPLETED":
            raise RuntimeError(batch.error_log)
        chosen = list(db.scalars(
            select(TimetableInstance)
            .join(TimetableGeneration,
                  TimetableInstance.generation_id == TimetableGeneration.id)
            .where(TimetableGeneration.batch_id == batch.id,
                   TimetableInstance.instance_number == 1)))
        publish(db, chosen)
        db.commit()
        return {
            "classes": len(profiles),
            "unplaced hours": sum(u["hours"] for i in chosen
                                  for u in i.unplaced_sessions or []),
            "seconds": round(batch.run_duration_ms / 1000, 1),
            "sign in as": ", ".join([ADMIN_EMAIL, f"hod@{DOMAIN}", student, teacher.email]),
            "password": PASSWORD,
        }
    finally:
        db.close()


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reset", action="store_true", help="delete Fernhill first")
    args = parser.parse_args()
    if args.reset:
        reset()
    elif email_taken(ADMIN_EMAIL):
        print("Fernhill College is already here. Use --reset to start it again.")
        return 0
    for key, value in seed().items():
        print(f"{key:>15}: {value}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
