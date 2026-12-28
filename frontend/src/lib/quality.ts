import type { Quality } from "./types";

type Item = Quality["items"][number];

const hours = (n: number) => `${n} ${n === 1 ? "hour" : "hours"}`;

/** Each measure as a person would say it. */
const SAY: Record<string, { title: string; text: (v: Item["value"]) => string }> = {
  student_idle_hours: {
    title: "Free hours between classes",
    text: (v) => (Number(v) === 0 ? "None" : `${hours(Number(v))} a week`),
  },
  days_without_lunch: {
    title: "Lunch",
    text: (v) => (Number(v) === 0 ? "Kept every day" : `Missed on ${v} ${v === 1 ? "day" : "days"}`),
  },
  day_difference: {
    title: "Longest and shortest day",
    text: (v) => (Number(v) === 0 ? "Equal" : `${hours(Number(v))} apart`),
  },
  latest_finish: { title: "Latest finish", text: (v) => String(v ?? "Not known") },
  teacher_idle_hours: {
    title: "Teachers' free hours",
    text: (v) => (Number(v) === 0 ? "None" : `${hours(Number(v))} in total`),
  },
};

export const measureTitle = (key: string) => SAY[key]?.title ?? key.replaceAll("_", " ");
export const measureText = (item: Item) => SAY[item.key]?.text(item.value) ?? String(item.value ?? "");

export const measure = (quality: Quality | null | undefined, key: string) =>
  quality?.items.find((i) => i.key === key)?.value ?? null;

/** Adds a numeric measure over many timetables. */
export const total = (all: (Quality | null | undefined)[], key: string) =>
  all.reduce((sum, q) => sum + Number(measure(q, key) ?? 0), 0);

/** The latest "HH:MM" among many timetables. */
export const latest = (all: (Quality | null | undefined)[]) =>
  all.map((q) => measure(q, "latest_finish")).filter((v): v is string => typeof v === "string").sort().at(-1) ?? null;
