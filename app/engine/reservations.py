"""Who and what is already booked by timetables outside the one being solved."""
from __future__ import annotations


def reservations(slots) -> dict:
    """Index placed slots per resource, the shape the constraint checker reads.

    ``faculty`` / ``room`` / ``group`` hold ``(id, day, slot)``. They are split
    so that one shared resource is enough to conflict, whatever the other two
    are. ``faculty_day_counts`` / ``faculty_week_counts`` carry the hours those
    bookings add to each teacher's load, for the daily and weekly caps (A4).
    """
    reserved: dict = {
        "faculty": set(),
        "room": set(),
        "group": set(),
        "faculty_day_counts": {},
        "faculty_week_counts": {},
    }
    week, by_day = reserved["faculty_week_counts"], reserved["faculty_day_counts"]
    for slot in slots:
        key = (slot.day_of_week, slot.slot_number)
        if slot.faculty_id is not None:
            reserved["faculty"].add((slot.faculty_id, *key))
            week[slot.faculty_id] = week.get(slot.faculty_id, 0) + 1
            days = by_day.setdefault(slot.faculty_id, {})
            days[slot.day_of_week] = days.get(slot.day_of_week, 0) + 1
        if slot.room_id is not None:
            reserved["room"].add((slot.room_id, *key))
        if slot.student_group_id is not None:
            reserved["group"].add((slot.student_group_id, *key))
    return reserved
