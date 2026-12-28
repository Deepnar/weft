"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { apiPost } from "@/lib/api";
import { DAYS } from "@/lib/days";
import type { ProfileParameter } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";

const CODES = ["MON", "TUE", "WED", "THU", "FRI", "SAT"];

interface Row {
  start: string;
  end: string;
  isBreak: boolean;
}

const toMinutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const toTime = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** The rows a setup has now, whether listed one by one or worked out from a start time and a length. */
function readRows(value: (key: string) => string | undefined): Row[] {
  const breaks = new Set<number>(JSON.parse(value("break_slots") ?? "[]"));
  const listed = value("slot_times");
  if (listed) return (JSON.parse(listed) as [string, string][]).map(([start, end], i) => ({ start, end, isBreak: breaks.has(i + 1) }));
  const number = (key: string, fallback: number) => Number(value(key) ?? fallback);
  let at = toMinutes(value("day_start_time") ?? "09:00");
  return Array.from({ length: number("slots_per_day", 7) }, (_, i) => {
    const row = { start: toTime(at), end: toTime(at + number("slot_duration_minutes", 60)), isBreak: breaks.has(i + 1) };
    at = toMinutes(row.end) + (i + 1 === number("lunch_break_after_slot", 3) ? number("lunch_break_duration_minutes", 60) : 0);
    return row;
  });
}

/** Which days a class is taught, when each lesson starts and ends, and where the breaks are. */
export function HoursEditor({ profileId, parameters }: { profileId: number; parameters: ProfileParameter[] }) {
  const queryClient = useQueryClient();
  const value = (key: string) => parameters.find((p) => p.param_key === key)?.param_value;
  const [days, setDays] = useState<string[]>(() => {
    const listed: string[] = JSON.parse(value("working_days") ?? "null") ?? CODES.slice(0, 5);
    return ["FULL", "ACTIVITY_ONLY"].includes(value("saturday_policy") ?? "NONE") ? listed : listed.filter((d) => d !== "SAT");
  });
  const [rows, setRows] = useState<Row[]>(() => readRows(value));

  const save = useMutation({
    mutationFn: async () => {
      const keepSaturday = value("saturday_policy") === "ACTIVITY_ONLY" ? "ACTIVITY_ONLY" : "FULL";
      const next: [string, string, string][] = [
        ["working_days", JSON.stringify(CODES.filter((d) => days.includes(d))), "JSON"],
        ["saturday_policy", days.includes("SAT") ? keepSaturday : "NONE", "STRING"],
        ["slot_times", JSON.stringify(rows.map((r) => [r.start, r.end])), "JSON"],
        ["slots_per_day", String(rows.length), "INT"],
        ["break_slots", JSON.stringify(rows.flatMap((r, i) => (r.isBreak ? [i + 1] : []))), "JSON"],
      ];
      for (const [param_key, param_value, param_type] of next) {
        await apiPost(`/api/v1/profiles/${profileId}/parameters`, { param_key, param_value, param_type });
      }
    },
    onSuccess: () => toast.success("Hours saved"),
    onError: (e) => toast.error(e.message),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["profile", profileId] }),
  });

  const problem =
    days.length === 0 ? "Choose at least one day."
    : rows.some((r) => !r.start || !r.end || toMinutes(r.end) <= toMinutes(r.start)) ? "Every row must end after it starts."
    : rows.some((r, i) => i > 0 && toMinutes(r.start) < toMinutes(rows[i - 1].end)) ? "Rows must follow one another without overlapping."
    : rows.every((r) => r.isBreak) ? "Add at least one lesson." : null;
  const edit = (i: number, changes: Partial<Row>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...changes } : r)));

  return (
    <form className="max-w-xl space-y-8" onSubmit={(e) => { e.preventDefault(); if (!problem) save.mutate(); }}>
      <fieldset>
        <legend className="mb-3 text-lg font-semibold">Days</legend>
        <div className="flex flex-wrap gap-x-6 gap-y-3">
          {CODES.map((code, i) => (
            <label key={code} className="flex items-center gap-2.5">
              <Checkbox checked={days.includes(code)} onCheckedChange={(on) => setDays(on ? [...days, code] : days.filter((d) => d !== code))} />
              {DAYS[i]}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-3 text-lg font-semibold">Day plan</legend>
        <ol className="panel divide-y">
          {rows.map((r, i) => (
            <li key={i} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
              <span className="w-16 font-medium">{r.isBreak ? "Break" : `Hour ${rows.slice(0, i + 1).filter((x) => !x.isBreak).length}`}</span>
              <Input type="time" className="w-32" aria-label="Starts" value={r.start} onChange={(e) => edit(i, { start: e.target.value })} />
              <span>to</span>
              <Input type="time" className="w-32" aria-label="Ends" value={r.end} onChange={(e) => edit(i, { end: e.target.value })} />
              <label className="flex items-center gap-2"><Checkbox checked={r.isBreak} onCheckedChange={(on) => edit(i, { isBreak: on === true })} /> Break</label>
              <Button type="button" variant="ghost" size="icon" className="ml-auto" aria-label="Remove row" onClick={() => setRows(rows.filter((_, j) => j !== i))}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </li>
          ))}
        </ol>
        <Button
          type="button"
          variant="outline"
          className="mt-3"
          onClick={() => {
            const start = rows.at(-1)?.end ?? "09:00";
            setRows([...rows, { start, end: toTime(toMinutes(start) + 60), isBreak: false }]);
          }}
        >
          <Plus className="h-4 w-4" /> Add an hour
        </Button>
      </fieldset>
      {problem && <p role="alert" className="text-destructive">{problem}</p>}
      <Button type="submit" disabled={Boolean(problem) || save.isPending}>{save.isPending ? "Saving" : "Save hours"}</Button>
    </form>
  );
}
