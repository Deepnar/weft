"use client";

import { useEffect, useState } from "react";
import type { BatchDetail, Week } from "@/lib/types";
import { secondsSince } from "@/lib/days";
import { PageHeader } from "@/components/PageHeader";
import { StripKey, WeekStrip } from "@/components/WeekStrip";
import { cn } from "@/lib/utils";

/** "CS-2A", "CS-2A and ME-3B", "CS-2A, EC-2B and ME-3B". */
const list = (names: string[]) =>
  names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

function saying(batch: BatchDetail, names: Map<number, string>): string {
  const live = batch.live;
  if (!live) return batch.progress > 0 ? "Measuring the plans and saving them" : "Reading classes, teachers and rooms";
  const [first, ...others] = live.working.map((id) => names.get(id) ?? "");
  if (live.phase === "placing") return `Placing the lessons of ${first}`;
  return `Improving ${first}${others.length ? ` together with ${list(others)}` : ""}`;
}

function Elapsed({ since }: { since: string }) {
  const [seconds, setSeconds] = useState(() => secondsSince(since));
  useEffect(() => {
    const timer = setInterval(() => setSeconds(secondsSince(since)), 1000);
    return () => clearInterval(timer);
  }, [since]);
  return <span className="tabular-nums">{seconds} s</span>;
}

/** A week with nothing in it yet: the days, and room for lessons. */
function EmptyWeek({ busy }: { busy: boolean }) {
  return (
    <div aria-hidden className={cn("flex h-6 w-full gap-1.5", busy && "motion-safe:animate-pulse")}>
      {Array.from({ length: 5 }, (_, day) => (
        <span key={day} className="flex flex-1 gap-px overflow-hidden rounded-[3px]">
          {Array.from({ length: 5 }, (_, hour) => <i key={hour} className={cn("flex-1", busy ? "bg-strip/60" : "bg-ink/[0.05]")} />)}
        </span>
      ))}
    </div>
  );
}

function ClassRow({ name, week, busy, improving }: { name: string; week: Week; busy: boolean; improving: boolean }) {
  const hours = week.flat().filter((s) => s != null).length;
  return (
    <li className="flex items-center gap-4 py-1.5">
      <span className="w-16 shrink-0 truncate font-semibold sm:w-20">{name}</span>
      {/* A changed week is a new element, so it weaves in again. */}
      {hours ? <WeekStrip key={JSON.stringify(week)} week={week} animate /> : <EmptyWeek busy={busy} />}
      <span className={cn("hidden w-20 shrink-0 text-sm sm:block", busy ? "font-medium text-primary" : "text-ink-soft")}>
        {busy ? (improving ? "Improving" : "Placing") : hours ? `${hours} hours` : "Waiting"}
      </span>
    </li>
  );
}

/** The plan while it is being made: each class's real week, as soon as it has one. */
export function PlanProgress({ batch, title }: { batch: BatchDetail; title: string }) {
  const { live } = batch;
  const divisions = [...(batch.options[0]?.divisions ?? [])]
    .filter((d) => !d.error)
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  const names = new Map(divisions.map((d) => [d.profile_id, d.name]));
  const percent = Math.round(batch.progress * 100);
  const facts = [
    batch.options_requested > 1 && live && `Option ${live.option} of ${batch.options_requested}`,
    live?.phase === "placing" && `${Object.keys(live.weeks).length} of ${divisions.length} classes placed`,
    live?.phase === "improving" && `${live.gains} ${live.gains === 1 ? "change" : "changes"} for the better so far`,
  ].filter(Boolean);

  return (
    <>
      <PageHeader title={title}>You can leave this page. The plan carries on and waits for you here.</PageHeader>
      <div className="panel p-5 sm:p-8">
        <div className="flex items-baseline justify-between gap-6">
          <p className="min-h-[3.5rem] text-lg font-semibold sm:min-h-0">{saying(batch, names)}</p>
          <p className="shrink-0 text-ink-soft"><Elapsed since={batch.triggered_at} /></p>
        </div>
        <p className="mt-1 min-h-6 text-ink-soft">{facts.join(", ")}</p>
        <div role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label="Planning" className="mt-4 h-1 overflow-hidden rounded-sm bg-muted">
          <div className="h-full origin-left bg-primary transition-transform duration-500 motion-reduce:transition-none" style={{ transform: `scaleX(${batch.progress})` }} />
        </div>
        <ul className="mt-6 grid gap-x-12 xl:grid-cols-2">
          {divisions.map((d) => (
            <ClassRow
              key={d.profile_id}
              name={d.name}
              week={live?.weeks[d.profile_id] ?? []}
              busy={live?.working.includes(d.profile_id) ?? false}
              improving={live?.phase === "improving"}
            />
          ))}
        </ul>
        <div className="mt-6"><StripKey /></div>
      </div>
    </>
  );
}
