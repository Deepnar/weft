"""Fill an empty database with a small invented college, ready to explore.

Fernhill College has three departments, eighteen classes, shared teachers and
labs, and a published timetable. Nobody in it is real.

    uv run python -m scripts.seed_demo            # empty database only
    uv run python -m scripts.seed_demo --reset    # start the demo again

``--reset`` refuses to touch a database that holds anyone outside the demo.
"""
from __future__ import annotations

import argparse
import json
import sys

from sqlalchemy import select, text

from app.database import SessionLocal
from app.engine.batch import create_batch, run_batch
from app.models import HardConstraint, SoftConstraint
from app.models.admin import Admin, AdminRole
from app.models.faculty import Faculty
from app.models.generation import (
    TimetableBatch, TimetableGeneration, TimetableInstance, VariationMode,
)
from app.models.groups import GroupType, StudentGroup
from app.models.profiles import (
    ParamType, ProfileParameter, ProfileResource, ResourceType, ScopeType,
    TimetableProfile,
)
from app.models.rooms import Room, RoomType
from app.models.subject_assignments import SubjectAssignment
from app.models.subjects import Subject
from app.services.publishing import publish
from app.utils.auth import hash_password

DOMAIN = "fernhill.example.edu"
ACADEMIC_YEAR = "2026-27"
# Printed on the demo sign-in page. Never use it for a real account.
PASSWORD = "fernhill-demo"

# Per department and year: theory subjects (code, name, hours a week, tutorial
# hours) and the practicals of that year.
DEPARTMENTS = {
    ("Computer Science", "CS"): {
        2: ([("DSA", "Data structures", 4, 1), ("DLD", "Digital logic", 3, 0),
             ("DMA", "Discrete mathematics", 3, 1), ("DBS", "Database systems", 3, 0),
             ("PRO", "Professional writing", 2, 0)],
            [("DSA", "Data structures lab"), ("DBS", "Databases lab")]),
        3: ([("OPS", "Operating systems", 4, 0), ("NET", "Computer networks", 3, 0),
             ("ALG", "Algorithms", 3, 1), ("SWE", "Software engineering", 3, 0),
             ("STA", "Applied statistics", 3, 1)],
            [("OPS", "Operating systems lab"), ("NET", "Networks lab")]),
        4: ([("MLE", "Machine learning", 4, 0), ("SEC", "Information security", 3, 0),
             ("DIS", "Distributed systems", 3, 0), ("HCI", "Human-computer interaction", 3, 0)],
            [("MLE", "Machine learning lab"), ("PRJ", "Final project")]),
    },
    ("Electronics", "EC"): {
        2: ([("CIR", "Circuit theory", 4, 1), ("DEV", "Electronic devices", 3, 0),
             ("MAT", "Engineering mathematics", 3, 1), ("SIG", "Signals and systems", 3, 0),
             ("PRO", "Professional writing", 2, 0)],
            [("CIR", "Circuits lab"), ("DEV", "Devices lab")]),
        3: ([("COM", "Analog communication", 4, 0), ("MIC", "Microprocessors", 3, 0),
             ("CTL", "Control systems", 3, 1), ("EMF", "Electromagnetics", 3, 1),
             ("VLS", "VLSI design", 3, 0)],
            [("COM", "Communication lab"), ("MIC", "Microprocessors lab")]),
        4: ([("DSP", "Signal processing", 4, 0), ("EMB", "Embedded systems", 3, 0),
             ("WIR", "Wireless networks", 3, 0), ("OPT", "Optical communication", 3, 0)],
            [("DSP", "Signal processing lab"), ("PRJ", "Final project")]),
    },
    ("Mechanical", "ME"): {
        2: ([("THE", "Thermodynamics", 4, 1), ("MOM", "Mechanics of materials", 3, 1),
             ("MAN", "Manufacturing processes", 3, 0), ("MET", "Metallurgy", 3, 0),
             ("PRO", "Professional writing", 2, 0)],
            [("MAN", "Workshop"), ("MET", "Materials lab")]),
        3: ([("FLU", "Fluid mechanics", 4, 0), ("KIN", "Kinematics of machines", 3, 1),
             ("HTR", "Heat transfer", 3, 0), ("DES", "Machine design", 3, 1),
             ("MEA", "Measurements", 3, 0)],
            [("FLU", "Fluids lab"), ("HTR", "Heat transfer lab")]),
        4: ([("ROB", "Robotics", 4, 0), ("CAD", "Computer-aided design", 3, 0),
             ("ENE", "Energy engineering", 3, 0), ("OPR", "Operations research", 3, 0)],
            [("CAD", "CAD lab"), ("PRJ", "Final project")]),
    },
}
TEACHERS = {
    "CS": ["Mara Lindqvist", "Tobias Achterberg", "Ines Carvalho", "Rohan Deshpande",
           "Yuki Tanemura", "Clara Whitcombe", "Samuel Okonjo", "Leila Farahani",
           "Peter Novotny", "Anjali Raghavan", "Gareth Pugh"],
    "EC": ["Henrik Solberg", "Priyanka Menon", "Otto Brandvold", "Nadia Benali",
           "Victor Salcedo", "Emeka Nwosu", "Judith Kowalczyk", "Farid Haddad",
           "Meera Chaudhuri", "Alan Trevelyan", "Sofia Marchetti"],
    "ME": ["Ruth Abernathy", "Kaito Morishita", "Devika Nambiar", "Lars Eklund",
           "Omar Siddiqui", "Beatriz Fonseca", "Callum Drummond", "Ngozi Adeyemi",
           "Walter Hennig", "Sunita Bhargava", "Pavel Dvorak"],
}
SLOT_TIMES = [["09:00", "10:00"], ["10:00", "11:00"], ["11:00", "12:00"],
              ["12:00", "13:00"], ["14:00", "15:00"], ["15:00", "16:00"],
              ["16:00", "17:00"]]

_TABLES = [
    "app_notifications", "timetable_slots", "timetable_instances",
    "timetable_generations", "timetable_batches", "timetable_overrides",
    "timetable_history", "timetable_reset_log", "profile_combination_members",
    "profile_combinations", "profile_parameters", "profile_resources",
    "timetable_profiles", "subject_assignments", "hard_constraints",
    "soft_constraints", "faculty_availability", "room_blackouts",
    "faculty_subject_competency", "student_groups", "subjects", "faculty",
    "rooms", "audit_logs",
]


class NotDemoData(RuntimeError):
    pass


def reset(db) -> None:
    """Remove the demo. Any teacher or account from elsewhere stops it."""
    for model, what in ((Faculty, "teacher"), (Admin, "account")):
        stranger = db.scalars(
            select(model).where(model.email.notlike(f"%@{DOMAIN}")).limit(1)).first()
        if stranger is not None:
            raise NotDemoData(
                f"This database has a {what} that is not part of the demo, so it "
                "was left alone. Point DB_NAME at an empty database instead.")
    db.execute(text(f"TRUNCATE {', '.join(_TABLES)}, admins RESTART IDENTITY CASCADE"))
    # The college-wide rules a migration put there went with the table.
    from app.engine.constraint_registry import DEFAULT_INSTITUTIONAL_CONFIGS
    for rule, config in DEFAULT_INSTITUTIONAL_CONFIGS.items():
        db.add(HardConstraint(profile_id=None, constraint_type=rule,
                              config_json=dict(config)))
    db.commit()


def _email(name: str) -> str:
    return f"{name.lower().replace(' ', '.')}@{DOMAIN}"


class _Department:
    """One department's staff and rooms, handing out the least busy teacher."""

    def __init__(self, db, name: str, code: str, offset: int):
        self.db, self.name, self.code = db, name, code
        self.load = {}
        for teacher in TEACHERS[code]:
            row = Faculty(name=teacher, email=_email(teacher), department=name,
                          max_hours_per_week=18, max_hours_per_day=5)
            db.add(row)
            self.load[row] = 0
        self.classrooms = [
            Room(name=f"{code} {n}", room_code=f"{code}{n}", building=f"{name} wing",
                 room_type=RoomType.CLASSROOM, capacity=70, floor=n // 100,
                 has_projector=True)
            for n in (101, 102, 201, 202, 301, 302)]
        self.labs = [
            Room(name=f"{code} lab {n}", room_code=f"{code}-L{n}",
                 building=f"{name} wing", room_type=RoomType.LAB, capacity=36,
                 floor=0) for n in (1, 2, 3, 4)]
        db.add_all(self.classrooms + self.labs)
        db.flush()

    def teacher(self, hours: int, avoid=()) -> Faculty:
        choice = min((f for f in self.load if f not in avoid),
                     key=lambda f: (self.load[f], f.id))
        self.load[choice] += hours
        return choice


def _subject(db, dept, year, code, name, kind, hours) -> Subject:
    lab = kind == "LAB"
    row = Subject(
        name=name, subject_code=f"{dept.code}{year}-{code}{'L' if lab else ''}",
        department=dept.name, semester=2 * year - 1, hours_per_week=hours,
        requires_lab=lab, requirements_json={
            "session_type": kind, "room_types": ["LAB" if lab else "CLASSROOM"],
            "min_capacity": 30 if lab else 60})
    db.add(row)
    db.flush()
    return row


def _plan_year(db, dept: _Department, year: int, theory, labs, rooms) -> list:
    """Two classes of one year, taught by the same people where hours allow."""
    classes = [
        StudentGroup(name=f"{dept.code}-{year}{letter}", group_type=GroupType.DIVISION,
                     department=dept.name, year=year, semester=2 * year - 1,
                     strength=60, home_room_id=room.id)
        for letter, room in zip("AB", rooms)]
    db.add_all(classes)
    db.flush()
    subjects = []
    for code, name, hours, tutorial in theory:
        subject = _subject(db, dept, year, code, name, "LECTURE", hours + tutorial)
        subjects.append(subject)
        teacher = dept.teacher(2 * (hours + tutorial))
        for group in classes:
            db.add(SubjectAssignment(
                subject_id=subject.id, group_id=group.id, faculty_id=teacher.id,
                weekly_hours=hours + tutorial, tutorial_hours=tutorial or None))
    practicals = [_subject(db, dept, year, code, name, "LAB", 2) for code, name in labs]
    # Half the class does one practical while the other half does the other,
    # and they swap in the second window.
    for group in classes:
        first, second = dept.teacher(4), None
        second = dept.teacher(4, avoid=(first,))
        for window, order in ((1, practicals), (2, practicals[::-1])):
            for batch, subject in enumerate(order, start=1):
                db.add(SubjectAssignment(
                    subject_id=subject.id, group_id=group.id,
                    faculty_id=(first if subject is practicals[0] else second).id,
                    weekly_hours=2, batch_number=batch, period_number=window,
                    block_length=2))
    db.flush()
    return [(group, subjects + practicals) for group in classes]


def _profile(db, dept: _Department, group: StudentGroup, subjects, admin) -> int:
    profile = TimetableProfile(
        name=group.name, scope_type=ScopeType.DIVISION, academic_year=ACADEMIC_YEAR,
        semester=group.semester, department=dept.name, created_by=admin.id)
    db.add(profile)
    db.flush()
    teachers = set(db.scalars(select(SubjectAssignment.faculty_id).where(
        SubjectAssignment.group_id == group.id)))
    home = db.get(Room, group.home_room_id)
    for kind, ids in (
        (ResourceType.STUDENT_GROUP, [group.id]),
        (ResourceType.FACULTY, sorted(teachers)),
        (ResourceType.ROOM, [r.id for r in dept.classrooms + dept.labs]),
        (ResourceType.SUBJECT, [s.id for s in subjects]),
    ):
        db.add_all(ProfileResource(profile_id=profile.id, resource_type=kind,
                                   resource_id=i) for i in ids)
    for key, value, kind in (
        ("slots_per_day", str(len(SLOT_TIMES)), ParamType.INT),
        ("slot_times", json.dumps(SLOT_TIMES), ParamType.JSON),
        ("working_days", '["MON","TUE","WED","THU","FRI"]', ParamType.JSON),
        ("term_start", "2026-08-03", ParamType.STRING),
        ("preferred_rooms", json.dumps([home.room_code]), ParamType.JSON),
    ):
        db.add(ProfileParameter(profile_id=profile.id, param_key=key,
                                param_value=value, param_type=kind))
    db.add(HardConstraint(profile_id=profile.id, constraint_type="CONTIGUOUS_LAB_SLOTS",
                          config_json={"default_block_length": 2}))
    db.add(SoftConstraint(profile_id=profile.id, constraint_type="ROOM_STABILITY",
                          config_json={}, weight=1.0))
    return profile.id


def seed(db) -> dict:
    if db.scalars(select(Faculty).limit(1)).first() is not None:
        raise NotDemoData("This database already has data, so nothing was added. "
                          "Use --reset to start the demo again.")
    password = hash_password(PASSWORD)
    accounts = {
        role: Admin(email=f"{role.value}@{DOMAIN}", name=name, role=role,
                    password=password)
        for role, name in ((AdminRole.ADMIN, "Robin Ashdown"),
                           (AdminRole.HOD, "Noor Haldane"),
                           (AdminRole.STUDENT, "Class CS-3A"))}
    db.add_all(accounts.values())
    db.flush()

    profile_ids = []
    for offset, ((name, code), years) in enumerate(DEPARTMENTS.items()):
        dept = _Department(db, name, code, offset)
        for n, (year, (theory, labs)) in enumerate(years.items()):
            rooms = dept.classrooms[2 * n:2 * n + 2]
            for group, subjects in _plan_year(db, dept, year, theory, labs, rooms):
                profile_ids.append(
                    _profile(db, dept, group, subjects, accounts[AdminRole.ADMIN]))

    # One teacher and one class can sign in and see their own week.
    teacher = db.scalars(select(Faculty).order_by(Faculty.id)).first()
    db.add(Admin(email=teacher.email, name=teacher.name, role=AdminRole.TEACHER,
                 password=password))
    db.scalars(select(StudentGroup).where(StudentGroup.name == "CS-3A")).one(
        ).student_email = accounts[AdminRole.STUDENT].email
    db.commit()

    batch = create_batch(db, profile_ids, ACADEMIC_YEAR, 2, VariationMode.RANDOM,
                         accounts[AdminRole.ADMIN].id)
    print(f"Planning {len(profile_ids)} classes…")
    run_batch(batch.id)
    db.expire_all()
    batch = db.get(TimetableBatch, batch.id)
    if batch.status != "COMPLETED":
        raise RuntimeError(batch.error_log)
    chosen = db.scalars(
        select(TimetableInstance)
        .join(TimetableGeneration,
              TimetableInstance.generation_id == TimetableGeneration.id)
        .where(TimetableGeneration.batch_id == batch.id,
               TimetableInstance.instance_number == 1)).all()
    publish(db, list(chosen))
    db.commit()
    return {
        "classes": len(profile_ids),
        "unplaced hours": sum(u["hours"] for i in chosen for u in i.unplaced_sessions or []),
        "seconds": round(batch.run_duration_ms / 1000, 1),
        "sign in as": ", ".join(
            [a.email for a in accounts.values()] + [teacher.email]),
        "password": PASSWORD,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reset", action="store_true",
                        help="remove the demo first; refuses if other data exists")
    parser.add_argument("--if-empty", action="store_true",
                        help="succeed without doing anything when there is data")
    args = parser.parse_args()
    db = SessionLocal()
    try:
        if args.reset:
            reset(db)
        for key, value in seed(db).items():
            print(f"{key:>15}: {value}")
        return 0
    except NotDemoData as exc:
        print(exc)
        return 0 if args.if_empty else 1
    finally:
        db.close()


if __name__ == "__main__":
    sys.exit(main())
