<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/name-dark.svg">
  <img src="assets/name-light.svg" width="420" alt="Weft">
</picture>

### Every class. One plan. No clashes.

**Weft plans the timetables of a whole college at once, then shows you which plan is best.**

[![CI](https://github.com/Deepnar/weft/actions/workflows/ci.yml/badge.svg)](https://github.com/Deepnar/weft/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/Deepnar/weft?color=0C4A3E)](https://github.com/Deepnar/weft/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-0C4A3E)](LICENSE)

</div>

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="assets/plan.png">
  <img src="assets/plan.webp" width="100%" alt="Choosing 18 classes, planning them together, comparing two options and publishing one. Each class is one line, a stripe per hour.">
</picture>

Teachers, rooms and labs are shared, so one class's timetable decides what the next can have. By hand
that takes weeks. Weft plans all of them together: 18 classes, two complete options, about 12 seconds.

**Use it now: [weft-timetables.vercel.app](https://weft-timetables.vercel.app).** Free, without a card. Or
[run it yourself](#try-it).

## What you get

- **Whole plans to choose from.** Up to three, with one line per class, so you can judge a college's
  week at a glance.
- **Good weeks, not only legal ones.** Few free hours, even days, lunch kept, early finishes. You see
  each number.
- **Honest answers.** A lesson that does not fit is listed with the reason. Nothing is dropped quietly.
- **Safe changes.** Move a lesson, bring in cover or swap two teachers: a clash is refused, in plain
  words.
- **A space for each college.** Anyone can sign up a college. None can see another, and each can take
  its data along or delete it.
- **A week for everyone.** Teachers and students see their own, on a phone too. PDF, CSV and calendar
  files come with it.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="assets/tour.png">
  <img src="assets/tour.webp" width="100%" alt="Six screens in turn: a class's week, a change refused because of a clash, two options compared, who teaches what, the college's rules, and the week of a teacher and a student on phones">
</picture>

## Try it

With [Docker](https://docs.docker.com/get-docker/) on Windows, Mac or Linux:

```bash
curl -fsSLO https://raw.githubusercontent.com/Deepnar/weft/main/docker-compose.yml
docker compose up
```

Open <http://localhost:3000> and create your college. Choose the example to start with 18 classes and 33
teachers, ready to plan, or start empty and import your own lists. In Windows PowerShell, type `curl.exe`.

<details>
<summary>Keep others from signing up, or use other ports</summary>

```bash
SIGN_UP=closed ADMIN_EMAIL=you@college.edu ADMIN_PASSWORD='a long password' docker compose up
```

Other ports need a copy of this repository: `WEB_PORT=3100 API_PORT=8100 docker compose up --build`
</details>

## How it plans

```mermaid
%%{init: {"theme": "neutral", "flowchart": {"wrappingWidth": 420, "nodeSpacing": 30, "rankSpacing": 32}}}%%
flowchart TB
    A["Who teaches what, to which class, for how many hours"] --> B["Construct: the hardest lessons first, each checked against every hard rule"]
    B --> C["Improve: move and swap to close gaps, even out days, bring back what did not fit"]
    C --> D(["Next class, which sees every booking so far"])
    D --> B
    D --> E["Two or three whole plans, measured side by side"]
    E --> F["You publish one. Everything is checked for double bookings once more"]
```

Rules are rows in the database, so a college turns them on and off without code. A single class or an
exam can also be solved with [Google OR-Tools](https://developers.google.com/optimization).

It handles what real colleges do: lab batches in parallel with different subjects, tutorials, breaks
and hours that differ by class, home rooms, teachers who are away, closed rooms, exams.

## Does it work?

| Check | Result |
|---|---|
| Example college: 18 classes, 2 plans | every lesson placed, no double bookings, about 12 s |
| A real college's grids: 21 classes, names replaced | every lesson placed, no double bookings |
| Backend tests | 328 pass |
| Security: about 1,350 hostile requests, as each kind of account and as a rival college | none got through |
| Accessibility: axe, WCAG 2.1 AA | no violations on 30 pages |

<sub>The time is from a desktop computer. <a href="scripts/golden_test.py">The second check</a> fails if the planner ever gets worse.</sub>

## Work on it

**Built with** FastAPI, SQLAlchemy, PostgreSQL and OR-Tools; Next.js, React, TypeScript and Tailwind.
You need [uv](https://docs.astral.sh/uv/), Node 22 and Docker.

```bash
cp .env.example .env                                   # then set SECRET_KEY
docker compose -f docker/docker-compose.yml up -d      # PostgreSQL and Redis
uv sync && uv run alembic upgrade head
uv run python -m scripts.seed_demo                     # an example college with accounts
uv run uvicorn app.main:app --reload                   # API, described at :8000/docs
cd frontend && npm install && npm run dev              # web app at :3000
```

`uv run python -m app.tests --jobs 8` runs the tests in about 20 seconds, without a database.

[How it is built](documentation/timetable-generator-architecture.md) ·
[Why it is built that way](documentation/design-decisions.md) ·
[The design](documentation/design-system.md) ·
[Host it](documentation/hosting.md) ·
[What is next](documentation/roadmap.md) ·
[Contribute](CONTRIBUTING.md) ·
[Security](SECURITY.md)

[MIT](LICENSE)
