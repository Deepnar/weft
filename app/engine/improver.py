"""Improve a constructed timetable by moving and swapping its sessions.

Greedy construction commits each session to the first slot that is legal and
never looks back, so late sessions land wherever is left: idle hours, seven
classes on Monday, a lone class on Wednesday. This pass takes the finished
timetable and keeps applying the best single move or swap that makes it
cheaper (:mod:`app.engine.quality`) until none is left.

Every change is checked by the same :class:`ConstraintChecker` the solver used,
so an improved timetable obeys exactly the rules the original did.
"""
from __future__ import annotations

from collections import Counter, defaultdict
from dataclasses import dataclass, field

from app.engine.quality import Grid, Weights, group_day_cost, teacher_day_cost
from app.models.generation import SessionType, VariationMode

_EPSILON = 1e-6
_MAX_SWEEPS = 12


@dataclass(eq=False)
class Unit:
    """What moves as one piece: a session, or every batch of a lab window."""

    sessions: list
    day: int
    start: int
    rooms: list
    slots: list = field(default_factory=list)

    @property
    def length(self) -> int:
        return self.sessions[0].block_length

    @property
    def group_id(self) -> int:
        return self.sessions[0].student_group_id

    @property
    def is_lab(self) -> bool:
        return self.sessions[0].session_type == SessionType.LAB


def weights_for(variation: VariationMode) -> Weights:
    if variation == VariationMode.MINIMIZE_TEACHER_GAPS:
        return Weights(teacher_gap=8.0)
    if variation == VariationMode.MINIMIZE_STUDENT_GAPS:
        return Weights(student_gap=25.0, uneven_days=1.0)
    return Weights()


class Improver:
    """Local search over one solver's finished placement."""

    def __init__(self, solver, checker, soft_score=None):
        self.solver = solver
        self.checker = checker
        self.weights = weights_for(solver.variation)
        self.grid = Grid.from_params(solver.params)
        # Configured preferences outrank the general notion of quality: a move
        # that lowers this score is undone.
        self.soft_score = soft_score
        self.times = {n: (s, e) for n, s, e in solver._build_slot_times()}
        self.days = solver._get_working_days()
        self.group_slots: dict[tuple, Counter] = defaultdict(Counter)
        self.teacher_slots: dict[tuple, Counter] = defaultdict(Counter)
        self.subjects: dict[tuple, int] = defaultdict(int)
        self.reserved_groups = solver.reserved_conflicts.get("group", set())
        for faculty_id, day, slot in solver.reserved_conflicts.get("faculty", ()):
            self.teacher_slots[(faculty_id, day)][slot] += 1
        for unit in solver.units:
            self._book(unit, unit.day, unit.start, +1)

    # ── cost ─────────────────────────────────────────────────
    def _book(self, unit: Unit, day: int, start: int, sign: int) -> None:
        for n in range(start, start + unit.length):
            self.group_slots[(unit.group_id, day)][n] += sign
            for s in unit.sessions:
                if s.faculty_id is not None:
                    self.teacher_slots[(s.faculty_id, day)][n] += sign
        if not unit.is_lab:
            self.subjects[(unit.group_id, day, unit.sessions[0].subject_id)] += sign

    def _cost(self, units: list[Unit], days: set[int]) -> float:
        """Cost of the days and people these units touch."""
        w = self.weights
        total = 0.0
        for group_id in {u.group_id for u in units}:
            for day in days:
                taken = {n for n, c in self.group_slots[(group_id, day)].items() if c > 0}
                total += group_day_cost(taken, self.grid, w)
        for faculty_id in {s.faculty_id for u in units for s in u.sessions} - {None}:
            for day in days:
                taken = {n for n, c in self.teacher_slots[(faculty_id, day)].items() if c > 0}
                total += teacher_day_cost(taken, w)
        for key in {(u.group_id, d, u.sessions[0].subject_id)
                    for u in units if not u.is_lab for d in days}:
            total += w.repeated_subject * max(0, self.subjects[key] - 1)
        return total

    def _gain(self, moves: list[tuple[Unit, int, int]]) -> float:
        """How much cheaper the timetable gets if each unit moves as listed."""
        units = [u for u, _d, _s in moves]
        days = {u.day for u in units} | {d for _u, d, _s in moves}
        before = self._cost(units, days)
        for unit, day, start in moves:
            self._book(unit, unit.day, unit.start, -1)
            self._book(unit, day, start, +1)
        after = self._cost(units, days)
        for unit, day, start in moves:
            self._book(unit, day, start, -1)
            self._book(unit, unit.day, unit.start, +1)
        return before - after

    def _someone_is_busy(self, unit: Unit, day: int, start: int) -> bool:
        """A cheap look at the diaries, to spare the full checker."""
        own = (set(range(unit.start, unit.start + unit.length))
               if day == unit.day else set())
        for n in range(start, start + unit.length):
            mine = n in own
            if (self.group_slots[(unit.group_id, day)][n] > mine
                    or (unit.group_id, day, n) in self.reserved_groups):
                return True
            if any(s.faculty_id is not None
                   and self.teacher_slots[(s.faculty_id, day)][n] > mine
                   for s in unit.sessions):
                return True
        return False

    # ── legality ─────────────────────────────────────────────
    def _fits_grid(self, unit: Unit, day: int, start: int) -> bool:
        return (
            all(n in self.times and n not in self.grid.breaks
                for n in range(start, start + unit.length))
            and self.solver._day_allowed_for(day, unit.sessions[0])
        )

    def _rooms_at(self, unit: Unit, day: int, start: int) -> list | None:
        """Legal rooms (one per session) for the unit there, else ``None``.

        The unit's own slots must already be out of the committed list.
        """
        base = unit.sessions[0]
        rooms = self.solver._get_rooms(base.room_requirements, session=base)
        # Stay in the current rooms when possible.
        current = {r.id for r in unit.rooms}
        rooms = sorted(rooms, key=lambda r: r.id not in current)
        placement = self.solver._parallel_rooms(
            unit.sessions, day, start, self.times[start][0],
            self.times[start + unit.length - 1][1], rooms, self.checker)
        if placement is None:
            return None
        by_session = {id(s): room for s, room in placement}
        return [by_session[id(s)] for s in unit.sessions]

    def _without(self, *units: Unit) -> list:
        """Take the units' slots out of the committed list; returns a backup.

        The checker holds this same list object, so it is edited in place.
        """
        committed = self.solver.committed_slots
        backup = committed[:]
        gone = {id(s) for u in units for s in u.slots}
        committed[:] = [s for s in backup if id(s) not in gone]
        return backup

    def _place(self, unit: Unit, day: int, start: int, rooms: list) -> None:
        self._book(unit, unit.day, unit.start, -1)
        self._book(unit, day, start, +1)
        unit.day, unit.start, unit.rooms = day, start, rooms
        i = 0
        for room in rooms:
            for n in range(start, start + unit.length):
                slot = unit.slots[i]
                slot.day_of_week, slot.slot_number = day, n
                slot.start_time, slot.end_time = self.times[n]
                slot.room_id = room.id
                slot.slot_date = self.solver._materialize_slot_date(day)
                i += 1

    def _try(self, moves: list[tuple[Unit, int, int]]) -> bool:
        """Apply the moves together if they are legal; undo them otherwise."""
        origin = [(u, u.day, u.start, u.rooms) for u, _d, _s in moves]
        backup = self._without(*(u for u, _d, _s in moves))
        committed = self.solver.committed_slots
        ok = True
        for unit, day, start in moves:
            rooms = self._rooms_at(unit, day, start)
            if rooms is None:
                ok = False
                break
            self._place(unit, day, start, rooms)
            committed.extend(unit.slots)
        committed[:] = backup
        if ok and self.soft_score is not None:
            score = self.soft_score(committed)
            if score + _EPSILON < self._soft_now:
                ok = False
            else:
                self._soft_now = score
        if not ok:
            for unit, day, start, rooms in origin:
                if (unit.day, unit.start) != (day, start) or unit.rooms is not rooms:
                    self._place(unit, day, start, rooms)
        return ok

    # ── search ───────────────────────────────────────────────
    def run(self) -> None:
        """Descend until no single move or swap helps."""
        self._soft_now = (
            self.soft_score(self.solver.committed_slots) if self.soft_score else 0.0)
        units = list(self.solver.units)
        for _sweep in range(_MAX_SWEEPS):
            improved = False
            for unit in units:
                improved |= self._best_move(unit)
            for i, a in enumerate(units):
                for b in units[i + 1:]:
                    if (a.length == b.length and (a.day, a.start) != (b.day, b.start)
                            and self._fits_grid(a, b.day, b.start)
                            and self._fits_grid(b, a.day, a.start)):
                        moves = [(a, b.day, b.start), (b, a.day, a.start)]
                        if self._gain(moves) > _EPSILON and self._try(moves):
                            improved = True
            if not improved:
                break

    def _best_move(self, unit: Unit) -> bool:
        options = []
        for day in self.days:
            for start in self.grid.slots:
                if (day, start) == (unit.day, unit.start) or not self._fits_grid(unit, day, start):
                    continue
                if self._someone_is_busy(unit, day, start):
                    continue
                gain = self._gain([(unit, day, start)])
                if gain > _EPSILON:
                    options.append((gain, day, start))
        options.sort(key=lambda o: -o[0])
        return any(self._try([(unit, day, start)]) for _g, day, start in options)

    def make_room(self, sessions: list) -> Unit | None:
        """Place sessions the construction gave up on by moving one other unit.

        ``sessions`` share a start time (a lone session, or a lab's batches).
        """
        unit = Unit(sessions, -1, -1, [])
        for day in self.days:
            for start in self.grid.slots:
                if not self._fits_grid(unit, day, start):
                    continue
                wanted = set(range(start, start + unit.length))
                in_the_way = [
                    u for u in self.solver.units if u.day == day
                    and wanted & set(range(u.start, u.start + u.length))
                ]
                if len(in_the_way) > 1:
                    continue
                blocker = in_the_way[0] if in_the_way else None
                backup = self._without(blocker) if blocker else self.solver.committed_slots[:]
                rooms = self._rooms_at(unit, day, start)
                self.solver.committed_slots[:] = backup
                if rooms is None:
                    continue
                placed = self.solver._commit(
                    list(zip(sessions, rooms)), day, start, self.times)
                self._book(placed, day, start, +1)
                if blocker is None or self._move_anywhere(blocker):
                    return placed
                # Nowhere for the blocker to go: take the newcomer out again.
                self._book(placed, day, start, -1)
                self._without(placed)
                self.solver.units.remove(placed)
        return None

    def _move_anywhere(self, unit: Unit) -> bool:
        options = [
            (self._gain([(unit, d, s)]), d, s)
            for d in self.days for s in self.grid.slots
            if (d, s) != (unit.day, unit.start) and self._fits_grid(unit, d, s)
        ]
        options.sort(key=lambda o: -o[0])
        return any(self._try([(unit, d, s)]) for _g, d, s in options)
