# Weft: design system

The product is called Weft, after the thread that is passed across a loom. A timetable is the same
job: many threads crossing, none in the same place.

**Character:** clean, precise, quiet. White, ink and one green everywhere. Other colours appear only
inside a single timetable, softly, where they tell subjects apart.

## Tokens (`frontend/tailwind.config.ts`)

| Use | Token | Value |
|---|---|---|
| Page | `canvas` | `#F7F9F9` |
| Panels, bar | `surface` | `#FFFFFF` |
| Text | `ink`, `ink-soft`, `ink-faint` | `#16212B`, `#44525F`, `#5C6A76` |
| Main action, current page | `primary` | `#0C4A3E` |
| Chosen, published | `accent` | `#E3EFEB` |
| Lines | `border` | `#DFE5E6` |
| Week strips | `strip`, `strip-long` | `#C3DAD2`, `#6FA593` |

Radius is 8 px for panels, 6 px for controls and 3 px for badges. Panels have a border and no shadow.

**Type.** Archivo throughout. Headings are a little wider (`.display`), room codes and times a
little narrower (`.narrow`), so one typeface does every job.

## Subject colours

Twelve muted dyes in `src/lib/dyes.ts`. A class's subjects take them in order, so its colours match on the
grid, its phone view and its printout. Lessons use a 15% wash with ink text, so contrast does not
depend on the colour, and every lesson also names its subject.

## The week strip

`WeekStrip` shows the shape of a class's week in one line: a length per day, a stripe per hour. One
hour is pale, a lab is deeper, a free hour between lessons is hollow. It carries no subject colours:
eighteen rows of twelve colours were loud and said nothing. It appears on the home page and in plans,
with a key below, and lets a person judge 18 timetables without opening one.

While a plan is being made, the same strips start empty and fill with each class's real week, and a
sentence says what the planner is doing (`features/planning/PlanProgress.tsx`). Nothing in it is
made up: it all comes from `GET /batches/{id}`, field `live`.

## Public pages

The landing, help and legal pages and the sign-in pages speak louder, with the same few colours.

- **Two widths.** Headlines are capitals in Archivo's narrowest and widest cut, one line each
  (`.big`, `TwoWidths`). The typeface stretches as cloth does.
- **Real cloth.** Threads pass over and under the letters of the first screen. Every timetable shown is
  one the planner made (`scripts/landing_week.py`), never a drawing.
- **Screens that wait.** The sections of the landing page stay in place while scrolling plays them (`pin:`,
  `useScrolled`). They are written in their finished state, so without motion or script nothing is missing.
- **The label.** Sign-in pages show a college's week as woven cloth with a sewn-on label, which is the
  logo and the way back (`Cloth`). It is also the picture shown when a link is shared, and in coloured
  table cells the top of every email (`app/services/mail_layout.py`).
- **The ribbon** divides the title of a reading page from its text (`Reading`). Lists of sibling pages
  stand at its side.
- Text says what is true today, in short sentences. No invented quotes, customers or numbers.

## Rules

- A slim bar on top holds Home, Plan and Timetables. College and Setup are menus. On phones, the bar
  opens a drawer with every link.
- One main (green) button per page.
- Sentence case and plain verbs. A button says what happens: "Publish 18 timetables".
- Tutorials have a dashed outline, labs span their hours, parallel batches share the block.
- A teacher or student on a phone sees one day at a time, not a squeezed grid.
- In the app, motion is limited to the strips. All motion is only used when the system allows it.
- Focus is a 2 px ink outline everywhere. Pages are checked with axe at WCAG 2.1 AA.
