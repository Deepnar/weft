"use client";

import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { apiDelete, apiPost, apiPut } from "@/lib/api";
import { useAssignments, useFaculty, useGroups, useSubjects } from "@/hooks/use-resources";
import type { SubjectAssignment } from "@/lib/types";
import { Confirm } from "@/components/Confirm";
import { ImportSheet } from "@/components/ImportSheet";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";

const NOBODY = "none";

export default function AssignmentsPage() {
  const queryClient = useQueryClient();
  const groups = useGroups({ limit: 1000, group_type: "DIVISION" });
  const subjects = useSubjects({ limit: 1000 });
  const faculty = useFaculty({ limit: 1000 });
  const rows = useAssignments({ limit: 1000 });
  const [picked, setPicked] = useState<number | null>(null);

  const classes = useMemo(
    () => [...(groups.data?.rows ?? [])].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })),
    [groups.data],
  );
  const missing = useMemo(() => {
    const out = new Map<number, number>();
    for (const a of rows.data?.rows ?? []) if (a.faculty_id == null) out.set(a.group_id, (out.get(a.group_id) ?? 0) + 1);
    return out;
  }, [rows.data]);
  // Open on a class that needs attention.
  const current = classes.find((c) => c.id === picked) ?? classes.find((c) => missing.has(c.id)) ?? classes[0];

  const subjectOf = new Map(subjects.data?.rows.map((s) => [s.id, s]));
  const mine = (rows.data?.rows ?? [])
    .filter((a) => a.group_id === current?.id)
    .sort((a, b) =>
      (subjectOf.get(a.subject_id)?.name ?? "").localeCompare(subjectOf.get(b.subject_id)?.name ?? "") ||
      (a.batch_number ?? 0) - (b.batch_number ?? 0));
  const teachers = useMemo(() => {
    const load = new Map<number, number>();
    for (const a of rows.data?.rows ?? []) {
      if (a.faculty_id != null) load.set(a.faculty_id, (load.get(a.faculty_id) ?? 0) + a.weekly_hours * a.load_share);
    }
    return (faculty.data?.rows ?? [])
      .map((f) => ({ ...f, load: Math.round(load.get(f.id) ?? 0) }))
      .sort((a, b) => Number(b.department === current?.department) - Number(a.department === current?.department) || a.name.localeCompare(b.name));
  }, [faculty.data, rows.data, current]);
  const unused = (subjects.data?.rows ?? []).filter(
    (s) => s.department === current?.department && (!current?.semester || s.semester === current.semester) && !mine.some((a) => a.subject_id === s.id),
  );

  const change = useMutation({
    mutationFn: (run: () => Promise<unknown>) => run(),
    onError: (e) => toast.error(e.message),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["assignments"] });
      queryClient.invalidateQueries({ queryKey: ["instances", "overview"] });
    },
  });
  const update = (a: SubjectAssignment, changes: { faculty_id?: number | null; weekly_hours?: number }) =>
    change.mutate(() => apiPut(`/api/v1/assignments/${a.id}`, changes));

  /** Gives every lesson without a teacher to whoever in the department has most room left. */
  const fill = () =>
    change.mutate(async () => {
      const load = new Map(teachers.map((t) => [t.id, t.load]));
      let left = 0;
      for (const a of mine.filter((m) => m.faculty_id == null)) {
        const best = teachers
          .filter((t) => t.department === current?.department && load.get(t.id)! + a.weekly_hours <= t.max_hours_per_week)
          .sort((x, y) => load.get(x.id)! - load.get(y.id)!)[0];
        if (!best) { left += 1; continue; }
        await apiPut(`/api/v1/assignments/${a.id}`, { faculty_id: best.id });
        load.set(best.id, load.get(best.id)! + a.weekly_hours);
      }
      if (left) toast.warning(`${left} still without a teacher: everyone in the department is full.`);
      else toast.success("Every lesson has a teacher");
    });

  const error = groups.error ?? subjects.error ?? faculty.error ?? rows.error;
  const loading = !groups.data || !subjects.data || !faculty.data || !rows.data;

  return (
    <>
      <PageHeader
        title="Who teaches what"
        actions={
          <>
            {current && missing.has(current.id) && (
              <Button variant="outline" disabled={change.isPending} onClick={fill}>Suggest teachers</Button>
            )}
            <ImportSheet kind="assignments" title="lessons" />
          </>
        }
      >
        The lessons each class needs in a week. This is what gets planned.
      </PageHeader>
      {error ? <ErrorBanner message={error.message} /> : loading ? <Skeleton className="h-96" /> : !current ? (
        <EmptyState title="No classes yet" body="Add classes and subjects first." />
      ) : (
        <>
          <div className="mb-5 max-w-xs space-y-1.5">
            <Label htmlFor="class">Class</Label>
            <Select value={String(current.id)} onValueChange={(v) => setPicked(Number(v))}>
              <SelectTrigger id="class"><SelectValue /></SelectTrigger>
              <SelectContent>
                {classes.map((c) => (
                  <SelectItem key={c.id} value={String(c.id)}>
                    {c.name}{missing.has(c.id) ? ` (${missing.get(c.id)} without a teacher)` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="panel relative overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-ink-soft">
                <tr>
                  <th className="px-5 py-3 font-medium">Subject</th>
                  <th className="px-5 py-3 font-medium">For</th>
                  <th className="px-5 py-3 font-medium">Teacher</th>
                  <th className="px-5 py-3 font-medium">Hours a week</th>
                  <th><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {mine.map((a) => {
                  const subject = subjectOf.get(a.subject_id);
                  const name = subject?.name ?? "Removed subject";
                  return (
                    <tr key={a.id} className="border-t">
                      <td className="px-5 py-2.5 font-semibold">{name}</td>
                      <td className="whitespace-nowrap px-5 py-2.5">{a.batch_number ? `Batch ${a.batch_number}` : "Whole class"}</td>
                      <td className="px-5 py-2.5">
                        <Select value={a.faculty_id ? String(a.faculty_id) : NOBODY} onValueChange={(v) => update(a, { faculty_id: v === NOBODY ? null : Number(v) })}>
                          <SelectTrigger className={a.faculty_id ? "min-w-56" : "min-w-56 border-warning text-warning"} aria-label={`Teacher for ${name}`}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value={NOBODY}>No teacher yet</SelectItem>
                            {teachers.map((t) => (
                              <SelectItem key={t.id} value={String(t.id)}>{t.name}, {t.load} of {t.max_hours_per_week} h</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </td>
                      <td className="px-5 py-2.5">
                        <Input
                          key={a.weekly_hours}
                          type="number"
                          min={1}
                          max={40}
                          className="w-20"
                          aria-label={`Hours a week for ${name}`}
                          defaultValue={a.weekly_hours}
                          onBlur={(e) => {
                            const n = Number(e.target.value);
                            if (n >= 1 && n !== a.weekly_hours) update(a, { weekly_hours: n });
                          }}
                        />
                      </td>
                      <td className="px-3 text-right">
                        <Confirm
                          trigger={<Button variant="ghost" size="icon" aria-label={`Remove ${name}`}><Trash2 className="h-4 w-4" /></Button>}
                          title={`Remove ${name} from ${current.name}?`}
                          action="Remove"
                          onConfirm={() => change.mutate(() => apiDelete(`/api/v1/assignments/${a.id}`))}
                        >
                          It is left out of the next plan. Published timetables stay as they are.
                        </Confirm>
                      </td>
                    </tr>
                  );
                })}
                {mine.length === 0 && <tr className="border-t"><td colSpan={5} className="px-5 py-8 text-center text-ink-soft">Nothing is taught to {current.name} yet. Add its first subject below.</td></tr>}
              </tbody>
            </table>
            {unused.length > 0 && (
              <div className="border-t p-4">
                <Select
                  key={mine.length}
                  onValueChange={(v) => {
                    const s = subjectOf.get(Number(v))!;
                    change.mutate(() => apiPost("/api/v1/assignments/", { subject_id: s.id, group_id: current.id, weekly_hours: Math.max(1, s.hours_per_week) }));
                  }}
                >
                  <SelectTrigger className="max-w-xs" aria-label="Add a subject"><SelectValue placeholder="Add a subject" /></SelectTrigger>
                  <SelectContent>{unused.map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            )}
          </div>
        </>
      )}
    </>
  );
}
