from datetime import datetime
from typing import Optional

from pydantic import BaseModel

from app.schemas.generation import Quality


class PublishedTimetable(BaseModel):
    instance_id: int
    name: str
    published_at: Optional[datetime] = None
    quality: Optional[Quality] = None
    # Per day, the subject taught in each slot; null is a free slot.
    week: list[list[Optional[int]]]


class OverviewResponse(BaseModel):
    rooms: int
    faculty: int
    classes: int
    subjects: int
    # Classes that have a profile, so they can be planned.
    plannable_classes: int
    # Assignments nobody teaches: the usual reason a class cannot be planned.
    assignments_without_teacher: int
    # Values to filter lists by.
    departments: list[str]
    buildings: list[str]
    published: list[PublishedTimetable]
