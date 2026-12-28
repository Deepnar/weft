import type { Metadata } from "next";
import { MyWeek } from "@/features/timetable/MyWeek";

export const metadata: Metadata = { title: "My week" };

export default function MySchedulePage() {
  return <MyWeek role="teacher" />;
}
