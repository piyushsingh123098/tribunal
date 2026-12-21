import type { Fact } from "@/lib/data/pack";
import { normalizeText } from "./text";

/**
 * Words that say what kind of figure a number is. "Forward P/E of 18.3x" is
 * wrong when the pack's 18.3x is trailing, even though the number is right.
 */
type Axis = "horizon" | "comparison" | "period" | "basis";
type Qualifier = { axis: Axis; value: string; text: string };
export type QualifierMismatch = { text: string; expected: string };

const TERMS: { axis: Axis; value: string; re: RegExp }[] = [
  {
    axis: "horizon",
    value: "forward",
    re: /\bforward\b(?=[^.,;]{0,20}\b(?:P\/?E|P\/B|EV|price|earnings|multiples?|valuation))|\bNTM\b/i,
  },
  { axis: "horizon", value: "trailing", re: /\btrailing\b|\bTTM\b/i },
  {
    axis: "comparison",
    value: "quarter-on-quarter",
    re: /\bQoQ\b|\bq-o-q\b|\bquarter[- ](?:over|on|to)[- ]quarter\b|\bsequential(?:ly)?\b/i,
  },
  {
    axis: "comparison",
    value: "year-on-year",
    re: /\bYoY\b|\by-o-y\b|\byear[- ](?:over|on)[- ]year\b/i,
  },
  {
    axis: "comparison",
    value: "year-to-date",
    re: /\bYTD\b|\byear[- ]to[- ]date\b/i,
  },
  {
    axis: "period",
    value: "quarter",
    re: /\bQ[1-4](?:\b|(?=FY))|\bquarter(?:ly)?\b(?![- ](?:over|on|to)[- ]quarter)/i,
  },
  {
    axis: "period",
    value: "full year",
    re: /(?<!Q[1-4]\s?)\bFY\s?\d{2}\b|\bFY-(?:on|over|to)-FY\b|\bfull[- ]year\b|\bfiscal year\b|\bannual\b/i,
  },
  { axis: "basis", value: "average", re: /\baverage\b/i },
  { axis: "basis", value: "period-end", re: /\bperiod[- ]end\b/i },
];

/** The pack never has these unless a headline or note says so, number or not. */
const NEEDS_BACKING = new Set([
  "forward",
  "quarter-on-quarter",
  "year-to-date",
]);
const NEGATED =
  /\b(?:no|not|never|without|lacks?|lacking|missing|unavailable)\b/i;

const CLAUSE_BREAK =
  /[,;()]|\.\s|\s[-–—]\s|\b(?:and|while|whereas|but|versus|vs|than|though|although|despite|with|against|compared)\b/gi;

/** Split into clauses, keeping where each starts. */
function clauses(text: string): { at: number; text: string }[] {
  const out: { at: number; text: string }[] = [];
  let start = 0;
  for (const m of text.matchAll(CLAUSE_BREAK)) {
    out.push({ at: start, text: text.slice(start, m.index) });
    start = m.index + m[0].length;
  }
  return [...out, { at: start, text: text.slice(start) }];
}

function qualifiersIn(clause: string): Qualifier[] {
  return TERMS.flatMap(({ axis, value, re }) => {
    const m = re.exec(clause);
    return m ? [{ axis, value, text: m[0] }] : [];
  });
}

/**
 * Qualifiers in the clause around position `at`. None when the text pairs lists
 * up with "respectively": the nearest wording then belongs to another number.
 */
export function qualifiersAt(input: string, at: number): Qualifier[] {
  if (/\brespectively\b/i.test(input)) return [];
  const clause = clauses(normalizeText(input)).findLast((c) => c.at <= at);
  return clause ? qualifiersIn(clause.text) : [];
}

const q = (axis: Axis, value: string): Qualifier => ({
  axis,
  value,
  text: value,
});

/** What the pack says about a fact, from its fixed ID and its label. */
export function factQualifiers(f: Pick<Fact, "id" | "label">): Qualifier[] {
  switch (f.id) {
    case "F7":
      return [q("horizon", "trailing")];
    case "F17":
    case "F18":
      return [q("comparison", "year-on-year"), q("period", "quarter")];
    case "F34":
    case "F35":
      return [q("comparison", "year-on-year"), q("period", "full year")];
    case "F19":
    case "F20":
    case "F21":
      return [q("comparison", f.label)]; // "1-year return"
    case "F29":
    case "F30":
      return qualifiersIn(f.label).filter((x) => x.axis === "basis");
    default:
      return [];
  }
}

/** A 1-year price return may loosely be called year-on-year. */
const agrees = (claim: Qualifier, source: Qualifier) =>
  claim.value === source.value ||
  (claim.value === "year-on-year" && source.value === "1-year return");

/**
 * How a number's own wording contradicts every source it could have come from.
 * One agreeing source is enough, and silence on either side is not a conflict.
 */
export function qualifierConflicts(
  claim: Qualifier[],
  sources: Qualifier[][],
): QualifierMismatch[] {
  const conflictsWith = (source: Qualifier[]) =>
    source.flatMap((s): QualifierMismatch[] => {
      const said = claim.filter((c) => c.axis === s.axis);
      return said.length && !said.some((c) => agrees(c, s))
        ? [{ text: said[0]!.text, expected: s.value }]
        : [];
    });
  const all = sources.map(conflictsWith);
  return all.some((c) => c.length === 0) ? [] : (all[0] ?? []);
}

/** "Forward P/E", "QoQ" or "YTD" that no cited headline or pack note uses. */
export function unbackedQualifiers(
  text: string,
  backing: string[],
): QualifierMismatch[] {
  const backed = new Set(
    backing.flatMap((b) => qualifiersIn(normalizeText(b))).map((x) => x.value),
  );
  return clauses(normalizeText(text))
    .filter((c) => !NEGATED.test(c.text))
    .flatMap((c) => qualifiersIn(c.text))
    .filter((x) => NEEDS_BACKING.has(x.value) && !backed.has(x.value))
    .map((x) => ({
      text: x.text,
      expected:
        x.value === "forward"
          ? "trailing"
          : x.value === "year-to-date"
            ? "1-year return"
            : "year-on-year",
    }));
}
