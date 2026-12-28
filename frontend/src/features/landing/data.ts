import plan from "./fernhill.json";

/** The plan made by scripts/landing_week.py. Nothing on the landing page is mocked up. */
export type Part = [subject: number, teacher: number, room: number];
export type Lesson = [classAt: number, day: number, hour: number, kind: "L" | "T" | "P", parts: Part[]];

export const CLASSES = plan.classes;
export const TEACHERS = plan.teachers;
export const ROOMS = plan.rooms;
export const SUBJECTS = plan.subjects;
export const OPTIONS = plan.options as unknown as Lesson[][];

export const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
export const START_TIMES = ["09:00", "10:00", "11:00", "12:00", "14:00", "15:00", "16:00"];
const END_TIMES = ["10:00", "11:00", "12:00", "13:00", "15:00", "16:00", "17:00"];
export const HOURS = START_TIMES.length;

const cells = OPTIONS.map((lessons) => new Map(lessons.map((l) => [`${l[0]}.${l[1]}.${l[2]}`, l])));
export const lessonAt = (option: number, classAt: number, day: number, hour: number) =>
  cells[option].get(`${classAt}.${day}.${hour}`);

const names = (parts: Part[], at: 0 | 1 | 2, list: string[]) => [...new Set(parts.map((p) => list[p[at]]))].join(" and ");
export const subjectOf = (l: Lesson) => names(l[4], 0, SUBJECTS);
export const teacherOf = (l: Lesson) => names(l[4], 1, TEACHERS);
export const roomOf = (l: Lesson) => names(l[4], 2, ROOMS);

/** What tells two whole plans apart, counted from their lessons. */
export function facts(lessons: Lesson[]) {
  const classDays = new Map<string, number[]>();
  const teacherDays = new Map<string, Set<number>>();
  for (const [c, day, hour, , parts] of lessons) {
    classDays.set(`${c}.${day}`, [...(classDays.get(`${c}.${day}`) ?? []), hour]);
    for (const [, t] of parts) teacherDays.set(`${t}.${day}`, (teacherDays.get(`${t}.${day}`) ?? new Set()).add(hour));
  }
  const gaps = (hours: number[]) => Math.max(...hours) - Math.min(...hours) + 1 - hours.length;
  const total = (days: number[][]) => days.reduce((sum, hours) => sum + gaps(hours), 0);
  const days = [...classDays.values()];
  return {
    classGaps: total(days),
    teacherGaps: total([...teacherDays.values()].map((s) => [...s])),
    morningsOnly: days.filter((hours) => Math.max(...hours) <= 4).length,
    lastEnd: END_TIMES[Math.max(...lessons.map((l) => l[2])) - 1],
  };
}

/** A lesson and every hour it lasts. Labs stay in one piece. */
export interface Block {
  id: number;
  day: number;
  hour: number;
  length: number;
  lesson: Lesson;
}

export function blocksOf(classAt: number): Block[] {
  const blocks: Block[] = [];
  for (const lesson of OPTIONS[0].filter((l) => l[0] === classAt)) {
    const last = blocks.at(-1);
    if (last && lesson[3] === "P" && last.day === lesson[1] && last.hour + last.length === lesson[2]
        && JSON.stringify(last.lesson[4]) === JSON.stringify(lesson[4])) last.length += 1;
    else blocks.push({ id: blocks.length, day: lesson[1], hour: lesson[2], length: 1, lesson });
  }
  return blocks;
}

/** Why a lesson cannot go there, in the order a person would notice, or null. */
export function refusal(classAt: number, blocks: Block[], moving: Block, day: number, hour: number): string | null {
  const what = subjectOf(moving.lesson);
  if (hour + moving.length - 1 > HOURS) return `${what} takes ${moving.length} hours, and the day is over before it would be.`;
  const hours = Array.from({ length: moving.length }, (_, i) => hour + i);
  const mine = blocks.find((b) => b.id !== moving.id && b.day === day && hours.some((h) => h >= b.hour && h < b.hour + b.length));
  if (mine) return `${CLASSES[classAt]} already has ${subjectOf(mine.lesson)} then.`;
  for (const other of OPTIONS[0]) {
    if (other[0] === classAt || other[1] !== day || !hours.includes(other[2])) continue;
    for (const [, teacher, room] of moving.lesson[4]) {
      if (other[4].some((p) => p[1] === teacher)) return `${TEACHERS[teacher]} is teaching ${CLASSES[other[0]]} then.`;
      if (other[4].some((p) => p[2] === room)) return `${CLASSES[other[0]]} is in room ${ROOMS[room]} then.`;
    }
  }
  if (moving.lesson[3] === "L" && blocks.some((b) => b.id !== moving.id && b.day === day && b.lesson[3] === "L"
      && b.lesson[4][0][0] === moving.lesson[4][0][0])) return `${what} is already on ${DAY_NAMES[day]}, and this college wants it on different days.`;
  return null;
}
