"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { homeFor, mayOpen } from "@/lib/roles";
import { ErrorBanner } from "@/components/ui/error-banner";
import { ConfirmEmail } from "./ConfirmEmail";
import { Topbar } from "./layout/topbar";

/**
 * The frame around every signed-in page. It lives in the layout, so it stays
 * mounted while pages change. The API decides who may do what; this only sends
 * people to a page that makes sense for them.
 */
export function ProtectedShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { status, me, retry } = useAuth();
  const allowed = me ? mayOpen(me.role, pathname) : false;

  useEffect(() => {
    if (status === "signed-out") router.replace("/login");
    else if (me && !allowed) router.replace(homeFor(me.role));
  }, [status, me, allowed, router]);

  if (status === "unreachable") {
    return (
      <div className="mx-auto max-w-lg p-6 pt-24">
        <ErrorBanner message="The server is not answering. Check that it is running, then try again." onRetry={retry} />
      </div>
    );
  }
  if (!me || !allowed) return <div className="min-h-screen" aria-busy="true" aria-label="Loading" />;

  return (
    <div className="min-h-screen">
      <a
        href="#content"
        className="sr-only z-50 rounded-md bg-primary px-4 py-2 font-medium text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to content
      </a>
      <Topbar />
      <main id="content" className="mx-auto max-w-[1320px] px-4 pb-20 pt-10 sm:px-8 print:max-w-none print:p-0">
        <ConfirmEmail />
        {children}
      </main>
    </div>
  );
}
