# Roadmap

What is missing, most useful first. Background for each decision (DD-…) is in
[`design-decisions.md`](design-decisions.md).

## Next

- **CSV import screen.** The API can check and load rooms, teachers, classes, subjects and
  assignments from CSV; the web app has no page for it.
- **Every class setting on screen.** Some, such as the solver's time limit, can only be changed
  through the API.
- **Two teachers sharing one subject.** The data can hold the share, the planner ignores it (DD-032).

## Later

- **Breaks that move by day**, for example at slot 4 on Monday and slot 5 on Friday (DD-034).
- **Moving a whole lab at once.** A change to one hour of a merged lab leaves the others (DD-023).
- **Switching a college rule off for one class.** A class can add rules, not remove them (DD-042).
- **Teacher preferences** in choosing who teaches what; they are stored, not used (DD-038).
- **Live progress** instead of asking the server every second (DD-022).
- **Retrying emails** that could not be sent, and a way for a person to turn them off (DD-003).
- **Restoring** a timetable from the history, and a reset for one semester only.

## Not planned

- **A solver for whole year groups at once**, or a large-neighbourhood search on top of OR-Tools.
  Planning classes together with construct-and-improve already places everything on real data
  (DD-045, DD-048).
- **Signing in with Google**, until a college asks (DD-028).
- **Several colleges in one installation.** Each runs its own.
