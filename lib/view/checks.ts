import type { StepVerification } from "@/lib/agents/tribunal";
import type { Verification } from "@/lib/agents/verify";

/** What verification caught, in words a reader can follow. */
export type CheckNote = {
  text: string;
  outcome: "fixed" | "flagged" | "removed";
};
export type CheckStep = { step: string; notes: CheckNote[] };

const STEPS: Record<string, string> = {
  "bull.opening": "Bull, opening",
  "bear.opening": "Bear, opening",
  "bull.rebuttal": "Bull, rebuttal",
  "bear.rebuttal": "Bear, rebuttal",
  "judge.verdict": "Judge, verdict",
};

const NEWS = {
  not_supported: "A cited source doesn't say this",
  partly: "A cited source supports only part of this",
  unchecked: "Couldn't be checked against its source",
} as const;

// Reports from older prompt versions lack the newer lists.
const each = <T>(list: T[] | undefined, text: (x: T) => string) =>
  (list ?? []).map(text);

/** One line per problem in an answer. */
export function problems(v: Verification): string[] {
  return [
    ...each(
      v.unverified_numbers,
      (n) => `The number ${n.text} isn't in the data or the cited headlines.`,
    ),
    // The word itself stays off the screen.
    ...each(v.banned_terms, () => "Used advice wording, which is forbidden."),
    ...each(
      v.qualifier_mismatches,
      (m) => `Described ${m.text} wrongly: the figure is ${m.expected}.`,
    ),
    ...each(
      v.uncompared_words,
      (w) => `Said "${w.word}" without comparing it with anything.`,
    ),
    ...each(
      v.wrong_comparisons,
      (c) =>
        `Compared two figures the wrong way round: "${c.text}" (${c.now}).`,
    ),
    ...each(v.missing_valuation, () => "Gave no view on valuation."),
    ...each(
      v.momentum_factors,
      () => "Rested a decisive factor on price moves alone.",
    ),
    ...each(
      v.weak_conditions,
      (c) => `A condition compares nothing in the data: "${c}".`,
    ),
    ...each(
      v.met_conditions,
      (c) => `A condition is already true: "${c.condition}" (now ${c.now}).`,
    ),
    ...(v.one_sided_conditions ? ["Conditions pointed one way only."] : []),
    ...(v.unbalanced_factors
      ? ["Every decisive factor favoured the same side."]
      : []),
    ...each(
      v.rebuttal_checks?.filter((c) => c.verdict === "not_supported"),
      (c) => `Misdescribed the other side's rebuttal. ${c.reason}`,
    ),
    ...(v.news_checks ?? []).flatMap((c) =>
      c.verdict === "supported" ? [] : [`${NEWS[c.verdict]}: "${c.claim}"`],
    ),
    ...each(
      v.removed_citations,
      (id) => `Cited ${id}, which isn't in the data. The citation was removed.`,
    ),
    ...(v.dropped_items
      ? [`${v.dropped_items} point(s) without a valid source were removed.`]
      : []),
  ];
}

/** A first-answer problem that is gone from the published answer was fixed by the redo. */
export function checkSteps(
  verification: Record<string, StepVerification>,
): CheckStep[] {
  return Object.entries(STEPS).flatMap(([key, step]) => {
    const v = verification[key];
    if (!v) return [];
    const left = problems(v);
    const removed = v.dropped_conditions ?? [];
    const fixed = (v.first_attempt ? problems(v.first_attempt) : []).filter(
      (p) => !left.includes(p) && !removed.some((c) => p.includes(`"${c}"`)),
    );
    const notes: CheckNote[] = [
      ...fixed.map((text) => ({ text, outcome: "fixed" as const })),
      ...left.map((text) => ({ text, outcome: "flagged" as const })),
      ...removed.map((c) => ({
        text: `A condition still failed its check: "${c}".`,
        outcome: "removed" as const,
      })),
    ];
    return [{ step, notes }];
  });
}
