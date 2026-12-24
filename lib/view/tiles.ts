/** The docket's grid. */
export const TILES =
  "grid grid-flow-dense grid-cols-2 gap-3 md:gap-4 lg:grid-cols-6";

/** Tile widths in sixths of the row on desktop, repeating. */
const PATTERN = [3, 3, 2, 2, 2, 4, 2, 2, 2, 2, 2, 4, 2, 2, 2];
const WIDE: Record<number, string> = {
  2: "lg:col-span-2",
  3: "lg:col-span-3",
  4: "lg:col-span-4",
  6: "lg:col-span-6",
};

/** Widths for this many tiles, stretching the last ones so no row has a hole. */
export function layOut(count: number) {
  const widths = Array.from(
    { length: count },
    (_, i) => PATTERN[i % PATTERN.length]!,
  );
  const used = widths.reduce((sum, w) => sum + w, 0) % 6;
  if (used) widths[count - 1] = widths[count - 1]! + 6 - used;
  // Two columns on phones: wide tiles take both, and so does one left alone.
  let half = false;
  return widths.map((w, i) => {
    const next = widths[i + 1];
    const alone = !half && (next === undefined || next > 2);
    const full = w > 2 || alone;
    half = full ? false : !half;
    return {
      wide: w > 2,
      className: `${full ? "col-span-2" : ""} ${WIDE[w] ?? "lg:col-span-6"}`,
    };
  });
}
