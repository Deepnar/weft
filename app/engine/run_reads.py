"""Rows read once and shared by everything that plans in the same run.

Planning many classes builds hundreds of solvers and checkers, and nothing they
read from the database changes meanwhile. Without sharing, 18 classes caused
some 19,000 queries, which is unnoticeable beside the database and minutes away
from it.
"""
from __future__ import annotations

from typing import Any, Callable


class RunReads:
    """Lookups by id for the checker, and whole query results by key."""

    def __init__(self) -> None:
        self.groups: dict[int, Any] = {}
        self.subjects: dict[int, Any] = {}
        self.rooms: dict[int, Any] = {}
        self.faculty: dict[int, Any] = {}
        self.unavailability: dict[int, list] = {}
        self.blackouts: dict[int, list] = {}
        self._results: dict[tuple, Any] = {}

    def once(self, key: tuple, load: Callable[[], Any]) -> Any:
        """The result of ``load``, called only the first time for this key."""
        if key not in self._results:
            self._results[key] = load()
        return self._results[key]
