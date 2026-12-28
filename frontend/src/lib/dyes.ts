/** The subject colours. Tiles use a pale wash of the dye with ink text on top,
 * so contrast never depends on which dye a subject gets. */
export const DYES = [
  "#3B5BA9", "#E0A81C", "#2E8B6F", "#C4474B", "#8A4F9E", "#4FA3C7",
  "#C66A2B", "#7C9A3A", "#D77A9B", "#1F7A8C", "#5D6D7E", "#8B6B4A",
] as const;

export const wash = (dye: string) => `color-mix(in srgb, ${dye} 17%, white)`;

/**
 * One dye per subject, in subject order. A class keeps the same colours on its
 * scarf, its grid and in print, and two of its subjects only share a dye once
 * all twelve are used.
 */
export function dyeFor(subjectIds: Iterable<number | null | undefined>): (id: number | null | undefined) => string {
  const order = [...new Set(subjectIds)].filter((id): id is number => id != null).sort((a, b) => a - b);
  const index = new Map(order.map((id, i) => [id, DYES[i % DYES.length]]));
  return (id) => (id != null && index.get(id)) || "#8E9AA3";
}
