/** How a timetable's place in its life is shown. */
export const STATUS: Record<string, { label: string; tone: "success" | "info" | "neutral" }> = {
  DRAFT: { label: "Draft", tone: "neutral" },
  SELECTED: { label: "Shortlisted", tone: "info" },
  PUBLISHED: { label: "Published", tone: "success" },
  ARCHIVED: { label: "Replaced", tone: "neutral" },
};

export const rowTitle = (i: { class_label: string | null; id: number }) => i.class_label ?? `Timetable ${i.id}`;
