import csv
import io
import json
import logging
import re
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, status
from sqlalchemy.orm import Session
from sqlalchemy import select
from app.database import get_db
from app.models.rooms import Room, RoomType
from app.models.faculty import Faculty
from app.models.groups import StudentGroup, GroupType
from app.models.subjects import Subject
from app.models.subject_assignments import SubjectAssignment
from app.models.admin import Admin
from app.tenancy import LimitReached, NotInCollege
from app.utils.auth import get_current_admin, require_roles

logger = logging.getLogger("timetable")

router = APIRouter(prefix="/import", tags=["CSV Import"],
                 dependencies=[Depends(require_roles("admin", "hod"))])

# Upload hardening (security audit H-6): cap the file size and row count so a
# malicious or accidental upload cannot exhaust server memory or spin the
# all-or-nothing import for minutes.
MAX_CSV_BYTES = 10 * 1024 * 1024  # 10 MB
MAX_CSV_ROWS = 50_000


def parse_csv(file: UploadFile) -> list[dict]:
    content = file.file.read(MAX_CSV_BYTES + 1)
    if len(content) > MAX_CSV_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"Upload too large (max {MAX_CSV_BYTES // (1024 * 1024)} MB)",
        )
    try:
        # Excel starts its UTF-8 files with a mark that is not part of the text.
        text = content.decode("utf-8-sig")
        # Spreadsheets in many countries separate the cells with a semicolon.
        first = text.partition("\n")[0]
        comma = ";" if first.count(";") > first.count(",") else ","
        rows = list(csv.DictReader(io.StringIO(text), delimiter=comma))
    except (UnicodeDecodeError, csv.Error):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This is not a CSV file in UTF-8. Save it as CSV UTF-8 and try again.",
        )
    if len(rows) > MAX_CSV_ROWS:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"Too many rows (max {MAX_CSV_ROWS})",
        )
    return rows


def _in_words(error: Exception) -> str:
    """What is wrong with a row, for the person who typed it."""
    text = str(error)
    if isinstance(error, KeyError):
        return f"the column {error.args[0]} is missing"
    if isinstance(error, (TypeError, AttributeError)):
        return "the row has fewer cells than the first line"
    if match := re.match(r"invalid literal for int\(\).*: (.*)$", text):
        found = match[1].strip("'\"")
        return f"{found} is not a whole number" if found else "a number is missing"
    if match := re.match(r"'?(.*?)'? is not a valid (Room|Group)Type", text):
        kinds = RoomType if match[2] == "Room" else GroupType
        return f"{match[1] or 'an empty type'} is not one of {', '.join(k.value for k in kinds)}"
    return text


def _atomic_import(db: Session, rows: list[dict], build) -> dict:
    """Import all-or-nothing.

    ``build(row, seen)`` must construct the ORM object and raise ``ValueError``
    with a per-row message when the row is invalid (duplicate, missing or bad
    field). Nothing is committed unless *every* row is valid, so a rejected
    upload can never leave the DB holding rows the response did not report.
    """
    pending = []
    errors = []
    for i, row in enumerate(rows, start=2):
        try:
            pending.append(build(row))
        except (KeyError, ValueError, TypeError, AttributeError) as e:
            errors.append({"row": i, "error": _in_words(e)})

    if errors:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "inserted": 0,
                "errors": errors,
                "total_rows": len(rows),
                "message": "Import rejected: fix the errors and re-upload.",
            },
        )

    try:
        db.add_all(pending)
        db.commit()
    except (LimitReached, NotInCollege):
        raise
    except Exception:  # noqa: BLE001 — integrity error at commit
        logger.exception("CSV import failed at commit")
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "inserted": 0,
                "errors": [{"row": None, "error": "a value is too long, or used twice"}],
                "total_rows": len(rows),
                "message": "Import rejected: fix the errors and re-upload.",
            },
        )
    return {"inserted": len(pending), "errors": [], "total_rows": len(rows)}


@router.post("/rooms")
def import_rooms(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_admin: Admin = Depends(get_current_admin)
):
    rows = parse_csv(file)
    seen = set()

    def build(row):
        room_code = (row.get("room_code") or "").strip()
        if not room_code:
            raise ValueError("room_code is required")
        if room_code in seen:
            raise ValueError(f"duplicate room_code {room_code} within the file")
        seen.add(room_code)
        existing = db.scalars(select(Room).where(
            Room.room_code == room_code)).first()
        if existing:
            raise ValueError(f"room_code {room_code} already exists")
        return Room(
            name=row["name"],
            room_code=room_code,
            room_type=RoomType(row["room_type"].upper()),
            capacity=int(row["capacity"]),
            building=row.get("building") or None,
            floor=int(row["floor"]) if row.get("floor") else None,
            has_projector=row.get("has_projector", "false").lower() == "true",
            has_ac=row.get("has_ac", "false").lower() == "true",
            equipment_json=_optional_json(row, "equipment_json"),
        )

    return _atomic_import(db, rows, build)


@router.post("/faculty")
def import_faculty(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_admin: Admin = Depends(get_current_admin)
):
    rows = parse_csv(file)
    seen = set()

    def build(row):
        email = (row.get("email") or "").strip()
        if not email:
            raise ValueError("email is required")
        if email in seen:
            raise ValueError(f"duplicate email {email} within the file")
        seen.add(email)
        existing = db.scalars(select(Faculty).where(
            Faculty.email == email)).first()
        if existing:
            raise ValueError(f"email {email} already exists")
        return Faculty(
            name=row["name"],
            email=email,
            department=row["department"],
            max_hours_per_week=int(row.get("max_hours_per_week", 20)),
            max_hours_per_day=int(row.get("max_hours_per_day", 5)),
        )

    return _atomic_import(db, rows, build)


@router.post("/groups")
def import_groups(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_admin: Admin = Depends(get_current_admin)
):
    rows = parse_csv(file)

    def build(row):
        name = (row.get("name") or "").strip()
        if not name:
            raise ValueError("name is required")
        return StudentGroup(
            name=name,
            group_type=GroupType(row["group_type"].upper()),
            department=row["department"],
            year=int(row["year"]) if row.get("year") else None,
            semester=int(row["semester"]) if row.get("semester") else None,
            strength=int(row["strength"]),
        )

    return _atomic_import(db, rows, build)


@router.post("/subjects")
def import_subjects(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_admin: Admin = Depends(get_current_admin)
):
    rows = parse_csv(file)
    seen = set()

    def build(row):
        subject_code = (row.get("subject_code") or "").strip()
        if not subject_code:
            raise ValueError("subject_code is required")
        if subject_code in seen:
            raise ValueError(f"duplicate subject_code {subject_code} within the file")
        seen.add(subject_code)
        existing = db.scalars(select(Subject).where(
            Subject.subject_code == subject_code)).first()
        if existing:
            raise ValueError(f"subject_code {subject_code} already exists")
        return Subject(
            name=row["name"],
            subject_code=subject_code,
            department=row["department"],
            semester=int(row["semester"]),
            hours_per_week=int(row["hours_per_week"]),
            requires_lab=row.get("requires_lab", "false").lower() == "true",
            requirements_json=_optional_json(row, "requirements_json"),
        )

    return _atomic_import(db, rows, build)


@router.post("/assignments")
def import_assignments(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_admin: Admin = Depends(get_current_admin)
):
    """Who teaches what, by class name, subject code and the teacher's email."""
    rows = parse_csv(file)
    classes = {g.name.lower(): g for g in db.scalars(
        select(StudentGroup).where(StudentGroup.is_active.is_(True)))}
    subjects = {s.subject_code.lower(): s for s in db.scalars(
        select(Subject).where(Subject.is_active.is_(True)))}
    teachers = {f.email.lower(): f for f in db.scalars(
        select(Faculty).where(Faculty.is_active.is_(True)))}
    used = {(a.subject_id, a.group_id, a.batch_number or 0, a.period_number or 0)
            for a in db.scalars(select(SubjectAssignment))}

    def named(known: dict, row: dict, column: str, what: str):
        wanted = row[column].strip()
        if wanted.lower() not in known:
            raise ValueError(f"{what} {wanted} is not in the list yet")
        return known[wanted.lower()]

    def number(row: dict, column: str, low: int, high: int) -> int | None:
        cell = (row.get(column) or "").strip()
        if not cell:
            return None
        if not low <= int(cell) <= high:
            raise ValueError(f"{column} must be between {low} and {high}")
        return int(cell)

    def build(row):
        group = named(classes, row, "class", "class")
        subject = named(subjects, row, "subject_code", "subject")
        teacher = (named(teachers, row, "teacher_email", "teacher")
                   if (row.get("teacher_email") or "").strip() else None)
        batch = number(row, "batch", 1, 50)
        period = number(row, "lab_period", 1, 50)
        place = (subject.id, group.id, batch or 0, period or 0)
        if place in used:
            raise ValueError(f"{group.name} already has {subject.subject_code}"
                             + (f" for batch {batch}" if batch else ""))
        used.add(place)
        return SubjectAssignment(
            group_id=group.id, subject_id=subject.id,
            faculty_id=teacher.id if teacher else None,
            weekly_hours=number(row, "weekly_hours", 1, 40) or subject.hours_per_week,
            tutorial_hours=number(row, "tutorial_hours", 0, 40),
            batch_number=batch, period_number=period)

    return _atomic_import(db, rows, build)


def _optional_json(row: dict, key: str):
    """Parse an optional CSV cell holding a JSON document.

    A blank/absent cell yields ``None``; a malformed document raises a
    ``ValueError`` (JSONDecodeError subclasses it) which the atomic importer
    turns into a per-row 422.
    """
    raw = (row.get(key) or "").strip()
    if not raw:
        return None
    return json.loads(raw)
