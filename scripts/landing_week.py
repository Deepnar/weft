"""Write the plan shown on the landing page: Fernhill's, as the planner made it.

    uv run python -m scripts.seed_demo
    uv run python -m scripts.landing_week

Everything on that page comes from this file, so the clashes it refuses and the
numbers it compares are real ones.
"""
from __future__ import annotations

import json
from pathlib import Path

from sqlalchemy import select

from app.database import college_session
from app.models.admin import Admin
from app.models.faculty import Faculty
from app.models.generation import TimetableGeneration, TimetableInstance, TimetableSlot
from app.models.groups import StudentGroup
from app.models.rooms import Room
from app.models.subjects import Subject
from app.tenancy import EVERY_COLLEGE
from scripts.seed_demo import ADMIN_EMAIL

TARGET = Path("frontend/src/features/landing/fernhill.json")


def main() -> None:
    db = college_session(EVERY_COLLEGE)
    admin = db.scalars(select(Admin).where(Admin.email == ADMIN_EMAIL)).one()
    db.info["college"] = admin.college_id
    classes = db.scalars(select(StudentGroup).order_by(StudentGroup.name)).all()
    teachers = db.scalars(select(Faculty).order_by(Faculty.id)).all()
    rooms = db.scalars(select(Room).order_by(Room.id)).all()
    subjects = db.scalars(select(Subject).order_by(Subject.id)).all()
    at = {kind: {row.id: n for n, row in enumerate(rows)}
          for kind, rows in (("c", classes), ("t", teachers), ("r", rooms), ("s", subjects))}

    options = []
    for option in (1, 2):
        lessons: dict[tuple, dict] = {}
        instances = db.scalars(
            select(TimetableInstance).join(
                TimetableGeneration, TimetableInstance.generation_id == TimetableGeneration.id)
            .where(TimetableInstance.instance_number == option)
            .order_by(TimetableInstance.id)).all()
        for instance in instances:
            for slot in db.scalars(select(TimetableSlot).where(
                    TimetableSlot.instance_id == instance.id)):
                key = (at["c"][slot.student_group_id], slot.day_of_week, slot.slot_number)
                part = [at["s"][slot.subject_id], at["t"][slot.faculty_id], at["r"][slot.room_id]]
                lesson = lessons.setdefault(key, {"kind": slot.session_type.value, "parts": []})
                if part not in lesson["parts"]:
                    lesson["parts"].append(part)
        # [class, day, hour, "L" | "T" | "P", [[subject, teacher, room], ...]]
        options.append([[*key, {"LAB": "P", "TUTORIAL": "T"}.get(v["kind"], "L"),
                         sorted(v["parts"])] for key, v in sorted(lessons.items())])
    TARGET.parent.mkdir(parents=True, exist_ok=True)
    TARGET.write_text(json.dumps({
        "classes": [c.name for c in classes],
        "teachers": [t.name for t in teachers],
        "rooms": [r.room_code for r in rooms],
        "subjects": [s.name for s in subjects],
        "options": options,
    }, separators=(",", ":")) + "\n")
    print(f"{TARGET}: {[len(o) for o in options]} hours, "
          f"{TARGET.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
