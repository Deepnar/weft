import type { GridLayout, MySlot } from "@/lib/types";
import { mergeBlocks } from "./blocks";
import type { GridSession } from "./TimetableGrid";

/** The API's hourly slots as the lessons a person sees. */
export function toSessions(slots: MySlot[], grid: GridLayout | null | undefined): GridSession[] {
  return mergeBlocks(
    slots.map((s) => ({
      key: String(s.id),
      slotId: s.id,
      slotIds: [s.id],
      subjectId: s.subject_id,
      facultyId: s.faculty_id ?? undefined,
      roomId: s.room_id ?? undefined,
      groupId: s.group_id ?? undefined,
      subjectCode: s.subject_code ?? undefined,
      subjectName: s.subject_name ?? undefined,
      facultyName: s.faculty_name ?? undefined,
      roomCode: s.room_code ?? undefined,
      groupName: s.group_name ?? undefined,
      batches: s.batches,
      day: s.day_of_week ?? 0,
      startSlot: s.slot_number,
      duration: 1,
      sessionType: s.session_type,
      isManualOverride: s.is_manual_override,
    })),
    grid?.rows ?? [],
  );
}

/** One group of sessions per class, by name. Overlaid, their parallel lessons would share cells. */
export function byClass(sessions: GridSession[]): [string, GridSession[]][] {
  const classes = new Map<string, GridSession[]>();
  for (const s of sessions) {
    const name = s.groupName ?? "";
    classes.set(name, [...(classes.get(name) ?? []), s]);
  }
  return [...classes].sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }));
}
