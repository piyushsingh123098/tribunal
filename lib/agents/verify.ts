import { type DataPack, type Fact, noteId } from "@/lib/data/pack";
import { wrongComparisons } from "./comparisons";
import type { NewsCheck } from "./entailment";
import {
  factQualifiers,
  qualifierConflicts,
  qualifiersAt,
  unbackedQualifiers,
  type QualifierMismatch,
} from "./qualifiers";
import {
  decideVerdict,
  isMomentumOnly,
  isOneSided,
  MARKET_CONTEXT_STRENGTH,
  isWeakCondition,
  alreadyHolds,
  openConditions,
  lacksValuationArgument,
  summaryLacksValuation,
  uncomparedWords,
} from "./reasoning";
import type { Opening, Rebuttal, Verdict } from "./schemas";
import { normalizeText } from "./text";

/**
 * Checks agent output against the data pack. Pure functions: the LLM's word is
 * never enough, every citation must exist and every number must trace back to
 * a fact, a pack note or a cited headline.
 */

// ---------------------------------------------------------------- numbers

/** "plain" is a number with no unit; it may match a fact of any unit. */
type NumberKind = "pct" | "x" | "inr" | "plain";

export type ExtractedNumber = {
  text: string;
  /** In base units: percent points for "pct", rupees for "inr". */
  value: number;
  kind: NumberKind;
  /** Explicit sign in the text; null when unsigned. */
  sign: 1 | -1 | null;
  /** Position in the text, to see which metric it is said about. */
  at: number;
  /** Half a unit of the last digit written, in base units: "14.8x" → 0.05. */
  rounding: number;
};

const SCALES: [RegExp, number][] = [
  [/^lakh\s+(?:crores?|cr)\b/i, 1e12],
  [/^(?:trillion|tn)\b/i, 1e12],
  [/^(?:billion|bn)\b/i, 1e9],
  [/^(?:crores?|cr)\b/i, 1e7],
  [/^(?:million|mn)\b/i, 1e6],
  [/^(?:lakhs?|lacs?)\b/i, 1e5],
  [/^(?:thousand|k)\b/i, 1e3],
];
const PERIOD =
  /^(?:-?\s?|-)(day|week|wk|month|year|yr|quarter|dma|d|w|m|y)s?\b/i;
const NUMBER = /\d{1,3}(?:,\d{2,3})+(?:\.\d+)?|\d+(?:\.\d+)?/g;

const isYear = (raw: string, value: number) =>
  /^\d{4}$/.test(raw) && value >= 1990 && value <= 2100;

const periodKey = (n: string, unit: string) => {
  const u = unit.toLowerCase();
  const letter =
    u === "dma" ? "d" : u === "wk" ? "w" : u === "yr" ? "y" : u[0]!;
  return `${n}${letter}`;
};
/** Same span said another way. */
const PERIOD_ALIASES: Record<string, string> = { "12m": "52w", "365d": "52w" };

/** Periods the pack itself talks about ("52-week", "200-day", "1Y"). */
function packPeriods(pack: DataPack): Set<string> {
  const found = new Set<string>();
  for (const f of pack.facts)
    for (const m of f.label.matchAll(/(\d+)-?(day|week|month|year|Y)\b/g))
      found.add(periodKey(m[1]!, m[2]!));
  return found;
}

/**
 * Every number in `input` that needs a source. IDs (F7), fiscal periods
 * (Q2 FY27), dates, years, small counts (1-10) and the pack's own time spans
 * (52-week) are not claims and are left out.
 */
export function extractNumbers(
  input: string,
  periods: ReadonlySet<string> = new Set(),
): ExtractedNumber[] {
  const text = normalizeText(input).replace(
    /\b\d{4}-\d{2}-\d{2}\b/g,
    (d) => " ".repeat(d.length), // keep positions
  );
  const out: ExtractedNumber[] = [];
  for (const m of text.matchAll(NUMBER)) {
    const raw = m[0];
    const before = text.slice(0, m.index);
    let after = text.slice(m.index + raw.length);
    const rupee = /(?:₹|\bRs\.?|\bINR)\s*[-+]?\s*$/i.exec(before);
    // Part of a token such as F7, FY26, Q2, H-1B or 5G.
    if (!rupee && /[A-Za-z_]$|\d[.,]$/.test(before)) continue;
    if (/[A-Za-z]-$/.test(before) && /^[A-Za-z]/.test(after)) continue;
    if (/\b(?:FY|CY|Q[1-4]|H[12])-$/i.test(before)) continue; // FY-26

    const base = Number(raw.replace(/,/g, ""));
    const decimals = raw.split(".")[1]?.length ?? 0;
    let rounding = 0.5 * 10 ** -decimals;
    let value = base;
    let kind: NumberKind = rupee ? "inr" : "plain";
    let unit = "";

    const lead = /^\s*/.exec(after)![0];
    const rest = after.slice(lead.length);
    const pct = /^(?:%|per\s?cent\b|percentage points?\b|pp\b)/i.exec(rest);
    const bps = /^(?:bps|basis points?)\b/i.exec(rest);
    const times = /^(?:x\b|×|times\b)/i.exec(rest);
    const scale = SCALES.find(([re]) => re.test(rest));
    if (pct) {
      kind = "pct";
      unit = pct[0];
    } else if (bps) {
      kind = "pct";
      value = base / 100;
      rounding /= 100;
      unit = bps[0];
    } else if (times) {
      kind = "x";
      unit = times[0];
    } else if (scale) {
      unit = scale[0].exec(rest)![0];
      value = base * scale[1];
      rounding *= scale[1];
    }
    if (unit) after = rest.slice(unit.length);

    if (kind === "plain" && !unit) {
      const period = PERIOD.exec(after);
      if (period) {
        const key = periodKey(raw, period[1]!);
        if (periods.has(PERIOD_ALIASES[key] ?? key) || base <= 10) continue;
      } else {
        // "50- and 200-day averages"
        const shared = /^-?\s*(?:and|or|to|\/|&)\s*\d+(-?\s?[a-z]+)/i.exec(
          after,
        );
        const u = shared && PERIOD.exec(shared[1]!);
        if (u && periods.has(periodKey(raw, u[1]!))) continue;
        if (/^[A-Za-z]/.test(after)) continue; // 5G, 3D
        if (decimals === 0 && (base <= 10 || isYear(raw, base))) continue;
      }
    }

    const signText = /(?:^|[\s(₹,:;])([-+])\s*(?:₹\s*)?$/.exec(before)?.[1];
    out.push({
      text: `${signText ?? ""}${rupee ? rupee[0].trim().replace(/[-+]/g, "") : ""}${raw}${unit ? lead + unit : ""}`,
      value,
      kind,
      sign: signText === "+" ? 1 : signText === "-" ? -1 : null,
      at: m.index,
      rounding,
    });
  }
  return out;
}

const RELATIVE_TOLERANCE = 0.01;

/** Does a number an agent wrote agree with one the pack shows? */
export function numbersMatch(
  claim: ExtractedNumber,
  source: ExtractedNumber,
): boolean {
  if (
    claim.kind !== source.kind &&
    claim.kind !== "plain" &&
    source.kind !== "plain"
  )
    return false;
  if (claim.sign && source.sign && claim.sign !== source.sign) return false;
  const diff = Math.abs(claim.value - source.value);
  return (
    diff <= claim.rounding * (1 + 1e-9) + 1e-9 ||
    diff <= Math.abs(source.value) * RELATIVE_TOLERANCE
  );
}

/** Multiples are easy to mix up: "P/E below 15x" must not pass on an EV/EBITDA of 14.8x. */
const NAMED_MULTIPLES: [string, RegExp][] = [
  ["F7", /\bP\/E\b|\bPE\b|price-to-earnings/gi],
  ["F8", /\bP\/B\b|\bPB\b|price-to-book/gi],
  ["F9", /EV\/EBITDA/gi],
  ["F15", /\bdebt\b|\bD\/E\b/gi], // "near-zero debt 0.01x" is debt to equity
];

/** Facts a multiple may refer to: the metrics named just before and after it. Null if none is named. */
function namedMultiples(text: string, n: ExtractedNumber): Set<string> | null {
  if (n.kind !== "x") return null;
  let before: { id: string; at: number } | undefined;
  let after: { id: string; at: number } | undefined;
  for (const [id, re] of NAMED_MULTIPLES)
    for (const { index: at } of normalizeText(text).matchAll(re)) {
      if (at < n.at && (!before || at > before.at)) before = { id, at };
      if (at > n.at && (!after || at < after.at)) after = { id, at };
    }
  const ids = [before, after].flatMap((m) => (m ? [m.id] : []));
  return ids.length ? new Set(ids) : null;
}

/** Ratios people also write as percentages: 0.18 of the range, 0.35x debt to equity. */
const ALSO_PERCENT = new Set(["F15", "F26"]);

function factNumbers(f: Fact): ExtractedNumber[] {
  // Parsed from the display so agents are held to what they were shown.
  // The unit keeps small whole numbers ("8.0x") from being skipped as counts.
  const shown = extractNumbers(
    f.unit === "ratio" ? `${f.display}x` : f.display,
  );
  if (f.unit === "ratio") for (const n of shown) n.kind = "plain";
  if (!ALSO_PERCENT.has(f.id)) return shown;
  return [
    ...shown,
    ...shown.map((n): ExtractedNumber => ({
      ...n,
      kind: "pct",
      value: n.value * 100,
      rounding: n.rounding * 100,
    })),
  ];
}

// ---------------------------------------------------------------- banned words

/** Advice terms. Buybacks, sell-offs and sell-side are events or labels, not advice. */
const BANNED: RegExp[] = [
  /\bbuy\b(?!\s*-?\s*(?:backs?|side)\b)/gi,
  /\bsell\b(?!\s*-?\s*(?:offs?|side)\b)/gi,
  /\b(?:target prices?|price targets?)\b/gi,
  /\bmulti-?\s?baggers?\b/gi,
  /\bguaranteed\b/gi,
];

export function findBannedTerms(text: string): string[] {
  const t = normalizeText(text);
  return BANNED.flatMap((re) => [...t.matchAll(re)].map((m) => m[0]));
}

// ---------------------------------------------------------------- citations

/** "[F7]", "f7" and "F7: P/E" all mean F7. */
function cleanEvidence(ids: string[], known: ReadonlySet<string>) {
  const valid: string[] = [];
  const removed: string[] = [];
  for (const raw of ids) {
    const found = raw.toUpperCase().match(/\b(?:[FN]|NOTE)\d+\b/g) ?? [];
    if (found.length === 0) removed.push(raw);
    for (const id of found) {
      if (!known.has(id)) removed.push(id);
      else if (!valid.includes(id)) valid.push(id);
    }
  }
  return { valid, removed };
}

// ---------------------------------------------------------------- outputs

const CONDITIONS = "what_would_change_view";

export type Verification = {
  valid_citations: number;
  removed_citations: string[];
  /** `where` is the field it was found in, e.g. "arguments[1]". */
  unverified_numbers: { text: string; value: number; where: string }[];
  banned_terms: string[];
  /** Right number, wrong description: "forward P/E" for a trailing one. */
  qualifier_mismatches: (QualifierMismatch & {
    where: string;
    claim: string;
  })[];
  /** Evaluative words ("thin", "premium") with no comparison between two pack facts. */
  uncompared_words: { word: string; where: string }[];
  /** Where a required valuation argument or view is missing: "arguments" or "summary". */
  missing_valuation: string[];
  /** "A exceeds B" where the pack says otherwise, with today's figures (prompts v9.3+). */
  wrong_comparisons?: { text: string; where: string; now: string }[];
  /** Decisive factors resting on price moves only (before v9.3; code now gives them no weight). */
  momentum_factors: string[];
  /** Conditions that compare nothing: no second pack value and no trend over time. */
  weak_conditions: string[];
  /** Conditions the pack already meets, with today's figures. */
  met_conditions: { condition: string; now: string }[];
  /** Conditions deleted because they still failed a check after the redo. */
  dropped_conditions?: string[];
  /** All conditions point the same way. */
  one_sided_conditions?: true;
  /** Every decisive factor favours the same side (before v9.3). */
  unbalanced_factors?: true;
  /** Does the Judge's account of each rebuttal match what was said? Filled in by the orchestrator. */
  rebuttal_checks: NewsCheck[];
  /** The Judge listed no data limitations although the pack has some, so code copied them in. */
  limitations_filled?: true;
  /** Whether cited headlines support each claim. Filled in by the orchestrator. */
  news_checks: NewsCheck[];
  /** Items deleted because no valid citation was left. */
  dropped_items: number;
};

export type Verified<T> = { output: T; result: Verification };

/** True when the agent should get one chance to fix its answer. */
export const needsRegeneration = (v: Verification) =>
  v.unverified_numbers.length > 0 ||
  v.banned_terms.length > 0 ||
  v.qualifier_mismatches.length > 0 ||
  v.uncompared_words.length > 0 ||
  v.missing_valuation.length > 0 ||
  (v.wrong_comparisons ?? []).length > 0 ||
  v.weak_conditions.length > 0 ||
  v.met_conditions.length > 0 ||
  v.one_sided_conditions === true ||
  unsupportedNews(v).length > 0 ||
  misdescribedRebuttals(v).length > 0;

export const misdescribedRebuttals = (v: Verification) =>
  (v.rebuttal_checks ?? []).filter((c) => c.verdict === "not_supported");

export const unsupportedNews = (v: Verification) =>
  v.news_checks.filter((c) => c.verdict === "not_supported");

/** One agent output being checked: collects problems as fields go by. */
class Checker {
  readonly result: Verification = {
    valid_citations: 0,
    removed_citations: [],
    unverified_numbers: [],
    banned_terms: [],
    qualifier_mismatches: [],
    uncompared_words: [],
    missing_valuation: [],
    wrong_comparisons: [],
    momentum_factors: [],
    weak_conditions: [],
    met_conditions: [],
    rebuttal_checks: [],
    news_checks: [],
    dropped_items: 0,
  };
  private readonly known: Set<string>;
  private readonly periods: Set<string>;
  private readonly factNumbers: { id: string; n: ExtractedNumber }[];
  private readonly noteNumbers: ExtractedNumber[];
  private readonly headlines: Map<
    string,
    { text: string; numbers: ExtractedNumber[] }
  >;
  private readonly cited = new Set<string>();

  constructor(private readonly pack: DataPack) {
    this.known = new Set([
      ...[...pack.facts, ...pack.news].map((x) => x.id),
      ...pack.notes.map((_, i) => noteId(i)),
    ]);
    this.periods = packPeriods(pack);
    this.factNumbers = pack.facts.flatMap((f) =>
      factNumbers(f).map((n) => ({ id: f.id, n })),
    );
    this.noteNumbers = pack.notes.flatMap((n) => extractNumbers(n));
    this.headlines = new Map(
      pack.news.map((n) => [
        n.id,
        { text: n.headline, numbers: extractNumbers(n.headline) },
      ]),
    );
  }

  /** Check cited items: clean the evidence, drop uncited ones, flag bad text. */
  items<T extends { evidence: string[]; unverified?: true }>(
    field: string,
    items: T[],
    textOf: (item: T) => string,
  ): T[] {
    const kept: T[] = [];
    for (const item of items) {
      const { valid, removed } = cleanEvidence(item.evidence, this.known);
      this.result.removed_citations.push(...removed);
      if (valid.length === 0) {
        this.result.dropped_items++;
        continue;
      }
      this.result.valid_citations += valid.length;
      valid.forEach((id) => this.cited.add(id));
      const ok = this.text(`${field}[${kept.length}]`, textOf(item), valid);
      kept.push({
        ...item,
        evidence: valid,
        ...(ok ? {} : { unverified: true }),
      });
    }
    return kept;
  }

  /** Check text. With no evidence of its own it may use any headline the output cites. */
  text(where: string, text: string, evidence?: string[]): boolean {
    const banned = findBannedTerms(text);
    this.result.banned_terms.push(...banned);
    const words = uncomparedWords(text, evidence);
    this.result.uncompared_words.push(
      ...words.map((word) => ({ word, where })),
    );
    // Conditions are about the future, so today's figures can't contradict them.
    const wrong = where.startsWith(CONDITIONS)
      ? []
      : wrongComparisons(this.pack, text, evidence);
    this.result.wrong_comparisons!.push(...wrong.map((w) => ({ ...w, where })));
    // IDs written inside the sentence count as cited too.
    const inline = text.match(/\bN\d+\b/g) ?? [];
    const cited = [
      ...new Set([...(evidence ?? this.cited), ...inline]),
    ].flatMap((id) => this.headlines.get(id) ?? []);

    let ok = !banned.length && !words.length && !wrong.length;
    const mismatches = unbackedQualifiers(text, [
      ...cited.map((h) => h.text),
      ...this.pack.notes,
    ]);
    for (const n of extractNumbers(text, this.periods)) {
      const named = namedMultiples(text, n);
      const matches = (s: ExtractedNumber) => numbersMatch(n, s);
      // Every place this number could have come from, with how it is described there.
      const sources = [
        ...this.pack.facts
          .filter((f) => !named || named.has(f.id))
          .filter((f) =>
            this.factNumbers.some((x) => x.id === f.id && matches(x.n)),
          )
          .map(factQualifiers),
        ...cited.flatMap((h) =>
          h.numbers.filter(matches).map((x) => qualifiersAt(h.text, x.at)),
        ),
      ];
      if (sources.length)
        mismatches.push(
          ...qualifierConflicts(qualifiersAt(text, n.at), sources),
        );
      else if (!this.noteNumbers.some(matches)) {
        ok = false;
        this.result.unverified_numbers.push({
          text: n.text,
          value: n.value,
          where,
        });
      }
    }
    const seen = new Set<string>();
    for (const m of mismatches) {
      if (seen.has(m.text)) continue;
      seen.add(m.text);
      ok = false;
      this.result.qualifier_mismatches.push({ ...m, where, claim: text });
    }
    return ok;
  }

  /** Each condition compares two pack values or gives one with a trend; both directions appear. */
  conditions(field: string, conditions: Verdict["what_would_change_view"]) {
    conditions.forEach((c, i) => this.text(`${field}[${i}]`, c.condition));
    this.result.weak_conditions.push(
      ...conditions.map((c) => c.condition).filter(isWeakCondition),
    );
    for (const { condition } of conditions) {
      const now = alreadyHolds(this.pack, condition);
      if (now) this.result.met_conditions.push({ condition, now });
    }
    if (isOneSided({ what_would_change_view: conditions }))
      this.result.one_sided_conditions = true;
  }

  texts(field: string, texts: string[]) {
    texts.forEach((t, i) => this.text(`${field}[${i}]`, t));
  }
}

export function verifyOpening(pack: DataPack, o: Opening): Verified<Opening> {
  const c = new Checker(pack);
  // Price-only arguments stay, but as context: no redo (Phase 2.3).
  const args = c
    .items("arguments", o.arguments, (a) => a.point)
    .map((a) =>
      isMomentumOnly(a.evidence)
        ? {
            ...a,
            strength: Math.min(
              a.strength,
              MARKET_CONTEXT_STRENGTH,
            ) as typeof a.strength,
            market_context: true as const,
          }
        : a,
    );
  c.text("thesis", o.thesis);
  c.text("weakest_point_of_own_case", o.weakest_point_of_own_case);
  if (lacksValuationArgument(pack, { ...o, arguments: args }))
    c.result.missing_valuation.push("arguments");
  return { output: { ...o, arguments: args }, result: c.result };
}

export function verifyRebuttal(
  pack: DataPack,
  r: Rebuttal,
): Verified<Rebuttal> {
  const c = new Checker(pack);
  const rebuttals = c.items("rebuttals", r.rebuttals, (b) => b.counter);
  c.texts("concessions", r.concessions);
  return { output: { ...r, rebuttals }, result: c.result };
}

export function verifyVerdict(pack: DataPack, v: Verdict): Verified<Verdict> {
  const c = new Checker(pack);
  // The arguments themselves were checked in the openings.
  const factors = c.items(
    "decisive_factors",
    v.decisive_factors,
    (f) => f.why_it_stands,
  );
  c.text("summary", v.summary);
  if (summaryLacksValuation(v.summary))
    c.result.missing_valuation.push("summary");
  c.conditions("what_would_change_view", v.what_would_change_view);
  c.texts("data_limitations", v.data_limitations);
  // An empty list hides the pack's caveats (ICICIBANK's bank notes, twice).
  const fromPack = [...pack.missing.map((m) => `Missing: ${m}`), ...pack.notes];
  const fill = v.data_limitations.length === 0 && fromPack.length > 0;
  if (fill) c.result.limitations_filled = true;
  const limits = fill ? fromPack : v.data_limitations;
  // Always said, whatever the Judge wrote.
  const thin = pack.limited && !limits.includes(pack.limited);
  return {
    output: decideVerdict(pack, {
      ...v,
      decisive_factors: factors,
      data_limitations: thin ? [pack.limited!, ...limits] : limits,
    }),
    result: c.result,
  };
}

const inConditions = (x: { where: string }) => x.where.startsWith(CONDITIONS);

/** After the redo: delete the conditions that still fail a check, and record them. */
export function dropInvalidConditions(
  pack: DataPack,
  { output, result }: Verified<Verdict>,
): Verified<Verdict> {
  const flagged = new Set(
    [
      ...result.unverified_numbers,
      ...result.qualifier_mismatches,
      ...result.uncompared_words,
    ].map((x) => x.where),
  );
  const invalid = output[CONDITIONS].map(
    ({ condition }, i) =>
      flagged.has(`${CONDITIONS}[${i}]`) ||
      isWeakCondition(condition) ||
      alreadyHolds(pack, condition) !== null,
  );
  if (!invalid.includes(true)) return { output, result };
  const kept = output[CONDITIONS].filter((_, i) => !invalid[i]);
  const cleaned: Verification = {
    ...result,
    unverified_numbers: result.unverified_numbers.filter(
      (x) => !inConditions(x),
    ),
    qualifier_mismatches: result.qualifier_mismatches.filter(
      (x) => !inConditions(x),
    ),
    uncompared_words: result.uncompared_words.filter((x) => !inConditions(x)),
    weak_conditions: [],
    met_conditions: [],
    dropped_conditions: output[CONDITIONS].filter((_, i) => invalid[i]).map(
      (c) => c.condition,
    ),
  };
  if (isOneSided({ [CONDITIONS]: kept })) cleaned.one_sided_conditions = true;
  return { output: { ...output, [CONDITIONS]: kept }, result: cleaned };
}

/** What to tell an agent whose answer failed verification. */
export function verificationFeedback(v: Verification, pack?: DataPack): string {
  const lines: string[] = [];
  if (v.unverified_numbers.length)
    lines.push(
      `These numbers are not in the data pack or the headlines you cited: ${v.unverified_numbers.map((n) => `"${n.text}" (${n.where})`).join(", ")}. Use the pack's own figure, cite the headline it came from, or say it without a number.`,
    );
  if (v.banned_terms.length)
    lines.push(
      `Forbidden wording: ${[...new Set(v.banned_terms)].map((t) => `"${t}"`).join(", ")}. Rephrase without it.`,
    );
  if (v.qualifier_mismatches.length)
    lines.push(
      `Wrong description of a figure: ${v.qualifier_mismatches.map((m) => `"${m.text}" in ${m.where}, but the pack's figure is ${m.expected}`).join("; ")}. Describe it as the pack does.`,
    );
  if (v.uncompared_words.length)
    lines.push(
      `Evaluative words without a comparison: ${v.uncompared_words.map((w) => `"${w.word}" in ${w.where}`).join(", ")}. Compare two facts from the pack and cite both (e.g. P/E against earnings growth), or write "the pack has no peer or history data".`,
    );
  if (v.missing_valuation.includes("arguments"))
    lines.push(
      "No argument is about valuation. Add one that compares the P/E or P/B with ROE, ROCE or growth from the pack (for a bank, P/B with ROE), citing both IDs.",
    );
  if (v.missing_valuation.includes("summary"))
    lines.push(
      "The summary gives no view of valuation. Say whether the P/E or P/B is justified by the pack's ROE, ROCE or growth.",
    );
  if (v.wrong_comparisons?.length)
    lines.push(
      `Comparisons that are the wrong way round: ${v.wrong_comparisons.map((c) => `"${c.text}" in ${c.where}, but today it is ${c.now}`).join("; ")}. Correct the claim and what you conclude from it, or replace the point.`,
    );
  if (v.weak_conditions.length)
    lines.push(
      `These what_would_change_view conditions compare nothing: ${v.weak_conditions.map((t) => `"${t}"`).join(", ")}.`,
    );
  if (v.met_conditions.length)
    lines.push(
      `These what_would_change_view conditions are already true today, so they can't change the view: ${v.met_conditions.map((c) => `"${c.condition}" (now ${c.now})`).join(", ")}.`,
    );
  if (v.one_sided_conditions)
    lines.push(
      'what_would_change_view needs at least one condition "towards": "Favourable" and one "towards": "Cautious".',
    );
  if (
    pack &&
    (v.weak_conditions.length ||
      v.met_conditions.length ||
      v.one_sided_conditions ||
      v.unverified_numbers.some(inConditions))
  ) {
    const options = (towards: "Favourable" | "Cautious") =>
      openConditions(pack)
        .filter((c) => c.towards === towards)
        .map((c) => `"${c.condition}"`)
        .join("; ");
    lines.push(
      `Replace every failed condition with one from this list, word for word. None of them is true for this stock today. "towards": "Favourable": ${options("Favourable")}. "towards": "Cautious": ${options("Cautious")}. Use at least one from each side.`,
    );
  }
  for (const c of misdescribedRebuttals(v))
    lines.push(
      `${c.where}: why_it_stands misdescribes the rebuttal (${c.reason}). Quote or closely paraphrase what the rebuttal actually said.`,
    );
  for (const c of unsupportedNews(v))
    lines.push(
      `${c.where} misreads its news (${c.news.join(", ")}): ${c.reason} Say only what the headline says, or replace the point.`,
    );
  if (v.removed_citations.length)
    lines.push(
      `These evidence IDs don't exist in the pack: ${v.removed_citations.join(", ")}.`,
    );
  // The Judge calls its list "weights"; reports store it as decisive_factors.
  return lines.join("\n").replaceAll("decisive_factors[", "weights[");
}
