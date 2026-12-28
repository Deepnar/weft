from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class CollegeResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    join_code: str
    created_at: datetime


class CollegeUpdate(BaseModel):
    name: str = Field(min_length=2, max_length=120)


class CollegeDelete(BaseModel):
    """Typed by a person: the college's name, and their own password."""
    name: str
    password: str
