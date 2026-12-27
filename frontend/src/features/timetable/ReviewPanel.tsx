import { AlertTriangle, CheckCircle2 } from "lucide-react";
import type { Instance } from "@/lib/types";

const readable = (rule: string) => {
  const text = rule.replace(/_/g, " ").toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
};

/** What the solver could not place and why, and how each soft rule scored. */
export function ReviewPanel({ instance }: { instance: Instance }) {
  const { unplaced_sessions: unplaced, score_breakdown: breakdown } = instance;
  // Instances generated before this data was stored have nothing to review.
  if (unplaced == null && breakdown == null) return null;

  return (
    <div className="grid gap-5 lg:grid-cols-2 print:hidden">
      {unplaced != null && (
        <section className="rounded-md border bg-surface p-4 shadow-sm">
          <h2 className="display flex items-center gap-2 text-lg text-ink">
            {unplaced.length
              ? <AlertTriangle className="h-4 w-4 text-warning" />
              : <CheckCircle2 className="h-4 w-4 text-success" />}
            {unplaced.length ? `${unplaced.length} not placed` : "Every session is placed"}
          </h2>
          <ul className="mt-2 divide-y divide-border">
            {unplaced.map((u, i) => (
              <li key={i} className="py-2 text-sm">
                <p className="font-medium text-ink">
                  {u.subject_code ?? "—"} {u.subject_name}
                  {u.batches.length > 0 && ` · ${u.batches.map((b) => `B${b}`).join("+")}`}
                </p>
                <p className="text-xs text-muted-foreground">
                  {[u.group_name, u.faculty_name, readable(u.session_type), `${u.hours} h`].filter(Boolean).join(" · ")}
                </p>
                <ul className="mt-1 list-disc pl-5 text-xs text-ink-soft">
                  {u.reasons.map((r) => (
                    <li key={r.rule}>
                      {r.message}
                      {r.total > 0 && ` (blocks ${r.blocked} of ${r.total} start times)`}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </section>
      )}
      {breakdown != null && breakdown.length > 0 && (
        <section className="rounded-md border bg-surface p-4 shadow-sm">
          <h2 className="display text-lg text-ink">
            Score {instance.soft_score != null && `${Math.round(instance.soft_score * 100)}%`}
          </h2>
          <ul className="mt-2 space-y-2">
            {breakdown.map((item, i) => (
              <li key={i} className="text-sm">
                <div className="flex justify-between gap-3">
                  <span className="text-ink">{readable(item.rule)}</span>
                  <span className="text-muted-foreground">
                    {Math.round(item.satisfaction * 100)}% · weight {item.weight}
                  </span>
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-muted">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${item.satisfaction * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
