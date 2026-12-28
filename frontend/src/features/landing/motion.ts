"use client";

import { useEffect, useRef, useSyncExternalStore, type RefObject } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

/** False while the page is being rendered on the server and for people who asked for less motion. */
export function useMotion(): boolean {
  return useSyncExternalStore(
    (changed) => {
      const media = window.matchMedia(QUERY);
      media.addEventListener("change", changed);
      return () => media.removeEventListener("change", changed);
    },
    () => !window.matchMedia(QUERY).matches,
    () => false,
  );
}

/**
 * How far a tall section has been scrolled through, from 0 to 1. The markup is
 * always written in its finished state, so a page without motion or script
 * still says everything. ``lead`` starts it that share of a screen early.
 */
export function useScrolled(ref: RefObject<HTMLElement | null>, onScroll: (progress: number) => void, lead = 0) {
  const motion = useMotion();
  const latest = useRef(onScroll);
  latest.current = onScroll;
  useEffect(() => {
    if (!motion) return;
    let frame = 0;
    const read = () => {
      frame = 0;
      const box = ref.current?.getBoundingClientRect();
      if (!box) return;
      const early = lead * window.innerHeight;
      const room = box.height - window.innerHeight + early;
      latest.current(Math.min(1, Math.max(0, (early - box.top) / Math.max(room, 1))));
    };
    const ask = () => { frame ||= requestAnimationFrame(read); };
    read();
    window.addEventListener("scroll", ask, { passive: true });
    window.addEventListener("resize", ask);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", ask);
      window.removeEventListener("resize", ask);
    };
  }, [motion, ref, lead]);
}
