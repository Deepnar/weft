"""The weekly time grid a profile describes: slot times, breaks, and days.

One place answers "when is slot 5, and is it a break?" for the solvers, the
slot-override endpoints, and the UI, so the three can never disagree. A profile
either declares its grid verbatim (``slot_times`` + ``break_slots``, what a real
imported grid carries) or describes it with ``day_start_time`` /
``slot_duration_minutes`` and a lunch gap, from which the times are computed.
"""
from __future__ import annotations

from datetime import time

DAY_INDEX = {"MON": 0, "TUE": 1, "WED": 2, "THU": 3, "FRI": 4, "SAT": 5, "SUN": 6}
_DEFAULT_DAYS = ["MON", "TUE", "WED", "THU", "FRI"]


def parse_hhmm(value, default: tuple[int, int] = (9, 0)) -> tuple[int, int]:
    """Parse ``"HH:MM"`` into (hour, minute), falling back to ``default``."""
    try:
        hour, minute = str(value).split(":")
        return int(hour), int(minute)
    except (ValueError, AttributeError):
        return default


def build_slot_times(params: dict) -> list[tuple[int, time, time]]:
    """``[(slot_number, start, end), ...]`` for a profile's params.

    ``slot_times`` rows are read verbatim (A2); without them the times are
    computed from the day start, slot duration, and lunch gap.
    """
    verbatim = params.get("slot_times")
    if verbatim:
        slots: list[tuple[int, time, time]] = []
        try:
            for i, (start_s, end_s) in enumerate(verbatim, start=1):
                h1, m1 = (int(x) for x in str(start_s).split(":"))
                h2, m2 = (int(x) for x in str(end_s).split(":"))
                slots.append((i, time(h1, m1), time(h2, m2)))
        except (TypeError, ValueError):
            slots = []
        if slots:
            return slots

    def _as_int(key: str, default: int) -> int:
        try:
            return int(params.get(key, default))
        except (TypeError, ValueError):
            return default

    duration = _as_int("slot_duration_minutes", 60)
    lunch_after = _as_int("lunch_break_after_slot", 3)
    lunch_duration = _as_int("lunch_break_duration_minutes", 60)
    hour, minute = parse_hhmm(params.get("day_start_time", "09:00"))

    slots = []
    current = hour * 60 + minute
    for i in range(1, _as_int("slots_per_day", 7) + 1):
        end = current + duration
        slots.append((i, time(current // 60, current % 60), time(end // 60, end % 60)))
        current = end + (lunch_duration if i == lunch_after else 0)
    return slots


def break_slot_numbers(params: dict) -> set[int]:
    """The numbered slots the grid reserves as a break."""
    try:
        return {int(s) for s in params.get("break_slots") or []}
    except (TypeError, ValueError):
        return set()


def teaching_days(params: dict) -> list[int]:
    """Weekday indexes (0 = Monday) the profile teaches on.

    Saturday counts only when ``saturday_policy`` admits it (``FULL``, or
    ``ACTIVITY_ONLY`` where the solver filters per session).
    """
    raw = params.get("working_days") or _DEFAULT_DAYS
    days = [DAY_INDEX[d] for d in raw if d in DAY_INDEX]
    policy = str(params.get("saturday_policy", "NONE")).upper()
    return days if policy in ("FULL", "ACTIVITY_ONLY") else [d for d in days if d != 5]


def grid_layout(params_list: list[dict], slots: list) -> dict:
    """The rows and days to draw for ``slots``: ``{"days": [...], "rows": [...]}``.

    ``params_list`` holds the params of every profile the slots came from: one
    for an instance, several for a teacher whose divisions keep different
    breaks. A numbered slot is drawn as a break only when every profile agrees
    it is one and nothing is placed in it. A time gap between two consecutive
    slots (the computed lunch) becomes a break row of its own, with
    ``slot`` = None. Slots whose profile no longer declares a grid fall back to
    the times stored on the slots themselves.
    """
    declared = [p for p in params_list if p.get("slot_times") or p.get("slots_per_day")]
    times: dict[int, tuple[time, time]] = {}
    for params in declared:
        for number, start, end in build_slot_times(params):
            times.setdefault(number, (start, end))
    for s in slots:
        if s.start_time and s.end_time:
            times.setdefault(s.slot_number, (s.start_time, s.end_time))

    used = {s.slot_number for s in slots}
    breaks = (
        set.intersection(*(break_slot_numbers(p) for p in declared))
        if declared else set()
    ) - used

    rows: list[dict] = []
    previous_end: time | None = None
    for number in sorted(times):
        start, end = times[number]
        if previous_end is not None and previous_end < start:
            rows.append({"kind": "break", "slot": None,
                         "start": previous_end, "end": start})
        rows.append({"kind": "break" if number in breaks else "slot",
                     "slot": number, "start": start, "end": end})
        previous_end = end

    days = {d for p in params_list for d in teaching_days(p)}
    days |= {s.day_of_week for s in slots if s.day_of_week is not None}
    return {"days": sorted(days), "rows": rows}
