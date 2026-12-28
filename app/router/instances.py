from fastapi import APIRouter, Depends, HTTPException, status, Response
from sqlalchemy.orm import Session
from sqlalchemy import select
from app.config import settings
from app.database import get_db
from app.models.admin import Admin
from app.models.generation import (TimetableInstance, TimetableSlot,
                                    InstanceStatus, TimetableGeneration)
from app.models.profiles import ResourceType, TimetableProfile
from app.schemas.generation import (GridLayout, InstanceResponse, InstanceView, SlotResponse,
                                    SlotOverride, SlotOverrideDraft)
from app.utils.auth import get_current_admin, require_roles
from app.utils.pagination import Pagination, pagination, paginate
from app.engine.constraint_checker import ConstraintChecker, SlotCandidate
from app.engine.quality import assess
from app.engine.profile_resolver import ProfileResolver
from app.engine.scheduler import Scheduler
from app.engine.time_grid import break_slot_numbers, build_slot_times
from app.services.settings_service import get_settings
from app.services import notification_service, publishing
from app.services.timetable_view import grid_for, named_sessions
from datetime import datetime, time
import logging

logger = logging.getLogger("timetable")

router = APIRouter(prefix="/instances", tags=["Instances"],
                 dependencies=[Depends(require_roles("admin", "hod"))])

def _label_classes(db: Session, instances: list[TimetableInstance]) -> None:
    """Name each instance after the profile it was generated from, so the UI
    can say which class it belongs to ("Computer Engineering — FE-A")."""
    names = dict(db.execute(
        select(TimetableGeneration.id, TimetableProfile.name)
        .join(TimetableProfile, TimetableGeneration.profile_id == TimetableProfile.id)
        .where(TimetableGeneration.id.in_({i.generation_id for i in instances}))
    ).all())
    for i in instances:
        i.class_label = names.get(i.generation_id)

@router.get("/", response_model=list[InstanceResponse])
def list_instances(
    response: Response,
    generation_id: int | None = None,
    status_filter: str | None = None,
    page: Pagination = Depends(pagination),
    db: Session = Depends(get_db),
):
    """List every generated instance (optionally per generation/status), newest first.

    Registered before ``/{generation_id}`` so the literal ``/`` list route is
    not shadowed by the path param route. Paginated with X-Total-Count like
    every other top-level list.
    """
    query = select(TimetableInstance).order_by(
        TimetableInstance.id.desc())
    if generation_id is not None:
        query = query.where(TimetableInstance.generation_id == generation_id)
    if status_filter is not None:
        query = query.where(TimetableInstance.status == status_filter)
    instances = paginate(db, query, page, response)

    _label_classes(db, instances)
    return instances

@router.get("/{generation_id}", response_model=list[InstanceResponse])
def get_instances(
    generation_id: int,
    db: Session = Depends(get_db),
):
    instances = db.scalars(
        select(TimetableInstance).where(
            TimetableInstance.generation_id == generation_id
        )
    ).all()
    if not instances:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No instances found for generation {generation_id}"
        )
    return instances

@router.get("/{instance_id}/slots", response_model=list[SlotResponse])
def get_slots(
    instance_id: int,
    db: Session = Depends(get_db),
):
    slots = db.scalars(
        select(TimetableSlot).where(
            TimetableSlot.instance_id == instance_id
        ).order_by(
            TimetableSlot.day_of_week,
            TimetableSlot.slot_number
        )
    ).all()
    return slots

@router.get("/{instance_id}/grid", response_model=GridLayout)
def get_grid(
    instance_id: int,
    db: Session = Depends(get_db),
):
    """The days and rows to draw this instance on: the source profile's real
    slot times and breaks, not something inferred from the placed sessions."""
    if db.get(TimetableInstance, instance_id) is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Instance {instance_id} not found"
        )
    slots = db.scalars(
        select(TimetableSlot).where(TimetableSlot.instance_id == instance_id)
    ).all()
    return grid_for(db, slots, {instance_id})

@router.get("/{instance_id}/view", response_model=InstanceView)
def get_view(
    instance_id: int,
    db: Session = Depends(get_db),
):
    """One timetable, ready to draw: names, grid, and the run's other options."""
    instance = db.get(TimetableInstance, instance_id)
    if instance is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Timetable {instance_id} not found"
        )
    generation = db.get(TimetableGeneration, instance.generation_id)
    _label_classes(db, [instance])
    slots = db.scalars(
        select(TimetableSlot).where(TimetableSlot.instance_id == instance_id)
        .order_by(TimetableSlot.day_of_week, TimetableSlot.slot_number)
    ).all()
    options = db.scalars(
        select(TimetableInstance)
        .where(TimetableInstance.generation_id == instance.generation_id)
        .order_by(TimetableInstance.instance_number)
    ).all()
    return {
        "instance": instance,
        "batch_id": generation.batch_id,
        "grid": grid_for(db, slots, {instance_id}),
        "sessions": named_sessions(db, slots),
        "options": [
            {"id": o.id, "instance_number": o.instance_number,
             "status": o.status, "quality": o.quality} for o in options],
    }

@router.post("/{instance_id}/select", response_model=InstanceResponse)
def select_instance(
    instance_id: int,
    db: Session = Depends(get_db),
    current_admin: Admin = Depends(get_current_admin)
):
    instance = db.scalars(
        select(TimetableInstance).where(
            TimetableInstance.id == instance_id)
    ).first()
    if not instance:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Instance {instance_id} not found"
        )
    instance.status = InstanceStatus.SELECTED
    instance.selected_by = current_admin.id
    instance.selected_at = datetime.utcnow()
    db.commit()
    db.refresh(instance)
    return instance

@router.post("/{instance_id}/publish", response_model=InstanceResponse)
def publish_instance(
    instance_id: int,
    db: Session = Depends(get_db),
    current_admin: Admin = Depends(get_current_admin)
):
    instance = db.scalars(
        select(TimetableInstance).where(
            TimetableInstance.id == instance_id)
    ).first()
    if not instance:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Instance {instance_id} not found"
        )
    if instance.status not in [InstanceStatus.SELECTED, InstanceStatus.DRAFT]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only DRAFT or SELECTED instances can be published"
        )

    # Archives the classes' previous timetables and refuses a double booking.
    try:
        publishing.publish(db, [instance])
    except publishing.PublishConflict as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail=str(exc))
    db.commit()
    db.refresh(instance)

    # Fire the publish notifications after the commit so a mail outage can
    # never roll back a successful publish. In-app rows + emails are
    # dispatched best-effort (DD-027); SMTP being unconfigured is a no-op.
    try:
        notification_service.dispatch_publish([instance.id])
    except Exception:
        logger.exception("Publish notifications failed for instance %s", instance.id)

    return instance

@router.patch("/{instance_id}/slots/{slot_id}",
              response_model=SlotResponse)
def override_slot(
    instance_id: int,
    slot_id: int,
    override: SlotOverride,
    db: Session = Depends(get_db),
    current_admin: Admin = Depends(get_current_admin)
):
    slot = db.scalars(
        select(TimetableSlot).where(
            TimetableSlot.id == slot_id,
            TimetableSlot.instance_id == instance_id
        )
    ).first()
    if not slot:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Slot {slot_id} not found in instance {instance_id}"
        )

    # apply only provided fields
    update_data = override.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        if key != "override_reason":
            setattr(slot, key, value)

    # A move to a new slot_number must carry the new slot's start/end times so
    # the stored row stays consistent with the profile's time grid even though
    # the client only sent the slot index.
    _, resolved = _generation_profile(db, instance_id)
    if resolved is not None and "slot_number" in update_data:
        slot_times = _slot_times(resolved).get(slot.slot_number)
        if slot_times:
            slot.start_time, slot.end_time = slot_times

    candidate = SlotCandidate(
        instance_id=instance_id,
        day_of_week=slot.day_of_week,
        slot_number=slot.slot_number,
        start_time=slot.start_time,
        end_time=slot.end_time,
        faculty_id=slot.faculty_id,
        room_id=slot.room_id,
        student_group_id=slot.student_group_id,
        subject_id=slot.subject_id,
        session_type=slot.session_type,
        slot_date=slot.slot_date,
        batch_number=slot.batch_number,
        window_key=slot.window_key,
    )
    violations = _check_candidate(db, candidate, instance_id, slot_id)
    if violations:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "message": "Override rejected by constraint checker",
                "violations": [str(v) for v in violations],
            },
        )

    slot.is_manual_override = True
    # Nobody writes text for the next visitor of a public demo.
    slot.override_reason = None if settings.PUBLIC_DEMO else override.override_reason
    db.flush()
    if resolved is not None:
        _remeasure(db, instance_id, resolved.params)
    db.commit()
    db.refresh(slot)
    return slot


@router.post("/{instance_id}/slots/{slot_id}/revalidate")
def revalidate_slot(
    instance_id: int,
    slot_id: int,
    proposed: SlotOverrideDraft,
    db: Session = Depends(get_db),
    current_admin: Admin = Depends(get_current_admin)
):
    """Dry-run the constraint checker against a proposed override.

    Returns the violations the change would cause without touching the slot,
    so the frontend can show "no conflicts" before the admin commits. A clean
    result is a 200 with an empty ``violations`` list — unlike the PATCH which
    surfaces conflicts as a 409.
    """
    slot = db.scalars(
        select(TimetableSlot).where(
            TimetableSlot.id == slot_id,
            TimetableSlot.instance_id == instance_id
        )
    ).first()
    if not slot:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Slot {slot_id} not found in instance {instance_id}"
        )

    # Evaluate the proposed state without mutating the stored slot.
    day_of_week = proposed.day_of_week if proposed.day_of_week is not None else slot.day_of_week
    slot_number = proposed.slot_number if proposed.slot_number is not None else slot.slot_number
    start_time = proposed.start_time if proposed.start_time is not None else slot.start_time
    end_time = proposed.end_time if proposed.end_time is not None else slot.end_time

    # Keep times consistent with the profile grid when only the slot index is
    # proposed (the client shouldn't need to know day_start_time/durations).
    _, resolved = _generation_profile(db, instance_id)
    if resolved is not None:
        slot_times = _slot_times(resolved).get(slot_number)
        if slot_times:
            start_time, end_time = slot_times

    candidate = SlotCandidate(
        instance_id=instance_id,
        day_of_week=day_of_week,
        slot_number=slot_number,
        start_time=start_time,
        end_time=end_time,
        faculty_id=proposed.faculty_id if proposed.faculty_id is not None else slot.faculty_id,
        room_id=proposed.room_id if proposed.room_id is not None else slot.room_id,
        student_group_id=slot.student_group_id,
        subject_id=slot.subject_id,
        session_type=slot.session_type,
        slot_date=slot.slot_date,
        batch_number=slot.batch_number,
        window_key=slot.window_key,
    )
    violations = _check_candidate(db, candidate, instance_id, slot_id)
    return {"slot_id": slot_id, "violations": [str(v) for v in violations]}


def _slot_times(resolved) -> dict[int, tuple[time, time]]:
    """``{slot_number: (start, end)}`` for the profile's grid."""
    return {n: (start, end) for n, start, end in build_slot_times(resolved.params)}


def _remeasure(db: Session, instance_id: int, params: dict) -> None:
    """Measure a timetable again after a hand edit, so what is shown next to it
    stays true. Teachers' days include the classes planned with this one."""
    instance = db.get(TimetableInstance, instance_id)
    if instance.quality is None:   # exams are not measured
        return
    slots = list(db.scalars(select(TimetableSlot).where(
        TimetableSlot.instance_id == instance_id)))
    batch_id = db.get(TimetableGeneration, instance.generation_id).batch_id
    if batch_id is not None:
        others = list(db.scalars(
            select(TimetableSlot)
            .join(TimetableInstance, TimetableSlot.instance_id == TimetableInstance.id)
            .join(TimetableGeneration,
                  TimetableInstance.generation_id == TimetableGeneration.id)
            .where(TimetableGeneration.batch_id == batch_id,
                   TimetableInstance.instance_number == instance.instance_number,
                   TimetableInstance.id != instance_id)))
    else:
        others = Scheduler(db).published_slots({s.student_group_id for s in slots})
    instance.quality = assess(slots, params, {
        (s.faculty_id, s.day_of_week, s.slot_number) for s in others if s.faculty_id})


def _generation_profile(db: Session, instance_id: int):
    """Load the generation + resolved profile backing an instance.

    Returns ``(generation, resolved_or_None)``; the resolved profile is None
    when the instance has no source profile (shouldn't happen in practice).
    """
    instance = db.scalars(
        select(TimetableInstance).where(
            TimetableInstance.id == instance_id)).first()
    generation = db.scalars(
        select(TimetableGeneration).where(
            TimetableGeneration.id == instance.generation_id)).first() \
        if instance else None
    resolved = None
    if generation and (generation.profile_id or generation.combination_id):
        # require_active off so an override still works if the source profile
        # was archived.
        resolved = ProfileResolver(db).resolve(
            profile_id=generation.profile_id,
            combination_id=generation.combination_id,
            require_active=False,
        )
    return generation, resolved


def _check_candidate(db: Session, candidate: SlotCandidate, instance_id: int,
                     exclude_slot_id: int | None = None) -> list:
    """Run the full hard-constraint checker for a slot candidate.

    Shared by the override PATCH (which 409s on any violation) and the
    revalidate dry-run (which returns them). Checks the candidate against the
    instance's other slots, the cross-timetable reservations, and the
    profile's registry rules.
    """
    other_slots = db.scalars(
        select(TimetableSlot).where(
            TimetableSlot.instance_id == instance_id,
            TimetableSlot.id != exclude_slot_id,
        )
    ).all()

    _, resolved = _generation_profile(db, instance_id)

    hard_constraints = []
    exempt_groups = None
    if resolved is not None:
        hard_constraints = resolved.hard_constraints
        # Mirror the scheduler: a timetable replaces (or, for exams, suspends)
        # its own classes' live one, which therefore blocks nothing here.
        exempt_groups = set(resolved.resource_ids(ResourceType.STUDENT_GROUP))

    checker = ConstraintChecker(
        db, other_slots,
        settings=get_settings(db),
        reserved=Scheduler(db)._load_published_conflicts(exempt_groups=exempt_groups),
        hard_constraints=hard_constraints,
        break_slots=break_slot_numbers(resolved.params) if resolved else None,
    )
    return checker.check_all(candidate)
