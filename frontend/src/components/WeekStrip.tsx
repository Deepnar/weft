import { cn } from "@/lib/utils";
import { DAYS } from "@/lib/days";
import { dyeFor } from "@/lib/dyes";

export type Week = (number | null)[][];

function describe(week: Week) {
  const taught = week.map((day) => day.filter((s) => s != null).length);
  return `${taught.reduce((a, b) => a + b, 0)} hours a week: ${taught
    .map((n, i) => `${DAYS[i]} ${n}`)
    .join(", ")}`;
}

const isGap = (day: (number | null)[], at: number) =>
  day.slice(0, at).some((s) => s != null) && day.slice(at).some((s) => s != null);

/**
 * A class's week in one line: a stripe per hour, coloured by subject, a length
 * per day. A free hour between two lessons shows as a grey hole; time before the
 * first and after the last lesson stays empty.
 */
export function WeekStrip({ week, className, animate = false }: {
  week: Week;
  className?: string;
  animate?: boolean;
}) {
  const dye = dyeFor(week.flat());
  return (
    <div
      role="img"
      aria-label={describe(week)}
      className={cn("flex h-6 w-full gap-1.5", animate && "motion-safe:animate-weave-across", className)}
    >
      {week.map((day, d) => (
        <div key={d} className="flex min-w-0 flex-1 border-b border-ink/10">
          {day.map((subject, s) => (
            <span
              key={s}
              className={cn("h-full flex-1", subject == null && isGap(day, s) && "bg-ink/20", subject != null && day[s - 1] !== subject && s > 0 && "border-l border-white/70")}
              style={subject != null ? { background: dye(subject) } : undefined}
            />
          ))}
        </div>
      ))}
    </div>
  );
}
