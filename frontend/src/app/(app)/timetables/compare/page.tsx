"use client";

import { Suspense, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAllInstances, useInstanceView } from "@/hooks/use-resources";
import { compare } from "@/features/timetable/diff";
import { byClass, toSessions } from "@/features/timetable/sessions";
import { TimetableGrid, type GridSession } from "@/features/timetable/TimetableGrid";
import { DAYS, hhmm } from "@/lib/days";
import { measureText, measureTitle } from "@/lib/quality";
import { rowTitle, STATUS } from "@/lib/status";
import type { Instance, InstanceView } from "@/lib/types";
import { PageHeader } from "@/components/PageHeader";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";

const optionName = (i: Instance) =>
  `${rowTitle(i)}, option ${i.instance_number} (${(STATUS[i.status]?.label ?? i.status).toLowerCase()})`;

function Compare() {
  const params = useSearchParams();
  const router = useRouter();
  const aId = Number(params.get("a")) || undefined;
  const bId = Number(params.get("b")) || undefined;
  const all = useAllInstances({ limit: 1000 });
  const a = useInstanceView(aId);
  const b = useInstanceView(bId);

  const left = useMemo(() => toSessions(a.data?.sessions ?? [], a.data?.grid), [a.data]);
  const right = useMemo(() => toSessions(b.data?.sessions ?? [], b.data?.grid), [b.data]);
  const { markers, differences } = useMemo(() => compare(left, right), [left, right]);

  const pick = (side: "a" | "b", value: string) => {
    const next = new URLSearchParams(params.toString());
    next.set(side, value);
    router.replace(`/timetables/compare?${next}`, { scroll: false });
  };
  const time = (slot: number) =>
    hhmm([...(a.data?.grid.rows ?? []), ...(b.data?.grid.rows ?? [])].find((r) => r.slot === slot)?.start ?? "");
  const error = all.error ?? a.error ?? b.error;

  return (
    <>
      <PageHeader title="Compare timetables">Lessons that differ are outlined in both.</PageHeader>
      {error && <ErrorBanner message={error.message} />}
      <div className="mb-8 grid max-w-3xl gap-4 sm:grid-cols-2">
        {([["a", "First", aId], ["b", "Second", bId]] as const).map(([side, label, value]) => (
          <div key={side} className="space-y-1.5">
            <Label htmlFor={side}>{label}</Label>
            <Select value={value ? String(value) : ""} onValueChange={(v) => pick(side, v)}>
              <SelectTrigger id={side}><SelectValue placeholder="Choose a timetable" /></SelectTrigger>
              <SelectContent>
                {all.data?.rows.map((i) => <SelectItem key={i.id} value={String(i.id)}>{optionName(i)}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        ))}
      </div>

      {aId && bId && !(a.data && b.data) && !error && <Skeleton className="h-[480px]" />}
      {a.data && b.data && (
        <div className="space-y-10">
          <Measures a={a.data} b={b.data} />
          <Side view={a.data} sessions={left} markers={markers} />
          <Side view={b.data} sessions={right} markers={markers} />
          <section>
            <h2 className="mb-3 text-lg font-semibold">
              {differences.length === 0 ? "They are the same" : `${differences.length} differences`}
            </h2>
            {differences.length > 0 && (
              <div className="panel relative overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-ink-soft">
                    <tr>{["When", "First", "Second"].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr>
                  </thead>
                  <tbody>
                    {differences.map((d, i) => (
                      <tr key={i} className="border-t align-top">
                        <td className="whitespace-nowrap px-4 py-3">{DAYS[d.day]} {time(d.slot)}</td>
                        <td className="px-4 py-3"><LessonText session={d.before} /></td>
                        <td className="px-4 py-3"><LessonText session={d.after} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}

function Measures({ a, b }: { a: InstanceView; b: InstanceView }) {
  const first = a.instance.quality?.items ?? [];
  const second = new Map(b.instance.quality?.items.map((i) => [i.key, i]));
  if (first.length === 0 || second.size === 0) return null;
  return (
    <table className="w-full max-w-3xl text-sm">
      <thead className="text-left text-ink-soft">
        <tr><th className="pb-2 font-medium"><span className="sr-only">Measure</span></th><th className="pb-2 font-medium">First</th><th className="pb-2 font-medium">Second</th></tr>
      </thead>
      <tbody>
        {first.map((item) => (
          <tr key={item.key} className="border-t">
            <th className="py-2.5 pr-4 text-left font-normal">{measureTitle(item.key)}</th>
            <td className="py-2.5 pr-4 font-medium">{measureText(item)}</td>
            <td className="py-2.5 font-medium">{second.has(item.key) && measureText(second.get(item.key)!)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Side({ view, sessions, markers }: {
  view: InstanceView;
  sessions: GridSession[];
  markers: React.ComponentProps<typeof TimetableGrid>["markers"];
}) {
  const classes = byClass(sessions);
  return (
    <section>
      <h2 className="mb-3 text-lg font-semibold">{optionName(view.instance)}</h2>
      <div className="space-y-6">
        {classes.map(([name, lessons]) => (
          <div key={name}>
            {classes.length > 1 && <h3 className="mb-2 font-medium">{name}</h3>}
            <TimetableGrid label={`${optionName(view.instance)}, ${name}`} sessions={lessons} days={view.grid.days} rows={view.grid.rows} markers={markers} />
          </div>
        ))}
      </div>
    </section>
  );
}

function LessonText({ session: s }: { session?: GridSession }) {
  if (!s) return <span className="text-ink-faint">Free</span>;
  return (
    <>
      <span className="font-medium">{s.subjectName ?? s.subjectCode}</span>
      <span className="block text-ink-soft">
        {[s.groupName, s.batches.length > 0 && `batch ${s.batches.join(" and ")}`, s.facultyName, s.roomCode].filter(Boolean).join(", ")}
      </span>
    </>
  );
}

export default function ComparePage() {
  return <Suspense><Compare /></Suspense>;
}
