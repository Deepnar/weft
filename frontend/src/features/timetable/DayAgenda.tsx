"use client";

import { useState } from "react";
import { DAYS, hhmm, weekday } from "@/lib/days";
import { dyeFor, wash } from "@/lib/dyes";
import type { GridLayout } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { GridSession } from "./TimetableGrid";

/** One day at a time, for phones. Opens on today. */
export function DayAgenda({ sessions, grid, forTeacher }: {
  sessions: GridSession[];
  grid: GridLayout;
  forTeacher?: boolean;
}) {
  const today = weekday();
  const [day, setDay] = useState(grid.days.includes(today) ? today : grid.days[0]);
  const dye = dyeFor(sessions.map((s) => s.subjectId));
  const row = (slot: number) => grid.rows.find((r) => r.slot === slot);
  const lessons = sessions.filter((s) => s.day === day).sort((a, b) => a.startSlot - b.startSlot);

  return (
    <div>
      <div className="flex gap-1" role="group" aria-label="Day">
        {grid.days.map((d) => (
          <button
            key={d}
            type="button"
            aria-pressed={d === day}
            onClick={() => setDay(d)}
            className={cn(
              "h-11 flex-1 rounded-md text-sm font-medium",
              d === day ? "bg-primary text-white" : "bg-surface text-ink-soft",
            )}
          >
            <abbr title={DAYS[d]} className="no-underline">{DAYS[d].slice(0, 3)}</abbr>
          </button>
        ))}
      </div>
      {lessons.length === 0 ? (
        <p className="py-14 text-center text-ink-soft">No classes on {DAYS[day]}.</p>
      ) : (
        <ol className="mt-4 space-y-2">
          {lessons.map((s) => (
            <li key={s.key} className="flex gap-3">
              <p className="narrow w-12 shrink-0 pt-2.5 text-sm leading-tight">
                {hhmm(row(s.startSlot)?.start ?? "")}
                <span className="block text-ink-faint">{hhmm(row(s.startSlot + s.duration - 1)?.end ?? "")}</span>
              </p>
              <div className="min-w-0 flex-1 rounded-md px-3.5 py-2.5" style={{ background: wash(dye(s.subjectId)) }}>
                <p className="font-semibold">{s.subjectName ?? s.subjectCode}</p>
                <p className="flex gap-3 text-sm text-ink-soft">
                  {s.batches.length > 0 && <span>Batch {s.batches.join(" and ")}</span>}
                  <span className="truncate">{forTeacher ? s.groupName : s.facultyName}</span>
                  <span className="narrow">{s.roomCode}</span>
                </p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
