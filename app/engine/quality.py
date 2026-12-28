"""How good a timetable is to live with, as numbers.

Hard rules decide whether a timetable is *legal*; soft constraints express what
one college configured. Neither says whether students sit idle for two hours or
have seven classes one day and three the next. This module prices exactly that,
for two readers: :mod:`app.engine.improver` minimises :func:`group_day_cost` and
:func:`teacher_day_cost`, and :func:`assess` turns the finished timetable into
the plain measurements the UI shows.
"""
from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass, field
from datetime import time

from app.engine.time_grid import break_slot_numbers, build_slot_times

# A day this long needs a pause; shorter days may simply run through.
_LONG_DAY = 5
_MAX_RUN = 4
_LUNCH_FROM, _LUNCH_TO = time(11, 0), time(14, 0)


@dataclass(frozen=True)
class Weights:
    """Relative price of each annoyance; one idle student hour is the yardstick."""

    student_gap: float = 10.0
    missing_lunch: float = 9.0
    single_class_day: float = 6.0
    uneven_days: float = 1.6
    late_finish: float = 0.25
    repeated_subject: float = 3.0
    teacher_gap: float = 2.0
    teacher_run: float = 3.0


@dataclass
class Grid:
    """What the cost functions need to know about a profile's week."""

    slots: list[int]                 # teachable slot numbers in clock order
    breaks: set[int]
    lunch: set[int]                  # slots that would do as a lunch pause
    ends: dict[int, time] = field(default_factory=dict)

    @classmethod
    def from_params(cls, params: dict) -> "Grid":
        times = build_slot_times(params)
        breaks = break_slot_numbers(params)
        teachable = [n for n, _s, _e in times if n not in breaks]
        # A gap in the clock (the computed lunch) is a break like any other.
        has_pause = bool(breaks) or any(
            a[2] < b[1] for a, b in zip(times, times[1:]))
        lunch = set() if has_pause else {
            n for n, start, _e in times if _LUNCH_FROM <= start < _LUNCH_TO}
        return cls(teachable, breaks, lunch, {n: end for n, _s, end in times})


def _idle(taken: set[int], grid: Grid) -> list[int]:
    first, last = min(taken), max(taken)
    return [n for n in grid.slots if first < n < last and n not in taken]


def _longest_run(taken: set[int]) -> int:
    best = run = 0
    previous = None
    for n in sorted(taken):
        run = run + 1 if previous is not None and n == previous + 1 else 1
        best = max(best, run)
        previous = n
    return best


def _day_shape(taken: set[int], grid: Grid) -> tuple[int, bool]:
    """(idle hours that are a nuisance, whether a lunch pause is missing).

    When the profile fixes no break, one free hour around noon on a long day is
    the lunch pause: welcome, not idle.
    """
    idle = _idle(taken, grid)
    if grid.lunch and len(taken) >= _LONG_DAY:
        if any(n in grid.lunch for n in idle):
            return len(idle) - 1, False
        return len(idle), True
    return len(idle), False


def group_day_cost(taken: set[int], grid: Grid, w: Weights) -> float:
    if not taken:
        return 0.0
    idle, no_lunch = _day_shape(taken, grid)
    n = len(taken)
    return (
        w.student_gap * idle
        + w.missing_lunch * no_lunch
        + w.single_class_day * (n == 1)
        # With the weekly total fixed, squares are smallest when days are even.
        + w.uneven_days * n * n
        # Squared, so one very late day hurts more than two slightly late ones.
        + w.late_finish * grid.slots.index(max(taken)) ** 2
    )


def ideal_group_cost(hours: int, days: int, grid: Grid, w: Weights) -> float:
    """The cost of the same hours spread evenly from the first slot on."""
    base, extra = divmod(hours, days)
    total = 0.0
    for day in range(days):
        n = base + (day < extra)
        taken: list[int] = []
        for slot in grid.slots:
            if len(taken) == n:
                break
            pause = (grid.lunch and n >= _LONG_DAY and slot in grid.lunch
                     and not any(s in grid.lunch and s not in taken
                                 for s in grid.slots if s < slot))
            if not pause:
                taken.append(slot)
        total += group_day_cost(set(taken), grid, w)
    return total


def teacher_day_cost(taken: set[int], w: Weights) -> float:
    """Teachers want one pause a day, not three, and no five-hour stretch."""
    if len(taken) < 2:
        return 0.0
    idle = max(taken) - min(taken) + 1 - len(taken)
    return (w.teacher_gap * max(0, idle - 1)
            + w.teacher_run * max(0, _longest_run(taken) - _MAX_RUN))


def assess(slots: list, params: dict,
           faculty_elsewhere: set[tuple] | None = None) -> dict | None:
    """Measure a finished timetable: ``{"score": 0..1, "items": [...]}``.

    Each item is ``{key, value, satisfaction}``: ``value`` is a plain number a
    person can check against the grid, ``satisfaction`` its share of the score.
    ``faculty_elsewhere`` holds (faculty, day, slot) bookings in the other
    timetables, without which a shared teacher's day cannot be judged.
    """
    placed = [s for s in slots if s.day_of_week is not None]
    if not placed:
        return None
    grid = Grid.from_params(params)
    groups: dict[int, dict[int, set[int]]] = defaultdict(lambda: defaultdict(set))
    teachers: dict[tuple[int, int], set[int]] = defaultdict(set)
    for s in placed:
        if s.student_group_id is not None:
            groups[s.student_group_id][s.day_of_week].add(s.slot_number)
        if s.faculty_id is not None:
            teachers[(s.faculty_id, s.day_of_week)].add(s.slot_number)
    for faculty_id, day, slot in faculty_elsewhere or ():
        if (faculty_id, day) in teachers:
            teachers[(faculty_id, day)].add(slot)

    hours = idle = long_days = no_lunch = unevenness = 0
    latest = 0
    for days in groups.values():
        counts = [len(taken) for taken in days.values()]
        hours += sum(counts)
        # A week of 21 hours over 5 days cannot be flatter than 4-5 a day.
        unevenness = max(unevenness, max(counts) - min(counts))
        for taken in days.values():
            gap, missing = _day_shape(taken, grid)
            idle += gap
            long_days += len(taken) >= _LONG_DAY
            no_lunch += missing
            latest = max(latest, max(taken))
    if not hours:
        return None

    teacher_idle = sum(
        max(0, max(t) - min(t) - len(t)) for t in teachers.values() if len(t) > 1)
    teacher_hours = sum(len(t) for t in teachers.values())
    end = grid.ends.get(latest)
    position = grid.slots.index(latest) + 1 if latest in grid.slots else len(grid.slots)

    items = [
        # Two idle hours in a twenty-hour week already read as a poor timetable.
        ("student_idle_hours", idle, 1 - min(1.0, idle * 5 / hours), 4),
        ("day_difference", unevenness, 1 - min(1.0, max(0, unevenness - 1) / 4), 2),
        ("days_without_lunch", no_lunch,
         1 - (no_lunch / long_days if long_days else 0), 2),
        ("teacher_idle_hours", teacher_idle,
         1 - min(1.0, teacher_idle * 3 / max(1, teacher_hours)), 1),
        ("latest_finish", end.strftime("%H:%M") if end else None,
         1 - max(0.0, position / max(1, len(grid.slots)) - 0.7) / 0.6, 1),
    ]
    total = sum(weight for *_rest, weight in items)
    return {
        "score": round(sum(sat * weight for *_r, sat, weight in items) / total, 4),
        "items": [
            {"key": key, "value": value, "satisfaction": round(sat, 4)}
            for key, value, sat, _w in items
        ],
    }
