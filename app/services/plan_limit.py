"""How many plans one college may make a day on a shared installation."""
from datetime import datetime, timedelta

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import settings
from app.models.generation import TimetableBatch, TimetableGeneration


def refuse_over_limit(db: Session) -> None:
    if not settings.PLANS_PER_DAY:
        return
    since = datetime.utcnow() - timedelta(days=1)
    plans = db.scalar(select(func.count(TimetableBatch.id)).where(
        TimetableBatch.triggered_at > since))
    single = db.scalar(select(func.count(TimetableGeneration.id)).where(
        TimetableGeneration.triggered_at > since, TimetableGeneration.batch_id.is_(None)))
    if plans + single >= settings.PLANS_PER_DAY:
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS,
            f"A college can make {settings.PLANS_PER_DAY} plans a day here. "
            "Use an earlier one, or try again tomorrow.")
