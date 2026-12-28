"use client";

import { useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { CLASSES, lessonAt, OPTIONS, ROOMS, roomOf, START_TIMES, subjectOf, TEACHERS, teacherOf, type Lesson } from "./data";
import { useScrolled } from "./motion";
import { TwoWidths } from "./parts";

const STUDENT = CLASSES.indexOf("CS-3A");
const TEACHER = TEACHERS.indexOf("Leila Farahani");
const LAST = 6;

const partOf = (lesson: Lesson, at: 1 | 2, who: number): Lesson => [...lesson.slice(0, 4), lesson[4].filter((p) => p[at] === who)] as unknown as Lesson;
const find = (at: 1 | 2, who: number, hour: number) => {
  const lesson = OPTIONS[0].find((l) => l[1] === 0 && l[2] === hour && l[4].some((p) => p[at] === who));
  return lesson && partOf(lesson, at, who);
};

/** Minutes since midnight for a position in the day, with lunch passing quickly. */
function clock(progress: number): { text: string; hour: number } {
  const minutes = Math.round((9 * 60 + progress * (15 * 60 - 9 * 60 - 5)) / 5) * 5;
  const text = `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
  const hour = START_TIMES.findLastIndex((t) => t <= text) + 1;
  return { text, hour: text >= "13:00" && text < "14:00" ? 0 : hour };
}

interface Person {
  who: string;
  role: string;
  line: (hour: number) => { title: string; detail: string } | null;
}

const PEOPLE: Person[] = [
  {
    who: "A student of CS-3A",
    role: "Monday",
    line: (h) => { const l = lessonAt(0, STUDENT, 0, h); return l ? { title: subjectOf(l), detail: `${teacherOf(l)}, ${roomOf(l)}` } : null; },
  },
  {
    who: "Leila Farahani",
    role: "Teacher, Monday",
    line: (h) => { const l = find(1, TEACHER, h); return l ? { title: subjectOf(l), detail: `${CLASSES[l[0]]}, ${roomOf(l)}` } : null; },
  },
  {
    who: "Room CS-L1",
    role: "On its door, Monday",
    line: (h) => { const l = find(2, ROOMS.indexOf("CS-L1"), h); return l ? { title: subjectOf(l), detail: `${CLASSES[l[0]]}, ${teacherOf(l)}` } : null; },
  },
];

/** A Monday passes while the page scrolls, and everybody knows where to be. */
export function Day() {
  const section = useRef<HTMLElement>(null);
  const [time, setTime] = useState(() => clock(0.14));
  useScrolled(section, (p) => setTime((before) => { const next = clock(p); return next.text === before.text ? before : next; }));

  return (
    <section ref={section} className="border-t bg-surface motion-safe:h-[300vh]">
      <div className="top-16 flex flex-col justify-center gap-4 overflow-hidden px-5 py-5 sm:gap-7 sm:py-8 motion-safe:sticky motion-safe:min-h-[calc(100svh-4rem)] sm:px-10">
        <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-4">
          <TwoWidths narrow="Everyone knows" wide="where to be" className="md:text-[clamp(2.5rem,min(6vw,11svh),10rem)]" />
          <p aria-hidden className="big text-[clamp(3.5rem,min(11vw,20svh),11rem)] text-primary" style={{ fontStretch: "62%" }}>{time.text}</p>
        </div>
        <div className="grid gap-4 md:grid-cols-3 md:gap-6">
          {PEOPLE.map((p, n) => (
            <article key={p.who} className={cn("rounded-lg border bg-canvas px-4 py-4", n > 0 && "max-md:hidden")}>
              <h3 className="text-lg font-bold 3xl:text-3xl">{p.who}</h3>
              <p className="text-ink-soft">{p.role}</p>
              <ol className="mt-4 space-y-1">
                {Array.from({ length: LAST }, (_, i) => i + 1).map((h) => {
                  const lesson = p.line(h);
                  const now = h === time.hour;
                  return (
                    <li
                      key={h}
                      className={cn(
                        "grid grid-cols-[3rem_1fr] gap-3 rounded-md px-3 py-1.5 3xl:grid-cols-[4rem_1fr] 3xl:py-3 3xl:text-xl transition-colors duration-300",
                        now && lesson && "bg-primary text-white",
                        now && !lesson && "bg-accent",
                      )}
                    >
                      <span className="narrow">{START_TIMES[h - 1]}</span>
                      <span className="min-w-0">
                        <span className={cn("block truncate 3xl:text-xl", lesson ? "font-semibold" : now ? "" : "text-ink-faint")}>{lesson?.title ?? "Free"}</span>
                        <span className={cn("block truncate text-sm 3xl:text-lg", now && lesson ? "text-white/85" : "text-ink-soft")}>{lesson?.detail ?? "\u00a0"}</span>
                      </span>
                    </li>
                  );
                })}
              </ol>
            </article>
          ))}
        </div>
        <p className="max-w-3xl text-lg text-ink-soft 3xl:max-w-5xl 3xl:text-2xl">
          On their phone, on paper as a PDF, or in the calendar they already use. When a lesson moves, the people it
          concerns are told.
        </p>
      </div>
    </section>
  );
}
