import { measureText, measureTitle } from "@/lib/quality";
import type { Instance, Quality, UnplacedSession } from "@/lib/types";

const readable = (rule: string) => {
  const text = rule.replace(/_/g, " ").toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
};

/** What living with this timetable is like, in plain measures. */
export function QualityLine({ quality }: { quality: Quality | null }) {
  if (!quality) return null;
  return (
    <dl className="flex flex-wrap gap-x-10 gap-y-3 print:hidden">
      {quality.items.map((item) => (
        <div key={item.key}>
          <dt className="text-sm text-ink-soft">{measureTitle(item.key)}</dt>
          <dd className="font-semibold">{measureText(item)}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Lessons the planner could not place, each with the reasons. */
export function Unplaced({ sessions }: { sessions: UnplacedSession[] }) {
  if (sessions.length === 0) return null;
  return (
    <section className="rounded-lg border border-warning/40 bg-surface p-5 print:hidden">
      <h2 className="font-semibold">
        {sessions.length === 1 ? "One lesson did not fit" : `${sessions.length} lessons did not fit`}
      </h2>
      <ul className="mt-3 space-y-4">
        {sessions.map((u, i) => (
          <li key={i}>
            <p>
              <span className="font-medium">{u.subject_name ?? u.subject_code}</span>
              <span className="text-ink-soft">
                {" "}for {u.group_name}
                {u.batches.length > 0 && `, batch ${u.batches.join(" and ")}`}
                {u.faculty_name && `, with ${u.faculty_name}`}, {u.hours} h
              </span>
            </p>
            <ul className="mt-1 list-disc pl-5 text-sm text-ink-soft">
              {u.reasons.map((r) => (
                <li key={r.rule}>
                  {r.message}
                  {r.total > 0 && ` (rules out ${r.blocked} of ${r.total} start times)`}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** How each weighted preference scored. */
export function ScoreBreakdown({ instance }: { instance: Instance }) {
  if (!instance.score_breakdown?.length) return null;
  return (
    <details className="panel p-5 print:hidden">
      <summary className="cursor-pointer font-semibold">
        How the preferences scored
        {instance.soft_score != null && `: ${Math.round(instance.soft_score * 100)}%`}
      </summary>
      <table className="mt-4 w-full max-w-xl text-sm">
        <thead className="text-left text-ink-soft">
          <tr><th className="pb-2 font-medium">Preference</th><th className="pb-2 font-medium">Met</th><th className="pb-2 font-medium">Weight</th></tr>
        </thead>
        <tbody>
          {instance.score_breakdown.map((item) => (
            <tr key={item.rule} className="border-t">
              <td className="py-2">{readable(item.rule)}</td>
              <td className="py-2">{Math.round(item.satisfaction * 100)}%</td>
              <td className="py-2">{item.weight}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
