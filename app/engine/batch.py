"""Run a batch: many profiles planned together, stored as ordinary runs.

Every profile gets its own generation row and one instance per option, so each
division can still be viewed, edited and exported on its own. Instance number
*k* of every run in the batch belongs to option *k*, and only instances of the
same option were planned around each other.
"""
from __future__ import annotations

import logging
import time
from datetime import datetime
from typing import Callable

from sqlalchemy import null, select
from sqlalchemy.orm import Session

from app import database
from app.engine.campus import CampusPlanner
from app.engine.profile_resolver import ProfileResolver
from app.engine.quality import assess
from app.engine.reservations import reservations
from app.engine.run_reads import RunReads
from app.engine.scheduler import FeasibilityError, Scheduler
from app.engine.scorer import ScoringContext, combine, score_breakdown
from app.engine.time_grid import break_slot_numbers
from app.models.generation import (
    AlgorithmType, GenerationStatus, InstanceStatus, TimetableBatch,
    TimetableGeneration, TimetableInstance, TimetableType, VariationMode,
)
from app.models.groups import StudentGroup
from app.models.profiles import ResourceType, TimetableProfile
from app.services.settings_service import get_settings
from app.services.timetable_view import strip_of

logger = logging.getLogger("timetable")

# Seconds of rearranging per option, after every division has been placed once.
_BUDGET_S = 20.0
# Nobody reads faster than this, and each report is a commit.
_REPORT_EVERY_S = 0.25


class OverlapError(ValueError):
    """Two selected profiles plan the same class."""


def _refuse_overlap(db: Session, profiles: list) -> None:
    """One class, one timetable: a department-wide profile and one of its
    divisions cannot be planned side by side."""
    planned_by: dict[int, str] = {}
    for p in profiles:
        name = db.get(TimetableProfile, p.profile_id).name
        for group_id in p.resource_ids(ResourceType.STUDENT_GROUP):
            if group_id in planned_by:
                raise OverlapError(
                    f"{planned_by[group_id]} and {name} both plan "
                    f"{db.get(StudentGroup, group_id).name}. Choose one of them.")
            planned_by[group_id] = name


def create_batch(db: Session, profile_ids: list[int], academic_year: str,
                 options: int, variation: VariationMode, admin_id: int,
                 semester: int | None = None) -> TimetableBatch:
    """Persist the batch and one run per profile.

    A profile whose demand cannot fit is recorded as a failed run with the
    reason; it does not stop the others. An unknown profile (``ValueError``) or
    an overlapping pair (:class:`OverlapError`) raises before anything is stored.
    """
    resolver = ProfileResolver(db)
    _refuse_overlap(db, [resolver.resolve(p) for p in profile_ids])
    batch = TimetableBatch(
        academic_year=academic_year, status=GenerationStatus.PENDING.value,
        options_requested=options, variation=variation.value, progress=0.0,
        triggered_by=admin_id,
    )
    db.add(batch)
    db.commit()
    scheduler = Scheduler(db)
    for profile_id in profile_ids:
        try:
            run = scheduler.create_generation(
                profile_id=profile_id, timetable_type=TimetableType.CLASS,
                academic_year=academic_year, semester=semester,
                instances_requested=options, algorithm=AlgorithmType.GREEDY,
                triggered_by=admin_id, variation=variation)
        except FeasibilityError as exc:
            run = db.get(TimetableGeneration, exc.report["run_id"])
        run.batch_id = batch.id
        db.commit()
    db.refresh(batch)
    return batch


def run_batch(batch_id: int, college_id: int) -> None:
    """Solve a stored batch in its own session; the outcome lands on its row."""
    db = database.college_session(college_id)
    started = time.monotonic()
    try:
        batch = db.get(TimetableBatch, batch_id)
        if batch is None:
            return
        batch.status = GenerationStatus.RUNNING.value
        db.commit()
        _solve(db, batch)
        batch.status = GenerationStatus.COMPLETED.value
        batch.progress = 1.0
    except Exception as exc:
        logger.exception("Batch %s failed", batch_id)
        db.rollback()
        batch = db.get(TimetableBatch, batch_id)
        batch.status = GenerationStatus.FAILED.value
        batch.error_log = str(exc)
        for run in _runs(db, batch_id):
            run.generation_status = GenerationStatus.FAILED
    finally:
        if batch is not None:
            # Written by another session, so this one has not seen it change.
            batch.live = null()
            batch.completed_at = datetime.utcnow()
            batch.run_duration_ms = int((time.monotonic() - started) * 1000)
            db.commit()
        db.close()


def _runs(db: Session, batch_id: int) -> list[TimetableGeneration]:
    """The batch's solvable runs."""
    return list(db.scalars(
        select(TimetableGeneration).where(
            TimetableGeneration.batch_id == batch_id,
            TimetableGeneration.generation_status != GenerationStatus.FAILED,
        ).order_by(TimetableGeneration.id)))


def _report_progress(college_id: int, batch_id: int, value: float, live: dict) -> None:
    """Commit progress on a separate session; the solving one stays untouched."""
    db = database.college_session(college_id)
    try:
        batch = db.get(TimetableBatch, batch_id)
        batch.progress = round(value, 3)
        batch.live = live
        db.commit()
    except Exception:  # progress is cosmetic; never fail a run over it
        db.rollback()
    finally:
        db.close()


def _watch(college_id: int, batch_id: int, planner: CampusPlanner, option: int, options: int) -> Callable:
    """A progress callback that stores what the planner is doing right now."""
    ids = [p.profile_id for p in planner.profiles]
    last = 0.0

    def report(share: float, working: list[int]) -> None:
        nonlocal last
        if time.monotonic() - last < _REPORT_EVERY_S:
            return
        _report_progress(college_id, batch_id, (option + share) / options, {
            "option": option + 1,
            "phase": "improving" if planner.placed else "placing",
            "working": [ids[i] for i in working],
            "gains": planner.gains,
            "weeks": {ids[i]: strip_of(s.committed_slots)
                      for i, s in planner.solved.items()},
        })
        last = time.monotonic()
    return report


def _solve(db: Session, batch: TimetableBatch) -> None:
    runs = _runs(db, batch.id)
    if not runs:
        raise ValueError("None of the selected divisions can fit their classes")
    scheduler = Scheduler(db)
    variation = VariationMode(batch.variation)
    batch_id, options = batch.id, batch.options_requested
    profiles = [ProfileResolver(db).resolve(r.profile_id) for r in runs]
    groups = {g for p in profiles for g in p.resource_ids(ResourceType.STUDENT_GROUP)}
    outside = scheduler.published_slots(exempt_groups=groups)

    reads = RunReads()
    solved = []
    for option in range(options):
        planner = CampusPlanner(
            profiles,
            lambda profile, seed: scheduler._make_solver(
                AlgorithmType.GREEDY, profile, 0, seed=seed, variation=variation,
                reads=reads),
            outside, variation=variation, seed=option)
        solved.append(planner.run(
            budget_s=_BUDGET_S,
            on_progress=_watch(batch.college_id, batch_id, planner, option, options)))
    for option, solvers in enumerate(solved, start=1):
        _store(db, scheduler, runs, profiles, solvers, outside, option)
    for run in runs:
        run.generation_status = GenerationStatus.COMPLETED
        run.instances_produced = options
        run.completed_at = datetime.utcnow()
    db.commit()


def _store(db, scheduler, runs, profiles, solvers, outside, option: int) -> None:
    """Save one option: an instance per run, measured against the whole plan."""
    scoring = get_settings(db).enable_soft_constraint_scoring
    for i, (run, profile, solver) in enumerate(zip(runs, profiles, solvers)):
        elsewhere = reservations(outside + [
            s for j, other in enumerate(solvers) if j != i
            for s in other.committed_slots])
        slots = solver.committed_slots
        instance = TimetableInstance(
            generation_id=run.id, instance_number=option,
            status=InstanceStatus.DRAFT)
        db.add(instance)
        db.flush()
        for slot in slots:
            slot.instance_id = instance.id
        solver.reserved_conflicts = elsewhere
        instance.unplaced_sessions = solver.unplaced_report()
        instance.quality = assess(slots, profile.params, elsewhere["faculty"])
        instance.hard_violations = scheduler._count_instance_violations(
            slots, elsewhere, profile.hard_constraints,
            break_slots=profile.params.get("break_slots"))
        if scoring and profile.soft_constraints:
            instance.score_breakdown = score_breakdown(
                slots, profile.soft_constraints,
                ScoringContext(db, break_slot_numbers(profile.params)))
            instance.soft_score = combine(instance.score_breakdown)
            run.score_best_instance = max(
                run.score_best_instance or 0.0, instance.soft_score)
        if solver.unplaced_count:
            run.placement_warning = "; ".join(filter(None, [
                run.placement_warning,
                f"Option {option}: {solver.unplaced_count} not placed"]))
        db.add_all(slots)
        db.flush()
