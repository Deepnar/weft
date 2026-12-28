# Test data from a real college

`import/` holds the published timetables of 46 divisions of a Mumbai engineering
college as JSON: grids, rooms, subjects, divisions and who teaches what. It is
what the solver is measured against (`scripts/golden_test.py`), because a real
college has the awkward cases that invented data does not.

**The people are invented.** Every teacher's name was replaced by
`scripts/anonymise_import.py`, which keeps only the initials and title. The
original notes and crawl are not in this repository.

| Path | Contents |
|---|---|
| `import/` | The data, one JSON file per kind |
| `import-format.md` | What each field means |

Load it into an empty database with:

```bash
uv run python -m scripts.import_tcet --fill-gaps --codes COMP,IT
```
