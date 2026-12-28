"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiDelete, apiGet, apiPost, apiPut } from "@/lib/api";
import { LIMITS, RULES, ruleTitle } from "@/lib/rules";
import type { ConstraintTypes, HardConstraint, SoftConstraint } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";

type Kind = "hard" | "soft";
type Row = HardConstraint & Partial<SoftConstraint>;

/** Switches for the rules of the whole college (`profileId` null) or of one class. */
export function RuleEditor({ profileId }: { profileId: number | null }) {
  const queryClient = useQueryClient();
  const types = useQuery({ queryKey: ["constraint-types"], queryFn: () => apiGet<ConstraintTypes>("/api/v1/constraints/types") });
  const rows = useQuery({
    queryKey: ["constraints"],
    queryFn: async () => {
      const [hard, soft] = await Promise.all([
        apiGet<Row[]>("/api/v1/constraints/hard", { limit: 1000 }),
        apiGet<Row[]>("/api/v1/constraints/soft", { limit: 1000 }),
      ]);
      return { hard, soft };
    },
  });
  const change = useMutation({
    mutationFn: ({ kind, row, type, body }: { kind: Kind; row?: Row; type: string; body?: object | null }) => {
      const path = `/api/v1/constraints/${kind}`;
      if (body === null) return apiDelete(`${path}/${row!.id}`);
      const full = { profile_id: profileId, constraint_type: type, config_json: row?.config_json ?? null, description: row?.description ?? null, ...body };
      return row ? apiPut(`${path}/${row.id}`, full) : apiPost(path, full);
    },
    onError: (e) => toast.error(e.message),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["constraints"] }),
  });

  const error = types.error ?? rows.error;
  if (error) return <ErrorBanner message={error.message} />;
  if (!types.data || !rows.data) return <Skeleton className="h-96" />;

  const mine = (kind: Kind) => rows.data[kind].filter((r) => r.profile_id === profileId);
  const everywhere = (kind: Kind, type: string) =>
    profileId != null && rows.data[kind].some((r) => r.profile_id === null && r.constraint_type === type);
  const ofTier = (tier: string) => types.data.hard.filter((t) => t.tier === tier).map((t) => t.type);
  const switchable = [...ofTier("INSTITUTIONAL"), ...Object.keys(LIMITS)];
  const special = mine("hard").filter((r) => !switchable.includes(r.constraint_type));

  const line = (kind: Kind, type: string) => {
    const row = mine(kind).find((r) => r.constraint_type === type);
    const inherited = everywhere(kind, type);
    const limit = LIMITS[type];
    const number = kind === "soft"
      ? { label: "Importance", value: row?.weight, min: 0.1, step: 0.1, body: (n: number) => ({ weight: n }) }
      : limit && { label: "Limit", value: row?.config_json?.max as number, min: 1, step: 1, body: (n: number) => ({ config_json: { ...row?.config_json, max: n } }) };
    return (
      <li key={type} className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-1 px-5 py-2.5">
        <span className="min-w-0 flex-1">
          {ruleTitle(type)}
          {(inherited || RULES[type]?.help) && (
            <span className="block text-sm text-ink-soft">{inherited ? "On for the whole college." : RULES[type]?.help}</span>
          )}
        </span>
        {row && number && (
          <label className="flex items-center gap-2 text-sm text-ink-soft">
            {number.label}
            <Input
              key={number.value}
              type="number"
              className="w-20"
              min={number.min}
              step={number.step}
              defaultValue={number.value}
              onBlur={(e) => {
                const n = Number(e.target.value);
                if (n >= number.min && n !== number.value) change.mutate({ kind, row, type, body: number.body(n) });
              }}
            />
          </label>
        )}
        <Switch
          aria-label={ruleTitle(type)}
          checked={Boolean(row) || inherited}
          disabled={inherited || change.isPending}
          onCheckedChange={(on) =>
            change.mutate({ kind, row, type, body: on ? (kind === "soft" ? { weight: 1 } : limit ? { config_json: { max: limit } } : {}) : null })}
        />
      </li>
    );
  };

  return (
    <div className="grid items-start gap-8 xl:grid-cols-2">
      <section>
        <h2 className="mb-1 text-lg font-semibold">Must be kept</h2>
        <p className="mb-3 text-ink-soft">A lesson that breaks one of these is not placed.</p>
        <ul className="panel divide-y">{switchable.map((t) => line("hard", t))}</ul>
        {special.length > 0 && (
          <>
            <h3 className="mb-2 mt-6 font-semibold">Set for something specific</h3>
            <ul className="panel divide-y">
              {special.map((r) => (
                <li key={r.id} className="flex min-h-14 items-center justify-between gap-4 px-5 py-2.5">
                  <span>{ruleTitle(r.constraint_type)}{r.description && <span className="block text-sm text-ink-soft">{r.description}</span>}</span>
                  <Button variant="ghost" onClick={() => change.mutate({ kind: "hard", row: r, type: r.constraint_type, body: null })}>Remove</Button>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
      <section>
        <h2 className="mb-1 text-lg font-semibold">Nice to have</h2>
        <p className="mb-3 text-ink-soft">Used to rank options for a class. A higher importance counts for more.</p>
        <ul className="panel divide-y">{types.data.soft.map((t) => line("soft", t.type))}</ul>
      </section>
      {profileId === null && (
        <section className="xl:col-span-2">
          <h2 className="mb-1 text-lg font-semibold">Always kept</h2>
          <p className="mb-3 text-ink-soft">These cannot be switched off.</p>
          <ul className="grid gap-x-8 gap-y-2 sm:grid-cols-2">
            {ofTier("INVARIANT").map((t) => <li key={t}>{ruleTitle(t)}</li>)}
          </ul>
        </section>
      )}
    </div>
  );
}
