"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiPost } from "@/lib/api";
import { timeAgo } from "@/lib/days";
import { useBatches, useProfiles } from "@/hooks/use-resources";
import type { Batch, Profile } from "@/lib/types";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

const OPTION_HELP = { 1: "Fastest", 2: "A choice between two", 3: "The widest choice" } as const;

export default function PlanPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const profiles = useProfiles({ limit: 1000 });
  const batches = useBatches();
  const [skipped, setSkipped] = useState<Set<number>>(new Set());
  const [options, setOptions] = useState<1 | 2 | 3>(2);

  const classes = useMemo(
    () => (profiles.data?.rows ?? []).filter((p) => p.is_active && !p.is_archived && p.scope_type !== "EXAM"),
    [profiles.data],
  );
  const departments = useMemo(() => {
    const out = new Map<string, Profile[]>();
    for (const p of classes) {
      const name = p.department ?? "Other classes";
      out.set(name, [...(out.get(name) ?? []), p]);
    }
    for (const list of out.values()) list.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    return [...out].sort(([a], [b]) => a.localeCompare(b));
  }, [classes]);
  const chosen = classes.filter((p) => !skipped.has(p.id));

  const start = useMutation({
    mutationFn: () =>
      apiPost<Batch>("/api/v1/batches/", {
        academic_year: chosen.map((p) => p.academic_year).sort().at(-1),
        profile_ids: chosen.map((p) => p.id),
        options,
      }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["batches"] }),
  });

  // Some hosts answer only when the plan is finished. Look for it meanwhile, so
  // its progress shows either way.
  const planning = batches.data?.rows.find((b) => b.status === "PENDING" || b.status === "RUNNING")?.id;
  const started = start.data?.id ?? (start.isPending ? planning : undefined);
  useEffect(() => {
    if (started) router.push(`/plan/${started}`);
  }, [started, router]);
  const { refetch } = batches;
  useEffect(() => {
    if (!start.isPending) return;
    const timer = setInterval(refetch, 1000);
    return () => clearInterval(timer);
  }, [start.isPending, refetch]);

  const toggle = (ids: number[], on: boolean) =>
    setSkipped((prev) => {
      const next = new Set(prev);
      for (const id of ids) if (on) next.delete(id); else next.add(id);
      return next;
    });

  return (
    <>
      <PageHeader title="Plan timetables">
        Choose the classes. They are planned together, so no teacher, room or class is ever needed in two places at once.
      </PageHeader>
      {profiles.error && <ErrorBanner message={profiles.error.message} onRetry={profiles.refetch} />}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        {profiles.isLoading ? (
          <Skeleton className="h-96" />
        ) : classes.length === 0 ? (
          <div className="panel">
            <EmptyState
              title="No classes are set up yet"
              body="A class setup lists its subjects, teachers, rooms and hours."
              action={<Button asChild><Link href="/profiles">Set up a class</Link></Button>}
            />
          </div>
        ) : (
          <div className="panel divide-y">
            {departments.map(([department, list]) => {
              const ids = list.map((p) => p.id);
              const on = ids.filter((id) => !skipped.has(id)).length;
              return (
                <fieldset key={department} className="p-5">
                  <legend className="sr-only">{department}</legend>
                  <label className="flex items-center gap-3 font-semibold">
                    <Checkbox
                      checked={on === ids.length ? true : on === 0 ? false : "indeterminate"}
                      onCheckedChange={(v) => toggle(ids, v === true)}
                    />
                    {department}
                  </label>
                  <div className="mt-3 grid grid-cols-2 gap-x-4 pl-7 sm:grid-cols-3 xl:grid-cols-4">
                    {list.map((p) => (
                      <label key={p.id} className="flex min-h-9 items-center gap-3">
                        <Checkbox checked={!skipped.has(p.id)} onCheckedChange={(v) => toggle([p.id], v === true)} />
                        {p.name}
                      </label>
                    ))}
                  </div>
                </fieldset>
              );
            })}
          </div>
        )}

        <div className="space-y-6">
          <fieldset>
            <legend className="mb-2 font-semibold">How many options?</legend>
            <div className="space-y-2">
              {([1, 2, 3] as const).map((n) => (
                <label key={n} className={cn("flex min-h-12 cursor-pointer items-center gap-3 rounded-md border bg-surface px-4", options === n && "border-primary bg-accent")}>
                  <input type="radio" name="options" className="accent-primary" checked={options === n} onChange={() => setOptions(n)} />
                  <span className="font-semibold">{n}</span>
                  <span className="text-ink-soft">{OPTION_HELP[n]}</span>
                </label>
              ))}
            </div>
          </fieldset>
          {start.error && <ErrorBanner message={start.error.message} />}
          <Button size="lg" className="w-full" disabled={chosen.length === 0 || start.isPending} onClick={() => start.mutate()}>
            {start.isPending ? "Starting" : `Plan ${chosen.length} ${chosen.length === 1 ? "class" : "classes"}`}
          </Button>
          <p className="text-sm text-ink-soft">
            One class, or an exam? <Link href="/generate" className="link">Plan it on its own</Link>
          </p>
        </div>
      </div>

      {(batches.data?.rows.length ?? 0) > 0 && (
        <section className="mt-14">
          <h2 className="mb-3 text-lg font-semibold">Earlier plans</h2>
          <ul className="panel divide-y">
            {batches.data!.rows.map((b) => (
              <li key={b.id}>
                <Link href={`/plan/${b.id}`} className="flex flex-wrap items-baseline justify-between gap-x-6 px-5 py-3.5 hover:bg-canvas">
                  <span className="font-medium">
                    {b.division_count} {b.division_count === 1 ? "class" : "classes"}, {b.options_requested} {b.options_requested === 1 ? "option" : "options"}
                  </span>
                  <span className="text-sm text-ink-soft">
                    {b.status === "FAILED" ? "Did not finish" : b.status === "COMPLETED" ? timeAgo(b.triggered_at) : "Planning now"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
