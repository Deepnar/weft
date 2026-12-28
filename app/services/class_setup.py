"""A class's setup, made from what is already known about it."""
from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.constraints import HardConstraint, SoftConstraint
from app.models.groups import GroupType, StudentGroup
from app.models.profiles import (
    ParamType, ProfileParameter, ProfileResource, ResourceType, ScopeType,
    TimetableProfile,
)
from app.models.rooms import Room
from app.models.subject_assignments import SubjectAssignment


def make_setup(db: Session, group: StudentGroup, *, room_ids: list[int],
               parameters: list[tuple[str, str, ParamType]], academic_year: str,
               created_by: int) -> TimetableProfile:
    """The class with its subjects and teachers, these rooms and these hours.

    Labs are held in blocks of two hours and lectures keep to one room; both
    are ordinary rules, which the college can change on the setup's page.
    """
    lessons = db.scalars(select(SubjectAssignment).where(
        SubjectAssignment.group_id == group.id)).all()
    setup = TimetableProfile(
        name=group.name, scope_type=ScopeType.DIVISION, academic_year=academic_year,
        semester=group.semester, department=group.department, created_by=created_by)
    db.add(setup)
    db.flush()
    for kind, ids in (
        (ResourceType.STUDENT_GROUP, [group.id]),
        (ResourceType.FACULTY, sorted({x.faculty_id for x in lessons if x.faculty_id})),
        (ResourceType.ROOM, room_ids),
        (ResourceType.SUBJECT, sorted({x.subject_id for x in lessons})),
    ):
        db.add_all(ProfileResource(profile_id=setup.id, resource_type=kind,
                                   resource_id=i) for i in ids)
    for key, value, kind in parameters:
        db.add(ProfileParameter(profile_id=setup.id, param_key=key,
                                param_value=value, param_type=kind))
    db.add(HardConstraint(profile_id=setup.id, constraint_type="CONTIGUOUS_LAB_SLOTS",
                          config_json={"default_block_length": 2}))
    db.add(SoftConstraint(profile_id=setup.id, constraint_type="ROOM_STABILITY",
                          config_json={}, weight=1.0))
    return setup


def set_up_remaining(db: Session, *, parameters: list[tuple[str, str, ParamType]],
                     academic_year: str, created_by: int) -> tuple[int, list[str]]:
    """A setup for every class that has lessons and none yet.

    Returns how many were made, and the names of the classes without lessons.
    """
    done = set(db.scalars(
        select(ProfileResource.resource_id)
        .join(TimetableProfile, ProfileResource.profile_id == TimetableProfile.id)
        .where(ProfileResource.resource_type == ResourceType.STUDENT_GROUP,
               TimetableProfile.is_active.is_(True),
               TimetableProfile.is_archived.is_(False))))
    taught = set(db.scalars(select(SubjectAssignment.group_id)))
    rooms = list(db.scalars(select(Room.id).where(Room.is_active.is_(True)).order_by(Room.id)))
    made, idle = 0, []
    for group in db.scalars(select(StudentGroup).where(
            StudentGroup.is_active.is_(True),
            StudentGroup.group_type == GroupType.DIVISION).order_by(StudentGroup.name)):
        if group.id in done:
            continue
        if group.id not in taught:
            idle.append(group.name)
            continue
        make_setup(db, group, room_ids=rooms, parameters=parameters,
                   academic_year=academic_year, created_by=created_by)
        made += 1
    db.commit()
    return made, idle
