"""Plan many divisions together, so they share teachers and rooms fairly.

Solving divisions one after another is legal but unfair: the first takes the
mornings and the last is left with two classes at half past three. Here every
division is first solved in turn, then the unhappiest one is pulled out along
with a few divisions it competes with, and that handful is solved again in a
different order. The new arrangement stays only if the college as a whole is
better off, so the plan never gets worse.
"""
from __future__ import annotations

import random
import time
from collections import defaultdict
from typing import Callable

from app.engine.quality import Grid, ideal_group_cost, group_day_cost, teacher_day_cost
from app.engine.improver import weights_for
from app.engine.reservations import reservations
from app.models.generation import VariationMode
from app.models.profiles import ResourceType

# One class nobody teaches is worse than any amount of inconvenience.
_UNPLACED = 1000.0


class CampusPlanner:
    """Solve several resolved profiles against each other.

    ``make_solver(resolved, seed)`` returns a fresh solver; ``outside`` is the
    list of published slots that must not be touched.
    """

    def __init__(self, profiles: list, make_solver: Callable, outside: list,
                 variation: VariationMode = VariationMode.RANDOM, seed: int = 0):
        self.profiles = profiles
        self.make_solver = make_solver
        self.outside = outside
        self.weights = weights_for(variation)
        self.rng = random.Random(seed)
        self.seed = seed
        self.solved: dict[int, object] = {}   # index into profiles -> solver
        self.placed = False                   # every profile has been solved once
        self.gains = 0                        # rearrangements that were kept
        self.grids = [Grid.from_params(p.params) for p in profiles]
        self.rivals = self._find_rivals()

    def _find_rivals(self) -> list[list[int]]:
        """For each division, the others that draw on the same people or rooms."""
        used = [
            {(kind, i) for kind in (ResourceType.FACULTY, ResourceType.ROOM)
             for i in p.resource_ids(kind)}
            for p in self.profiles
        ]
        return [
            [j for j in range(len(used)) if j != i and used[i] & used[j]]
            for i in range(len(used))
        ]

    # ── solving ──────────────────────────────────────────────
    def _solve(self, order: list[int], seeds: Callable[[int], int | None]) -> None:
        """Solve these divisions in order, each around everything placed so far."""
        for index in order:
            solver = self.make_solver(self.profiles[index], seeds(index))
            others = [s for i, done in self.solved.items() if i != index
                      for s in done.committed_slots]
            solver.reserved_conflicts = reservations(self.outside + others)
            solver.solve()
            solver.improve()
            self.solved[index] = solver

    def run(self, rounds: int = 60, budget_s: float = 20.0,
            on_progress: Callable[[float, list[int]], None] | None = None) -> list:
        """Returns one finished solver per profile, in input order.

        ``on_progress(share, working)`` is called as each step begins, with the
        indexes of the profiles it is about.
        """
        started = time.monotonic()
        total = len(self.profiles)
        # Heaviest weeks first: they have the least room to manoeuvre.
        order = sorted(range(total), key=lambda i: -self._demand(i))
        first_seed = None if self.seed == 0 else self.seed
        for done, index in enumerate(order):
            if on_progress:
                on_progress(0.5 * done / total, [index])
            self._solve([index], lambda _i: first_seed)
        self.placed = True
        if total > 1:
            self._negotiate(rounds, started + budget_s, on_progress)
        return [self.solved[i] for i in range(total)]

    def _demand(self, index: int) -> int:
        solver = self.make_solver(self.profiles[index], None)
        return sum(s.block_length for s in solver._build_sessions())

    def _negotiate(self, rounds: int, deadline: float, on_progress) -> None:
        cost = self.total_cost()
        tried: dict[int, int] = defaultdict(int)
        for n in range(rounds):
            if time.monotonic() > deadline:
                break
            unhappy = {i: self.unhappiness(i) for i in self.solved}
            # Repeated failures lower a division's priority so others get a turn.
            worst = max(unhappy, key=lambda i: unhappy[i] / (1 + tried[i]))
            if unhappy[worst] < 1.0:
                break
            tried[worst] += 1
            rivals = self.rivals[worst]
            group = [worst] + self.rng.sample(rivals, min(len(rivals), self.rng.randint(1, 3)))
            if on_progress:
                on_progress(0.5 + 0.5 * n / rounds, group)
            before = {i: self.solved.pop(i) for i in group}
            # The unhappy one mostly chooses first; sometimes shuffle fully.
            order = group if self.rng.random() < 0.7 else self.rng.sample(group, len(group))
            self._solve(order, lambda _i: self.rng.randrange(1, 1_000_000))
            after = self.total_cost()
            if after < cost - 1e-6:
                cost = after
                self.gains += 1
                tried.clear()
            else:
                self.solved.update(before)

    # ── judging ──────────────────────────────────────────────
    def _group_days(self, index: int) -> dict:
        days: dict[tuple, set[int]] = defaultdict(set)
        for s in self.solved[index].committed_slots:
            days[(s.student_group_id, s.day_of_week)].add(s.slot_number)
        return days

    def unhappiness(self, index: int) -> float:
        """How far a division's week is from the best its hours allow."""
        solver, grid = self.solved[index], self.grids[index]
        days = self._group_days(index)
        cost = sum(group_day_cost(t, grid, self.weights) for t in days.values())
        hours: dict[int, int] = defaultdict(int)
        for (group_id, _day), taken in days.items():
            hours[group_id] += len(taken)
        n_days = len([d for d in solver._get_working_days() if d < 5]) or 5
        best = sum(ideal_group_cost(h, n_days, grid, self.weights) for h in hours.values())
        return cost - best + _UNPLACED * solver.unplaced_count

    def total_cost(self) -> float:
        teachers: dict[tuple, set[int]] = defaultdict(set)
        for s in self.outside:
            if s.faculty_id is not None:
                teachers[(s.faculty_id, s.day_of_week)].add(s.slot_number)
        for solver in self.solved.values():
            for s in solver.committed_slots:
                if s.faculty_id is not None:
                    teachers[(s.faculty_id, s.day_of_week)].add(s.slot_number)
        return (
            sum(self.unhappiness(i) for i in self.solved)
            + sum(teacher_day_cost(t, self.weights) for t in teachers.values())
        )
