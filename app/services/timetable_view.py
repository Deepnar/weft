"""Timetables as people read them: names instead of ids, in as few queries as
the question allows. Shared by the viewer, the portals, the overview and the PDF.
"""
from __future__ import annotations

from collections import defaultdict

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.engine.profile_resolver import ProfileResolver
from app.engine.time_grid import grid_layout
from app.models.faculty import Faculty
from app.models.generation import (
    TimetableGeneration, TimetableInstance, TimetableSlot,
)
from app.models.groups import StudentGroup
from app.models.rooms import Room
from app.models.subjects import Subject


def _by_id(db: Session, model, ids) -> dict:
    ids = {i for i in ids if i is not None}
    if not ids:
        return {}
    return {row.id: row for row in db.scalars(select(model).where(model.id.in_(ids)))}


def named_sessions(db: Session, slots: list[TimetableSlot],
                   effective: dict[int, tuple] | None = None) -> list[dict]:
    """Each slot with its names. ``effective`` maps a slot id to the
    ``(faculty_id, room_id)`` that apply once mid-year changes are resolved."""
    effective = effective or {}
    who_where = {s.id: effective.get(s.id, (s.faculty_id, s.room_id)) for s in slots}
    subjects = _by_id(db, Subject, (s.subject_id for s in slots))
    groups = _by_id(db, StudentGroup, (s.student_group_id for s in slots))
    faculty = _by_id(db, Faculty, (f for f, _r in who_where.values()))
    rooms = _by_id(db, Room, (r for _f, r in who_where.values()))

    out = []
    for s in slots:
        faculty_id, room_id = who_where[s.id]
        subject, group = subjects.get(s.subject_id), groups.get(s.student_group_id)
        teacher, room = faculty.get(faculty_id), rooms.get(room_id)
        out.append({
            "id": s.id,
            "day_of_week": s.day_of_week,
            "slot_number": s.slot_number,
            "start_time": s.start_time,
            "end_time": s.end_time,
            "subject_id": s.subject_id,
            "faculty_id": faculty_id,
            "room_id": room_id,
            "group_id": s.student_group_id,
            "subject_code": subject.subject_code if subject else None,
            "subject_name": subject.name if subject else None,
            "faculty_name": teacher.name if teacher else None,
            "room_code": room.room_code if room else None,
            "group_name": group.name if group else None,
            "session_type": getattr(s.session_type, "value", s.session_type),
            "batches": s.batch_list or (
                [s.batch_number] if s.batch_number is not None else []),
            "is_manual_override": s.is_manual_override,
        })
    return out


def grid_for(db: Session, slots: list[TimetableSlot],
             instance_ids: set[int] | None = None) -> dict:
    """The days and rows to draw these slots on.

    Every profile the slots came from contributes, because a teacher's classes
    can keep different breaks (see :func:`app.engine.time_grid.grid_layout`).
    """
    ids = instance_ids or {s.instance_id for s in slots}
    sources = db.execute(
        select(TimetableGeneration.profile_id, TimetableGeneration.combination_id)
        .join(TimetableInstance,
              TimetableInstance.generation_id == TimetableGeneration.id)
        .where(TimetableInstance.id.in_(ids)).distinct()
    ).all() if ids else []
    resolver = ProfileResolver(db)
    # require_active off: an old timetable is still drawn after its profile
    # was archived.
    params = [
        resolver.resolve(profile_id=p, combination_id=c, require_active=False).params
        for p, c in sorted(sources, key=str) if p or c
    ]
    return grid_layout(params, slots)


def week_strips(db: Session, instance_ids: list[int]) -> dict[int, list[list]]:
    """The shape of each timetable's week: per day, one subject id per slot.

    ``None`` is a slot without a class. Days run from the first to the last
    used one, and every day of an instance has the same length, so the strips
    of many classes can be compared at a glance.
    """
    cells: dict[int, dict[tuple[int, int], int]] = defaultdict(dict)
    if not instance_ids:
        return {}
    rows = db.execute(select(
        TimetableSlot.instance_id, TimetableSlot.day_of_week,
        TimetableSlot.slot_number, TimetableSlot.subject_id,
    ).where(TimetableSlot.instance_id.in_(instance_ids),
            TimetableSlot.day_of_week.isnot(None)).order_by(TimetableSlot.id))
    for instance_id, day, slot, subject_id in rows:
        cells[instance_id].setdefault((day, slot), subject_id)
    return {i: _strip(placed) for i, placed in cells.items()}


def _strip(placed: dict[tuple[int, int], int]) -> list[list]:
    days = range(max(4, max(d for d, _s in placed)) + 1)
    length = max(s for _d, s in placed)
    return [[placed.get((d, s)) for s in range(1, length + 1)] for d in days]


def strip_of(slots: list) -> list[list]:
    """:func:`week_strips` for one class whose lessons are not stored yet."""
    placed: dict[tuple[int, int], int] = {}
    for s in slots:
        if s.day_of_week is not None:
            placed.setdefault((s.day_of_week, s.slot_number), s.subject_id)
    return _strip(placed) if placed else []
