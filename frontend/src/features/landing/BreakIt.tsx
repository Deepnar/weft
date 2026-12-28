"use client";

import { useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { blocksOf, CLASSES, DAY_NAMES, HOURS, refusal, roomOf, START_TIMES, subjectOf, teacherOf, type Block } from "./data";
import { useScrolled } from "./motion";
import { between, PINNED, TwoWidths } from "./parts";

const CLASS_AT = CLASSES.indexOf("CS-3A");
type Answer = { ok: boolean; text: string };

/** A lesson that cannot go to one free hour, because its teacher is elsewhere, but can go to another. */
const DEMO = (() => {
  const blocks = blocksOf(CLASS_AT);
  const taken = (day: number, hour: number) => blocks.some((b) => b.day === day && hour >= b.hour && hour < b.hour + b.length);
  for (const block of blocks.filter((b) => b.length === 1 && b.day < 2)) {
    let clash: { day: number; hour: number; why: string } | null = null;
    let fits: { day: number; hour: number } | null = null;
    for (const day of [2, 3, 4]) {
      for (let hour = 1; hour <= HOURS; hour++) {
        if (taken(day, hour)) continue;
        const why = refusal(CLASS_AT, blocks, block, day, hour);
        if (why?.includes("is teaching")) clash ??= { day, hour, why };
        else if (!why) fits ??= { day, hour };
      }
    }
    if (clash && fits) return { block, clash, fits };
  }
  return null;
})();
type Phase = "still" | "rest" | "fly" | "no" | "yes" | "yours";

/** One real week to pull at. Scrolling tries one lesson first, then it is the reader's turn. */
export function BreakIt() {
  const [blocks, setBlocks] = useState(() => blocksOf(CLASS_AT));
  const [held, setHeld] = useState<number | null>(null);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [tries, setTries] = useState(0);
  const section = useRef<HTMLElement>(null);
  const own = useRef(false);
  const [phase, setPhase] = useState<Phase>("still");

  useScrolled(section, (p) => {
    if (own.current || !DEMO) return;
    const { block, clash, fits } = DEMO;
    const out = between(p, 0.14, 0.32), on = between(p, 0.52, 0.66);
    const now: Phase = p < 0.14 ? "rest" : p < 0.32 ? "fly" : p < 0.52 ? "no" : on < 1 ? "fly" : p < 0.82 ? "yes" : "yours";
    const ease = (t: number) => t * t * (3 - 2 * t);
    const at = (from: number, a: number, b: number) => (a - from) * ease(out) + (b - a) * ease(on);
    const card = section.current?.querySelector<HTMLElement>("[data-demo]");
    // One column or row is the card's own size and the gap beside it.
    if (card) card.style.transform = on < 1 && out > 0
      ? `translate(calc(${at(block.day, clash.day, fits.day)} * (100% + 4px)), calc(${at(block.hour, clash.hour, fits.hour)} * (100% + 4px)))` : "";
    // A narrow screen shows two days at a time, so it follows the lesson.
    const view = card?.closest<HTMLElement>("[data-view]");
    if (view && p < 0.82) view.scrollLeft = (view.scrollWidth - view.clientWidth) * ease(out);
    if (now !== phase) {
      setPhase(now);
      setBlocks(blocksOf(CLASS_AT).map((b) => (b.id === block.id && (now === "yes" || now === "yours") ? { ...b, ...fits } : b)));
    }
  }, 0.1);

  function takeOver() {
    if (own.current) return;
    own.current = true;
    const card = section.current?.querySelector<HTMLElement>("[data-demo]");
    if (card) card.style.transform = "";
    setPhase("yours");
  }
  const lifted = blocks.find((b) => b.id === held);

  function put(block: Block | undefined, day: number, hour: number) {
    takeOver();
    if (!block || (block.day === day && block.hour === hour)) return setHeld(null);
    const why = refusal(CLASS_AT, blocks, block, day, hour);
    if (!why) setBlocks(blocks.map((b) => (b.id === block.id ? { ...b, day, hour } : b)));
    setAnswer(why ? { ok: false, text: why } : { ok: true, text: `${subjectOf(block.lesson)} is now on ${DAY_NAMES[day]} at ${START_TIMES[hour - 1]}.` });
    setTries(tries + 1);
    setHeld(null);
  }

  const said = answer ?? (phase === "no" && DEMO ? { ok: false, text: DEMO.clash.why }
    : phase === "yes" && DEMO ? { ok: true, text: `${subjectOf(DEMO.block.lesson)} is now on ${DAY_NAMES[DEMO.fits.day]} at ${START_TIMES[DEMO.fits.hour - 1]}.` } : null);

  const taken = useMemo(() => {
    const map = new Map<string, Block | "covered">();
    for (const b of blocks) for (let i = 0; i < b.length; i++) map.set(`${b.day}.${b.hour + i}`, i ? "covered" : b);
    return map;
  }, [blocks]);

  return (
    <section ref={section} className="bg-primary text-white pin:h-[380vh]">
      <div className={cn(PINNED, "px-5 py-10 pin:py-4 sm:px-10")}>
      <div className="grid gap-4 [&>*]:min-w-0 sm:gap-8 xl:gap-12 xl:grid-cols-[minmax(0,5fr)_minmax(0,8fr)] xl:items-center">
        <div>
          <TwoWidths narrow="Go on," wide="break it" className="xl:text-[clamp(2.5rem,5.4vw,9rem)]" />
          <p className="mt-6 hidden max-w-md text-lg 3xl:max-w-xl 3xl:text-2xl text-white/85 sm:block">
            This is the week of {CLASSES[CLASS_AT]} in that plan. Pick up a lesson, then choose an hour for it.
          </p>
          <div className="mt-3 min-h-28 border-t border-white/25 pt-3 sm:mt-8 sm:min-h-40 sm:pt-5" aria-live={answer ? "polite" : "off"}>
            {said ? (
              <>
                <p className={cn("text-3xl font-bold", !said.ok && "text-[#FFB9B4]")}>{said.ok ? "That works." : "No."}</p>
                <p className="mt-1 max-w-md text-lg sm:text-xl 3xl:text-2xl">{said.text}</p>
                {answer && (
                  <p className="mt-3 text-white/75">
                    {tries} {tries === 1 ? "try" : "tries"}, 0 clashes{tries >= 5 ? ". Still in one piece." : "."}
                  </p>
                )}
              </>
            ) : (
              <p className="text-lg text-white/85 sm:text-xl">
                {lifted ? `You are holding ${subjectOf(lifted.lesson)}. Where should it go?`
                  : phase === "fly" && DEMO ? `Moving ${subjectOf(DEMO.block.lesson)}.`
                  : phase === "rest" ? "Watch one lesson try." : "Your turn. Pick up a lesson."}
              </p>
            )}
          </div>
        </div>

        <div data-view="" className="-mx-5 overflow-x-auto px-5 pb-2 [--slot:2.2rem] sm:mx-0 sm:px-0 sm:[--slot:min(3.6rem,6.6svh)] xl:[--slot:clamp(3.6rem,8.6svh,8.5rem)]">
          <div
            className="grid min-w-[44rem] gap-1"
            style={{ gridTemplateColumns: "3.2rem repeat(5, minmax(0, 1fr))", gridTemplateRows: `1.75rem repeat(${HOURS}, minmax(var(--slot), 1fr))` }}
          >
            {DAY_NAMES.map((d, i) => <div key={d} className="font-medium text-white/85" style={{ gridColumn: i + 2, gridRow: 1 }}>{d}</div>)}
            {START_TIMES.map((t, h) => <div key={t} className="narrow pt-1 text-sm 3xl:text-lg text-white/75" style={{ gridColumn: 1, gridRow: h + 2 }}>{t}</div>)}
            {DAY_NAMES.map((dayName, day) => START_TIMES.map((time, h) => {
              const hour = h + 1;
              const here = taken.get(`${day}.${hour}`);
              if (here === "covered") return null;
              const place = { gridColumn: day + 2, gridRow: `${hour + 1} / span ${here ? here.length : 1}` };
              const drop = {
                onDragOver: (e: React.DragEvent) => e.preventDefault(),
                onDrop: (e: React.DragEvent) => { e.preventDefault(); put(lifted, day, hour); },
              };
              if (!here) {
                return (
                  <button
                    key={`${day}.${hour}`}
                    type="button"
                    style={place}
                    disabled={!lifted}
                    aria-label={`Move it to ${dayName} at ${time}`}
                    onClick={() => put(lifted, day, hour)}
                    {...drop}
                    className={cn("on-dark rounded-sm border border-white/15", phase === "no" && !answer && DEMO?.clash.day === day && DEMO.clash.hour === hour && "border-[#FFB9B4]", "enabled:border-dashed enabled:border-white/60 enabled:hover:bg-white/15")}
                  />
                );
              }
              return (
                <button
                  key={`${day}.${hour}`}
                  type="button"
                  style={place}
                  draggable
                  aria-pressed={held === here.id}
                  aria-label={`${subjectOf(here.lesson)}, ${dayName} at ${time}`}
                  data-demo={DEMO?.block.id === here.id ? "" : undefined}
                  onDragStart={() => { takeOver(); setHeld(here.id); setAnswer(null); }}
                  onClick={() => {
                    takeOver();
                    if (lifted && lifted.id !== here.id) put(lifted, day, hour);
                    else { setHeld(held === here.id ? null : here.id); setAnswer(null); }
                  }}
                  {...drop}
                  className={cn(
                    "on-dark flex cursor-grab flex-col overflow-hidden rounded-sm px-2 py-1.5 3xl:px-3 3xl:py-2.5 text-left text-ink",
                    DEMO?.block.id === here.id && (phase === "fly" || phase === "no") && "relative z-10 shadow-[0_12px_24px_-6px_rgb(0_0_0/0.55)] ring-2",
                    DEMO?.block.id === here.id && (phase === "fly" ? "ring-white" : phase === "no" && "no ring-[#FFB9B4]"),
                    here.lesson[3] === "P" ? "bg-[#A9CABE]" : "bg-[#E3EFEB]",
                    here.lesson[3] === "T" && "bg-white",
                    held === here.id && "-translate-y-1 shadow-[0_12px_24px_-6px_rgb(0_0_0/0.55)] ring-2 ring-white",
                  )}
                >
                  <span className="line-clamp-2 text-[13px] 3xl:text-lg font-semibold leading-tight">{subjectOf(here.lesson)}</span>
                  <span className={cn("narrow mt-auto truncate text-xs text-ink-soft 3xl:text-base", here.length === 1 && "max-sm:hidden")}>
                    {here.length > 1 ? `${roomOf(here.lesson)} · two halves` : teacherOf(here.lesson).split(" ").at(-1)}
                  </span>
                </button>
              );
            }))}
          </div>
        </div>
      </div>
      </div>
    </section>
  );
}
