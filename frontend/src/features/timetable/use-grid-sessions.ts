"use client";

import { useMemo } from "react";
import { useInstanceGrid, useInstanceSlots, useSubjects, useFaculty, useRooms, useGroups } from "@/hooks/use-resources";
import type { GridLayout } from "@/lib/types";
import { mergeBlocks } from "./blocks";
import type { GridSession } from "./TimetableGrid";

const EMPTY_GRID: GridLayout = { days: [], rows: [] };

/**
 * Maps a flat instance's Slot[] into grid sessions for the TimetableGrid,
 * joining subject/faculty/room/group lookups. Blocks (duration > 1) stay one
 * session that spans rows.
 */
export function useGridSessions(instanceId: number | undefined) {
  const slotsQ = useInstanceSlots(instanceId);
  const gridQ = useInstanceGrid(instanceId);
  const grid = gridQ.data ?? EMPTY_GRID;
  // The whole college has 288 subjects / 345 faculty / 324 rooms / 192 groups —
  // fetch at the raised cap so every id in a slot resolves to a name (a missing
  // lookup renders a bare dash cell).
  const subjectsQ = useSubjects({ limit: 1000 });
  const facultyQ = useFaculty({ limit: 1000 });
  const roomsQ = useRooms({ limit: 1000 });
  const groupsQ = useGroups({ limit: 1000 });

  const sessions = useMemo<GridSession[]>(() => {
    const slots = slotsQ.data ?? [];
    const subjects = new Map(subjectsQ.data?.rows.map((s) => [s.id, s]) ?? []);
    const faculty = new Map(facultyQ.data?.rows.map((f) => [f.id, f]) ?? []);
    const rooms = new Map(roomsQ.data?.rows.map((r) => [r.id, r]) ?? []);
    const groups = new Map(groupsQ.data?.rows.map((g) => [g.id, g]) ?? []);

    return slots.map((sl) => {
      const subject = sl.subject_id != null ? subjects.get(sl.subject_id) : undefined;
      const fac = sl.faculty_id != null ? faculty.get(sl.faculty_id) : undefined;
      const room = sl.room_id != null ? rooms.get(sl.room_id) : undefined;
      const group = sl.student_group_id != null ? groups.get(sl.student_group_id) : undefined;
      return {
        key: `${sl.id}`,
        slotId: sl.id,
        subjectId: sl.subject_id,
        facultyId: sl.faculty_id ?? undefined,
        roomId: sl.room_id ?? undefined,
        groupId: sl.student_group_id ?? undefined,
        subjectCode: subject?.subject_code,
        subjectName: subject?.name,
        facultyName: fac?.name,
        roomCode: room?.room_code,
        groupName: group?.name,
        batches: sl.batch_list ?? (sl.batch_number != null ? [sl.batch_number] : []),
        day: sl.day_of_week ?? 0,
        startSlot: sl.slot_number ?? 1,
        duration: 1, // stored per slot; mergeBlocks joins the hours
        sessionType: sl.session_type,
        isManualOverride: sl.is_manual_override,
      };
    });
  }, [slotsQ.data, subjectsQ.data, facultyQ.data, roomsQ.data, groupsQ.data]);

  const blocks = useMemo(() => mergeBlocks(sessions, grid.rows), [sessions, grid]);

  return {
    sessions: blocks,
    days: grid.days,
    rows: grid.rows,
    isLoading: slotsQ.isLoading || gridQ.isLoading,
    isError: slotsQ.isError || gridQ.isError,
    error: slotsQ.error ?? gridQ.error,
    refetch: () => Promise.all([slotsQ.refetch(), gridQ.refetch()]),
    totalSlots: slotsQ.data?.length ?? 0,
  };
}
