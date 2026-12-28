import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-md px-6 pt-32">
      <h1 className="display text-3xl">This page does not exist</h1>
      <p className="mb-6 mt-2 text-ink-soft">The address may be old or mistyped.</p>
      <Button asChild><Link href="/">Go to the start page</Link></Button>
    </main>
  );
}
