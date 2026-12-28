import type { Metadata } from "next";

export const metadata: Metadata = { title: "Sign in", description: "Sign in to see your week, or to plan the timetables of your college." };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
