import type { Metadata } from "next";

export const metadata: Metadata = { title: "Create your college", description: "Free, without a card. Start with an example college of 18 classes, or bring your own lists." };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
