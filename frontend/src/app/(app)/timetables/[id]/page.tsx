"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Download, Printer } from "lucide-react";
import { toast } from "sonner";
import { apiPost, saveFile } from "@/lib/api";
import { DAYS } from "@/lib/days";
import { rowTitle, STATUS } from "@/lib/status";
import { useInstanceView } from "@/hooks/use-resources";
import { byClass, toSessions } from "@/features/timetable/sessions";
import { TimetableGrid, type GridSession } from "@/features/timetable/TimetableGrid";
import { QualityLine, ScoreBreakdown, Unplaced } from "@/features/timetable/ReviewPanel";
import { SlotEditor } from "@/features/timetable/SlotEditor";
import { ChangeEditor, ChangeList } from "@/features/timetable/ChangePanel";
import { Confirm } from "@/components/Confirm";
import { PageHeader } from "@/components/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export default function TimetablePage() {
  const id = Number(useParams<{ id: string }>().id);
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: view, error, refetch } = useInstanceView(id);
  const [open, setOpen] = useState<GridSession | null>(null);

  const sessions = useMemo(() => toSessions(view?.sessions ?? [], view?.grid), [view]);
  const act = useMutation({
    mutationFn: (what: "select" | "publish") => apiPost(`/api/v1/instances/${id}/${what}`),
    onSuccess: (_data, what) => {
      toast.success(what === "publish" ? "Published" : "Shortlisted");
      queryClient.invalidateQueries();
    },
    onError: (e) => toast.error(e.message, { duration: 10_000 }),
  });

  if (error) return <ErrorBanner message={error.message} onRetry={refetch} />;
  if (!view) return <><Skeleton className="mb-8 h-10 w-64" /><Skeleton className="h-[560px]" /></>;

  const { instance, grid, options } = view;
  const name = rowTitle(instance);
  const published = instance.status === "PUBLISHED";
  const editable = instance.status === "DRAFT" || instance.status === "SELECTED";
  const classes = byClass(sessions);
  const file = (ext: string) => `${name.replace(/\W+/g, "-")}.${ext}`;

  return (
    <>
      <PageHeader
        title={<span className="flex flex-wrap items-center gap-3">{name}<Badge variant={STATUS[instance.status]?.tone}>{STATUS[instance.status]?.label}</Badge></span>}
        actions={
          <>
            <Button variant="outline" onClick={() => window.print()}><Printer className="h-4 w-4" /> Print</Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline"><Download className="h-4 w-4" /> Download <ChevronDown className="h-4 w-4" /></Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => saveFile(`/api/v1/export/instances/${id}/pdf`, file("pdf"))}>PDF, a page per class</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => saveFile(`/api/v1/export/instances/${id}/csv`, file("csv"))}>Spreadsheet (CSV)</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => saveFile(`/api/v1/export/instances/${id}/ical`, file("ics"))}>Calendar (iCal)</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            {instance.status === "DRAFT" && (
              <Button variant="outline" disabled={act.isPending} onClick={() => act.mutate("select")}>Shortlist</Button>
            )}
            {!published && (
              <Confirm
                trigger={<Button disabled={act.isPending}>Publish</Button>}
                title={`Publish ${name}?`}
                action="Publish"
                onConfirm={() => act.mutate("publish")}
              >
                Teachers and students see it straight away. The timetable published for this class now is replaced.
              </Confirm>
            )}
          </>
        }
      >
        {view.batch_id && (
          <>Planned together with other classes. <Link className="link" href={`/plan/${view.batch_id}`}>See the whole plan</Link></>
        )}
      </PageHeader>

      <div className="space-y-6 print:space-y-0">
        {options.length > 1 && (
          <nav aria-label="Options for this class" className="flex flex-wrap items-center gap-2 print:hidden">
            {options.map((o) => (
              <Link
                key={o.id}
                href={`/timetables/${o.id}`}
                aria-current={o.id === id ? "page" : undefined}
                className={cn(
                  "inline-flex h-10 items-center rounded-md border px-4 text-sm font-medium",
                  o.id === id ? "border-primary bg-accent text-accent-foreground" : "bg-surface text-ink-soft hover:text-ink",
                )}
              >
                Option {o.instance_number}
              </Link>
            ))}
            <Button variant="link" onClick={() => router.push(`/timetables/compare?a=${options.find((o) => o.id !== id)!.id}&b=${id}`)}>
              Compare
            </Button>
          </nav>
        )}

        <QualityLine quality={instance.quality} />
        <Unplaced sessions={instance.unplaced_sessions ?? []} />

        {classes.map(([title, lessons]) => (
          <section key={title} className="print-page">
            <h2 className={cn("mb-2 text-lg font-semibold", classes.length === 1 && "sr-only print:not-sr-only")}>{title || name}</h2>
            <TimetableGrid
              sessions={lessons}
              days={grid.days}
              rows={grid.rows}
              onSelect={editable || published ? setOpen : undefined}
            />
          </section>
        ))}

        <p className="text-sm text-ink-soft print:hidden">
          {editable && "Choose a lesson to move it. Every move is checked for clashes."}
          {published && "Choose a lesson to arrange cover, another room or a swap."}
        </p>

        {published && (
          <section className="panel p-5 print:hidden">
            <h2 className="font-semibold">Changes since publishing</h2>
            <ChangeList instanceId={id} />
          </section>
        )}
        <ScoreBreakdown instance={instance} />
      </div>

      <Sheet open={open != null} onOpenChange={(isOpen) => !isOpen && setOpen(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          {open && (
            <>
              <SheetHeader className="mb-6">
                <SheetTitle>{open.subjectName ?? open.subjectCode}</SheetTitle>
                <SheetDescription>
                  {[open.groupName, DAYS[open.day], open.facultyName, open.roomCode].filter(Boolean).join(", ")}
                </SheetDescription>
              </SheetHeader>
              {published ? (
                <ChangeEditor key={open.key} instanceId={id} session={open} sessions={sessions} onDone={() => setOpen(null)} />
              ) : (
                <SlotEditor
                  key={open.key}
                  instanceId={id}
                  session={open}
                  days={grid.days}
                  rows={grid.rows}
                  onSaved={() => { setOpen(null); queryClient.invalidateQueries(); }}
                />
              )}
            </>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}
