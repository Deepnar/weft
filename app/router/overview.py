"""What the start page shows, in one request."""
from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.faculty import Faculty
from app.models.generation import (
    InstanceStatus, TimetableGeneration, TimetableInstance,
)
from app.models.groups import StudentGroup
from app.models.profiles import ProfileResource, ResourceType, TimetableProfile
from app.models.rooms import Room
from app.models.subject_assignments import SubjectAssignment
from app.models.subjects import Subject
from app.schemas.overview import OverviewResponse, PublishedTimetable
from app.services.timetable_view import week_strips
from app.utils.auth import require_roles

router = APIRouter(prefix="/overview", tags=["Overview"],
                   dependencies=[Depends(require_roles("admin", "hod"))])


@router.get("/", response_model=OverviewResponse)
def overview(db: Session = Depends(get_db)):
    def active(model):
        return db.scalar(select(func.count(model.id)).where(model.is_active.is_(True)))

    live = db.execute(
        select(TimetableInstance, TimetableProfile.name)
        .join(TimetableGeneration,
              TimetableInstance.generation_id == TimetableGeneration.id)
        .outerjoin(TimetableProfile,
                   TimetableGeneration.profile_id == TimetableProfile.id)
        .where(TimetableInstance.status == InstanceStatus.PUBLISHED)
        .order_by(TimetableProfile.name, TimetableInstance.id)
    ).all()
    weeks = week_strips(db, [i.id for i, _name in live])

    def distinct(column):
        return db.scalars(select(column).where(column.is_not(None), column != "")
                          .distinct().order_by(column)).all()

    return OverviewResponse(
        rooms=active(Room), faculty=active(Faculty),
        classes=active(StudentGroup), subjects=active(Subject),
        plannable_classes=db.scalar(
            select(func.count(func.distinct(ProfileResource.resource_id)))
            .join(TimetableProfile, ProfileResource.profile_id == TimetableProfile.id)
            .where(ProfileResource.resource_type == ResourceType.STUDENT_GROUP,
                   TimetableProfile.is_active.is_(True),
                   TimetableProfile.is_archived.is_(False))),
        departments=distinct(StudentGroup.department),
        buildings=distinct(Room.building),
        assignments_without_teacher=db.scalar(
            select(func.count(SubjectAssignment.id))
            .where(SubjectAssignment.faculty_id.is_(None))),
        published=[PublishedTimetable(
            instance_id=i.id, name=name or i.label or f"Timetable {i.id}",
            published_at=i.published_at, quality=i.quality,
            week=weeks.get(i.id, [])) for i, name in live],
    )
