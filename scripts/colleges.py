"""Which college a command line tool works on."""
from sqlalchemy import select

from app.database import college_session
from app.models.college import College
from app.tenancy import EVERY_COLLEGE


def choose_college(name: str | None = None) -> int | None:
    """The named college, or the only one there is. None when there are none."""
    db = college_session(EVERY_COLLEGE)
    try:
        colleges = db.scalars(select(College).order_by(College.id)).all()
        if name is not None:
            colleges = [c for c in colleges if c.name == name]
            if not colleges:
                raise SystemExit(f"There is no college called {name!r}")
        if len(colleges) > 1:
            raise SystemExit("Say which one with --college: "
                             + ", ".join(repr(c.name) for c in colleges))
        return colleges[0].id if colleges else None
    finally:
        db.close()
