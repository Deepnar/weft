# Weft: design system

The product is called Weft, after the thread that is passed across a loom. A timetable is the same
job: many threads crossing, none in the same place.

**Character:** clean, precise, quiet. The colour belongs to the timetables. Everything around them
is white, ink and one green.

## Tokens (`frontend/tailwind.config.ts`)

| Use | Token | Value |
|---|---|---|
| Page | `canvas` | `#F7F9F9` |
| Panels, bar | `surface` | `#FFFFFF` |
| Text | `ink`, `ink-soft`, `ink-faint` | `#16212B`, `#44525F`, `#5C6A76` |
| Main action, current page | `primary` | `#0C4A3E` |
| Chosen, published | `accent` | `#E3EFEB` |
| Lines | `border` | `#DFE5E6` |

Radius is 8 px for panels, 6 px for controls and 3 px for badges. Panels have a border and no shadow.

**Type.** Archivo throughout. Headings are a little wider (`.display`), room codes and times a
little narrower (`.narrow`), so one typeface does every job.

## Subject colours

Twelve dyes in `src/lib/dyes.ts`. A class's subjects take them in order, so its colours match on the
home page, its grid and its printout. Lessons use a 17% wash with ink text, so contrast does not
depend on the colour, and every lesson also names its subject.

## The week strip

`WeekStrip` shows a class's whole week in one line: a stripe per hour, a length per day, grey for a
free hour between lessons. It appears on the home page, in plans and on the sign-in page. It lets a
person judge 18 timetables without opening one.

## Rules

- A slim bar on top holds Home, Plan and Timetables. College and Setup are menus. On phones, the bar
  opens a drawer with every link.
- One main (green) button per page.
- Sentence case and plain verbs. A button says what happens: "Publish 18 timetables".
- Tutorials have a dashed outline, labs span their hours, parallel batches share the block.
- A teacher or student on a phone sees one day at a time, not a squeezed grid.
- Motion is limited to the strips and is only used when the system allows it.
- Focus is a 2 px ink outline everywhere. Pages are checked with axe at WCAG 2.1 AA.
