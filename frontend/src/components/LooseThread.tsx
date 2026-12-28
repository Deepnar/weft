import { Logo } from "@/components/Logo";
import { TwoWidths } from "@/features/landing/parts";
import Link from "next/link";

/** For a page that is missing or broke: the cloth has come undone at one end. */
export function LooseThread({ narrow, wide, text, children }: { narrow: string; wide: string; text: string; children: React.ReactNode }) {
  return (
    <main className="flex min-h-svh flex-col overflow-hidden">
      <Link href="/" aria-label="Weft, start page" className="m-5 self-start sm:m-10"><Logo /></Link>
      <svg aria-hidden viewBox="0 0 1200 170" preserveAspectRatio="xMinYMid slice" className="h-32 w-full sm:h-44" fill="none" strokeWidth="15">
        {Array.from({ length: 11 }, (_, i) => <path key={i} stroke="#7FBBA8" d={`M${20 + i * 40} 8V${150 - (i % 3) * 6}`} />)}
        {[0, 1, 2, 3].map((r) => (
          <g key={r} stroke="#0C4A3E">
            {Array.from({ length: 12 }, (_, i) => (i + r) % 2 === 0 && <path key={i} d={`M${i * 40 - 11} ${30 + r * 34}h${i === 11 ? 20 : 62}`} />)}
          </g>
        ))}
        <path stroke="#0C4A3E" strokeLinecap="round" d="M440 98C560 98 600 20 700 40S800 160 900 130 990 30 1080 62" />
      </svg>
      <div className="px-5 pb-20 pt-8 sm:px-10">
        <TwoWidths as="h1" narrow={narrow} wide={wide} />
        <p className="mb-8 mt-6 max-w-xl text-lg text-ink-soft">{text}</p>
        {children}
      </div>
    </main>
  );
}
