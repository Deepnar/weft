"use client";

import Link from "next/link";
import { useAuth } from "@/lib/auth";
import { homeFor } from "@/lib/roles";
import { REPO } from "@/lib/site";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";

const LINKS = [["How it works", "/#loom"], ["Guide", "/guide"], ["Questions", "/questions"]] as const;

export function SiteNav() {
  const { me } = useAuth();
  return (
    <header className="sticky top-0 z-30 border-b bg-surface">
      <a href="#content" className="sr-only z-50 rounded-md bg-primary px-4 py-2 font-medium text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4">Skip to content</a>
      <div className="flex h-16 items-center gap-1 px-5 sm:px-10">
        <Link href="/" aria-label="Weft, start page" className="mr-6 flex"><Logo /></Link>
        <nav aria-label="Main" className="hidden items-center md:flex">
          {LINKS.map(([label, href]) => <Link key={href} href={href} className="rounded-md px-3 py-2 font-medium text-ink-soft hover:bg-canvas hover:text-ink">{label}</Link>)}
          <a href={REPO} className="rounded-md px-3 py-2 font-medium text-ink-soft hover:bg-canvas hover:text-ink">GitHub</a>
        </nav>
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          {me ? (
            <Button asChild><Link href={homeFor(me.role)}>Open {me.college}</Link></Button>
          ) : (
            <>
              <Button asChild variant="ghost"><Link href="/login">Sign in</Link></Button>
              <Button asChild><Link href="/sign-up"><span className="sm:hidden">Sign up</span><span className="hidden sm:inline">Create your college</span></Link></Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
