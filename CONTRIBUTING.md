# Contributing to Weft

Bug reports, fixes and small improvements are welcome. For something larger, open an issue first, so
nobody builds what will not fit. The [roadmap](documentation/roadmap.md) says what is missing.

By taking part you agree to the [Code of Conduct](CODE_OF_CONDUCT.md).

## Set up

[Development](README.md#work-on-it) in the README has the commands. The tests need no database.

## Before a pull request

```bash
uv run python -m app.tests --jobs 8
cd frontend && npm run typecheck && npm run build
```

- **A planner change** also needs `uv run python -m scripts.golden_test --codes COMP,IT` against a
  database filled by `scripts.import_tcet`. Use a scratch database: the importer's `--wipe` empties it.
- **A visible change** needs a look in the browser at desktop and phone width, and a screenshot in
  the pull request. [`design-system.md`](documentation/design-system.md) has the rules.
- **A new table, address or rule** is described in
  [the architecture document](documentation/timetable-generator-architecture.md) in the same change.

## Style

Python follows PEP 8 with four spaces. One file per thing in `app/models`, `app/schemas` and
`app/router`. Commits are small, one subject each: `area: what changed`.

Never include real timetables, names of real teachers or students, keys or passwords.
