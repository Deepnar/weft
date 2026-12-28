"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { apiPost, saveFile } from "@/lib/api";
import { useBatch } from "@/hooks/use-resources";
import { latest, measure, total } from "@/lib/quality";
import type { BatchDetail, BatchOption } from "@/lib/types";
import { Confirm } from "@/components/Confirm";
import { PageHeader } from "@/components/PageHeader";
import { StripKey, WeekStrip } from "@/components/WeekStrip";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** What makes one option different from the next, in one line each. */
function summary(option: BatchOption): string[] {
  const all = option.divisions.map((d) => d.quality);
  const idle = total(all, "student_idle_hours");
  const lunches = total(all, "days_without_lunch");
  return [
    option.unplaced === 0 ? "Every lesson placed" : `${count(option.unplaced, "hour")} did not fit`,
    idle === 0 ? "No free hours between classes" : `${count(idle, "free hour")} between classes`,
    lunches === 0 ? "Lunch kept every day" : `Lunch missed on ${count(lunches, "class day")}`,
    `Latest finish ${latest(all) ?? "not known"}`,
  ];
}

export default function PlanResultPage() {
  const id = Number(useParams<{ id: string }>().id);
  const { data: batch, error, refetch } = useBatch(id);
  if (error) return <ErrorBanner message={error.message} onRetry={refetch} />;
  if (!batch) return <Skeleton className="h-96" />;
  const title = `Plan for ${count(batch.division_count, "class", "classes")}`;

  if (batch.status === "FAILED") {
    return (
      <>
        <PageHeader title={title} />
        <ErrorBanner message={batch.error_log ?? "Planning stopped before it finished."} />
        <Button asChild className="mt-6"><Link href="/plan">Plan again</Link></Button>
      </>
    );
  }
  if (batch.status !== "COMPLETED") return <Progress batch={batch} title={title} />;
  return <Result batch={batch} title={title} />;
}

function Progress({ batch, title }: { batch: BatchDetail; title: string }) {
  const percent = Math.round(batch.progress * 100);
  const rows = Math.min(18, Math.max(1, batch.division_count));
  return (
    <>
      <PageHeader title={title}>You can leave this page. The plan carries on and waits for you here.</PageHeader>
      <div className="panel p-8">
        <p className="mb-3 flex justify-between font-semibold" aria-live="polite">
          <span>{percent === 0 ? "Getting ready" : "Fitting lessons together"}</span>
          <span>{percent}%</span>
        </p>
        <div role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label="Planning" className="space-y-1.5">
          {/* One band per class, filled from the top like cloth on a loom. */}
          {Array.from({ length: rows }, (_, row) => (
            <div key={row} className="h-3 overflow-hidden rounded-[3px] bg-ink/[0.05]">
              <div
                className="h-full origin-left bg-strip-long transition-transform duration-200 motion-reduce:transition-none"
                style={{ transform: `scaleX(${Math.min(1, Math.max(0, batch.progress * rows - row))})` }}
              />
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

function Result({ batch, title }: { batch: BatchDetail; title: string }) {
  const queryClient = useQueryClient();
  const best = batch.options.reduce((a, b) => (b.unplaced < a.unplaced || (b.unplaced === a.unplaced && (b.score ?? 0) > (a.score ?? 0)) ? b : a), batch.options[0]);
  const live = batch.options.find((o) => o.published);
  const [number, setNumber] = useState(live?.number ?? best.number);
  const option = batch.options.find((o) => o.number === number) ?? best;

  const publish = useMutation({
    mutationFn: () => apiPost(`/api/v1/batches/${batch.id}/publish`, { option: option.number }),
    onSuccess: () => {
      toast.success(`Option ${option.number} is published`);
      queryClient.invalidateQueries();
    },
  });

  return (
    <>
      <PageHeader
        title={title}
        actions={
          <>
            <Button
              variant="outline"
              onClick={() => saveFile(`/api/v1/batches/${batch.id}/options/${option.number}/pdf`, `timetables-option-${option.number}.pdf`)}
            >
              <Download className="h-4 w-4" /> Download PDF
            </Button>
            {!option.published && (
              <Confirm
                trigger={<Button disabled={publish.isPending}>{publish.isPending ? "Publishing" : `Publish option ${option.number}`}</Button>}
                title={`Publish option ${option.number}?`}
                action={`Publish ${count(option.divisions.length, "timetable")}`}
                onConfirm={() => publish.mutate()}
              >
                All {option.divisions.length} classes get their new timetable at the same moment. Teachers and students see
                it straight away.
              </Confirm>
            )}
          </>
        }
      >
        Each line below is one class's week. Open one to see its lessons.
      </PageHeader>
      {publish.error && <div className="mb-6"><ErrorBanner message={publish.error.message} /></div>}

      <div className="mb-10 grid gap-4 md:grid-cols-2 xl:grid-cols-3" role="group" aria-label="Options">
        {batch.options.map((o) => (
          <button
            key={o.number}
            type="button"
            aria-pressed={o.number === option.number}
            onClick={() => setNumber(o.number)}
            className={cn(
              "rounded-lg border bg-surface p-5 text-left transition-colors",
              o.number === option.number ? "border-primary ring-1 ring-primary" : "hover:border-input",
            )}
          >
            <span className="flex items-center justify-between">
              <span className="text-lg font-semibold">Option {o.number}</span>
              {o.published ? <Badge variant="success">Published</Badge>
                : !live && batch.options.length > 1 && o.number === best.number && <Badge>Best fit</Badge>}
            </span>
            <span className="mt-2 block space-y-0.5 text-ink-soft">
              {summary(o).map((line) => <span key={line} className="block">{line}</span>)}
            </span>
          </button>
        ))}
      </div>

      <ClassWeeks key={option.number} option={option} />
    </>
  );
}

function ClassWeeks({ option }: { option: BatchOption }) {
  const divisions = [...option.divisions].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  const days = divisions.find((d) => d.week.length)?.week.length ?? 5;
  return (
    <div>
      <div className="mb-2 hidden gap-6 text-sm text-ink-soft md:flex" aria-hidden>
        <span className="w-28 shrink-0" />
        <span className="flex flex-1 gap-1.5">
          {["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].slice(0, days).map((d) => (
            <span key={d} className="flex-1">{d}</span>
          ))}
        </span>
        <span className="w-36 shrink-0" />
      </div>
      <ul className="space-y-1">
        {divisions.map((d) => {
          const problem = d.error ?? (d.unplaced > 0 ? `${count(d.unplaced, "hour")} did not fit` : null);
          const idle = Number(measure(d.quality, "student_idle_hours") ?? 0);
          const row = (
            <>
              <span className="w-28 shrink-0 font-semibold group-hover:underline">{d.name}</span>
              <WeekStrip week={d.week} animate className="order-last h-7 w-full md:order-none md:w-auto md:flex-1" />
              <span className={cn("ml-auto w-36 shrink-0 text-right text-sm md:text-left", problem ? "font-medium text-warning" : "text-ink-soft")}>
                {problem ?? (idle > 0 ? count(idle, "free hour") : `Ends by ${measure(d.quality, "latest_finish")}`)}
              </span>
            </>
          );
          const style = "group flex flex-wrap items-center gap-x-6 gap-y-1.5 rounded-md py-1.5 md:flex-nowrap";
          return (
            <li key={d.profile_id}>
              {d.instance_id ? <Link href={`/timetables/${d.instance_id}`} className={style}>{row}</Link> : <div className={style}>{row}</div>}
            </li>
          );
        })}
      </ul>
      <div className="mt-5"><StripKey /></div>
    </div>
  );
}
