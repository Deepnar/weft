"""Who may call what: one table, and everything not in it is refused.

The auth middleware looks each request up here before any route code runs, so a
new router is closed until somebody decides who it is for. Routers keep their
own ``require_roles`` where one endpoint is narrower than its area.
"""
from __future__ import annotations

from app.config import settings

ADMIN = frozenset({"admin"})
STAFF = frozenset({"admin", "hod"})
EVERYONE = frozenset({"admin", "hod", "teacher", "student"})
PUBLIC = None

# (first path segment, second segment or "*") -> roles. The exact pair wins.
_ACCESS: dict[tuple[str, str], frozenset[str] | None] = {
    ("health", ""): PUBLIC,
    ("auth", "login"): PUBLIC,
    ("auth", "options"): PUBLIC,
    ("auth", "sign-up"): PUBLIC,
    ("auth", "join"): PUBLIC,
    ("auth", "forgot-password"): PUBLIC,
    ("auth", "new-password"): PUBLIC,
    ("auth", "confirm-email"): PUBLIC,
    ("auth", "send-confirmation"): EVERYONE,
    ("auth", "me"): EVERYONE,
    ("auth", "password"): EVERYONE,
    ("auth", "users"): ADMIN,
    ("my", "*"): EVERYONE,
    ("notifications", "*"): EVERYONE,
    ("overview", "*"): STAFF,
    ("rooms", "*"): STAFF,
    ("faculty", "*"): STAFF,
    ("groups", "*"): STAFF,
    ("subjects", "*"): STAFF,
    ("blackouts", "*"): STAFF,
    ("faculty_availability", "*"): STAFF,
    ("profiles", "*"): STAFF,
    ("assignments", "*"): STAFF,
    ("generate", "*"): STAFF,
    ("batches", "*"): STAFF,
    ("instances", "*"): STAFF,
    ("import", "*"): STAFF,
    ("export", "*"): STAFF,
    ("history", "*"): STAFF,
    ("constraints", "*"): ADMIN,
    ("settings", "*"): ADMIN,
    ("college", "*"): ADMIN,
    ("reset", "*"): ADMIN,
    ("audit", "*"): ADMIN,
}
_DOCS = {"docs", "redoc", "openapi.json"}
# Mounted at the root only; the versioned spelling does not exist.
_ROOT_ONLY = {"health", "auth"} | _DOCS
_VERSION_PREFIX = "/api/v1/"


class Unlisted(LookupError):
    """No rule covers the path."""


def allowed_roles(path: str) -> frozenset[str] | None:
    """Roles that may call ``path``; ``PUBLIC`` (None) needs no token.

    Takes the decoded path the router itself matches on, so the two cannot
    disagree about which route a request is for. Raises :class:`Unlisted` when
    there is no rule.
    """
    versioned = path.startswith(_VERSION_PREFIX)
    if versioned:
        path = path[len(_VERSION_PREFIX) - 1:]
    first, _, rest = path.removeprefix("/").partition("/")
    second = rest.partition("/")[0]
    if versioned and first in _ROOT_ONLY:
        raise Unlisted(path)
    if first in _DOCS and settings.SHOW_DOCS:
        return PUBLIC
    for key in ((first, second), (first, "*")):
        if key in _ACCESS:
            return _ACCESS[key]
    raise Unlisted(path)

