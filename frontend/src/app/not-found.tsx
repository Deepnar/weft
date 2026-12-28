import type { Metadata } from "next";
import { LooseThread } from "@/components/LooseThread";
import { BigLink } from "@/features/landing/parts";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <LooseThread narrow="A loose" wide="thread" text="This page does not exist. The address may be old or mistyped.">
      <BigLink href="/">Go to the start page</BigLink>
    </LooseThread>
  );
}
