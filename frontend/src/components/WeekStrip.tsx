import { cn } from "@/lib/utils";
import { DAYS } from "@/lib/days";
import type { Week } from "@/lib/types";


function describe(week: Week) {
  const taught = week.map((day) => day.filter((s) => s != null).length);
  return `${taught.reduce((a, b) => a + b, 0)} hours a week: ${taught
    .map((n, i) => `${DAYS[i]} ${n}`)
    .join(", ")}`;
}

const isGap = (day: (number | null)[], at: number) =>
  day.slice(0, at).some((s) => s != null) && day.slice(at).some((s) => s != null);

/** Two hours or more of one subject: a lab, or a double lesson. */
const isLong = (day: (number | null)[], at: number) =>
  day[at] != null && (day[at - 1] === day[at] || day[at + 1] === day[at]);

/**
 * A class's week in one line: a length per day, a stripe per hour. It shows the
 * shape of a week, not its subjects: single hours are pale, labs deeper, and a
 * free hour between two lessons is hollow. Time outside the lessons stays empty.
 */
export function WeekStrip({ week, className, animate = false }: {
  week: Week;
  className?: string;
  animate?: boolean;
}) {
  return (
    <div
      role="img"
      aria-label={describe(week)}
      className={cn("flex h-6 w-full gap-1.5", animate && "motion-safe:animate-weave-across", className)}
    >
      {week.map((day, d) => (
        <div key={d} className="flex min-w-0 flex-1 overflow-hidden rounded-[3px] bg-ink/[0.035]">
          {day.map((subject, s) => (
            <span
              key={s}
              className={cn(
                "h-full flex-1",
                subject != null && (isLong(day, s) ? "bg-strip-long" : "bg-strip"),
                subject != null && s > 0 && day[s - 1] !== subject && "border-l border-surface",
                subject == null && isGap(day, s) && "border border-dashed border-ink-faint",
              )}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

/** What the shades of a strip mean. */
export function StripKey() {
  const item = "flex items-center gap-2";
  return (
    <ul className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-ink-soft">
      <li className={item}><span aria-hidden className="h-3 w-4 rounded-[2px] bg-strip" /> One hour</li>
      <li className={item}><span aria-hidden className="h-3 w-7 rounded-[2px] bg-strip-long" /> Lab or longer lesson</li>
      <li className={item}><span aria-hidden className="h-3 w-4 border border-dashed border-ink-faint" /> Free hour</li>
    </ul>
  );
}
