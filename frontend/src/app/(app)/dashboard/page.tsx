"use client";

import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiPost } from "@/lib/api";
import { useOverview } from "@/hooks/use-resources";
import { useAuth } from "@/lib/auth";
import { latest, total } from "@/lib/quality";
import type { Overview } from "@/lib/types";
import { PageHeader } from "@/components/PageHeader";
import { StripKey, WeekStrip } from "@/components/WeekStrip";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Skeleton } from "@/components/ui/skeleton";

export default function HomePage() {
  const { me } = useAuth();
  const { data, error, refetch } = useOverview();
  if (error) return <ErrorBanner message={error.message} onRetry={refetch} />;
  if (!data) return <><Skeleton className="mb-8 h-10 w-64" /><Skeleton className="h-96" /></>;

  return (
    <>
      <PageHeader title={`Hello, ${me?.name.split(" ")[0]}`} actions={<Button asChild><Link href="/plan">Plan timetables</Link></Button>}>
        {status(data)}
      </PageHeader>

      {data.assignments_without_teacher > 0 && (
        <p className="mb-8 rounded-lg border border-warning/40 bg-surface px-5 py-4">
          {data.assignments_without_teacher} {data.assignments_without_teacher === 1 ? "lesson has" : "lessons have"} no
          teacher yet, so {data.assignments_without_teacher === 1 ? "it" : "they"} may not fit.{" "}
          <Link href="/assignments" className="link">Choose teachers</Link>
        </p>
      )}

      {data.published.length > 0 ? <Published data={data} /> : <FirstSteps data={data} />}

      <dl className="mt-14 grid grid-cols-2 gap-6 border-t pt-6 sm:grid-cols-4">
        {([["Classes", data.classes, "/groups"], ["Teachers", data.faculty, "/faculty"], ["Subjects", data.subjects, "/subjects"], ["Rooms", data.rooms, "/rooms"]] as const).map(
          ([label, value, href]) => (
            <div key={label} className="flex flex-col-reverse justify-end">
              <dt><Link href={href} className="text-ink-soft hover:text-ink hover:underline">{label}</Link></dt>
              <dd className="text-2xl font-semibold">{value}</dd>
            </div>
          ),
        )}
      </dl>
    </>
  );
}

function status(data: Overview): string {
  if (data.published.length === 0) return "Nothing is published yet.";
  const all = data.published.map((p) => p.quality);
  const idle = total(all, "student_idle_hours");
  const end = latest(all);
  return [
    `${data.published.length} ${data.published.length === 1 ? "timetable is" : "timetables are"} published.`,
    idle === 0 ? "No class has a free hour between lessons." : `Classes have ${idle} free hours between lessons in all.`,
    end && `The last lesson ends at ${end}.`,
  ].filter(Boolean).join(" ");
}

function Published({ data }: { data: Overview }) {
  const rows = [...data.published].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  return (
    <section>
      <h2 className="mb-1 text-lg font-semibold">This week</h2>
      <p className="mb-5 text-ink-soft">One line per class, Monday to {rows[0].week.length > 5 ? "Saturday" : "Friday"}.</p>
      <ul className="grid gap-x-12 gap-y-1 xl:grid-cols-2">
        {rows.map((p) => (
          <li key={p.instance_id}>
            <Link href={`/timetables/${p.instance_id}`} className="group flex items-center gap-4 rounded-md py-1.5">
              <span className="w-20 shrink-0 truncate font-semibold group-hover:underline sm:w-24">{p.name}</span>
              <WeekStrip week={p.week} animate className="h-7" />
            </Link>
          </li>
        ))}
      </ul>
      <div className="mt-5"><StripKey /></div>
    </section>
  );
}

function FirstSteps({ data }: { data: Overview }) {
  const { me } = useAuth();
  const queryClient = useQueryClient();
  const empty = data.rooms + data.faculty + data.classes + data.subjects === 0;
  const fill = useMutation({
    mutationFn: () => apiPost("/api/v1/college/sample"),
    onSuccess: () => { queryClient.invalidateQueries(); toast.success("The example is ready. Plan its timetables."); },
    onError: (e) => toast.error(e.message),
  });
  const steps = [
    { done: data.rooms > 0 && data.faculty > 0 && data.classes > 0 && data.subjects > 0, title: "Add rooms, teachers, classes and subjects", href: "/rooms" },
    { done: data.classes > 0 && data.assignments_without_teacher === 0 && data.plannable_classes > 0, title: "Say who teaches what", href: "/assignments" },
    { done: data.plannable_classes > 0, title: "Set the hours and rooms for each class", href: "/profiles" },
    { done: false, title: "Plan the timetables, compare the options and publish one", href: "/plan" },
  ];
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
    <ol className="panel divide-y">
      {steps.map((s, i) => (
        <li key={s.title}>
          <Link href={s.href} className="flex items-center gap-4 px-5 py-4 hover:bg-canvas">
            <span className="w-4 font-semibold text-ink-soft">{i + 1}</span>
            <span className="flex-1 font-medium">{s.title}</span>
            {s.done && <span className="text-sm text-success">Done</span>}
          </Link>
        </li>
      ))}
    </ol>
    {empty && me?.role === "admin" && (
      <aside className="rounded-lg bg-accent p-6">
        <h2 className="text-lg font-semibold">Look around first?</h2>
        <p className="mb-4 mt-1 text-ink-soft">Fill this college with an invented one: 18 classes, 33 teachers and everything they need to be planned.</p>
        <Button variant="outline" disabled={fill.isPending} onClick={() => fill.mutate()}>{fill.isPending ? "Filling" : "Use the example"}</Button>
      </aside>
    )}
    </div>
  );
}
