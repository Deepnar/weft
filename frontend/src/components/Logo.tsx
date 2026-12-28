import { cn } from "@/lib/utils";

/** Four threads passing over and under each other. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("h-6 w-6", className)} aria-hidden>
      <g fill="#7FBBA8">
        <rect x="6" y="0" width="8" height="32" />
        <rect x="18" y="0" width="8" height="32" />
      </g>
      <g fill="#0C4A3E">
        <path d="M0 6h5v8H0zM15 6h17v8H15z" />
        <path d="M0 18h17v8H0zM27 18h5v8h-5z" />
      </g>
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      <span className="text-xl font-bold leading-none tracking-tight" style={{ fontStretch: "108%" }}>
        Weft
      </span>
    </span>
  );
}
