"""Plan many divisions in one go (see app/engine/batch.py)."""
import logging
from datetime import datetime, timedelta

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Response, status
from fastapi.responses import StreamingResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.engine.batch import OverlapError, create_batch, run_batch
from app.models.admin import Admin
from app.models.generation import (
    GenerationStatus, InstanceStatus, TimetableBatch, TimetableGeneration,
    TimetableInstance, TimetableSlot,
)
from app.models.profiles import ProfileParameter, ScopeType, TimetableProfile
from app.schemas.batches import (
    BatchDetail, BatchDivision, BatchOption, BatchRequest, BatchResponse,
    PublishOption,
)
from app.services import notification_service
from app.services.pdf_service import generate_timetable_pdf
from app.services.publishing import PublishConflict, publish
from app.services.timetable_view import week_strips
from app.tasks.generation import enqueue_batch
from app.utils.auth import get_current_admin, require_roles
from app.utils.pagination import Pagination, paginate, pagination

logger = logging.getLogger("timetable")

router = APIRouter(prefix="/batches", tags=["Batches"],
                   dependencies=[Depends(require_roles("admin", "hod"))])

# A run that has been "going" this long belongs to a process that died.
_STALE_AFTER = timedelta(minutes=10)
# All visitors of a public demo together: free hosting has a monthly allowance.
_DEMO_PLANS_PER_HOUR = 20


def _summary(db: Session, batch: TimetableBatch) -> dict:
    count = db.scalar(select(func.count(TimetableGeneration.id)).where(
        TimetableGeneration.batch_id == batch.id))
    return {
        **{c.key: getattr(batch, c.key) for c in TimetableBatch.__table__.columns},
        "division_count": count,
    }


def _get(db: Session, batch_id: int) -> TimetableBatch:
    batch = db.get(TimetableBatch, batch_id)
    if batch is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"Batch {batch_id} not found")
    return batch


@router.post("/", response_model=BatchResponse, status_code=status.HTTP_202_ACCEPTED)
def start_batch(
    request: BatchRequest,
    background: BackgroundTasks,
    db: Session = Depends(get_db),
    current_admin: Admin = Depends(get_current_admin),
):
    """Start planning. Poll ``GET /batches/{id}`` for progress and results."""
    running = db.scalars(select(TimetableBatch).where(
        TimetableBatch.status.in_([GenerationStatus.PENDING.value,
                                   GenerationStatus.RUNNING.value]))).all()
    for other in running:
        if other.triggered_at > datetime.utcnow() - _STALE_AFTER:
            raise HTTPException(status.HTTP_409_CONFLICT,
                                "Timetables are already being generated. "
                                "Wait for that run to finish.")
        other.status = GenerationStatus.FAILED.value
        other.error_log = "Interrupted before it finished"

    if settings.PUBLIC_DEMO:
        recent = db.scalar(select(func.count(TimetableBatch.id)).where(
            TimetableBatch.triggered_at > datetime.utcnow() - timedelta(hours=1)))
        if recent >= _DEMO_PLANS_PER_HOUR:
            raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS,
                                "This demo has made many plans in the last hour. "
                                "Look at an earlier one, or try again later.")

    profile_ids = list(dict.fromkeys(request.profile_ids or []))
    if request.profile_ids is None:
        profile_ids = list(db.scalars(
            select(TimetableProfile.id).where(
                TimetableProfile.is_active.is_(True),
                TimetableProfile.is_archived.is_(False),
                TimetableProfile.scope_type != ScopeType.EXAM,
                TimetableProfile.id.notin_(
                    select(ProfileParameter.profile_id).where(
                        ProfileParameter.param_key == "session_type",
                        ProfileParameter.param_value == "EXAM")),
            ).order_by(TimetableProfile.id)))
    if not profile_ids:
        raise HTTPException(status.HTTP_400_BAD_REQUEST,
                            "Choose at least one division to generate")
    try:
        batch = create_batch(
            db, profile_ids, request.academic_year, request.options,
            request.variation, current_admin.id, request.semester)
    except OverlapError as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(exc))
    except ValueError as exc:
        raise HTTPException(status.HTTP_404_NOT_FOUND, str(exc))

    if settings.ASYNC_GENERATION:
        try:
            enqueue_batch(batch.id)
        except Exception:
            logger.exception("Broker unreachable; planning batch %s here", batch.id)
            background.add_task(run_batch, batch.id)
    elif settings.VERCEL:
        # A serverless function may be frozen once it has answered, so there the
        # work comes first. Progress can be read from another request meanwhile.
        run_batch(batch.id)
        db.refresh(batch)
    else:
        background.add_task(run_batch, batch.id)
    return _summary(db, batch)


@router.get("/", response_model=list[BatchResponse])
def list_batches(response: Response, page: Pagination = Depends(pagination),
                 db: Session = Depends(get_db)):
    """Batches, newest first."""
    query = select(TimetableBatch).order_by(TimetableBatch.id.desc())
    return [_summary(db, b) for b in paginate(db, query, page, response)]


@router.get("/{batch_id}", response_model=BatchDetail)
def get_batch(batch_id: int, db: Session = Depends(get_db)):
    """Progress, and each option with every division's result."""
    batch = _get(db, batch_id)
    rows = db.execute(
        select(TimetableGeneration, TimetableProfile.name)
        .join(TimetableProfile, TimetableGeneration.profile_id == TimetableProfile.id)
        .where(TimetableGeneration.batch_id == batch_id)
        .order_by(TimetableGeneration.id)
    ).all()
    instances = {
        (i.generation_id, i.instance_number): i
        for i in db.scalars(select(TimetableInstance).where(
            TimetableInstance.generation_id.in_([g.id for g, _n in rows])))
    }
    weeks = week_strips(db, [i.id for i in instances.values()])
    options = []
    for number in range(1, batch.options_requested + 1):
        divisions = []
        for run, name in rows:
            i = instances.get((run.id, number))
            divisions.append(BatchDivision(
                profile_id=run.profile_id, name=name, generation_id=run.id,
                error=run.error_log,
                **({"instance_id": i.id, "status": i.status, "quality": i.quality,
                    "unplaced": sum(u["hours"] for u in i.unplaced_sessions or []),
                    "hard_violations": i.hard_violations,
                    "week": weeks.get(i.id, [])} if i else {}),
            ))
        made = [d for d in divisions if d.instance_id]
        scores = [d.quality.score for d in made if d.quality]
        options.append(BatchOption(
            number=number, divisions=divisions,
            score=round(sum(scores) / len(scores), 4) if scores else None,
            unplaced=sum(d.unplaced for d in made),
            published=bool(made) and all(
                d.status == InstanceStatus.PUBLISHED for d in made)))
    return {**_summary(db, batch), "options": options}


@router.get("/{batch_id}/options/{number}/pdf")
def print_option(batch_id: int, number: int, db: Session = Depends(get_db)):
    """One option as a single file, a page per class."""
    _get(db, batch_id)
    slots = list(db.scalars(
        select(TimetableSlot)
        .join(TimetableInstance, TimetableSlot.instance_id == TimetableInstance.id)
        .join(TimetableGeneration,
              TimetableInstance.generation_id == TimetableGeneration.id)
        .where(TimetableGeneration.batch_id == batch_id,
               TimetableInstance.instance_number == number)
        .order_by(TimetableInstance.id, TimetableSlot.day_of_week,
                  TimetableSlot.slot_number)))
    if not slots:
        raise HTTPException(status.HTTP_404_NOT_FOUND,
                            f"Option {number} has no timetables to print")
    return StreamingResponse(
        generate_timetable_pdf(db, slots, title=f"Timetables, option {number}"),
        media_type="application/pdf",
        headers={"Content-Disposition":
                 f"attachment; filename=timetables-option-{number}.pdf"})


@router.post("/{batch_id}/publish", response_model=BatchDetail)
def publish_batch(batch_id: int, body: PublishOption, db: Session = Depends(get_db),
                  _admin: Admin = Depends(get_current_admin)):
    """Publish every division of one option together, or none of them."""
    _get(db, batch_id)
    instances = list(db.scalars(
        select(TimetableInstance)
        .join(TimetableGeneration,
              TimetableInstance.generation_id == TimetableGeneration.id)
        .where(TimetableGeneration.batch_id == batch_id,
               TimetableInstance.instance_number == body.option)
        .order_by(TimetableInstance.id)))
    if not instances:
        raise HTTPException(status.HTTP_404_NOT_FOUND,
                            f"Option {body.option} has no timetables to publish")
    pending = [i for i in instances if i.status != InstanceStatus.PUBLISHED]
    try:
        publish(db, instances)
    except PublishConflict as exc:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, str(exc))
    db.commit()
    notification_service.dispatch_publish([i.id for i in pending])
    return get_batch(batch_id, db)
