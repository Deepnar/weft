"""FastAPI entry point for the Enterprise Timetable Management System."""
import logging
import time
import uuid
from contextlib import asynccontextmanager

from fastapi import APIRouter, FastAPI, Request, status
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.concurrency import run_in_threadpool
from sqlalchemy import text

from .config import check_settings, settings as app_settings
from .database import college_session
from . import models
from .models.admin import Admin
from .models.audit import AuditLog
from .models.college import College
from .utils.access import PUBLIC, Unlisted, allowed_roles
from .tenancy import EVERY_COLLEGE, LimitReached, NotInCollege, current_college
from .utils.body_limit import BodyLimit
from .utils.auth import authenticate_token
from .router import (
    auth,
    rooms,
    groups,
    faculty,
    subjects,
    room_blackout,
    faculty_availibility,
    profiles,
    constraints,
    generate,
    batches,
    overview,
    instances,
    import_csv,
    history,
    reset,
    export,
    settings,
    assignments,
    audit,
    overrides,
    my,
    notifications,
    college,
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)
logger = logging.getLogger("timetable")

_MUTATING_METHODS = {"POST", "PUT", "PATCH", "DELETE"}


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Fail fast on unsafe settings, and (Phase 3b, A10) if the validator registry and the
    ``ConstraintType`` enum have drifted — the two previously grew apart and
    left eight rules unreachable through the API.
    """
    from app.engine.constraint_registry import assert_registry_enum_parity

    check_settings()
    assert_registry_enum_parity()
    yield


app = FastAPI(
    title="Timetable Generator API",
    lifespan=lifespan,
    # Security audit M-5: interactive docs are a full API map for attackers.
    # SHOW_DOCS=false hides them.
    docs_url="/docs" if app_settings.SHOW_DOCS else None,
    redoc_url="/redoc" if app_settings.SHOW_DOCS else None,
    openapi_url="/openapi.json" if app_settings.SHOW_DOCS else None,
)


# ── Security headers (security audit M-2) ───────────────────
@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "same-origin"
    if app_settings.ENV == "production":
        response.headers["Strict-Transport-Security"] = (
            "max-age=31536000; includeSubDomains")
    response.headers["Cache-Control"] = "no-store"
    return response


# ── Global JSON error envelope ─────────────────────────────
# Every error returns the FastAPI-default {"detail": ...} envelope.
# HTTPException responses keep that default shape untouched; the two handlers
# below lock the envelope and add the request id to the server-side cases
# (validation 422 and unhandled 500) that previously carried no request
# context. The observability middleware remains the safety net for anything
# raised outside the routing layer.
@app.exception_handler(RequestValidationError)
async def _validation_error_handler(request: Request, exc: RequestValidationError):
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        content={
            "detail": jsonable_encoder(exc.errors()),
            "request_id": getattr(request.state, "request_id", None),
        },
    )


@app.exception_handler(NotInCollege)
async def _not_in_college_handler(_request: Request, exc: NotInCollege):
    return JSONResponse(status_code=404, content={"detail": str(exc)})


@app.exception_handler(LimitReached)
async def _limit_reached_handler(_request: Request, exc: LimitReached):
    return JSONResponse(status_code=403, content={"detail": str(exc)})


@app.exception_handler(Exception)
async def _unhandled_error_handler(request: Request, exc: Exception):
    request_id = getattr(request.state, "request_id", None)
    logger.exception(
        "Unhandled error: %s %s [%s]",
        request.method, request.url.path, request_id,
    )
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": "Internal server error", "request_id": request_id},
    )



# ── Auth: app/utils/access.py says who may call what ──────
# One middleware instead of a dependency on every route guarantees a new
# router/endpoint cannot accidentally be left public. Registered before the
# observability middleware so rejected requests still get logged/audited, and
# CORS (added last) still wraps everything.
def _auth_response(status_code: int, detail: str) -> JSONResponse:
    return JSONResponse(
        status_code=status_code,
        content={"detail": detail},
        headers={"WWW-Authenticate": "Bearer"},
    )


def _identify(request: Request) -> None:
    """Open the request's session and look the caller up in it."""
    header = request.headers.get("authorization", "")
    if not header.lower().startswith("bearer "):
        return
    request.state.db = college_session(EVERY_COLLEGE)
    admin = authenticate_token(header[7:].strip(), request.state.db)
    if admin is not None:
        request.state.admin = admin
        # From here on this request can touch its own college only.
        request.state.db.info["college"] = admin.college_id
        request.state.college_id = admin.college_id
        # Plain values: the audit trail outlives the session.
        request.state.admin_id = admin.id
        request.state.role = getattr(admin.role, "value", admin.role)


def _close_session(request: Request) -> None:
    """Close the session unless ``get_db`` took it over."""
    db = getattr(request.state, "db", None)
    if db is not None:
        request.state.db = None
        db.close()


@app.middleware("http")
async def require_auth(request: Request, call_next):
    try:
        roles = allowed_roles(request.scope["path"])
    except Unlisted:
        roles = frozenset()  # nobody
    if roles is PUBLIC:
        return await call_next(request)
    try:
        await run_in_threadpool(_identify, request)
        if getattr(request.state, "admin", None) is None:
            return _auth_response(
                status.HTTP_401_UNAUTHORIZED, "Could not validate credentials")
        if not roles:
            return JSONResponse(status_code=404, content={"detail": "Not Found"})
        if request.state.role not in roles:
            return JSONResponse(
                status_code=status.HTTP_403_FORBIDDEN,
                content={"detail": "Insufficient permissions for this role"})
        current_college.set(request.state.college_id)
        return await call_next(request)
    finally:
        await run_in_threadpool(_close_session, request)


# ── Observability: request logging, global error handling, audit ──────
def _write_audit(request: Request, status_code: int, request_id: str) -> None:
    college = getattr(request.state, "college_id", None)
    if college is None:
        return  # a stranger's request is in the log, not in anyone's trail
    db = college_session(college)
    try:
        if db.get(College, college) is None:
            return  # just deleted, and its trail with it
        admin = getattr(request.state, "admin_id", None)
        if admin is not None and db.get(Admin, admin) is None:
            admin = None  # deleted their own account
        db.add(AuditLog(
            method=request.method,
            path=request.url.path,
            status_code=status_code,
            admin_id=admin,
            request_id=request_id,
        ))
        db.commit()
    except Exception:  # never let auditing break the request
        db.rollback()
        logger.exception("Failed to write audit log")
    finally:
        db.close()


@app.middleware("http")
async def observability(request: Request, call_next):
    request_id = uuid.uuid4().hex[:8]
    request.state.request_id = request_id
    start = time.perf_counter()
    try:
        response = await call_next(request)
    except Exception:
        logger.exception(
            "Unhandled error: %s %s [%s]",
            request.method, request.url.path, request_id,
        )
        response = JSONResponse(
            status_code=500,
            content={"detail": "Internal server error", "request_id": request_id},
        )
    duration_ms = (time.perf_counter() - start) * 1000
    response.headers["X-Request-ID"] = request_id
    logger.info(
        "%s %s -> %d (%.1f ms) [%s]",
        request.method, request.url.path, response.status_code, duration_ms, request_id,
    )
    if request.method in _MUTATING_METHODS:
        await run_in_threadpool(
            _write_audit, request, response.status_code, request_id)
    return response


app.add_middleware(BodyLimit)

# CORS is registered last so it wraps everything (headers on error responses too).
# Origins come from the CORS_ORIGINS setting (comma-separated), so a deployed
# frontend origin is configurable without a code change; the dev defaults cover
# localhost:3000/3001. expose_headers lets the browser read the pagination and
# correlation headers the API sets (X-Total-Count, X-Request-ID) — without it
# every list total in the frontend fell back to the page length.
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        o.strip() for o in app_settings.CORS_ORIGINS.split(",") if o.strip()
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Total-Count", "X-Request-ID"],
)

# Routers
app.include_router(auth.router)
app.include_router(overview.router)
app.include_router(rooms.router)
app.include_router(faculty.router)
app.include_router(groups.router)
app.include_router(subjects.router)
app.include_router(room_blackout.router)
app.include_router(faculty_availibility.router)
app.include_router(profiles.router)
app.include_router(constraints.router)
app.include_router(generate.router)
app.include_router(batches.router)
app.include_router(instances.router)
app.include_router(import_csv.router)
app.include_router(history.router)
app.include_router(reset.router)
app.include_router(export.router)
app.include_router(settings.router)
app.include_router(assignments.router)
app.include_router(audit.router)
app.include_router(overrides.router)
app.include_router(my.router)
app.include_router(notifications.router)
app.include_router(college.router)

# ── API versioning ─────────────────────────────────────────
# One /api/v1 aggregator mounts the same routers at a versioned prefix; the
# unversioned routes above stay live for backward compatibility so existing
# clients and /docs keep working. /health and /auth/* deliberately stay at the
# root (they are the only paths exempt from the auth middleware).
api_v1 = APIRouter(prefix="/api/v1", tags=["API v1"])
for _router in (
    rooms.router,
    faculty.router,
    groups.router,
    subjects.router,
    room_blackout.router,
    faculty_availibility.router,
    profiles.router,
    constraints.router,
    generate.router,
    batches.router,
    overview.router,
    instances.router,
    import_csv.router,
    history.router,
    reset.router,
    export.router,
    settings.router,
    assignments.router,
    audit.router,
    overrides.router,
    my.router,
    notifications.router,
    college.router,
):
    api_v1.include_router(_router)
app.include_router(api_v1)



@app.get("/health", tags=["Health"])
def health() -> dict:
    """Liveness + DB reachability check used by deployment monitors."""
    db_ok = True
    db_error: str | None = None
    db = college_session(EVERY_COLLEGE)
    try:
        db.execute(text("SELECT 1"))
    except Exception as exc:  # pragma: no cover - exercised in prod
        db_ok = False
        # Never leak the raw exception (it can carry connection strings /
        # credentials). Log it internally and return a generic flag.
        logger.warning("Health check DB probe failed: %s", exc)
        db_error = "database unavailable"
    finally:
        db.close()
    return {
        "status": "ok" if db_ok else "degraded",
        "db": "connected" if db_ok else "down",
        "db_error": db_error,
    }
