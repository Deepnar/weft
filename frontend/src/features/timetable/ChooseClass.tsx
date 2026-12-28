"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiGet, apiPut } from "@/lib/api";
import type { MyTimetableResponse } from "@/lib/types";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";

type Group = NonNullable<MyTimetableResponse["group"]>;

/** A student says once which class is theirs. */
export function ChooseClass({ current, onDone }: { current?: number; onDone?: (group: Group) => void }) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const { data, error, refetch } = useQuery({ queryKey: ["my", "classes"], queryFn: () => apiGet<Group[]>("/api/v1/my/classes") });
  const choose = useMutation({
    mutationFn: (group_id: number) => apiPut<Group>("/api/v1/my/class", { group_id }),
    onSuccess: (group) => { queryClient.invalidateQueries({ queryKey: ["my"] }); onDone?.(group); },
  });
  if (error) return <ErrorBanner message={error.message} onRetry={refetch} />;
  if (!data) return <Skeleton className="h-64" />;
  if (data.length === 0) return <EmptyState title="No classes yet" body="Your college has not added its classes. Come back later." />;

  const shown = data.filter((g) => `${g.name} ${g.department}`.toLowerCase().includes(search.trim().toLowerCase()));
  const departments = [...new Set(shown.map((g) => g.department))];
  return (
    <section className="max-w-3xl">
      <h2 className="text-xl font-semibold">Which class are you in?</h2>
      {data.length > 12 && (
        <div className="mt-4 max-w-xs space-y-1.5">
          <Label htmlFor="class-search">Search</Label>
          <Input id="class-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      )}
      {choose.error && <div className="mt-4"><ErrorBanner message={choose.error.message} /></div>}
      {departments.map((d) => (
        <div key={d} className="mt-6">
          <h3 className="mb-2 text-ink-soft">{d}</h3>
          <div className="flex flex-wrap gap-2">
            {shown.filter((g) => g.department === d).map((g) => (
              <button
                key={g.id}
                type="button"
                aria-pressed={g.id === current}
                disabled={choose.isPending}
                onClick={() => choose.mutate(g.id)}
                className="min-h-11 min-w-24 rounded-md border border-input bg-surface px-4 font-semibold hover:bg-accent aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-white"
              >
                {g.name}
              </button>
            ))}
          </div>
        </div>
      ))}
      {shown.length === 0 && <p className="mt-6 text-ink-soft">No class matches.</p>}
    </section>
  );
}
