import Link from "next/link";
import { LogoMark } from "@/components/Logo";
import { CLASSES, lessonAt } from "@/features/landing/data";

const CELL = 40;
/** The part of the day that is nearly always full. */
const HOURS = 5;
const COLUMNS = 4 * HOURS;
const ROWS = 23;
const WEFT = ["#2A7462", "#4A9480", "#6FAF9C", "#1F6453", "#8FC7B5"];
const WARP = "#0A3F34";

interface Run { from: number; to: number; colour: string }

/** Four days of one class as coloured lengths of a single thread. Free hours keep the ground's colour. */
function runs(row: number): Run[] {
  const out: (Run & { what: number | null })[] = [];
  for (let c = 0; c < COLUMNS; c++) {
    const lesson = lessonAt(0, row % CLASSES.length, Math.floor(c / HOURS), (c % HOURS) + 1);
    const what = lesson ? lesson[4][0][0] : null;
    const last = out.at(-1);
    if (last?.what === what && c % HOURS) last.to = c + 1;
    else out.push({ from: c, to: c + 1, what, colour: what == null ? "#174F43" : WEFT[what % WEFT.length] });
  }
  return out;
}

/** The planned week of a college as cloth: hours are the warp, each class is one thread through it. */
function Weave() {
  return (
    <svg aria-hidden viewBox={`0 0 ${COLUMNS * CELL} ${ROWS * CELL}`} preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full">
      <defs>
        {/* Where a thread goes under, it bends into the shade. */}
        {([["down", { x2: 0, y2: 1 }], ["along", { x2: 1, y2: 0 }]] as const).map(([id, to]) => (
          <linearGradient key={id} id={id} x1="0" y1="0" {...to}>
            <stop offset="0" stopOpacity="0.5" /><stop offset="0.28" stopOpacity="0" />
            <stop offset="0.72" stopOpacity="0" /><stop offset="1" stopOpacity="0.5" />
          </linearGradient>
        ))}
      </defs>
      {Array.from({ length: COLUMNS }, (_, c) => <rect key={c} x={c * CELL + 6} y="0" width={CELL - 12} height={ROWS * CELL} fill={WARP} />)}
      {Array.from({ length: ROWS }, (_, r) => (
        <g key={r}>
          <g className={r % 2 ? "shuttle-left" : "shuttle-right"} style={{ animationDelay: `${r * 45}ms` }}>
            {runs(r).map((run) => (
              <rect key={run.from} x={run.from * CELL} y={r * CELL + 5} width={(run.to - run.from) * CELL} height={CELL - 10} fill={run.colour} />
            ))}
          </g>
          {Array.from({ length: COLUMNS }, (_, c) => (r + c) % 2 ? (
            <rect key={c} x={c * CELL - 6} y={r * CELL + 5} width={CELL + 12} height={CELL - 10} fill="url(#along)" />
          ) : (
            <g key={c}>
              <rect x={c * CELL + 6} y={r * CELL - 5} width={CELL - 12} height={CELL + 10} fill={WARP} />
              <rect x={c * CELL + 6} y={r * CELL - 5} width={CELL - 12} height={CELL + 10} fill="url(#down)" />
            </g>
          ))}
        </g>
      ))}
    </svg>
  );
}

/** The cloth with the maker's label sewn on. The label leads to the start page. */
export function Cloth({ className }: { className?: string }) {
  return (
    <header className={className}>
      <Weave />
      <Link
        href="/"
        aria-label="Weft, start page"
        className="sewn relative flex items-center gap-[0.35em] bg-canvas text-ink shadow-[0_10px_30px_-8px_rgb(0_0_0/0.55)]"
      >
        <LogoMark className="h-[0.82em] w-[0.82em]" />
        <span>
          <span className="big block" style={{ fontStretch: "125%" }}>Weft</span>
          <span className="mt-[0.7em] hidden whitespace-nowrap text-[0.19em] font-medium leading-none lg:block">100% timetable, 0% clashes</span>
        </span>
      </Link>
    </header>
  );
}
