"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useMotion } from "./motion";
import { BigLink } from "./parts";

/** Widths that make each line exactly as long as the others, like cloth between its edges. */
const LINES = [
  { text: "Every class.", stretch: 93 },
  { text: "One plan.", stretch: 125 },
  { text: "No clashes.", stretch: 100.5 },
];
const THREADS = 13;
const DYES = ["#8DB9AA", "#A9CABE", "#6FA593", "#BDD6CD"];

interface Box { x: number; y: number; width: number; height: number; odd: number }
interface Thread { bend: number; speed: number; at: number }

/**
 * The letters are the warp: each thread passes over one and under the next, and
 * its neighbour does the opposite. The threads can be plucked: a pointer that
 * crosses one pulls it, and it swings back.
 */
export function Hero() {
  const area = useRef<HTMLDivElement>(null);
  const motion = useMotion();
  const [size, setSize] = useState({ width: 1400, height: 500 });
  const [letters, setLetters] = useState<Box[]>([]);

  useEffect(() => {
    const el = area.current!;
    const measure = () => {
      const origin = el.getBoundingClientRect();
      setSize({ width: origin.width, height: origin.height });
      setLetters([...el.querySelectorAll<HTMLElement>("[data-letter]")].map((s) => {
        const box = s.getBoundingClientRect();
        return { x: box.x - origin.x, y: box.y - origin.y, width: box.width, height: box.height, odd: Number(s.dataset.letter) % 2 };
      }));
    };
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    // The letters keep moving until the font is there and the lines have stretched.
    document.fonts.ready.then(measure);
    el.addEventListener("animationend", measure);
    return () => { watch.disconnect(); el.removeEventListener("animationend", measure); };
  }, []);

  const y = (i: number) => ((i + 0.5) / THREADS) * size.height;
  const path = (i: number, bend = 0, at = size.width / 2) => `M0 ${y(i)} Q${at} ${y(i) + 2 * bend} ${size.width} ${y(i)}`;

  useEffect(() => {
    const el = area.current;
    if (!el || !motion) return;
    const threads: Thread[] = Array.from({ length: THREADS }, () => ({ bend: 0, speed: 0, at: 0 }));
    const paths = Array.from({ length: THREADS }, (_, i) => el.querySelectorAll(`[data-thread="${i}"]`));
    let frame = 0;
    let before: number | null = null;
    const swing = () => {
      let moving = false;
      threads.forEach((t, i) => {
        if (!t.bend && !t.speed) return;
        t.speed = (t.speed - 0.16 * t.bend) * 0.93;
        t.bend += t.speed;
        if (Math.abs(t.bend) < 0.1 && Math.abs(t.speed) < 0.1) t.bend = t.speed = 0;
        else moving = true;
        for (const p of paths[i]) p.setAttribute("d", path(i, t.bend, t.at));
      });
      frame = moving ? requestAnimationFrame(swing) : 0;
    };
    const move = (e: PointerEvent) => {
      const box = el.getBoundingClientRect();
      const now = e.clientY - box.top;
      if (before != null) {
        threads.forEach((t, i) => {
          if ((before! - y(i)) * (now - y(i)) > 0 || before === now) return;
          t.at = e.clientX - box.left;
          t.speed = Math.max(-9, Math.min(9, (now - before!) * 0.5));
        });
        frame ||= requestAnimationFrame(swing);
      }
      before = now;
    };
    const leave = () => { before = null; };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [motion, size]);

  const layer = (over: boolean) => (
    <svg aria-hidden className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" viewBox={`0 0 ${size.width} ${size.height}`}>
      {over && (
        <defs>
          {[0, 1].map((odd) => (
            <mask key={odd} id={`over-${odd}`} maskUnits="userSpaceOnUse" x="0" y="-60" width={size.width} height={size.height + 120}>
              {letters.filter((l) => l.odd === odd).map((l) => (
                <rect key={`${l.x}.${l.y}`} x={l.x} y={l.y} width={l.width} height={l.height} fill="#fff" />
              ))}
            </mask>
          ))}
        </defs>
      )}
      {Array.from({ length: THREADS }, (_, i) => (
        <g key={i} mask={over ? `url(#over-${i % 2})` : undefined}>
          <path
            data-thread={i}
            d={path(i)}
            fill="none"
            stroke={DYES[i % DYES.length]}
            strokeWidth={Math.max(3, size.height / 62)}
            pathLength={1}
            className="thread-in"
            style={{ animationDelay: `${250 + i * 70}ms`, "--from": i % 2 ? -1 : 1 } as React.CSSProperties}
          />
        </g>
      ))}
    </svg>
  );

  return (
    <section className="overflow-hidden">
      <div ref={area} className="relative isolate touch-pan-y py-[3vh]">
        {layer(false)}
        <h1 className="big relative px-5 text-ink [--edge:1.25rem] sm:px-10 sm:[--edge:2.5rem]" style={{ fontSize: "min(calc((100vw - 2 * var(--edge)) / 7.03), 25.5svh)" }}>
          {LINES.map((l, i) => (
            <span key={l.text} className="stretch-in block w-max" style={{ fontStretch: `${l.stretch}%`, animationDelay: `${i * 90}ms` }}>
              {l.text.split(" ").map((word, w) => (
                <Fragment key={word}>
                  {w > 0 && " "}
                  <span className="sr-only">{word} </span>
                  <span aria-hidden>
                    {[...word].map((letter, n) => <span key={n} data-letter={i + n + (w && l.text.indexOf(" "))} className="inline-block">{letter}</span>)}
                  </span>
                </Fragment>
              ))}
            </span>
          ))}
        </h1>
        {layer(true)}
      </div>
      <div className="grid gap-8 px-5 pb-16 pt-6 sm:px-10 md:grid-cols-[1fr_auto] md:items-end">
        <p className="max-w-xl text-lg leading-relaxed text-ink-soft sm:text-xl">
          Weft plans the timetables of a whole college together: every class, teacher, room and lab. You choose
          between complete plans, and publish the one you like.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <BigLink href="/sign-up">Create your college</BigLink>
          <Link href="#loom" className="link px-3 py-3 text-lg">See it work</Link>
        </div>
      </div>
    </section>
  );
}
