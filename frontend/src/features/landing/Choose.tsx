"use client";

import { memo, useRef, useState } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { CLASSES, facts, HOURS, lessonAt, OPTIONS } from "./data";
import { useScrolled } from "./motion";
import { between, PINNED, stretch, TwoWidths } from "./parts";

const MEASURED = OPTIONS.map(facts);
type Facts = (typeof MEASURED)[number];
/** ``counted`` goes from 0 to 1 while the number runs up. */
const ROWS: { label: string; value: (f: Facts, counted: number) => string }[] = [
  { label: "Free hours of all classes", value: (f, n) => String(Math.round(f.classGaps * n)) },
  { label: "Free hours of all teachers", value: (f, n) => String(Math.round(f.teacherGaps * n)) },
  { label: "Class days over by lunch", value: (f, n) => `${Math.round(f.morningsOnly * n)} of ${CLASSES.length * 5}` },
  { label: "Last lesson ends", value: (f) => f.lastEnd },
];

/** The week of all classes in one option. ``--woven`` on a parent says how many rows are through. */
const Week = memo(function Week({ option }: { option: number }) {
  return (
    <div aria-hidden className="grid gap-[2px] [--strip:1.1svh] sm:[--strip:1.4svh]">
      {CLASSES.map((name, c) => (
        <div key={name} className={cn("flex gap-1 sm:gap-1.5", option ? "weave-left" : "weave-right")} style={{ "--row": c, height: "clamp(5px, var(--strip), 26px)" } as React.CSSProperties}>
          {[0, 1, 2, 3, 4].map((day) => (
            <div key={day} className="flex flex-1 bg-ink/[0.03]">
              {Array.from({ length: HOURS }, (_, h) => {
                const kind = lessonAt(option, c, day, h + 1)?.[3];
                return <span key={h} className={cn("flex-1 border-r border-canvas", kind && (kind === "P" ? "bg-strip-long" : "bg-strip"))} />;
              })}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
});

/** Two plans of one college come in from both sides, are measured, and wait for a decision. */
export function Choose() {
  const section = useRef<HTMLElement>(null);
  const wide = useRef<HTMLSpanElement>(null);
  const [counted, setCounted] = useState(ROWS.length);
  const [ready, setReady] = useState(true);
  const [chosen, setChosen] = useState<number | null>(null);

  useScrolled(section, (p) => {
    section.current?.style.setProperty("--woven", String(between(p, 0.04, 0.4) * CLASSES.length));
    setCounted(Math.round(between(p, 0.4, 0.72) * ROWS.length * 20) / 20);
    stretch(wide.current, between(p, 0.55, 0.82));
    setReady(p > 0.76);
  }, 0.35);

  return (
    <section ref={section} style={{ "--woven": CLASSES.length } as React.CSSProperties} className="pin:h-[340vh]">
      <div className={cn(PINNED, "gap-5 px-5 py-16 pin:py-3 sm:gap-[min(2.5rem,2.6svh)] sm:px-10")}>
        <div className="grid gap-x-16 gap-y-4 lg:grid-cols-[auto_minmax(0,28rem)] 3xl:grid-cols-[auto_minmax(0,40rem)] lg:items-end lg:justify-between">
          <TwoWidths narrow="Two whole plans." wide="You decide" wideRef={wide} className="sm:text-[clamp(2.5rem,min(6.6vw,10.5svh),10rem)]" />
          <p className="hidden text-lg text-ink-soft sm:block 3xl:text-2xl">
            Both are complete, and neither has a clash. Weft measures what makes a week good or bad to live with. Which one
            suits your college is not its business.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-4 sm:gap-10 lg:gap-16">
          {OPTIONS.map((_, option) => (
            <div key={option} className={cn("transition-opacity duration-300", chosen != null && chosen !== option && "opacity-40")}><Week option={option} /></div>
          ))}
        </div>
        <table className="w-full table-fixed text-center">
          <caption className="sr-only">What the two options are like</caption>
          <thead>
            <tr className="text-lg sm:text-2xl 3xl:text-4xl">
              <th scope="col" className="w-[27%] pb-2 text-left font-bold">Option 1</th>
              <td />
              <th scope="col" className="w-[27%] pb-2 text-right font-bold">Option 2</th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map((row, r) => {
              const n = Math.min(1, Math.max(0, counted - r));
              const differs = row.value(MEASURED[0], 1) !== row.value(MEASURED[1], 1);
              const cell = cn("whitespace-nowrap py-[min(0.6rem,0.75svh)] text-lg tabular-nums sm:text-xl 3xl:text-3xl", differs && "font-bold");
              return (
                <tr key={row.label} className={cn("border-t transition-opacity duration-300", n === 0 && "opacity-0")}>
                  <td className={cn(cell, "text-left")}>{row.value(MEASURED[0], n)}</td>
                  <th scope="row" className="font-normal text-ink-soft sm:text-lg 3xl:text-2xl">{row.label}</th>
                  <td className={cn(cell, "text-right")}>{row.value(MEASURED[1], n)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className={cn("flex justify-between gap-4 transition-[opacity,visibility] duration-300", !ready && "invisible opacity-0")}>
          {OPTIONS.map((_, option) => (
            <button
              key={option}
              type="button"
              aria-pressed={chosen === option}
              onClick={() => setChosen(chosen === option ? null : option)}
              className="inline-flex min-h-11 items-center gap-2 rounded-md border border-primary px-3 font-semibold text-primary hover:bg-accent aria-pressed:bg-primary aria-pressed:text-white sm:px-5"
            >
              {chosen === option ? <><Check className="h-4 w-4 shrink-0" aria-hidden /> {CLASSES.length} published</> : `Publish option ${option + 1}`}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
