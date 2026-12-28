from sqlalchemy import Boolean, JSON, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column
from ..database import Base
from app.tenancy import OwnedByCollege

class CollegeSettings(OwnedByCollege, Base):
    """
    One row per college: its feature flags and configuration.
    Allows colleges to toggle optional features like lab batches or cross-dept subjects.
    """
    __tablename__ = "college_settings"
    __table_args__ = (UniqueConstraint("college_id"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    
    # Feature Flags
    enable_lab_batches: Mapped[bool] = mapped_column(Boolean, default=False)
    allow_cross_dept_subjects: Mapped[bool] = mapped_column(Boolean, default=False)
    enable_soft_constraint_scoring: Mapped[bool] = mapped_column(Boolean, default=True)
    
    # Global Configurations
    config_json: Mapped[str | None] = mapped_column(JSON, nullable=True)
