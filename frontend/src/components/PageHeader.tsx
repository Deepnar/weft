"use client";

import { useEffect, useRef } from "react";

/** Page title, one sentence of context, and the page's actions. */
export function PageHeader({ title, children, actions }: {
  title: React.ReactNode;
  children?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  // The tab takes the heading's text, which for many pages is only known once loaded.
  useEffect(() => {
    const text = heading.current && document.createTreeWalker(heading.current, NodeFilter.SHOW_TEXT).nextNode()?.nodeValue;
    if (text) document.title = `${text} | Weft`;
  }, [title]);
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-4 print:hidden">
      <div className="min-w-0">
        <h1 ref={heading} className="display text-3xl">{title}</h1>
        {children && <p className="mt-1.5 max-w-2xl text-ink-soft">{children}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}
