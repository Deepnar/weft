"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/utils";

export function CopyCode({ code, className }: { code: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className={cn("relative rounded-lg border bg-surface", className)}>
      <pre tabIndex={0} className="overflow-x-auto py-4 pl-5 pr-16 font-[ui-monospace,monospace] text-sm leading-relaxed"><code>{code}</code></pre>
      <button
        type="button"
        aria-label={copied ? "Copied" : "Copy"}
        onClick={() => navigator.clipboard.writeText(code).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800); })}
        className="absolute right-2 top-2 grid h-10 w-10 place-items-center rounded-md bg-surface text-ink-soft hover:bg-canvas hover:text-ink"
      >
        {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
      </button>
    </div>
  );
}
