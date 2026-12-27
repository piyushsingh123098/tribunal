import { decidesOnMomentum } from "@/lib/agents/reasoning";
import { findBannedTerms } from "@/lib/agents/verify";
import type { Opening, Rebuttal, Stance, Verdict } from "@/lib/agents/schemas";
import type {
  CallUsage,
  SideCase,
  StepVerification,
} from "@/lib/agents/tribunal";
import { FACT_DEFS, noteId, type DataPack } from "@/lib/data/pack";
import { checkSteps, type CheckStep } from "./checks";
import { shortName } from "./format";

/**
 * Read-only shapes for the UI, built from a stored report (prompts v8+). The
 * engine is not changed here: anything the page needs and the engine doesn't
 * store is derived from what it does.
 */
export type Side = "bull" | "bear";

export type EvidenceItem = {
  id: string;
  kind: "fact" | "news" | "note";
  label: string;
  /** Facts only: "18.3x". */
  value?: string;
  source: string;
  asOf: string;
  url?: string;
};
export type Evidence = Record<string, EvidenceItem>;

export type Votes = {
  /** Votes per stance, most first: "2–1". */
  tally: string;
  /** "2 Cautious, 1 Neutral" */
  words: string;
  /** Why a verdict is borderline. */
  borderline?: "split" | "no_majority";
  ballots: { stance: Stance; bull: number; bear: number; shown: boolean }[];
};

/** `flag` says why a condition failed its check. */
export type Condition = Verdict["what_would_change_view"][number] & {
  flag?: string;
};
/**
 * An argument on the scales. `counts` is false when it rests on price moves
 * alone and has no weight. Before prompts v9.3 the Judge picked three.
 */
export type Factor = Verdict["decisive_factors"][number] & { counts: boolean };
export type VerdictView = Omit<Verdict, "judge_votes"> & {
  votes: Votes | null;
  what_would_change_view: Condition[];
  decisive_factors: Factor[];
};

export type SideView = { opening?: Opening; rebuttal?: Rebuttal };

/** Today's price and what the stored returns say it was before. */
export type Close = { date: string; close: number };

export type PriceView = {
  now: number;
  /** The trading day it is from; the data may be newer by a weekend or holiday. */
  date: string;
  change?: EvidenceItem;
  /** Up to a year of daily closes, oldest first; empty when none are stored. */
  closes: Close[];
  /**
   * For when there are no closes: today and up to three earlier prices worked
   * out from the returns. `at` runs from 0 (a year ago) to 1.
   */
  trail: { label: string; at: number; value: number }[];
  /** The year's high and low, and the 200-day average. */
  levels: { label: string; value: number }[];
};

/** What the page shows with or without a report. */
export type PackView = {
  name: string;
  symbol: string;
  sector: string | null;
  industry: string | null;
  asOf: string;
  price: PriceView | null;
  /** Three figures for the opening card. */
  keyFacts: EvidenceItem[];
  evidence: Evidence;
  factGroups: { group: string; items: EvidenceItem[] }[];
  news: EvidenceItem[];
  notes: EvidenceItem[];
  missing: string[];
  /** The warning that there is little data, if so. */
  limited?: string;
};

export type Voice = Side | "judge";

export type ReportView = PackView & {
  verdict: VerdictView;
  sides: Record<Side, SideView>;
  /** Who cites each item. */
  citedBy: Record<string, Voice[]>;
  checks: CheckStep[];
  run: { models: string[]; tokens: number; seconds: number; version: string };
};

export type StoredReport = {
  ticker: string;
  as_of: string | null;
  data_pack: DataPack;
  bull: SideCase;
  bear: SideCase;
  judge: Verdict;
  verification: Record<string, StepVerification>;
  usage: CallUsage[];
  model_info: { prompt_version: string; models: string[] };
  duration_ms: number | null;
};

const SOURCES: Record<string, string> = {
  yahoo: "Yahoo Finance",
  computed: "Computed from Yahoo Finance data",
  "company filing": "Company filing",
};

export function describeVotes(v: Verdict): Votes | null {
  if (!v.judge_votes?.length) return null;
  const counts = new Map<Stance, number>();
  for (const { stance } of v.judge_votes)
    counts.set(stance, (counts.get(stance) ?? 0) + 1);
  const sorted = [...counts].sort((a, b) => b[1] - a[1]);
  return {
    tally:
      sorted.length === 1
        ? `${sorted[0]![1]}–0`
        : sorted.map(([, n]) => n).join("–"),
    words: sorted.map(([s, n]) => `${n} ${s}`).join(", "),
    ...(v.borderline
      ? { borderline: sorted[0]![1] >= 2 ? "split" : "no_majority" }
      : {}),
    ballots: v.judge_votes.map((x) => ({
      stance: x.stance,
      ...x.scores,
      shown: !!x.published,
    })),
  };
}

/** The conditions, marked where the Judge's published answer still failed a check. */
function markConditions(
  verdict: Verdict,
  checks: StepVerification | undefined,
): Condition[] {
  return verdict.what_would_change_view.map((c) => {
    const met = checks?.met_conditions?.find(
      (m) => m.condition === c.condition,
    );
    if (met) return { ...c, flag: `Already true: ${met.now}` };
    return checks?.weak_conditions?.includes(c.condition)
      ? { ...c, flag: "Compares nothing in the data" }
      : c;
  });
}

/** Banks are read on book value and bad loans, others on earnings and debt. */
const BANK_FACTS = ["F8", "F11", "F28"];
const KEY_FACTS = ["F7", "F11", "F15"];

/**
 * The last trading day a pack's data covers. Packs made before 26 December 2026
 * carry the day the data was fetched, which can be a weekend or a holiday.
 */
export const tradingDayOf = (asOf: string, closes: { date: string }[]) =>
  closes.findLast((c) => c.date <= asOf)?.date ?? asOf;

/** The closes, ending with the price on the page. */
function yearOfCloses(stored: Close[], asOf: string, now: number): Close[] {
  const closes = stored.filter((c) => c.date < asOf);
  return closes.length ? [...closes, { date: asOf, close: now }] : [];
}

function toPriceView(pack: DataPack, stored: Close[]): PriceView | null {
  const value = (id: string) => pack.facts.find((f) => f.id === id)?.value;
  const now = value("F1");
  if (now === undefined) return null;
  const before = (id: string, label: string, at: number) => {
    const change = value(id);
    return change === undefined || change <= -1
      ? []
      : [{ label, at, value: now / (1 + change) }];
  };
  const level = (id: string, label: string) => {
    const v = value(id);
    return v === undefined ? [] : [{ label, value: v }];
  };
  const closes = yearOfCloses(stored, pack.asOf, now);
  return {
    now,
    date: pack.asOf,
    closes,
    trail: [
      ...before("F21", "1 year ago", 0),
      ...before("F20", "6 months ago", 0.5),
      ...before("F19", "1 month ago", 11 / 12),
      { label: "Latest", at: 1, value: now },
    ],
    levels: [
      ...level("F4", "52-week high"),
      ...level("F23", "200-day average"),
      ...level("F5", "52-week low"),
    ],
  };
}

/** The pack with everything that carries its date moved to its trading day. */
function onTradingDay(pack: DataPack, closes: Close[]): DataPack {
  const asOf = tradingDayOf(pack.asOf, closes);
  return {
    ...pack,
    asOf,
    facts: pack.facts.map((f) => (f.asOf === pack.asOf ? { ...f, asOf } : f)),
  };
}

export function toPackView(stored: DataPack, closes: Close[] = []): PackView {
  const pack = onTradingDay(stored, closes);
  const facts = pack.facts.map((f): EvidenceItem => ({
    id: f.id,
    kind: "fact",
    label: f.label,
    value: f.display,
    source: SOURCES[f.source] ?? f.source,
    asOf: f.asOf,
  }));
  const news = pack.news.map((n): EvidenceItem => ({
    id: n.id,
    kind: "news",
    // Trading calls never appear on screen, not even a newspaper's.
    label: findBannedTerms(n.headline).length
      ? "Headline withheld: it uses advice wording"
      : n.headline,
    source: n.source,
    asOf: n.date,
    // Only web links: the headline feed is outside data.
    ...(/^https?:\/\//.test(n.url) ? { url: n.url } : {}),
  }));
  const notes = pack.notes.map((text, i): EvidenceItem => ({
    id: noteId(i),
    kind: "note",
    label: text,
    source: "Data note",
    asOf: pack.asOf,
  }));
  const groupOf = new Map(FACT_DEFS.map((d) => [d.id, d.group]));
  const groups = new Map<string, EvidenceItem[]>();
  for (const f of facts) {
    const group = groupOf.get(f.id) ?? "Other";
    groups.set(group, [...(groups.get(group) ?? []), f]);
  }
  const evidence = Object.fromEntries(
    [...facts, ...news, ...notes].map((e) => [e.id, e]),
  );
  const price = toPriceView(pack, closes);
  return {
    name: shortName(pack.name),
    symbol: pack.ticker.replace(/\.NS$/, ""),
    sector: pack.sector,
    industry: pack.industry,
    asOf: pack.asOf,
    price: price && { ...price, change: evidence.F3 },
    keyFacts: (evidence.F28 ? BANK_FACTS : KEY_FACTS).flatMap(
      (id) => evidence[id] ?? [],
    ),
    evidence,
    factGroups: [...groups].map(([group, items]) => ({ group, items })),
    news,
    notes,
    missing: pack.missing,
    limited: pack.limited,
  };
}

function whoCites(r: StoredReport): Record<string, Voice[]> {
  const cited: Record<string, Voice[]> = {};
  const add = (voice: Voice, items: { evidence: string[] }[] = []) => {
    for (const id of new Set(items.flatMap((i) => i.evidence)))
      if (!cited[id]?.includes(voice)) (cited[id] ??= []).push(voice);
  };
  add("bull", r.bull.opening?.arguments);
  add("bull", r.bull.rebuttal?.rebuttals);
  add("bear", r.bear.opening?.arguments);
  add("bear", r.bear.rebuttal?.rebuttals);
  add("judge", r.judge.decisive_factors);
  return cited;
}

export function toReportView(
  r: StoredReport,
  closes: Close[] = [],
): ReportView {
  const { judge_votes, ...verdict } = r.judge;
  void judge_votes; // Read by describeVotes; too big to send to the page.
  // A split vote says nothing about a stance that was kept from before.
  if (verdict.kept_stance) delete verdict.borderline;
  return {
    ...toPackView(r.data_pack, closes),
    verdict: {
      ...verdict,
      votes: describeVotes({ ...r.judge, borderline: verdict.borderline }),
      what_would_change_view: markConditions(
        r.judge,
        r.verification["judge.verdict"],
      ),
      // Heaviest first.
      decisive_factors: verdict.decisive_factors
        .map((f) => {
          const counts = !decidesOnMomentum(f.evidence);
          return { ...f, counts, weight: counts ? f.weight : 0 };
        })
        .sort((a, b) => +b.counts - +a.counts || b.weight - a.weight),
    },
    sides: { bull: r.bull, bear: r.bear },
    citedBy: whoCites(r),
    checks: checkSteps(r.verification),
    run: {
      models: r.model_info.models,
      tokens: r.usage.reduce((sum, u) => sum + u.input + u.output, 0),
      seconds: Math.round((r.duration_ms ?? 0) / 1000),
      version: r.model_info.prompt_version,
    },
  };
}
