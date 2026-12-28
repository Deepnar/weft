"""Publishing timetables: one live timetable per class, and never a clash.

A set of instances goes live together. Whatever the classes in the set had
published before is archived first, so two timetables planned against each other
are judged against each other, not against the ones they replace.
"""
from __future__ import annotations

from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.engine.reservations import reservations
from app.models.faculty import Faculty
from app.models.generation import (
    InstanceStatus, TimetableGeneration, TimetableInstance, TimetableSlot,
    TimetableType,
)
from app.models.groups import StudentGroup
from app.models.rooms import Room

_DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]


class PublishConflict(RuntimeError):
    """Publishing would double-book a teacher, room or class."""


def _slots(db: Session, instance_ids: list[int]) -> list[TimetableSlot]:
    if not instance_ids:
        return []
    return list(db.scalars(
        select(TimetableSlot).where(TimetableSlot.instance_id.in_(instance_ids))))


def _type_of(db: Session, instance: TimetableInstance) -> TimetableType | None:
    generation = db.get(TimetableGeneration, instance.generation_id)
    return generation.timetable_type if generation else None


def publish(db: Session, instances: list[TimetableInstance]) -> None:
    """Publish the instances together and archive what they replace.

    Raises :class:`PublishConflict`, changing nothing, when a teacher, room or
    class would be booked twice. The caller commits.
    """
    chosen = {i.id for i in instances}
    slots = {i.id: _slots(db, [i.id]) for i in instances}
    replaced_groups: dict = {}
    for i in instances:
        groups = {s.student_group_id for s in slots[i.id]} - {None}
        replaced_groups.setdefault(_type_of(db, i), set()).update(groups)
    all_groups = set().union(*replaced_groups.values()) if replaced_groups else set()

    live = db.scalars(select(TimetableInstance).where(
        TimetableInstance.status == InstanceStatus.PUBLISHED,
        TimetableInstance.id.notin_(chosen),
    )).all()
    retiring, staying = [], []
    for other in live:
        # An exam timetable replaces the class's last exam timetable, not its
        # regular week.
        theirs = {s.student_group_id for s in _slots(db, [other.id])}
        same = replaced_groups.get(_type_of(db, other), set())
        (retiring if theirs & same else staying).append(other)

    # Classes in the set are suspended wherever they still appear (their
    # regular week during exams), so those bookings do not count as clashes.
    booked = [s for s in _slots(db, [i.id for i in staying])
              if s.student_group_id not in all_groups]
    for i in instances:
        _refuse_clash(db, slots[i.id], reservations(booked))
        booked += slots[i.id]

    for other in retiring:
        other.status = InstanceStatus.ARCHIVED
    now = datetime.utcnow()
    for i in instances:
        i.status = InstanceStatus.PUBLISHED
        i.published_at = now


def _refuse_clash(db: Session, slots: list[TimetableSlot], taken: dict) -> None:
    for s in slots:
        when = (s.day_of_week, s.slot_number)
        for kind, model, rid in (("faculty", Faculty, s.faculty_id),
                                 ("room", Room, s.room_id),
                                 ("group", StudentGroup, s.student_group_id)):
            if rid is None or (rid, *when) not in taken[kind]:
                continue
            who = db.get(model, rid)
            name = getattr(who, "name", None) or getattr(who, "room_code", kind)
            day = _DAYS[s.day_of_week] if s.day_of_week is not None else "one day"
            raise PublishConflict(
                f"{name} is already booked on {day} at {s.start_time:%H:%M} in "
                f"another published timetable. Generate this one again, or "
                f"move the class first.")
