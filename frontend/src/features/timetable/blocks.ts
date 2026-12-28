import type { GridRow } from "@/lib/types";
import type { GridSession } from "./TimetableGrid";

/** Sessions of one day that overlap in time, with the rows they cover. */
export interface SessionCluster {
  day: number;
  firstRow: number;
  lastRow: number;
  sessions: GridSession[];
}

const rowIndex = (rows: GridRow[]) =>
  new Map(rows.flatMap((r, i) => (r.kind === "slot" && r.slot != null ? [[r.slot, i] as const] : [])));

/**
 * The API stores one slot per hour. Join consecutive hours of the same session
 * into one block, but never across a break row.
 */
export function mergeBlocks(sessions: GridSession[], rows: GridRow[]): GridSession[] {
  const index = rowIndex(rows);
  const open = new Map<string, GridSession>();
  const out: GridSession[] = [];
  for (const s of [...sessions].sort((a, b) => a.day - b.day || a.startSlot - b.startSlot)) {
    // Per-identity, because parallel batches interleave in slot order.
    const id = [s.day, s.subjectId ?? s.subjectCode, s.facultyName, s.roomCode, s.groupName,
      s.sessionType, s.batches.join()].join("|");
    const prev = open.get(id);
    const lastSlot = prev ? prev.startSlot + prev.duration - 1 : 0;
    if (prev && s.startSlot === lastSlot + 1 && index.get(s.startSlot) === (index.get(lastSlot) ?? -2) + 1) {
      prev.duration += 1;
      prev.slotIds.push(...s.slotIds);
    } else {
      const block = { ...s, slotIds: [...s.slotIds] };
      open.set(id, block);
      out.push(block);
    }
  }
  return out;
}

export function clusterSessions(sessions: GridSession[], rows: GridRow[]): SessionCluster[] {
  const index = rowIndex(rows);
  const out: SessionCluster[] = [];
  const sorted = [...sessions].sort(
    (a, b) => a.day - b.day || a.startSlot - b.startSlot || (a.batches[0] ?? 0) - (b.batches[0] ?? 0),
  );
  for (const s of sorted) {
    const firstRow = index.get(s.startSlot);
    if (firstRow === undefined) continue;
    const lastRow = firstRow + s.duration - 1;
    const last = out[out.length - 1];
    if (last && last.day === s.day && firstRow <= last.lastRow) {
      last.sessions.push(s);
      last.lastRow = Math.max(last.lastRow, lastRow);
    } else {
      out.push({ day: s.day, firstRow, lastRow, sessions: [s] });
    }
  }
  return out;
}
