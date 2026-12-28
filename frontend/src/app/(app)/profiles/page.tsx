"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { apiPost } from "@/lib/api";
import { useOverview, useProfiles } from "@/hooks/use-resources";
import type { Profile } from "@/lib/types";
import { HoursEditor } from "@/features/setup/HoursEditor";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";

const SCOPES = { DIVISION: "One class", YEAR: "A whole year", DEPARTMENT: "A whole department", EXAM: "Exams", EVENT: "An event", CUSTOM: "Something else" };

/** The academic year a date falls in, with years starting in June: "2026-27". */
function academicYear(date = new Date()) {
  const start = date.getMonth() >= 5 ? date.getFullYear() : date.getFullYear() - 1;
  return `${start}-${String(start + 1).slice(2)}`;
}

export default function SetupsPage() {
  const { data, error, refetch } = useProfiles({ limit: 1000 });
  const [adding, setAdding] = useState(false);
  const [all, setAll] = useState(false);
  const rows = (data?.rows ?? []).filter((p) => !p.is_archived)
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

  const year = rows.map((p) => p.academic_year).sort().at(-1) ?? academicYear();

  return (
    <>
      <PageHeader title="Class setups" actions={<><Button variant="outline" onClick={() => setAll(true)}>Set up all classes</Button><Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Add setup</Button></>}>
        The hours, rooms, teachers and rules each class is planned with.
      </PageHeader>
      {error ? <ErrorBanner message={error.message} onRetry={refetch} /> : !data ? <Skeleton className="h-96" /> : rows.length === 0 ? (
        <div className="panel"><EmptyState title="No setups yet" body="Each class needs one before it can be planned." action={<Button onClick={() => setAll(true)}>Set up all classes</Button>} /></div>
      ) : (
        <div className="panel relative overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-ink-soft">
              <tr>{["Name", "For", "Department", "Semester", "Academic year"].map((h) => <th key={h} className="px-5 py-3 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id} className="border-t">
                  <td className="px-5 py-3.5"><Link className="font-semibold hover:underline" href={`/profiles/${p.id}`}>{p.name}</Link></td>
                  <td className="px-5 py-3.5">{SCOPES[p.scope_type as keyof typeof SCOPES] ?? p.scope_type}</td>
                  <td className="px-5 py-3.5">{p.department}</td>
                  <td className="px-5 py-3.5">{p.semester}</td>
                  <td className="px-5 py-3.5">{p.academic_year}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Sheet open={adding} onOpenChange={setAdding}>
        <SheetContent className="w-full sm:max-w-md">
          <SheetHeader className="mb-6">
            <SheetTitle>Add setup</SheetTitle>
            <SheetDescription>You choose its rooms, teachers and hours next.</SheetDescription>
          </SheetHeader>
          <AddSetup year={year} />
        </SheetContent>
      </Sheet>
      <Sheet open={all} onOpenChange={setAll}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          <SheetHeader className="mb-6">
            <SheetTitle>Set up all classes</SheetTitle>
            <SheetDescription>
              Every class with lessons and no setup gets these hours, its own teachers and subjects, and all rooms.
              You can change each one afterwards.
            </SheetDescription>
          </SheetHeader>
          <SetUpAll year={year} onDone={() => setAll(false)} />
        </SheetContent>
      </Sheet>
    </>
  );
}

function SetUpAll({ year, onDone }: { year: string; onDone: () => void }) {
  const queryClient = useQueryClient();
  const [academicYear, setAcademicYear] = useState(year);
  return (
    <>
      <div className="mb-8 max-w-xs space-y-1.5">
        <Label htmlFor="all-year">Academic year</Label>
        <Input id="all-year" value={academicYear} onChange={(e) => setAcademicYear(e.target.value)} />
      </div>
      <HoursEditor
        button="Set up classes"
        busy="Setting up"
        save={async (parameters) => {
          const { created, without_lessons } = await apiPost<{ created: number; without_lessons: string[] }>("/api/v1/profiles/for-classes", { academic_year: academicYear, parameters });
          queryClient.invalidateQueries({ queryKey: ["profiles"] });
          queryClient.invalidateQueries({ queryKey: ["instances", "overview"] });
          if (created) toast.success(created === 1 ? "One class set up" : `${created} classes set up`);
          else toast.info("Every class with lessons already has a setup");
          if (without_lessons.length) toast.warning(`Nothing is taught yet to ${without_lessons.join(", ")}`);
          onDone();
        }}
      />
    </>
  );
}

function AddSetup({ year }: { year: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const departments = useOverview().data?.departments ?? [];
  const [form, setForm] = useState({ name: "", scope_type: "DIVISION", academic_year: year, semester: "", department: "" });
  const add = useMutation({
    mutationFn: () => apiPost<Profile>("/api/v1/profiles/", { ...form, semester: form.semester ? Number(form.semester) : null, department: form.department || null }),
    onSuccess: (p) => {
      queryClient.invalidateQueries({ queryKey: ["profiles"] });
      router.push(`/profiles/${p.id}`);
    },
  });
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: e.target.value });
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); add.mutate(); }}>
      <div className="space-y-1.5"><Label htmlFor="name">Name</Label><Input id="name" required value={form.name} onChange={set("name")} /></div>
      <div className="space-y-1.5">
        <Label htmlFor="scope">For</Label>
        <Select value={form.scope_type} onValueChange={(v) => setForm({ ...form, scope_type: v })}>
          <SelectTrigger id="scope"><SelectValue /></SelectTrigger>
          <SelectContent>{Object.entries(SCOPES).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="department">Department</Label>
        <Input id="department" list="departments" value={form.department} onChange={set("department")} />
        <datalist id="departments">{departments.map((d) => <option key={d} value={d} />)}</datalist>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1.5"><Label htmlFor="year">Academic year</Label><Input id="year" required value={form.academic_year} onChange={set("academic_year")} /></div>
        <div className="space-y-1.5"><Label htmlFor="semester">Semester</Label><Input id="semester" type="number" min={1} max={12} value={form.semester} onChange={set("semester")} /></div>
      </div>
      {add.error && <ErrorBanner message={add.error.message} />}
      <Button type="submit" className="w-full" disabled={add.isPending}>{add.isPending ? "Adding" : "Add setup"}</Button>
    </form>
  );
}
