/** Models like typographic hyphens and narrow spaces; plain ones keep parsing and matching simple. */
export function normalizeText(s: string): string {
  return s
    .replace(/[\u2010-\u2012\u2212]/g, "-")
    .replace(/[\u00a0\u2007-\u200a\u202f]/g, " ")
    .replace(/[\u200b\u2060\ufeff]/g, "");
}
