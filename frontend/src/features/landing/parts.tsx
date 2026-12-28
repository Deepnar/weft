import Link from "next/link";
import { cn } from "@/lib/utils";

export function BigLink({ href, dark = false, children }: { href: string; dark?: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex min-h-12 items-center rounded-md px-6 text-lg font-semibold transition-colors",
        dark ? "bg-white text-primary hover:bg-accent" : "bg-primary text-white hover:bg-primary-hover",
      )}
    >
      {children}
    </Link>
  );
}

/** For a section that stays in place while it is scrolled through, below the bar. */
export const PINNED = "top-16 flex flex-col justify-center overflow-hidden pin:sticky pin:min-h-[calc(100svh-4rem)]";

/** Position of ``p`` between two moments, from 0 to 1. */
export const between = (p: number, from: number, to: number) => Math.min(1, Math.max(0, (p - from) / (to - from)));

/** Lets a word grow from the typeface's narrowest cut to its widest. */
export function stretch(el: HTMLElement | null, amount: number) {
  if (el) el.style.fontStretch = `${62 + 63 * amount}%`;
}

/** A heading in two widths: narrow, then as wide as the letters go. */
export function TwoWidths({ as: Heading = "h2", narrow, wide, wideRef, className }: { as?: "h1" | "h2"; narrow: string; wide: string; wideRef?: React.Ref<HTMLSpanElement>; className?: string }) {
  return (
    <Heading className={cn("big text-[clamp(1.75rem,8.9vw,2.6rem)] sm:text-[clamp(2.5rem,6.6vw,7rem)]", className)}>
      <span className="block" style={{ fontStretch: "68%" }}>{narrow} </span>
      <span ref={wideRef} className="block" style={{ fontStretch: "125%" }}>{wide}</span>
    </Heading>
  );
}
