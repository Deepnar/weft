"use client";

import { memo, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { CLASSES, HOURS, lessonAt, OPTIONS, ROOMS, TEACHERS } from "./data";
import { useScrolled } from "./motion";
import { TwoWidths } from "./parts";

const WOVEN_AT = 0.56;
const SIDE = "lg:text-[clamp(2.5rem,4.1vw,8rem)]";
/** Teachers whose week crosses the most classes. */
const PULLED = ["Mara Lindqvist", "Kaito Morishita", "Farid Haddad", "Gareth Pugh"].map((n) => TEACHERS.indexOf(n));

type Thread = { kind: "teacher" | "room"; at: number };

/** One class's week. Lessons of the pulled thread stand out, the rest step back. */
const Row = memo(function Row({ classAt, thread, onPull }: { classAt: number; thread: Thread | null; onPull?: (t: Thread) => void }) {
  return (
    <div className="flex h-full gap-1.5 sm:gap-2.5">
      {[0, 1, 2, 3, 4].map((day) => (
        <div key={day} className="flex flex-1 gap-px bg-ink/[0.03]">
          {Array.from({ length: HOURS }, (_, h) => {
            const lesson = lessonAt(0, classAt, day, h + 1);
            const pulled = lesson && thread && lesson[4].some((p) => p[thread.kind === "teacher" ? 1 : 2] === thread.at);
            return (
              <span
                key={h}
                onPointerEnter={lesson && onPull ? () => onPull({ kind: "teacher", at: lesson[4][0][1] }) : undefined}
                className={cn(
                  "flex-1 transition-colors duration-300",
                  lesson && (thread ? (pulled ? "bg-primary" : "bg-strip/45") : lesson[3] === "P" ? "bg-strip-long" : "bg-strip"),
                )}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
});

function describe(thread: Thread) {
  const at = thread.kind === "teacher" ? 1 : 2;
  const hours = OPTIONS[0].filter((l) => l[4].some((p) => p[at] === thread.at));
  const classes = [...new Set(hours.map((l) => CLASSES[l[0]]))];
  return { name: (thread.kind === "teacher" ? TEACHERS : ROOMS)[thread.at], hours: hours.length, classes };
}

/** Scrolling weaves the whole college, then pulls one teacher's thread out of it. */
export function Loom() {
  const section = useRef<HTMLElement>(null);
  const cloth = useRef<HTMLDivElement>(null);
  const [woven, setWoven] = useState(CLASSES.length);
  const [auto, setAuto] = useState<number | null>(0);
  const [picked, setPicked] = useState<Thread | null>(null);

  useScrolled(section, (p) => {
    const rows = Math.min(1, p / WOVEN_AT) * CLASSES.length;
    cloth.current?.style.setProperty("--woven", String(rows));
    setWoven(Math.floor(rows));
    const pull = (p - WOVEN_AT - 0.06) / (1 - WOVEN_AT - 0.06);
    setAuto(pull < 0 ? null : Math.min(PULLED.length - 1, Math.floor(pull * PULLED.length)));
    if (pull < 0) setPicked(null);
  }, 0.45);

  const done = woven === CLASSES.length;
  const thread = useMemo(() => picked ?? (auto == null ? null : { kind: "teacher" as const, at: PULLED[auto] }), [picked, auto]);
  const hours = OPTIONS[0].filter((l) => l[0] < woven).length;
  const about = thread && describe(thread);

  return (
    <section id="loom" ref={section} className="scroll-mt-16 border-t bg-surface motion-safe:h-[420vh]">
      <div className="top-16 grid content-center gap-x-14 gap-y-6 px-5 py-6 [&>*]:min-w-0 sm:py-12 motion-safe:sticky motion-safe:h-[calc(100svh-4rem)] sm:px-10 lg:grid-cols-[minmax(0,6fr)_minmax(0,7fr)] lg:items-center">
        <div className="min-h-[17.5rem] sm:min-h-0 lg:min-h-[25rem]">
          {about ? (
            <>
              <TwoWidths narrow="Pull one thread," wide="all move" className={SIDE} />
              <p className="mt-4 max-w-md text-ink-soft sm:mt-6 sm:text-lg 3xl:max-w-2xl 3xl:text-2xl" aria-live="off">
                <strong className="font-semibold text-ink">{about.name}</strong> teaches {about.hours} hours in{" "}
                {about.classes.length} classes: {about.classes.join(", ")}. Move one lesson and the others may no longer fit.
                That is why Weft plans them together.
              </p>
              <div className="mt-4 flex flex-wrap gap-2 sm:mt-6" role="group" aria-label="Pull a teacher's thread">
                {PULLED.map((t) => (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={thread?.kind === "teacher" && thread.at === t}
                    onClick={() => setPicked({ kind: "teacher", at: t })}
                    className="min-h-10 rounded-md border border-input px-3 font-medium hover:bg-canvas aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-white"
                  >
                    {TEACHERS[t].split(" ")[0]}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <TwoWidths narrow="A whole college," wide="on one loom" className={SIDE} />
              <p className="mt-6 max-w-md text-lg text-ink-soft 3xl:max-w-2xl 3xl:text-2xl">
                {done
                  ? `${CLASSES.length} classes, ${TEACHERS.length} teachers, ${ROOMS.length} rooms. Nobody is in two places.`
                  : `Weaving ${CLASSES[woven]}. It sees every teacher and room the classes above it use.`}
              </p>
              <p className="mt-6 text-lg font-semibold 3xl:text-2xl tabular-nums">{hours} of {OPTIONS[0].length} hours placed, 0 clashes</p>
            </>
          )}
        </div>
        <div>
          <div ref={cloth} className="grid gap-0.5 [--row-height:2.2svh] sm:gap-[3px] sm:[--row-height:3.35svh]" style={{ "--woven": CLASSES.length } as React.CSSProperties}>
            {CLASSES.map((name, i) => (
              <div key={name} className="grid grid-cols-[3.1rem_1fr] 3xl:grid-cols-[4rem_1fr] items-center gap-3" style={{ height: "clamp(10px, var(--row-height), 46px)" }}>
                <span className={cn("narrow text-[13px] 3xl:text-lg font-medium leading-none", i < woven || done ? "text-ink" : "text-ink-faint")}>{name}</span>
                <div className={cn("h-full", i % 2 ? "weave-left" : "weave-right")} style={{ "--row": i } as React.CSSProperties}>
                  <Row classAt={i} thread={thread} onPull={done ? setPicked : undefined} />
                </div>
              </div>
            ))}
          </div>
          <div aria-hidden className="mt-3 flex gap-1.5 pl-[3.85rem] text-[13px] 3xl:pl-[4.75rem] 3xl:text-lg text-ink-soft sm:gap-2.5">
            {["Mon", "Tue", "Wed", "Thu", "Fri"].map((d) => <span key={d} className="flex-1">{d}</span>)}
          </div>
        </div>
      </div>
    </section>
  );
}
