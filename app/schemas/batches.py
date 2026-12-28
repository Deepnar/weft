from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field

from app.models.generation import InstanceStatus, VariationMode
from app.schemas.generation import Quality


class BatchRequest(BaseModel):
    # Omit to plan every active class profile.
    profile_ids: Optional[list[int]] = None
    academic_year: str = Field(max_length=10)
    semester: Optional[int] = None
    options: int = Field(default=1, ge=1, le=3)
    variation: VariationMode = VariationMode.RANDOM


class BatchDivision(BaseModel):
    profile_id: int
    name: str
    generation_id: int
    # None while solving, or when the division's demand cannot fit.
    instance_id: Optional[int] = None
    status: Optional[InstanceStatus] = None
    unplaced: int = 0
    hard_violations: int = 0
    quality: Optional[Quality] = None
    error: Optional[str] = None
    # Per day, the subject taught in each slot; null is a free slot.
    week: list[list[Optional[int]]] = []


class BatchOption(BaseModel):
    """One complete college-wide plan: every division, mutually clash-free."""
    number: int
    score: Optional[float] = None
    unplaced: int = 0
    published: bool = False
    divisions: list[BatchDivision]


class BatchResponse(BaseModel):
    id: int
    academic_year: str
    status: str
    progress: float
    options_requested: int
    variation: str
    division_count: int
    error_log: Optional[str] = None
    run_duration_ms: Optional[int] = None
    triggered_at: datetime
    completed_at: Optional[datetime] = None


class BatchLive(BaseModel):
    """The plan as it stands in the middle of a run."""
    option: int
    phase: str  # "placing" each class once, then "improving" a few at a time
    working: list[int]  # profile ids being planned at this moment
    gains: int  # rearrangements kept so far
    weeks: dict[int, list[list[Optional[int]]]]  # by profile id, as in BatchDivision


class BatchDetail(BatchResponse):
    live: Optional[BatchLive] = None
    options: list[BatchOption]


class PublishOption(BaseModel):
    option: int = Field(ge=1)
