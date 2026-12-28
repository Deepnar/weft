import logging

from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    DB_HOST: str = "localhost"
    DB_PORT: int = 5432
    DB_USER: str
    DB_PASSWORD: str
    DB_NAME: str
    SECRET_KEY: str
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 12 * 60
    CELERY_BROKER_URL: str = "redis://localhost:6379/0"
    CELERY_RESULT_BACKEND: str = "redis://localhost:6379/0"
    REDIS_URL: str = "redis://localhost:6379/0"
    REDIS_ENABLED: bool = True
    ASYNC_GENERATION: bool = False
    EMAIL_ENABLED: bool = True
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM: str = ""
    # Comma-separated list of allowed browser origins (CORS). Dev frontends on
    # 3000/3001 are the default; add the deployed frontend origin in production.
    CORS_ORIGINS: str = "http://localhost:3000,http://localhost:3001"
    # "production" adds HSTS and refuses to start on a weak SECRET_KEY.
    ENV: str = "development"
    # Limits on login and registration attempts (app/services/rate_limit.py).
    RATE_LIMIT_ENABLED: bool = True
    # "closed": nobody can make a new college here; scripts.create_admin still can.
    SIGN_UP: str = "open"
    # What one college may use on a shared installation. 0 means no limit.
    PLANS_PER_DAY: int = 0
    MAX_RECORDS: int = 0
    # Where the web app lives. Links in emails point here.
    WEB_URL: str = ""
    # Set by Vercel itself; decides whether its visitor-address header is trusted.
    VERCEL: bool = False
    # Whether /docs + /openapi.json are served (security audit M-5).
    SHOW_DOCS: bool = True

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

settings = Settings()

_MIN_SECRET_LENGTH = 32
# Values printed in this repository are known to everyone who reads it.
_PUBLISHED_SECRETS = {"your-strong-random-secret-key-here-change-in-production"}


def check_settings(s: Settings = settings) -> None:
    """Refuse to start with settings that would leave the API open."""
    if "*" in [o.strip() for o in s.CORS_ORIGINS.split(",")]:
        raise RuntimeError(
            "CORS_ORIGINS may not contain '*'. List the frontend's origin.")
    if s.SECRET_KEY in _PUBLISHED_SECRETS or len(s.SECRET_KEY) < _MIN_SECRET_LENGTH:
        problem = (
            "SECRET_KEY is the public example or shorter than "
            f"{_MIN_SECRET_LENGTH} characters, so anyone could forge a login. "
            "Create one with: openssl rand -hex 32")
        if s.ENV == "production":
            raise RuntimeError(problem)
        logging.getLogger("timetable").warning(problem)
