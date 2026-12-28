import secrets
from datetime import datetime

from sqlalchemy import DateTime, String
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base

# No letters or digits that are easily mistaken for each other.
_CODE_LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"


def new_join_code() -> str:
    return "".join(secrets.choice(_CODE_LETTERS) for _ in range(10))


class College(Base):
    """One customer. Everything else in the database belongs to one of these."""
    __tablename__ = "colleges"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    # Lets students make their own account; an administrator can replace it.
    join_code: Mapped[str] = mapped_column(String(20), unique=True, default=new_join_code)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
