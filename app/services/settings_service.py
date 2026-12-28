"""Helpers to read and write a college's settings.

There is one row per college, so the engine, routers, and any future
background jobs can all call ``get_settings()`` to know which optional
features are enabled for this college.
"""
from __future__ import annotations

from typing import Optional
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.settings import CollegeSettings


def get_settings(db: Session) -> CollegeSettings:
    """Return the college's settings row, creating it with defaults
    if it does not yet exist."""
    settings = db.scalars(select(CollegeSettings)).first()
    if settings is None:
        settings = CollegeSettings(
            enable_lab_batches=False,
            allow_cross_dept_subjects=False,
            enable_soft_constraint_scoring=True,
            config_json={},
        )
        db.add(settings)
        db.commit()
        db.refresh(settings)
    return settings


def update_settings(
    db: Session,
    *,
    enable_lab_batches: Optional[bool] = None,
    allow_cross_dept_subjects: Optional[bool] = None,
    enable_soft_constraint_scoring: Optional[bool] = None,
    config_json: Optional[dict] = None,
) -> CollegeSettings:
    """Update one or more flags. None means "leave unchanged".

    ``config_json`` is MERGED into the existing blob key-by-key instead of
    replaced, so a partial document edit (e.g. the constraint editor touching
    ``max_cross_dept_per_day``) cannot clobber the sibling keys — the
    institution facts (scheme_hours / year_strengths / batches_per_year,
    DD-043) and the cross-dept cap share this document.
    """
    settings = get_settings(db)
    if enable_lab_batches is not None:
        settings.enable_lab_batches = enable_lab_batches
    if allow_cross_dept_subjects is not None:
        settings.allow_cross_dept_subjects = allow_cross_dept_subjects
    if enable_soft_constraint_scoring is not None:
        settings.enable_soft_constraint_scoring = enable_soft_constraint_scoring
    if config_json is not None:
        current = dict(settings.config_json or {})
        current.update(config_json)
        settings.config_json = current
    db.commit()
    db.refresh(settings)
    return settings
