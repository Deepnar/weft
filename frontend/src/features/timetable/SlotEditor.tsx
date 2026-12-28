"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Loader2, CheckCircle2, AlertTriangle, Save } from "lucide-react";
import { DAYS } from "@/lib/days";
import { clashText } from "@/lib/rules";
import { apiPatch, apiPost } from "@/lib/api";
import { useRooms, useFaculty } from "@/hooks/use-resources";
import type { GridRow } from "@/lib/types";
import type { GridSession } from "./TimetableGrid";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

export interface SlotPopoverProps {
  instanceId: number;
  session: GridSession;
  /** 0-indexed days the grid shows. */
  days: number[];
  rows: GridRow[];
  onSaved: () => void;
}

/**
 * Moves one hour to another day, time, room or teacher. Every change is checked
 * against the rules first, and can only be saved when it causes no clash.
 */
export function SlotEditor({
  instanceId,
  session,
  days,
  rows,
  onSaved,
}: SlotPopoverProps) {
  const roomsQ = useRooms({ limit: 1000 });
  const facultyQ = useFaculty({ limit: 1000 });

  const [day, setDay] = useState(session.day);
  const [slot, setSlot] = useState(session.startSlot);
  const [roomId, setRoomId] = useState<string>("");
  const [facultyId, setFacultyId] = useState<string>("");
  const [reason, setReason] = useState("");
  const [violations, setViolations] = useState<string[] | null>(null);
  const [checking, setChecking] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [saving, setSaving] = useState(false);
  const times = new Map(rows.filter((r) => r.slot != null).map((r) => [r.slot as number, r.start.slice(0, 5)]));
  const [hour, setHour] = useState(0);
  const slotId = session.slotIds[hour];
  const startSlot = session.startSlot + hour;

  // The proposed state. Day/slot/room/faculty; subject/group stay fixed.
  const proposed = useMemo(
    () => ({
      day_of_week: day,
      slot_number: slot,
      room_id: roomId ? Number(roomId) : undefined,
      faculty_id: facultyId ? Number(facultyId) : undefined,
    }),
    [day, slot, roomId, facultyId],
  );

  const isDirty =
    day !== session.day ||
    slot !== startSlot ||
    (roomId !== "" && Number(roomId) !== session.roomId) ||
    (facultyId !== "" && Number(facultyId) !== session.facultyId);

  // Debounced dry-run of the checker against the current proposed state.
  useEffect(() => {
    if (!isDirty) {
      setViolations(null);
      return;
    }
    setChecking(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      try {
        const res = await apiPost<{ violations: string[] }>(
          `/api/v1/instances/${instanceId}/slots/${slotId}/revalidate`,
          proposed,
        );
        setViolations(res.violations ?? []);
      } catch (e) {
        setViolations([e instanceof Error ? e.message : "Revalidation failed"]);
      } finally {
        setChecking(false);
      }
    }, 450);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [proposed, isDirty, instanceId, slotId]);

  async function save() {
    setSaving(true);
    try {
      await apiPatch(`/api/v1/instances/${instanceId}/slots/${slotId}`, {
        ...proposed,
        override_reason: reason || "Changed by hand",
      });
      toast.success("Lesson changed");
      onSaved();
    } catch (e) {
      setViolations([e instanceof Error ? e.message : "The change was not saved."]);
    } finally {
      setSaving(false);
    }
  }

  const clean = violations != null && violations.length === 0;

  return (
    <div className="flex flex-col gap-4">
      {session.slotIds.length > 1 && (
        <div className="flex flex-col gap-1.5">
          <Label>Which hour</Label>
          <Select value={String(hour)} onValueChange={(v) => { setHour(Number(v)); setSlot(session.startSlot + Number(v)); }}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {session.slotIds.map((id, i) => (
                <SelectItem key={id} value={String(i)}>{times.get(session.startSlot + i)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <Label>Day</Label>
          <Select value={String(day)} onValueChange={(v) => setDay(Number(v))}>
            <SelectTrigger ><SelectValue /></SelectTrigger>
            <SelectContent>
              {days.map((d) => (
                <SelectItem key={d} value={String(d)}>{DAYS[d]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>Time</Label>
          <Select value={String(slot)} onValueChange={(v) => setSlot(Number(v))}>
            <SelectTrigger ><SelectValue /></SelectTrigger>
            <SelectContent>
              {[...times].map(([s, time]) => (
                <SelectItem key={s} value={String(s)}>{time}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>Room</Label>
          <Select value={roomId} onValueChange={setRoomId}>
            <SelectTrigger ><SelectValue placeholder={session.roomCode ?? "Unchanged"} /></SelectTrigger>
            <SelectContent>
              {roomsQ.data?.rows.map((r) => (
                <SelectItem key={r.id} value={String(r.id)}>{r.room_code}, {r.capacity} seats</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>Teacher</Label>
          <Select value={facultyId} onValueChange={setFacultyId}>
            <SelectTrigger ><SelectValue placeholder={session.facultyName ?? "Unchanged"} /></SelectTrigger>
            <SelectContent>
              {facultyQ.data?.rows.map((f) => (
                <SelectItem key={f.id} value={String(f.id)}>{f.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="reason">Reason</Label>
        <Input id="reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. swapped with teacher B" />
      </div>

      {/* Revalidate status */}
      <div className="flex min-h-8 items-center gap-2 text-sm">
        {checking ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
            <span className="text-muted-foreground">Checking for clashes…</span>
          </>
        ) : violations === null ? (
          <span className="text-muted-foreground">Change the day, time, room or teacher.</span>
        ) : clean ? (
          <>
            <CheckCircle2 className="h-4 w-4 text-success" />
            <span className="text-success">No clashes</span>
          </>
        ) : (
          <>
            <AlertTriangle className="h-4 w-4 shrink-0 text-destructive" />
            <span className="text-destructive">
              This would not work:
            </span>
          </>
        )}
      </div>
      {!checking && violations && violations.length > 0 && (
        <ul className="space-y-1 rounded-md bg-destructive/5 p-3 text-sm text-destructive">
          {[...new Set(violations.map(clashText))].map((v) => <li key={v}>{v}</li>)}
        </ul>
      )}

      <Button onClick={save} disabled={!isDirty || !clean || saving} className="w-full">
        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
        {saving ? "Saving…" : "Save change"}
      </Button>
    </div>
  );
}
