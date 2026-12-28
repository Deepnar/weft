"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { toast } from "sonner";
import { apiDelete, apiPost } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import {
  useFaculty, useGroups, useProfile, useProfileParameters, useProfileResources, useRooms, useSubjects,
} from "@/hooks/use-resources";
import { HoursEditor } from "@/features/setup/HoursEditor";
import { RuleEditor } from "@/features/rules/RuleEditor";
import { Confirm } from "@/components/Confirm";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export default function SetupPage() {
  const id = Number(useParams<{ id: string }>().id);
  const router = useRouter();
  const queryClient = useQueryClient();
  const { me } = useAuth();
  const profile = useProfile(id);
  const parameters = useProfileParameters(id);
  const remove = useMutation({
    mutationFn: () => apiDelete(`/api/v1/profiles/${id}`),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["profiles"] }); router.push("/profiles"); },
    onError: (e) => toast.error(e.message),
  });

  const error = profile.error ?? parameters.error;
  if (error) return <ErrorBanner message={error.message} />;
  if (!profile.data || !parameters.data) return <Skeleton className="h-96" />;
  const p = profile.data;

  return (
    <>
      <PageHeader
        title={p.name}
        actions={
          <>
            <Confirm
              trigger={<Button variant="outline">Remove setup</Button>}
              title={`Remove the setup for ${p.name}?`}
              action="Remove setup"
              onConfirm={() => remove.mutate()}
            >
              It is left out of new plans. Its timetables stay.
            </Confirm>
            <Button asChild><Link href={`/generate?profile=${id}`}>Plan this class</Link></Button>
          </>
        }
      >
        {[p.department, p.semester && `Semester ${p.semester}`, p.academic_year].filter(Boolean).join(", ")}
      </PageHeader>
      <Tabs defaultValue="people">
        <TabsList>
          <TabsTrigger value="people">People and rooms</TabsTrigger>
          <TabsTrigger value="hours">Hours</TabsTrigger>
          {me?.role === "admin" && <TabsTrigger value="rules">Rules</TabsTrigger>}
        </TabsList>
        <TabsContent value="people" className="mt-6"><Resources profileId={id} /></TabsContent>
        <TabsContent value="hours" className="mt-6">
          <HoursEditor
            parameters={parameters.data}
            button="Save hours"
            busy="Saving"
            save={async (next) => {
              for (const p of next) await apiPost(`/api/v1/profiles/${id}/parameters`, p);
              toast.success("Hours saved");
              await queryClient.invalidateQueries({ queryKey: ["profile", id] });
            }}
          />
        </TabsContent>
        <TabsContent value="rules" className="mt-6"><RuleEditor profileId={id} /></TabsContent>
      </Tabs>
    </>
  );
}

function Resources({ profileId }: { profileId: number }) {
  const queryClient = useQueryClient();
  const attached = useProfileResources(profileId);
  const all = { limit: 1000 };
  const rooms = useRooms(all);
  const faculty = useFaculty(all);
  const groups = useGroups(all);
  const subjects = useSubjects(all);
  const change = useMutation({
    mutationFn: (run: () => Promise<unknown>) => run(),
    onError: (e) => toast.error(e.message),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["profile", profileId] }),
  });

  const kinds = useMemo(() => [
    { type: "STUDENT_GROUP", title: "Classes", add: "Add a class", items: groups.data?.rows.map((g) => ({ id: g.id, name: g.name })) },
    { type: "SUBJECT", title: "Subjects", add: "Add a subject", items: subjects.data?.rows.map((s) => ({ id: s.id, name: `${s.name} (${s.subject_code})` })) },
    { type: "FACULTY", title: "Teachers", add: "Add a teacher", items: faculty.data?.rows.map((f) => ({ id: f.id, name: f.name })) },
    { type: "ROOM", title: "Rooms", add: "Add a room", items: rooms.data?.rows.map((r) => ({ id: r.id, name: `${r.room_code}, ${r.capacity} seats` })) },
  ], [groups.data, subjects.data, faculty.data, rooms.data]);

  if (attached.error) return <ErrorBanner message={attached.error.message} />;
  if (!attached.data || kinds.some((k) => !k.items)) return <Skeleton className="h-96" />;
  return (
    <div className="grid gap-x-10 gap-y-8 lg:grid-cols-2">
      {kinds.map((kind) => {
        const rows = attached.data.filter((r) => r.resource_type === kind.type);
        const names = new Map(kind.items!.map((i) => [i.id, i.name]));
        const free = kind.items!.filter((i) => !rows.some((r) => r.resource_id === i.id));
        return (
          <section key={kind.type}>
            <h2 className="mb-3 text-lg font-semibold">{kind.title} <span className="font-normal text-ink-soft">{rows.length}</span></h2>
            <ul className="mb-3 flex flex-wrap gap-2">
              {rows.map((r) => {
                const name = names.get(r.resource_id) ?? "Removed";
                return (
                  <li key={r.id} className="flex items-center rounded-md border bg-surface pl-3 text-sm">
                    {name}
                    <button
                      type="button"
                      aria-label={`Take out ${name}`}
                      className="flex h-9 w-9 items-center justify-center text-ink-faint hover:text-ink"
                      onClick={() => change.mutate(() => apiDelete(`/api/v1/profiles/${profileId}/resources/${r.id}`))}
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
            {free.length > 0 && (
              <Select key={rows.length} onValueChange={(v) => change.mutate(() => apiPost(`/api/v1/profiles/${profileId}/resources`, { resource_type: kind.type, resource_id: Number(v) }))}>
                <SelectTrigger className="max-w-xs" aria-label={kind.add}><SelectValue placeholder={kind.add} /></SelectTrigger>
                <SelectContent>{free.map((i) => <SelectItem key={i.id} value={String(i.id)}>{i.name}</SelectItem>)}</SelectContent>
              </Select>
            )}
          </section>
        );
      })}
    </div>
  );
}
