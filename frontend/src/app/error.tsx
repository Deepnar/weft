"use client";

import { Button } from "@/components/ui/button";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto max-w-md px-6 pt-32">
      <h1 className="display text-3xl">This page stopped working</h1>
      <p className="mb-6 mt-2 text-ink-soft">Nothing you saved is lost. Try again, or go back.</p>
      <Button onClick={reset}>Try again</Button>
    </main>
  );
}
