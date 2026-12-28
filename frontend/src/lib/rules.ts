/** Every rule the planner knows, in words. Types missing here fall back to their name. */
export const RULES: Record<string, { title: string; help?: string }> = {
  NO_TEACHER_DOUBLE_BOOK: { title: "A teacher is in one place at a time" },
  NO_ROOM_DOUBLE_BOOK: { title: "A room holds one class at a time" },
  NO_GROUP_DOUBLE_BOOK: { title: "A class has one lesson at a time" },
  NO_CROSS_TIMETABLE_TEACHER_CONFLICT: { title: "Teachers are free of clashes with every published timetable" },
  NO_CROSS_TIMETABLE_ROOM_CONFLICT: { title: "Rooms are free of clashes with every published timetable" },
  NO_CROSS_TIMETABLE_GROUP_CONFLICT: { title: "Classes are free of clashes with every published timetable" },
  ROOM_REQUIREMENTS_MET: { title: "Labs are held in labs" },
  RESPECT_TEACHER_UNAVAILABILITY: { title: "Nobody teaches when they are away" },
  RESPECT_ROOM_BLACKOUT: { title: "Closed rooms are not used" },
  NO_TEACHING_IN_BREAK_SLOT: { title: "Breaks stay free" },
  LAB_ROTATION_COMPLETE: { title: "Every batch gets every lab" },
  SAME_SUBJECT_SAME_DAY: { title: "One lecture of a subject a day", help: "Labs and tutorials do not count." },
  MAX_ONE_LAB_PER_DAY: { title: "One lab session a day for each class" },
  CROSS_DEPT_DAILY_CAP: { title: "Limit lessons taught by other departments", help: "The limit is set on the Settings page." },
  ROOM_CAPACITY_SUFFICIENT: { title: "The room has a seat for every student" },
  FACULTY_MAX_HOURS_PER_DAY: { title: "Keep to each teacher's most hours a day" },
  FACULTY_MAX_HOURS_PER_WEEK: { title: "Keep to each teacher's most hours a week" },
  MAX_CONSECUTIVE_SAME_TEACHER: { title: "Most hours in a row with the same teacher" },
  MAX_DAILY_SUBJECTS: { title: "Most different subjects in a day" },
  SUBJECT_TIME_PREFERENCE: { title: "Keep a subject to certain hours" },
  ALLOW_FREE_LAST_SLOT: { title: "Keep the last hour of the day free" },
  TEACHER_YEAR_RESTRICTION: { title: "Keep a teacher to certain years" },
  LAB_BATCH_ROTATION: { title: "Hold labs on certain days" },
  HOLIDAY_CALENDAR: { title: "Keep holidays free" },
  EXAM_DATE_SEPARATION: { title: "Leave time between exams" },
  CONTIGUOUS_LAB_SLOTS: { title: "Keep a lab in one block" },
  TEACHER_PREFERS_MORNING: { title: "Teach in the morning" },
  AVOID_CONSECUTIVE_SAME_SUBJECT: { title: "Avoid the same subject twice in a row" },
  MINIMIZE_STUDENT_FREE_SLOTS: { title: "Avoid free hours for students" },
  MINIMIZE_TEACHER_FREE_SLOTS: { title: "Avoid free hours for teachers" },
  DISTRIBUTE_SUBJECTS_EVENLY: { title: "Spread each subject over the week" },
  BALANCE_TEACHER_LOAD: { title: "Even out each teacher's days" },
  ROOM_STABILITY: { title: "Keep a class in the same room" },
};

export function ruleTitle(type: string): string {
  const words = type.replaceAll("_", " ").toLowerCase();
  return RULES[type]?.title ?? words.charAt(0).toUpperCase() + words.slice(1);
}

/** What the checker says when a move is refused, in the words of the person moving it. */
const CLASHES: Record<string, string> = {
  NO_TEACHER_DOUBLE_BOOK: "The teacher has another class at that time.",
  NO_ROOM_DOUBLE_BOOK: "The room is taken at that time.",
  NO_GROUP_DOUBLE_BOOK: "The class already has a lesson at that time.",
  NO_CROSS_TIMETABLE_TEACHER_CONFLICT: "The teacher has another class at that time, in a published timetable.",
  NO_CROSS_TIMETABLE_ROOM_CONFLICT: "The room is taken at that time, in a published timetable.",
  NO_CROSS_TIMETABLE_GROUP_CONFLICT: "The class already has a lesson at that time, in a published timetable.",
  ROOM_REQUIREMENTS_MET: "The room does not suit this lesson.",
  RESPECT_TEACHER_UNAVAILABILITY: "The teacher is away at that time.",
  RESPECT_ROOM_BLACKOUT: "The room is closed at that time.",
  NO_TEACHING_IN_BREAK_SLOT: "That hour is a break.",
};

/** "NO_ROOM_DOUBLE_BOOK: room 1 already booked…" as a sentence. */
export function clashText(violation: string): string {
  const type = violation.match(/^([A-Z][A-Z_]+):/)?.[1];
  if (!type) return violation;
  return CLASHES[type] ?? `This breaks a rule: ${ruleTitle(type).toLowerCase()}.`;
}

/** Rules whose only setting is one number, with the value to start from. */
export const LIMITS: Record<string, number> = { MAX_CONSECUTIVE_SAME_TEACHER: 2, MAX_DAILY_SUBJECTS: 6 };
