# AGENTS.md

Guidance for people and coding agents working in this repository.

## What this is

A standalone timetable-generation backend (FastAPI + SQLAlchemy 2.0 + PostgreSQL) for
institutions. It manages schedulable resources, runs a constraint-driven solver to produce
candidate timetables, and lets an admin select and publish one. It is the product itself, not a
microservice for another ERP. Current checkpoint: greedy and OR-Tools (CP-SAT) solvers working,
data-driven constraint registry, soft-constraint scoring, opt-in async generation (Celery/Redis);
the web app, Weft, is in `frontend/` (look and rules in `documentation/design-system.md`).

## Environment & commands

Dependencies are managed exclusively with **uv** — never `pip`/`requirements.txt`. Either activate
the venv (`source .venv/bin/activate`) or prefix commands with `uv run`.

```bash
uv sync                                              # install deps into managed .venv
cd docker && docker compose up -d                    # start PostgreSQL 15 + Redis (see ports note below)
uv run alembic upgrade head                          # apply migrations
uv run uvicorn app.main:app --reload --port 8000     # dev server → http://localhost:8000/docs
uv run celery -A app.worker:celery_app worker        # async-generation worker (only when ASYNC_GENERATION=true)
uv run alembic revision --autogenerate -m "message"  # new migration after model changes
uv add <package>                                     # add a dependency
```

**Frontend type-checking: use `npm run typecheck`, NEVER `npm run build` while the dev server
is running.** `next build` corrupts the running `next dev` `.next` cache — the HTML still renders
but every JS chunk 404s and the app freezes on "Checking session…". `npm run typecheck` is
`tsc --noEmit`: it verifies types without touching `.next`, so the dev server keeps serving.
If the dev server is ever stuck on "Checking session…": kill it, `rm -rf frontend/.next`,
restart `npm run dev -- -p 3001`, and hard-refresh the browser.

**Postgres runs on host port `5433`**, not the default 5432 (`docker/docker-compose.yml` maps
`5433:5432`; `.env` must set `DB_PORT=5433`). Note `app/config.py` still defaults `DB_PORT` to
`5432` — the `.env` value is what matters at runtime.

## Tests

**`uv run python -m app.tests --jobs 8`** is the test suite (not pytest; omit `--jobs` for one
process). `app/tests/conftest.py` stands up a FastAPI `TestClient` on an **in-memory SQLite**
database by replacing the session factory in `app.database`, so no Postgres is needed.
`test_runner.py` is a small runner (`@suite`/`@test`, `seed_minimal()`).

**`uv run python -m scripts.golden_test --codes COMP,IT`** plans 21 real grids and fails when
anything is left unplaced or gets worse. Run it after planner changes, against a scratch database
filled by `uv run python -m scripts.import_tcet --fill-gaps --codes COMP,IT`. Its `--wipe` option
empties the database it is pointed at.

A new test module must be imported in `app/tests/__main__.py` or it will not run.

## Architecture (the parts that span files)

**Generation pipeline.** `POST /generate` (`app/router/generate.py`) → `Scheduler`
(`app/engine/scheduler.py`). `Scheduler.create_generation()` validates the input contract and
persists a `PENDING` run row; `Scheduler.solve_generation(run_id)` re-resolves the profile from the
row, then for each requested instance runs `GreedySolver.solve()`
(`app/engine/solvers/greedy_solver.py`), which proposes `SlotCandidate`s that `ConstraintChecker`
(`app/engine/constraint_checker.py`) validates before commit. Generation is **synchronous by
default** and **optionally async**: with `ASYNC_GENERATION=true` the router returns 202 PENDING and
a Celery worker (`app/worker.py`, task in `app/tasks/generation.py`) runs `solve_generation()`,
flipping the run to COMPLETED or FAILED (`error_log`). `Scheduler` stamps `run_duration_ms` itself
in both modes.

**Profiles are the solver's input contract.** A `TimetableProfile` bundles resources
(`profile_resources`: rooms/faculty/groups/subjects), typed parameters (`profile_parameters`, stored
as strings + a `param_type` tag the solver casts), and constraints. The solver only sees resources
attached to the profile — nothing global.

**`subject_assignments` drives what gets scheduled.** This table is the who-teaches-what-to-which-
group triad. The solver expands each assignment into `weekly_hours` sessions and schedules those. If
a subject in the profile has no assignment, it produces zero sessions. This is the single source of
truth the greedy solver reads instead of assuming every teacher teaches every subject.

**Colleges are kept apart below the routers** (`app/tenancy.py`, DD-055). A session belongs to one
college: `college_session(id)` in `app/database.py`, or the request's own through `get_db`. Queries are
limited to it, new rows are stamped with it and references to other colleges are refused. A session
without a college raises `NoCollege`. Every new table inherits `OwnedByCollege`; use ORM statements, as
raw `text()` and Core statements are not limited. Background work takes the `college_id` along.

**`CollegeSettings` is one row per college.** Made with the college, or lazily by
`get_settings()` (`app/services/settings_service.py`). Boolean feature flags gate optional solver
behavior (e.g. `allow_cross_dept_subjects` — cross-department sessions are dropped when off), and
`config_json` holds arbitrary tunables (e.g. `max_cross_dept_per_day`, read inside the constraint
checker).

**Cross-timetable safety.** `Scheduler._load_published_conflicts()` builds per-resource reserved
sets — `{"faculty"|"room"|"group": {(id, day, slot)}}` — from every `PUBLISHED` instance across all
generations, and `ConstraintChecker._check_published_conflicts()` refuses to reuse them. The sets are
split per resource deliberately: a combined `(faculty, room, group, day, slot)` tuple would only
block an identical five-way match and miss the real conflicts (same teacher, different room, etc.).

**Instance lifecycle.** `DRAFT → SELECTED → PUBLISHED → ARCHIVED` (`app/router/instances.py`).
Publishing an instance archives previously published instances of the *same* generation; published
instances from *other* generations remain live and feed cross-timetable reservations.

**Auth.** JWT (`PyJWT`) with **bcrypt used directly** in `app/utils/auth.py`. Do **not**
reintroduce `passlib`: passlib 1.7.4 is incompatible with modern bcrypt (≥4.1) and silently makes
every password hash/verify raise. `app/utils/access.py` is the one table of who may call what, enforced
by the `require_auth` middleware in `app/main.py`; a new router is refused until it is listed there.
The role is read from the database, never from the token. `get_current_admin` returns the caller the
middleware found; `get_db` takes over the session it opened.

## Conventions

- **One file per domain entity** across `app/models/`, `app/schemas/`, `app/router/`. Routers expose
  a module-level `router: APIRouter` and are mounted in `app/main.py`. Models inherit `Base`
  (`app/database.py`) and use `mapped_column`; schemas split `Create`/`Update`/`Response`.
- **Registering a new table:** define the model, export it from `app/models/__init__.py` (so
  `Base.metadata` and Alembic autogenerate see it), then create a migration. The Alembic history is a
  single linear chain, listed in §3 of the architecture document.
- There are **27 tables**.
- No linter/formatter is enforced; PEP 8, 4-space indent. Commits follow the standing rules below.

## Traps

- `npm run build` breaks a running `next dev`. Use `npm run typecheck`, or stop the server first.
- A new `Settings` field also goes into `.env.example`.
- NULLs are distinct in Postgres: a unique index on nullable columns needs `COALESCE(col, 0)`.
- `alembic/env.py` uses `hide_password=False`; the masked address broke migrations.
- Tutorials are a second stream (`subject_assignments.tutorial_hours`) and are exempt from
  `SAME_SUBJECT_SAME_DAY` (DD-046). A lab window is `(group, period_number)`; batch pairs with one
  teacher merge into one session (DD-044).
- College policy fires only from `hard_constraints` rows (DD-042). Nothing about one college belongs
  in `app/engine/`; it goes in the facts document, `CollegeSettings.config_json` (DD-043).
- Do not use real people's names in data, tests or documents (DD-050).

## Commits

The log is public and part of the work.

1. **Factual messages**: what changed and why, in the repository's voice, never the story of a
   session. `area: concise description`, a short body, and `Validated:` with the checks that were run.
2. **Small commits**, one logical change each. Stage specific paths, not everything.

## Documents

| File | Holds |
|---|---|
| `documentation/timetable-generator-architecture.md` | schema (§3), API (§4), engine (§5), parameters (§8) |
| `documentation/design-decisions.md` | every decision, numbered DD-NNN, with its status |
| `documentation/design-system.md` | the look of the web app |
| `documentation/roadmap.md` | what is missing |
| `documentation/hosting.md` | putting it online |

A change to a table, address, rule or parameter updates the architecture document **in the same
change**. A choice that rejects an alternative gets a numbered decision. Say so when something was
only tested with stand-ins. The code is right where a document disagrees.
