"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiGet, apiPost } from "@/lib/api";
import { useProfiles } from "@/hooks/use-resources";
import type { Generation, Instance } from "@/lib/types";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const METHODS = [
  { value: "GREEDY", label: "Quick" },
  { value: "OR_TOOLS", label: "Thorough (slower, checks far more arrangements)" },
];

function PlanOne() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const profiles = useProfiles({ limit: 1000 });
  const [profileId, setProfileId] = useState(useSearchParams().get("profile") ?? "");
  const [method, setMethod] = useState("GREEDY");
  const [options, setOptions] = useState("3");
  const [runId, setRunId] = useState<number | null>(null);
  const profile = profiles.data?.rows.find((p) => String(p.id) === profileId);

  const start = useMutation({
    mutationFn: () =>
      apiPost<Generation>("/api/v1/generate/", {
        profile_id: Number(profileId),
        timetable_type: profile?.scope_type === "EXAM" ? "EXAM" : "CLASS",
        academic_year: profile?.academic_year,
        semester: profile?.semester,
        instances_requested: Number(options),
        algorithm: method,
      }),
    onSuccess: (run) => setRunId(run.id),
  });
  // With a worker the run is still going when the request returns.
  const run = useQuery({
    queryKey: ["generation", runId],
    enabled: runId != null,
    refetchInterval: (q) => (["COMPLETED", "FAILED"].includes(q.state.data?.generation_status ?? "") ? false : 1500),
    queryFn: async () => {
      const status = await apiGet<Generation>(`/api/v1/generate/${runId}/status`);
      if (status.generation_status === "COMPLETED") {
        const [first] = await apiGet<Instance[]>(`/api/v1/instances/${runId}`);
        queryClient.invalidateQueries({ queryKey: ["instances"] });
        if (first) router.push(`/timetables/${first.id}`);
      }
      return status;
    },
  });
  const failed = run.data?.generation_status === "FAILED" ? run.data.error_log ?? "No timetable could be made." : null;
  const busy = start.isPending || (runId != null && !failed && !run.error);
  const error = start.error?.message ?? run.error?.message ?? failed;

  return (
    <>
      <PageHeader title="Plan one class">Fits a single class around everything that is already published. Exams are planned here too.</PageHeader>
      <form className="max-w-md space-y-5" onSubmit={(e) => { e.preventDefault(); setRunId(null); start.mutate(); }}>
        {([
          ["profile", "Class setup", profileId, setProfileId, (profiles.data?.rows ?? []).map((p) => ({ value: String(p.id), label: p.name }))],
          ["method", "Method", method, setMethod, METHODS],
          ["options", "Options to choose from", options, setOptions, ["1", "2", "3", "4", "5"].map((n) => ({ value: n, label: n }))],
        ] as const).map(([id, label, value, set, items]) => (
          <div key={id} className="space-y-1.5">
            <Label htmlFor={id}>{label}</Label>
            <Select value={value} onValueChange={set}>
              <SelectTrigger id={id}><SelectValue placeholder="Choose" /></SelectTrigger>
              <SelectContent>{items.map((i) => <SelectItem key={i.value} value={i.value}>{i.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        ))}
        {error && <ErrorBanner message={error} />}
        <Button type="submit" size="lg" disabled={!profile || busy}>{busy ? "Planning" : "Plan this class"}</Button>
      </form>
    </>
  );
}

export default function PlanOnePage() {
  return <Suspense><PlanOne /></Suspense>;
}
