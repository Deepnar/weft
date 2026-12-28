"use client";

import { LooseThread } from "@/components/LooseThread";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <LooseThread narrow="Something" wide="snapped" text="This page stopped working. Nothing you saved is lost.">
      <Button size="lg" onClick={reset}>Try again</Button>
    </LooseThread>
  );
}
