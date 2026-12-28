/** The subject colours. Tiles use a pale wash of the dye with ink text on top,
 * so contrast never depends on which dye a subject gets. */
export const DYES = [
  "#5B73A8", "#B99546", "#4E8A74", "#B0686A", "#85658F", "#6E9DB3",
  "#B5805A", "#8A9A5B", "#B98699", "#4F8792", "#6C7A88", "#8F7A62",
] as const;

export const wash = (dye: string) => `color-mix(in srgb, ${dye} 15%, white)`;

/**
 * One dye per subject, in subject order. A class keeps the same colours on its
 * grid, its day list and in print, and two of its subjects only share a dye once
 * all twelve are used.
 */
export function dyeFor(subjectIds: Iterable<number | null | undefined>): (id: number | null | undefined) => string {
  const order = [...new Set(subjectIds)].filter((id): id is number => id != null).sort((a, b) => a - b);
  const index = new Map(order.map((id, i) => [id, DYES[i % DYES.length]]));
  return (id) => (id != null && index.get(id)) || "#8E9AA3";
}
