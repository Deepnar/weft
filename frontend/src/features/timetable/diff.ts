import type { GridCellMarker, GridSession } from "./TimetableGrid";

export interface Difference {
  day: number;
  slot: number;
  before?: GridSession;
  after?: GridSession;
}

/** Position plus class and batch, so parallel batches are compared one by one. */
const place = (s: GridSession) => [s.day, s.startSlot, s.groupName, s.batches.join()].join("|");
const content = (s: GridSession) => [s.subjectId, s.facultyId, s.roomId, s.duration].join("|");

/** What differs between two timetables, in clock order, with marks for both grids. */
export function compare(a: GridSession[], b: GridSession[]) {
  const before = new Map(a.map((s) => [place(s), s]));
  const after = new Map(b.map((s) => [place(s), s]));
  const markers: Record<string, GridCellMarker> = {};
  const differences: Difference[] = [];
  for (const key of new Set([...before.keys(), ...after.keys()])) {
    const x = before.get(key);
    const y = after.get(key);
    if (x && y && content(x) === content(y)) continue;
    const marker: GridCellMarker = x && y ? "different" : "only here";
    if (x) markers[x.key] = marker;
    if (y) markers[y.key] = marker;
    const at = (x ?? y)!;
    differences.push({ day: at.day, slot: at.startSlot, before: x, after: y });
  }
  differences.sort((x, y) => x.day - y.day || x.slot - y.slot);
  return { markers, differences };
}
