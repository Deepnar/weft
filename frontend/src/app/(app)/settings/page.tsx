"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiGet, apiPut } from "@/lib/api";
import type { CollegeSettings } from "@/lib/types";
import { CollegeCard } from "@/features/college/CollegeCard";
import { PageHeader } from "@/components/PageHeader";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";

const SWITCHES = [
  ["allow_cross_dept_subjects", "Teachers may teach in other departments", "When off, lessons whose teacher belongs to another department are left out."],
  ["enable_soft_constraint_scoring", "Score options by preference", "Uses the preferences on the Rules page to rank options."],
  ["enable_lab_batches", "Hold labs only on chosen days", "Needs a rule that names the days for each class."],
] as const;

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const { data, error, refetch } = useQuery({ queryKey: ["settings"], queryFn: () => apiGet<CollegeSettings>("/api/v1/settings/") });
  const save = useMutation({
    mutationFn: (changes: Partial<CollegeSettings>) => apiPut<CollegeSettings>("/api/v1/settings/", changes),
    onSuccess: (next) => { queryClient.setQueryData(["settings"], next); toast.success("Saved"); },
    onError: (e) => toast.error(e.message),
  });
  const cap = data?.config_json?.max_cross_dept_per_day as number | undefined;

  return (
    <div className="max-w-2xl">
      <PageHeader title="Settings">Changes count from the next plan. Published timetables stay as they are.</PageHeader>
      {error ? <ErrorBanner message={error.message} onRetry={refetch} /> : !data ? <Skeleton className="h-64" /> : (
        <div className="panel divide-y">
          {SWITCHES.map(([key, label, help]) => (
            <div key={key} className="flex items-center gap-6 p-5">
              <div className="flex-1">
                <Label htmlFor={key} className="text-base">{label}</Label>
                <p id={`${key}-help`} className="text-sm text-ink-soft">{help}</p>
              </div>
              <Switch id={key} aria-describedby={`${key}-help`} checked={data[key]} disabled={save.isPending} onCheckedChange={(v) => save.mutate({ [key]: v })} />
            </div>
          ))}
          <div className="flex items-center gap-6 p-5">
            <div className="flex-1">
              <Label htmlFor="cap" className="text-base">Most lessons a day from other departments</Label>
              <p className="text-sm text-ink-soft">For each class. Leave empty for no limit.</p>
            </div>
            <Input
              id="cap"
              key={cap}
              type="number"
              min={0}
              className="w-24"
              defaultValue={cap}
              onBlur={(e) => {
                const next = e.target.value === "" ? null : Number(e.target.value);
                if (next !== (cap ?? null)) save.mutate({ config_json: { max_cross_dept_per_day: next } });
              }}
            />
          </div>
        </div>
      )}
      <CollegeCard />
    </div>
  );
}
