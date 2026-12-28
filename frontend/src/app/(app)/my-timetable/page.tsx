import type { Metadata } from "next";
import { MyWeek } from "@/features/timetable/MyWeek";

export const metadata: Metadata = { title: "My week" };

export default function MyTimetablePage() {
  return <MyWeek role="student" />;
}
