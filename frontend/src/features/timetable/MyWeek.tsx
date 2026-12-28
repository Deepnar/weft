"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { CalendarPlus, Download } from "lucide-react";
import { apiGet, saveFile } from "@/lib/api";
import type { MyScheduleResponse, MyTimetableResponse } from "@/lib/types";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Skeleton } from "@/components/ui/skeleton";
import { ChooseClass } from "./ChooseClass";
import { DayAgenda } from "./DayAgenda";
import { TimetableGrid } from "./TimetableGrid";
import { toSessions } from "./sessions";

/** The signed-in person's own published week. */
export function MyWeek({ role }: { role: "teacher" | "student" }) {
  const teacher = role === "teacher";
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["my", "week", role],
    queryFn: () =>
      apiGet<Partial<MyScheduleResponse> & Partial<MyTimetableResponse>>(
        teacher ? "/api/v1/my/schedule" : "/api/v1/my/timetable",
      ),
  });
  const sessions = useMemo(() => toSessions(data?.slots ?? [], data?.grid), [data]);
  const linked = teacher ? data?.faculty : data?.group;
  const hours = new Set((data?.slots ?? []).map((s) => `${s.day_of_week}-${s.slot_number}`)).size;

  return (
    <>
      <PageHeader
        title="My week"
        actions={sessions.length > 0 && (
          <>
            <Button variant="outline" onClick={() => saveFile("/api/v1/my/export/ical", "my-week.ics")}>
              <CalendarPlus className="h-4 w-4" /> Add to calendar
            </Button>
            <Button variant="outline" onClick={() => saveFile("/api/v1/my/export/pdf", "my-week.pdf")}>
              <Download className="h-4 w-4" /> Download PDF
            </Button>
          </>
        )}
      >
        {linked && sessions.length > 0 &&
          (teacher ? `You teach ${hours} hours a week.` : `${linked.name} has classes in ${hours} hours a week.`)}
        {linked && !teacher && <> <Link href="/account" className="link">Change class</Link></>}
      </PageHeader>

      {error ? (
        <ErrorBanner message={error.message} onRetry={refetch} />
      ) : isLoading ? (
        <Skeleton className="h-[520px]" />
      ) : !linked ? (
        teacher ? (
          <EmptyState
            title="Your account is not linked to a timetable yet"
            body="Ask the college office to add your sign-in email to your teacher record."
          />
        ) : <ChooseClass />
      ) : sessions.length === 0 || !data?.grid ? (
        <EmptyState title="Nothing published yet" body="Your week appears here as soon as the college publishes it." />
      ) : (
        <>
          <div className="md:hidden print:hidden">
            <DayAgenda sessions={sessions} grid={data.grid} forTeacher={teacher} />
          </div>
          <div className="hidden md:block print:block">
            <TimetableGrid sessions={sessions} days={data.grid.days} rows={data.grid.rows} forTeacher={teacher} />
          </div>
        </>
      )}
    </>
  );
}
