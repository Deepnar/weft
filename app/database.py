import os

from dotenv import load_dotenv
from fastapi import Request
from sqlalchemy import create_engine, URL
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker
from app.config import settings

load_dotenv()

# Build the URL via sqlalchemy.engine.URL so credentials are never part of a
# single logged string (security audit H-5): the driver, user, and password are
# separate fields, and SQLAlchemy masks the password in its echo output.
SQLALCHEMY_DATABASE_URL = URL.create(
    "postgresql+psycopg2",
    username=settings.DB_USER,
    password=settings.DB_PASSWORD,
    host=settings.DB_HOST,
    port=settings.DB_PORT,
    database=settings.DB_NAME,
)

# A hosted database that sleeps when idle drops its connections; pre-ping opens
# a new one instead of failing the first request after a pause.
engine = create_engine(SQLALCHEMY_DATABASE_URL, pool_pre_ping=True)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

class Base(DeclarativeBase):
    pass

def college_session(college: int | str) -> Session:
    """A new session for one college's rows (see app/tenancy.py)."""
    db = SessionLocal()
    db.info["college"] = college
    return db


def get_db(request: Request):
    """The request's session.

    The auth middleware already opened one to look up the caller, so it is
    handed over here instead of opening a second. On a public address there is
    no caller; that session can read no college's rows until a route assigns it.
    """
    db = getattr(request.state, "db", None) or SessionLocal()
    request.state.db = None  # this dependency closes it now
    try:
        yield db
    finally:
        db.close()
