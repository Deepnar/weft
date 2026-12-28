#!/bin/sh
# Container entrypoint: prepare the database, then serve the API.
set -e
export PATH="/app/.venv/bin:$PATH"

if [ -z "$SECRET_KEY" ]; then
    # Nothing to configure for a first look; sign-ins end when the container restarts.
    SECRET_KEY=$(python -c "import secrets; print(secrets.token_hex(32))")
    export SECRET_KEY
fi

echo "[entrypoint] applying pending migrations"
alembic upgrade head

if [ "$DEMO" = "true" ]; then
    echo "[entrypoint] adding the demo college if the database is empty"
    python -m scripts.seed_demo --if-empty
fi

if [ -n "$ADMIN_EMAIL" ] && [ -n "$ADMIN_PASSWORD" ]; then
    python -m scripts.create_admin "$ADMIN_EMAIL" --if-missing
fi

echo "[entrypoint] serving on port ${PORT:-8000}"
exec uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-8000}"
