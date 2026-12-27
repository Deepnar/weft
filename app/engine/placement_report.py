"""Why sessions could not be placed, in words an admin can act on.

The solver's acceptance test stops at the first broken rule and keeps nothing.
After a run this module replays every start time an unplaced session could have
used, asks the full checker what blocked it, and counts the answers:
"Prof. Rao is teaching another class (31 of 40 possible times)".
"""
from __future__ import annotations

from collections import Counter

from app.engine.constraint_checker import SlotCandidate
from app.models.faculty import Faculty
from app.models.groups import StudentGroup
from app.models.subjects import Subject

# Rules a different room could satisfy. When a room fails for any other reason
# the time itself is blocked, so trying further rooms cannot change the answer.
_ROOM_RULES = {
    "NO_ROOM_DOUBLE_BOOK",
    "NO_CROSS_TIMETABLE_ROOM_CONFLICT",
    "ROOM_REQUIREMENTS_MET",
    "RESPECT_ROOM_BLACKOUT",
    "ROOM_CAPACITY_SUFFICIENT",
}

_MESSAGES = {
    "NO_TEACHER_DOUBLE_BOOK": "{faculty} is teaching another class",
    "NO_ROOM_DOUBLE_BOOK": "Every suitable room is in use",
    "NO_GROUP_DOUBLE_BOOK": "{group} already has a class",
    "NO_CROSS_TIMETABLE_TEACHER_CONFLICT":
        "{faculty} is teaching in another published timetable",
    "NO_CROSS_TIMETABLE_ROOM_CONFLICT":
        "Every suitable room is used by another published timetable",
    "NO_CROSS_TIMETABLE_GROUP_CONFLICT":
        "{group} is booked in another published timetable",
    "ROOM_REQUIREMENTS_MET": "No room meets the subject's requirements",
    "ROOM_CAPACITY_SUFFICIENT": "No free room is large enough for {group}",
    "RESPECT_TEACHER_UNAVAILABILITY": "{faculty} is marked unavailable",
    "RESPECT_ROOM_BLACKOUT": "Every suitable room is blacked out",
    "NO_TEACHING_IN_BREAK_SLOT": "The session would run through a break",
    "SAME_SUBJECT_SAME_DAY": "{group} already has a {subject} lecture that day",
    "MAX_ONE_LAB_PER_DAY": "{group} already has a lab that day",
    "FACULTY_MAX_HOURS_PER_DAY": "{faculty} would exceed their daily hours",
    "FACULTY_MAX_HOURS_PER_WEEK": "{faculty} would exceed their weekly hours",
    "NO_START_TIME": "No run of {hours} free hours fits in the teaching week",
    "SOLVER_LIMIT":
        "A free time exists, but the solver found no arrangement that uses it",
}


def describe_unplaced(solver, checker) -> list[dict]:
    """One entry per distinct unplaced session, most-blocking rule first.

    ``solver`` must have finished: its committed slots are what the sessions
    are replayed against, through ``checker``.
    """
    grouped: dict[tuple, list] = {}
    for s in solver.unscheduled:
        key = (s.subject_id, s.faculty_id, s.student_group_id, s.batch_number,
               getattr(s.session_type, "value", s.session_type), s.block_length)
        grouped.setdefault(key, []).append(s)

    report = []
    for same in grouped.values():
        session = same[0]
        subject = solver.db.get(Subject, session.subject_id)
        faculty = solver.db.get(Faculty, session.faculty_id)
        group = solver.db.get(StudentGroup, session.student_group_id)
        names = {
            "subject": subject.name if subject else "this subject",
            "faculty": faculty.name if faculty else "The teacher",
            "group": group.name if group else "The group",
            "hours": session.block_length,
        }
        blocked, total = _blocking_rules(solver, checker, session)
        report.append({
            "subject_code": subject.subject_code if subject else None,
            "subject_name": subject.name if subject else None,
            "group_name": group.name if group else None,
            "faculty_name": faculty.name if faculty else None,
            "session_type": getattr(
                session.session_type, "value", session.session_type),
            "batches": session.batch_list or (
                [session.batch_number] if session.batch_number else []),
            "hours": session.block_length * len(same),
            "reasons": [
                {
                    "rule": rule,
                    "message": _MESSAGES.get(
                        rule, rule.replace("_", " ").capitalize()).format(**names),
                    "blocked": count,
                    "total": total,
                }
                for rule, count in blocked.most_common()
            ],
        })
    return report


def _blocking_rules(solver, checker, session) -> tuple[Counter, int]:
    """How many of the session's possible start times each rule blocks."""
    slots = {n: (start, end) for n, start, end in solver._build_slot_times()}
    breaks = solver._break_slots()
    starts = [
        (day, n)
        for day in solver._get_working_days() if solver._day_allowed_for(day, session)
        for n in slots
        if n not in breaks and n + session.block_length - 1 in slots
    ]
    if not starts:
        return Counter({"NO_START_TIME": 1}), 1
    rooms = solver._get_rooms(session.room_requirements, session=session)
    if not rooms:
        return Counter({"ROOM_REQUIREMENTS_MET": len(starts)}), len(starts)

    blocked: Counter = Counter()
    for day, n in starts:
        best: set[str] | None = None
        for room in rooms:
            violations = {v.constraint for v in checker.check_all(SlotCandidate(
                instance_id=solver.instance_id,
                day_of_week=day,
                slot_number=n,
                start_time=slots[n][0],
                end_time=slots[n + session.block_length - 1][1],
                faculty_id=session.faculty_id,
                room_id=room.id,
                student_group_id=session.student_group_id,
                subject_id=session.subject_id,
                session_type=session.session_type,
                slot_date=solver._materialize_slot_date(day),
                is_cross_department=session.is_cross_department,
                block_length=session.block_length,
                batch_number=session.batch_number,
                window_key=session.window_key,
            ))}
            if best is None or len(violations) < len(best):
                best = violations
            time_rules = violations - _ROOM_RULES
            if time_rules:
                best = time_rules
                break
            if not violations:
                break
        blocked.update(best or {"SOLVER_LIMIT"})
    return blocked, len(starts)
