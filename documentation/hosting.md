# Hosting the demo for free

Three free services, each doing one part. Limits were read in December 2026; check them again
before relying on them. Use demo data only.

| Part | Service | Free limits that matter |
|---|---|---|
| Web app | Vercel | personal, non-commercial projects |
| API | Render, free web service | 512 MB memory, 0.1 CPU, sleeps after 15 idle minutes, then takes up to a minute to wake |
| Database | Neon | 1 GB, 100 compute hours a month, sleeps after 5 idle minutes |

The API uses about 120 MB. Planning needs processor time, so on 0.1 CPU a plan that takes 18 seconds
on a desktop can take minutes. For that reason, plan the demo from your own computer (step 2).

1. **Neon.** Create a project and note host, user, password and database name.
2. **Fill the database** from your computer, with the Neon values:

   ```bash
   export DB_HOST=… DB_PORT=5432 DB_USER=… DB_PASSWORD=… DB_NAME=… PGSSLMODE=require
   uv run alembic upgrade head && uv run python -m scripts.seed_demo
   ```

3. **Render.** New web service from the repository, Docker, free plan. Set the same database values
   and `PGSSLMODE=require`, `SECRET_KEY` (from `openssl rand -hex 32`), `ENV=production`,
   `REDIS_ENABLED=false`, `EMAIL_ENABLED=false`, `CORS_ORIGINS=https://<your-app>.vercel.app` and
   `FORWARDED_ALLOW_IPS=*`. Health check path: `/health`.
4. **Vercel.** Import the repository with `frontend` as the root folder. Set
   `NEXT_PUBLIC_API_URL=https://<your-api>.onrender.com` and `NEXT_PUBLIC_DEMO=true`.

`FORWARDED_ALLOW_IPS=*` makes the API trust the visitor address Render passes on, so the sign-in
limit applies per visitor. Set it only where the API cannot be reached around the proxy.

The demo passwords are public, so anyone can change the demo. To start over, run
`uv run python -m scripts.seed_demo --reset` with the Neon values.
