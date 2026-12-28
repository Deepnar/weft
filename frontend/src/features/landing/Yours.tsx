"use client";

import Link from "next/link";
import { useRef } from "react";
import { CopyCode } from "@/components/site/CopyCode";
import { cn } from "@/lib/utils";
import { useScrolled } from "./motion";
import { between, PINNED, stretch, TwoWidths } from "./parts";

const FACTS = [
  { tag: "Price", title: "Free", text: "No trial that ends, no card. The code is open under the MIT licence." },
  { tag: "Trackers", title: "Private", text: "Your college sees only itself. No advertising, no cookies." },
  { tag: "Lock-in", title: "Leave when you like", text: "Download everything as one file, or delete the college for good." },
  { tag: "Surprises", title: "Honest", text: "A lesson that does not fit is listed with the reason, never dropped quietly." },
];
const CUT = 74;
const COLUMNS = 15;
const ROWS = 8;

/** How far something has come, out of a count that runs through several of them. */
const share = (variable: string, at: number, speed = 1) => `clamp(0, (var(${variable}) - ${at}) * ${speed}, 1)`;

/** Four strings with a tag each. ``--cut`` counts those cut off, ``--cloth`` the rows woven afterwards. */
function Strings() {
  return (
    <svg aria-hidden viewBox="0 0 600 320" className="w-full" fontSize="24" fontWeight="700" textAnchor="middle">
      {Array.from({ length: COLUMNS }, (_, c) => (
        <rect key={c} x={c * 40 + 8} y="0" width="24" height="320" fill="#7FBBA8" style={{ transform: `translateY(calc((${share("--cloth", c % 4, 0.5)} - 1) * 330px))` }} />
      ))}
      {Array.from({ length: ROWS }, (_, r) => (
        <g key={r} fill="#0C4A3E" style={{ transform: `translateX(calc((1 - ${share("--cloth", r + 1)}) * ${r % 2 ? 610 : -610}px))` }}>
          {Array.from({ length: COLUMNS + 1 }, (_, c) => (c + r) % 2 === 0 && <rect key={c} x={c * 40 - 7} y={r * 40 + 8} width="54" height="24" />)}
        </g>
      ))}
      {FACTS.map((f, i) => {
        const x = 75 + i * 150;
        const gone = share("--cut", i);
        return (
          <g key={f.tag} stroke="#0C4A3E" strokeWidth="5">
            <path d={`M${x} 0V${CUT}`} style={{ transform: `translateY(calc(${gone} * -${CUT + 30}px))` }} />
            <g style={{ transformOrigin: `${x}px ${CUT}px`, transform: `translateY(calc(${gone} * ${gone} * 380px)) rotate(calc(${gone} * ${i % 2 ? -28 : 28}deg))` }}>
              <path d={`M${x} ${CUT}V178`} />
              <path d={`M${x - 66} 200l18 -22h96l18 22v44h-132z`} fill="#fff" strokeWidth="3" strokeLinejoin="round" />
              <text x={x} y="225" fill="#16212B" stroke="none">{f.tag}</text>
            </g>
          </g>
        );
      })}
    </svg>
  );
}

/** Every string attached is cut while scrolling. What is left becomes cloth. */
export function Yours() {
  const section = useRef<HTMLElement>(null);
  const wide = useRef<HTMLSpanElement>(null);
  useScrolled(section, (p) => {
    section.current?.style.setProperty("--cut", String(between(p, 0.05, 0.6) * FACTS.length));
    const cloth = between(p, 0.62, 0.88);
    section.current?.style.setProperty("--cloth", String(cloth * (ROWS + 1)));
    stretch(wide.current, cloth);
  }, 0.2);

  return (
    <section ref={section} style={{ "--cut": FACTS.length, "--cloth": ROWS + 1 } as React.CSSProperties} className="border-t pin:h-[360vh]">
      <div className={cn(PINNED, "px-5 py-16 pin:py-4 sm:px-10")}>
        <div className="grid gap-x-14 gap-y-5 [&>*]:min-w-0 lg:grid-cols-[minmax(0,6fr)_minmax(0,7fr)] lg:items-center">
          <div>
            <TwoWidths narrow="No strings." wide="Only threads" wideRef={wide} className="lg:text-[clamp(2.5rem,4.1vw,8rem)]" />
            <div className="mt-5 max-w-[min(60rem,95svh)] overflow-hidden max-lg:max-w-[min(26rem,34svh)] sm:mt-10"><Strings /></div>
          </div>
          <div>
            <dl className="grid gap-x-12 gap-y-3 sm:grid-cols-2 sm:gap-y-8">
              {FACTS.map((f, i) => (
                <div key={f.title} style={{ opacity: share("--cut", i + 0.3, 2.5), transform: `translateY(calc((1 - ${share("--cut", i + 0.3, 2.5)}) * 24px))` }}>
                  <dt className="text-lg font-bold sm:text-xl 3xl:text-3xl">{f.title}</dt>
                  <dd className="text-ink-soft sm:mt-1 sm:text-lg 3xl:text-2xl">{f.text}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-10 hidden border-t pt-6 lg:block">
              <h3 className="text-xl font-bold">Rather on your own computer?</h3>
              <p className="mt-1 text-lg text-ink-soft">
                With Docker, two lines start all of it. <Link href="/install" className="link">Step by step</Link>
              </p>
              <CopyCode className="mt-4" code={"curl -fsSLO https://raw.githubusercontent.com/Deepnar/weft/main/docker-compose.yml\ndocker compose up"} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
