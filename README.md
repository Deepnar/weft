# Weft

**Plans the timetables of a whole college at once, with no clashes.**

Pick the classes, press one button, and get complete options to choose from: no teacher, room or
class in two places, labs in lab rooms, lunch kept free. Publish one and every teacher and student
sees their own week.

![Two options for 18 classes, one line per class](documentation/images/plan.png)

## Try it

You need Docker.

```bash
docker compose up --build
```

Open <http://localhost:3000> and choose Administrator, Teacher or Student. The first start creates
Fernhill, an invented college with 18 classes, and plans it, which takes about half a minute.

If a port is taken, choose others: `WEB_PORT=3100 API_PORT=8100 docker compose up --build`.
For an empty installation, set `DEMO=false`, `ADMIN_EMAIL` and `ADMIN_PASSWORD`.

## What it does

- **Plans many classes together** around shared teachers, rooms and labs, with up to three options.
- **Shows whether a plan is good**, not only valid: free hours, even days, lunch, latest finish.
- **Explains what did not fit**, lesson by lesson, with the reason.
- **Checks every change.** Moving a lesson is only possible where it causes no clash. Teacher cover,
  room changes and swaps can be added to a published timetable.
- **Handles real college rules**: lab batches in parallel, tutorials, breaks and hours per class,
  teachers who are away, closed rooms, exams.
- **Exports** to PDF (A4, a page per class), CSV and calendar files.

| A class | A teacher's phone |
|---|---|
| ![A class's week](documentation/images/timetable.png) | <img src="documentation/images/phone.png" alt="A teacher's Monday on a phone" width="260"> |

## How it works

```
Next.js web app  →  FastAPI  →  planner  →  PostgreSQL
                                   │
                       construct, then improve
```

1. **Construct.** Lessons that are hardest to place go first. Each one is checked against the hard
   rules before it is accepted.
2. **Improve.** Moves and swaps close free hours, even out the days and bring back lessons that did
   not fit. A change is kept only if the timetable gets better.
3. **Plan around each other.** Classes in one run see each other's bookings and those of every
   published timetable. Publishing checks again and refuses a double booking.

Single classes and exams can also be solved with Google OR-Tools (CP-SAT). Rules are rows in the
database, so a college turns them on or off without code.

The [architecture document](documentation/timetable-generator-architecture.md) covers the schema,
API and engine. The [decision log](documentation/design-decisions.md) says why things are as they
are, and the [design system](documentation/design-system.md) describes the look.

## Results

| Check | Result |
|---|---|
| Backend tests | 307 of 307 pass |
| Demo college, 18 classes, 2 options | every lesson placed, 0 double bookings, about 18 s |
| Real grids of a college, 21 classes, names replaced | every lesson placed, 0 double bookings, about 16 s |
| Accessibility (axe, WCAG 2.1 AA) | no violations on 18 pages |

Times are from a desktop computer. Continuous integration runs the backend tests and the frontend
build on every push.

## Development

You need [uv](https://docs.astral.sh/uv/), Node 22 and Docker.

```bash
cp .env.example .env                                   # then set SECRET_KEY
docker compose -f docker/docker-compose.yml up -d      # PostgreSQL and Redis
uv sync && uv run alembic upgrade head
uv run python -m scripts.seed_demo                     # the demo college
uv run uvicorn app.main:app --reload                   # API on :8000, docs at /docs
cd frontend && npm install && npm run dev              # web app on :3000
```

```bash
uv run python -m app.tests --jobs 8                    # backend tests, no database needed
cd frontend && npm run typecheck
```

## Limits

- One installation serves one college.
- Parts of the class setup, such as solver time limits, can only be changed through the API.
- CSV import has an API endpoint but no screen.

## License

[MIT](LICENSE)
