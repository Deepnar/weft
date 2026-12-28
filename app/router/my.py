"""Self-service portal routes (/my/*, DD-022 #1).

Who is asking decides what they see:

- A **teacher** signs in with a JWT whose role claim is ``teacher`` and whose
  email matches a ``Faculty`` row → ``/my/schedule`` (their own slots),
  ``/my/today``, ``/my/export``.
- A **student** picks their class once with ``PUT /my/class``; an email equal
  to a ``StudentGroup.student_email`` does it for them → ``/my/timetable``
  (their group's published slots), ``/my/today``, ``/my/export``.

No list endpoint and no instance id to hunt for: the identity IS the filter.
"""
from datetime import datetime, date
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.admin import Admin
from app.models.faculty import Faculty
from app.models.groups import GroupType, StudentGroup
from app.models.generation import (TimetableInstance, TimetableSlot,
                                   InstanceStatus)
from app.utils.auth import get_current_admin, require_roles
from app.schemas.my import (MyClass, MyFaculty, MySlot, MyScheduleResponse,
                            MyTimetableResponse, MyTodayResponse, MyGroup)
from app.services.export_service import (
    generate_timetable_csv, generate_timetable_ical,
)
from app.services.pdf_service import generate_timetable_pdf
from app.services.timetable_view import grid_for, named_sessions

router = APIRouter(prefix="/my", tags=["My schedule"])

# Weekday order for the day card (datetime.weekday(): 0=Mon .. 6=Sun).
_DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday",
              "Saturday", "Sunday"]


def _resolve_faculty(db: Session, admin: Admin) -> Faculty | None:
    """The Faculty row whose email matches the caller's account."""
    return db.scalars(
        select(Faculty).where(Faculty.email == admin.email)
    ).first()


def _resolve_group(db: Session, admin: Admin) -> StudentGroup | None:
    """The class the student chose, or the one that names their email."""
    if admin.student_group_id is not None:
        return db.get(StudentGroup, admin.student_group_id)
    return db.scalars(
        select(StudentGroup).where(StudentGroup.student_email == admin.email)
    ).first()


def _published_instances(db: Session) -> list[TimetableInstance]:
    return db.scalars(
        select(TimetableInstance).where(
            TimetableInstance.status == InstanceStatus.PUBLISHED)
    ).all()


def _my_slots(db: Session, *, faculty_id: int | None = None,
              group_id: int | None = None,
              on_date: date | None = None) -> list[MySlot]:
    """Published slots for a faculty or a group, with names resolved.

    Exactly one of ``faculty_id`` / ``group_id`` should be set. When ``on_date``
    is given the slots are filtered to that weekday AND mid-year changes are
    resolved (DD-022 #2): a permanent cover/room change applies, a TEMP window
    wins inside its dates, a SWAP exchanges faculty/room, and a covered slot
    reports the new teacher/room. Without ``on_date`` the weekly base template
    is returned unchanged.
    """
    published = _published_instances(db)
    if not published:
        return []
    ids = [i.id for i in published]

    from app.services.override_resolver import resolve_slots_for_date

    query = select(TimetableSlot).where(
        TimetableSlot.instance_id.in_(ids))
    if faculty_id is not None:
        query = query.where(TimetableSlot.faculty_id == faculty_id)
    if group_id is not None:
        query = query.where(TimetableSlot.student_group_id == group_id)
    if on_date is not None:
        query = query.where(TimetableSlot.day_of_week == on_date.weekday())
    query = query.order_by(TimetableSlot.day_of_week, TimetableSlot.slot_number)
    slots = db.scalars(query).all()

    changes = resolve_slots_for_date(db, slots, on_date) if on_date is not None else None
    return [MySlot(**s) for s in named_sessions(db, slots, changes)]


def _published_slots(db: Session, *, faculty_id: int | None = None,
                     group_id: int | None = None) -> list[TimetableSlot]:
    """The caller's slots across every published timetable."""
    query = (
        select(TimetableSlot)
        .join(TimetableInstance, TimetableSlot.instance_id == TimetableInstance.id)
        .where(TimetableInstance.status == InstanceStatus.PUBLISHED)
        .order_by(TimetableSlot.day_of_week, TimetableSlot.slot_number)
    )
    if faculty_id is not None:
        query = query.where(TimetableSlot.faculty_id == faculty_id)
    if group_id is not None:
        query = query.where(TimetableSlot.student_group_id == group_id)
    return list(db.scalars(query))


def _my_grid(db: Session, **who) -> dict:
    """The weekly grid behind the caller's published slots."""
    return grid_for(db, _published_slots(db, **who))


def _faculty_schema(f: Faculty) -> MyFaculty:
    return MyFaculty(id=f.id, name=f.name, email=f.email, department=f.department)


def _group_schema(g: StudentGroup) -> MyGroup:
    return MyGroup(id=g.id, name=g.name, department=g.department,
                   year=g.year, semester=g.semester)


@router.get("/schedule", response_model=MyScheduleResponse,
            dependencies=[Depends(require_roles("teacher"))])
def my_schedule(db: Session = Depends(get_db),
                current: Admin = Depends(get_current_admin),
                date: date | None = None):
    """The caller's own published schedule.

    ``?date=YYYY-MM-DD`` returns only that date's sessions with mid-year
    changes resolved (answer "is there class on that day?"). Without it, the
    weekly base template is returned.
    """
    faculty = _resolve_faculty(db, current)
    if faculty is None:
        return MyScheduleResponse(faculty=None, slots=[],
                                  published_instance_ids=[])
    slots = _my_slots(db, faculty_id=faculty.id, on_date=date)
    ids = [i.id for i in _published_instances(db)]
    return MyScheduleResponse(faculty=_faculty_schema(faculty), slots=slots,
                              grid=_my_grid(db, faculty_id=faculty.id),
                              published_instance_ids=ids)


@router.get("/timetable", response_model=MyTimetableResponse,
            dependencies=[Depends(require_roles("student"))])
def my_timetable(db: Session = Depends(get_db),
                 current: Admin = Depends(get_current_admin),
                 date: date | None = None):
    """The caller's group published timetable (student portal).

    ``?date=YYYY-MM-DD`` returns only that date's sessions with mid-year
    changes resolved.
    """
    group = _resolve_group(db, current)
    if group is None:
        return MyTimetableResponse(group=None, slots=[],
                                   published_instance_ids=[])
    slots = _my_slots(db, group_id=group.id, on_date=date)
    ids = [i.id for i in _published_instances(db)]
    return MyTimetableResponse(group=_group_schema(group), slots=slots,
                               grid=_my_grid(db, group_id=group.id),
                               published_instance_ids=ids)


@router.get("/classes", response_model=list[MyGroup],
            dependencies=[Depends(require_roles("student"))])
def classes_to_choose_from(db: Session = Depends(get_db)):
    """The classes of the college, for a student to say which is theirs."""
    return [_group_schema(g) for g in db.scalars(
        select(StudentGroup)
        .where(StudentGroup.is_active.is_(True),
               StudentGroup.group_type == GroupType.DIVISION)
        .order_by(StudentGroup.department, StudentGroup.name))]


@router.put("/class", response_model=MyGroup,
            dependencies=[Depends(require_roles("student"))])
def choose_class(body: MyClass, db: Session = Depends(get_db),
                 current: Admin = Depends(get_current_admin)):
    group = db.get(StudentGroup, body.group_id)
    if group is None or not group.is_active:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "This class does not exist")
    current.student_group_id = group.id
    db.commit()
    return _group_schema(group)


@router.get("/today", response_model=MyTodayResponse,
            dependencies=[Depends(require_roles("teacher", "student"))])
def my_today(db: Session = Depends(get_db),
             current: Admin = Depends(get_current_admin)):
    """The caller's sessions for the current weekday (day-card data).

    Works for both a teacher (their own faculty slots) and a student (their
    group's slots). Mid-year changes are resolved against today's date
    (DD-022 #2): a permanent cover/room change applies, a TEMP window wins
    inside its dates, a SWAP exchanges faculty/room.
    """
    today = datetime.utcnow().date()
    weekday = today.weekday()
    role = getattr(current.role, "value", current.role)
    if role == "student":
        group = _resolve_group(db, current)
        if group is None:
            return MyTodayResponse(faculty=None, group=None,
                                   day_of_week=weekday, slots=[])
        slots = _my_slots(db, group_id=group.id, on_date=today)
        return MyTodayResponse(group=_group_schema(group), faculty=None,
                               day_of_week=weekday, slots=slots)
    faculty = _resolve_faculty(db, current)
    if faculty is None:
        return MyTodayResponse(faculty=None, group=None,
                               day_of_week=weekday, slots=[])
    slots = _my_slots(db, faculty_id=faculty.id, on_date=today)
    return MyTodayResponse(faculty=_faculty_schema(faculty), group=None,
                           day_of_week=weekday, slots=slots)


@router.get("/export/{ext}")
def my_export(ext: str,
              db: Session = Depends(get_db),
              current: Admin = Depends(get_current_admin)):
    """Export the caller's own week, gathered from every published timetable."""
    if ext not in ("pdf", "csv", "ical"):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND,
                            detail="Unknown export format")

    role = getattr(current.role, "value", current.role)
    if role == "student":
        group = _resolve_group(db, current)
        if group is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND,
                                detail="No student group for this account")
        faculty_id, group_id = None, group.id
        name = group.name.replace(" ", "-")
        title = f"{group.name} — Timetable"
    else:
        faculty = _resolve_faculty(db, current)
        if faculty is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND,
                                detail="No faculty record for this account")
        faculty_id, group_id = faculty.id, None
        name = faculty.name.replace(" ", "-")
        title = f"{faculty.name} — Timetable"

    # Every class has its own published timetable, so a teacher's week is
    # spread over several of them.
    slots = _published_slots(db, faculty_id=faculty_id, group_id=group_id)
    if not slots:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND,
                            detail="No published timetable has classes for you yet")

    if ext == "pdf":
        buffer = generate_timetable_pdf(
            db, slots, title=title, one_grid=faculty_id is not None)
        media, filename = "application/pdf", f"{name}-timetable.pdf"
    elif ext == "csv":
        buffer = generate_timetable_csv(slots, db)
        media, filename = "text/csv", f"{name}-timetable.csv"
    else:
        buffer = generate_timetable_ical(slots, db)
        media, filename = "text/calendar", f"{name}-timetable.ics"
    return StreamingResponse(
        buffer, media_type=media,
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )
