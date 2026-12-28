import type { Metadata } from "next";
import { ProtectedShell } from "@/components/ProtectedShell";

// Empty to a visitor who is not signed in, so not something to find.
export const metadata: Metadata = { robots: { index: false } };

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <ProtectedShell>{children}</ProtectedShell>;
}
