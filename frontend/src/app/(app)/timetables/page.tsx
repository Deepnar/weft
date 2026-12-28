"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAllInstances } from "@/hooks/use-resources";
import { shortDate } from "@/lib/days";
import { measureText, measureTitle } from "@/lib/quality";
import { rowTitle, STATUS } from "@/lib/status";
import type { Instance } from "@/lib/types";
import { PageHeader } from "@/components/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

const VIEWS = {
  Published: ["PUBLISHED"],
  Drafts: ["DRAFT", "SELECTED"],
  Replaced: ["ARCHIVED"],
} as const;
type View = keyof typeof VIEWS;

export default function TimetablesPage() {
  const router = useRouter();
  const { data, error, refetch, isLoading } = useAllInstances({ limit: 1000 });
  const [chosen, setChosen] = useState<View | null>(null);
  const [search, setSearch] = useState("");

  const groups = useMemo(() => {
    const out: Record<View, Instance[]> = { Published: [], Drafts: [], Replaced: [] };
    for (const i of data?.rows ?? []) {
      const view = (Object.keys(VIEWS) as View[]).find((v) => (VIEWS[v] as readonly string[]).includes(i.status));
      if (view) out[view].push(i);
    }
    for (const rows of Object.values(out)) {
      rows.sort((a, b) => rowTitle(a).localeCompare(rowTitle(b), undefined, { numeric: true }) || b.id - a.id);
    }
    return out;
  }, [data]);
  const view = chosen ?? (groups.Published.length > 0 ? "Published" : "Drafts");
  const rows = groups[view].filter((i) => rowTitle(i).toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <>
      <PageHeader title="Timetables" actions={<Button asChild variant="outline"><Link href="/timetables/compare">Compare two</Link></Button>}>
        What teachers and students see now, and the drafts waiting for a decision.
      </PageHeader>
      {error && <ErrorBanner message={error.message} onRetry={refetch} />}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1" role="group" aria-label="Show">
          {(Object.keys(VIEWS) as View[]).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={v === view}
              onClick={() => setChosen(v)}
              className={cn("h-10 rounded-md px-4 text-sm font-medium", v === view ? "bg-accent text-accent-foreground" : "text-ink-soft hover:bg-muted")}
            >
              {v} <span className="font-normal">{data && groups[v].length}</span>
            </button>
          ))}
        </div>
        <Input className="max-w-60" type="search" aria-label="Find a class" placeholder="Find a class" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      {isLoading ? (
        <Skeleton className="h-96" />
      ) : rows.length === 0 ? (
        <div className="panel">
          <EmptyState
            title={search ? `No class matches “${search}”` : view === "Drafts" ? "No drafts" : `Nothing ${view.toLowerCase()} yet`}
            body={search ? undefined : "Plan your classes to get timetables to choose from."}
            action={!search && <Button asChild><Link href="/plan">Plan timetables</Link></Button>}
          />
        </div>
      ) : (
        <div className="panel relative overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-ink-soft">
              <tr>
                <th className="px-5 py-3 font-medium">Class</th>
                <th className="px-5 py-3 font-medium">Did not fit</th>
                <th className="px-5 py-3 font-medium">{measureTitle("student_idle_hours")}</th>
                <th className="px-5 py-3 font-medium">{measureTitle("latest_finish")}</th>
                <th className="px-5 py-3 font-medium">{view === "Drafts" ? "Status" : "Published"}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((i) => {
                const item = (key: string) => i.quality?.items.find((q) => q.key === key);
                const cell = (key: string) => (item(key) ? measureText(item(key)!) : "Not measured");
                return (
                  <tr key={i.id} className="cursor-pointer border-t hover:bg-canvas" onClick={() => router.push(`/timetables/${i.id}`)}>
                    <td className="px-5 py-3.5">
                      <Link href={`/timetables/${i.id}`} className="font-semibold hover:underline" onClick={(e) => e.stopPropagation()}>{rowTitle(i)}</Link>
                      <span className="ml-2 text-ink-soft">option {i.instance_number}</span>
                    </td>
                    <td className="px-5 py-3.5">{i.unplaced_sessions?.length || "None"}</td>
                    <td className="px-5 py-3.5">{cell("student_idle_hours")}</td>
                    <td className="px-5 py-3.5">{cell("latest_finish")}</td>
                    <td className="px-5 py-3.5">
                      {view === "Drafts" ? <Badge variant={STATUS[i.status].tone}>{STATUS[i.status].label}</Badge> : i.published_at && shortDate(i.published_at)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
