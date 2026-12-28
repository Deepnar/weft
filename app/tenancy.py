"""Every college sees only its own rows.

A session belongs to one college (``session.info["college"]``). While it does,
every ORM query, update and delete is limited to that college, every new row is
stamped with it, and a reference to another college's row is refused. This sits
under the routers and the planner on purpose: none of their queries mention
colleges, so none of them can forget to.

A session nobody assigned refuses to run ORM queries at all. ``EVERY_COLLEGE``
lifts the limit; only signing in, joining and running migrations need that.
"""
from __future__ import annotations

from collections import defaultdict
from contextvars import ContextVar

from sqlalchemy import ForeignKey, event, func, inspect, select
from sqlalchemy.orm import Mapped, Session, mapped_column, with_loader_criteria
from sqlalchemy.sql.elements import TextClause

EVERY_COLLEGE = "every college"

# Which college the current request is for; the cache keys need it.
current_college: ContextVar[int | None] = ContextVar("current_college", default=None)


class NoCollege(RuntimeError):
    """A session ran a query before anybody said whose it is."""


class NotInCollege(LookupError):
    """A row refers to something this college does not have."""


class LimitReached(RuntimeError):
    """The college holds as many records as this installation allows."""


class OwnedByCollege:
    """Mixin for every table that holds a college's data."""
    college_id: Mapped[int] = mapped_column(
        ForeignKey("colleges.id", ondelete="CASCADE"), index=True)


@event.listens_for(Session, "do_orm_execute")
def _only_own_rows(state) -> None:
    if isinstance(state.statement, TextClause):
        return
    college = state.session.info.get("college")
    if college == EVERY_COLLEGE:
        return
    if college is None:
        raise NoCollege("This session was not assigned to a college")
    if not state.is_orm_statement:
        raise NoCollege("Only ORM statements can be limited to a college")
    state.statement = state.statement.options(with_loader_criteria(
        OwnedByCollege, lambda cls: cls.college_id == college, include_aliases=True))


@event.listens_for(Session, "before_flush")
def _stamp_and_check(session: Session, _context, _instances) -> None:
    college = session.info.get("college")
    if college == EVERY_COLLEGE:
        return
    owned = [o for o in (*session.new, *session.dirty) if isinstance(o, OwnedByCollege)]
    if college is None and (owned or session.deleted):
        raise NoCollege("This session was not assigned to a college")
    for row in owned:
        if row.college_id is None:
            row.college_id = college
        elif row.college_id != college:
            raise NotInCollege("That record belongs to another college")
    _check_references(session, owned)
    _check_limit(session)


def _check_references(session: Session, rows: list) -> None:
    """Each foreign key must point at a row of the same college."""
    known: set = session.info.setdefault("known", set())
    wanted: dict[type, set[int]] = defaultdict(set)
    for row in rows:
        state = inspect(row)
        for column, target in _references(type(row)):
            value = getattr(row, column)
            if (value is not None and (target, value) not in known
                    and (state.pending or state.attrs[column].history.has_changes())):
                wanted[target].add(value)
        if hasattr(row, "other_reference"):
            target, value = row.other_reference()
            if (target, value) not in known:
                wanted[target].add(value)
    with session.no_autoflush:
        for target, ids in wanted.items():
            found = set(session.scalars(select(target.id).where(target.id.in_(ids))))
            if ids - found:
                raise NotInCollege(
                    f"{_plain_name(target)} {min(ids - found)} does not exist")
            known.update((target, i) for i in found)


def _plain_name(model: type) -> str:
    name = model.__name__
    return "".join(f" {c.lower()}" if c.isupper() else c for c in name).strip().capitalize()


_REFERENCES: dict[type, list[tuple[str, type]]] = {}


def _references(model: type) -> list[tuple[str, type]]:
    """(attribute, model it points at) for each foreign key to an owned table."""
    if model not in _REFERENCES:
        by_table = {m.local_table: m.class_ for m in model.registry.mappers}
        _REFERENCES[model] = [
            (inspect(model).get_property_by_column(fk.parent).key, by_table[fk.column.table])
            for fk in model.__table__.foreign_keys
            if issubclass(by_table[fk.column.table], OwnedByCollege)]
    return _REFERENCES[model]


def _check_limit(session: Session) -> None:
    from app.config import settings
    if not settings.MAX_RECORDS:
        return
    added: dict[type, int] = defaultdict(int)
    for row in session.new:
        if getattr(type(row), "__counts_as_record__", False):
            added[type(row)] += 1
    with session.no_autoflush:
        for model, n in added.items():
            if session.scalar(select(func.count(model.id))) + n > settings.MAX_RECORDS:
                raise LimitReached(
                    f"A college can hold {settings.MAX_RECORDS} records of each kind here.")
