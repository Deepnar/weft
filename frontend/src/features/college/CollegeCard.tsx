"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { apiDelete, apiGet, apiPatch, saveFile } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { College } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { DeleteDialog } from "./DeleteDialog";

/** The college itself: its name, taking everything along, and leaving. */
export function CollegeCard() {
  const queryClient = useQueryClient();
  const { retry } = useAuth();
  const { data } = useQuery({ queryKey: ["college"], queryFn: () => apiGet<College>("/api/v1/college/") });
  const rename = useMutation({
    mutationFn: (name: string) => apiPatch<College>("/api/v1/college/", { name }),
    onSuccess: (next) => { queryClient.setQueryData(["college"], next); retry(); toast.success("Saved"); },
    onError: (e) => toast.error(e.message),
  });
  if (!data) return <Skeleton className="mt-10 h-64" />;
  return (
    <section className="mt-10">
      <h2 className="mb-4 text-xl font-semibold">Your college</h2>
      <div className="panel divide-y">
        <form className="flex flex-wrap items-end gap-3 p-5" onSubmit={(e) => { e.preventDefault(); rename.mutate(String(new FormData(e.currentTarget).get("name"))); }}>
          <div className="min-w-56 flex-1 space-y-1.5">
            <Label htmlFor="college-name" className="text-base">Name</Label>
            <Input id="college-name" name="name" key={data.name} defaultValue={data.name} required minLength={2} maxLength={120} />
          </div>
          <Button type="submit" variant="outline" disabled={rename.isPending}>Save name</Button>
        </form>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 p-5">
          <div className="min-w-56 flex-1">
            <h3 className="font-medium">Take everything with you</h3>
            <p className="text-sm text-ink-soft">All that is stored about the college, in one JSON file. Passwords are left out.</p>
          </div>
          <Button variant="outline" onClick={() => saveFile("/api/v1/college/export", "weft-export.json")}><Download className="h-4 w-4" /> Download</Button>
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 p-5">
          <div className="min-w-56 flex-1">
            <h3 className="font-medium">Delete the college</h3>
            <p className="text-sm text-ink-soft">With every account, list and timetable in it. It cannot be undone.</p>
          </div>
          <DeleteDialog
            title={`Delete ${data.name}?`}
            button="Delete college"
            typeName={data.name}
            gone="The college was deleted"
            onDelete={(password) => apiDelete("/api/v1/college/", { name: data.name, password })}
          >
            Every account, list and timetable goes with it, for everyone. It cannot be undone. Download your data first if
            you may want it later.
          </DeleteDialog>
        </div>
      </div>
    </section>
  );
}
