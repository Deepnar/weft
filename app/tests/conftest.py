"""In-process test client with a temporary SQLite database.

We can't talk to Postgres in CI/sandbox, and we don't have pytest
available either, so this conftest exposes a hand-rolled test runner
that:

* overrides the engine used by ``app.database`` and the
  ``CollegeSettings`` singleton service,
* creates all tables on a temporary SQLite file,
* hands back a FastAPI ``TestClient`` plus a session factory.

``get_db`` and the middlewares look ``SessionLocal`` up when a request
arrives, so replacing it on ``app.database`` before the app is imported is
enough: no router needs patching.
"""
from __future__ import annotations

import atexit
import os
import shutil
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.abspath(os.path.join(HERE, "..", "..")))

from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

# A file, so that every session has a connection of its own, as on PostgreSQL. On
# one shared in-memory connection, a request that ends rolls back what a
# background plan has not committed yet.
_folder = tempfile.mkdtemp(prefix="weft-tests-", dir="/dev/shm" if os.path.isdir("/dev/shm") else None)
atexit.register(shutil.rmtree, _folder, ignore_errors=True)
engine = create_engine(f"sqlite:///{_folder}/test.db",
                       connect_args={"check_same_thread": False, "timeout": 30})


@event.listens_for(engine, "connect")
def _quick(connection, _record) -> None:
    connection.execute("PRAGMA journal_mode=WAL")
    connection.execute("PRAGMA synchronous=OFF")


# The tests' own sessions work in college 1. The app gets a factory without a
# college, as in production, so code that forgets to say whose data it wants fails.
TestingSessionLocal = sessionmaker(
    autocommit=False, autoflush=False, bind=engine, info={"college": 1}
)

# Bring the app modules online BEFORE we patch the DB bits.
import app.database as app_db  # noqa: E402
app_db.engine = engine
app_db.SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# The suite has no Redis: force the redis client to a no-op so caching, rate
# limiting, and generation locking are inert in every test unless a test
# explicitly substitutes a fake client (see test_redis_integration.py).
from app.config import settings as _app_settings  # noqa: E402
_app_settings.REDIS_ENABLED = False

# The suite has no SMTP server: force the mailer off so publish never attempts
# a network send. Tests that exercise the mailer enable it and substitute a
# fake delivery layer (see test_email_notifications.py).
_app_settings.EMAIL_ENABLED = False

# Every test signs in from the same address; the limits have their own tests.
_app_settings.RATE_LIMIT_ENABLED = False


# Make sure all models are registered on the Base metadata.
from app import models  # noqa: F401, E402
from app.database import Base  # noqa: E402
from app.models.college import College  # noqa: E402

Base.metadata.create_all(bind=engine)


def reset_db() -> None:
    """Wipe all data between tests but keep the schema."""
    for table in reversed(Base.metadata.sorted_tables):
        with engine.begin() as conn:
            conn.execute(table.delete())
    with engine.begin() as conn:
        conn.execute(College.__table__.insert().values(
            id=1, name="Test College", join_code="TESTCODE22"))


# ── Test client + helpers ────────────────────────────────────
from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402
from app.utils.auth import hash_password  # noqa: E402
from app.models.admin import Admin  # noqa: E402
from app.services.settings_service import get_settings  # noqa: E402


def make_client() -> TestClient:
    return TestClient(app)


def create_admin(
    email: str = "admin@example.com",
    password: str = "admin123",
    name: str = "Test Admin",
) -> Admin:
    db = TestingSessionLocal()
    try:
        admin = Admin(
            email=email,
            name=name,
            password=hash_password(password),
            is_active=True,
        )
        db.add(admin)
        db.commit()
        db.refresh(admin)
        return admin
    finally:
        db.close()


def login_token(client: TestClient, email="admin@example.com", password="admin123") -> str:
    r = client.post("/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


def auth_headers(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def ensure_settings(defaults=None) -> None:
    db = TestingSessionLocal()
    try:
        s = get_settings(db)
        if defaults:
            for k, v in defaults.items():
                setattr(s, k, v)
            db.commit()
    finally:
        db.close()
