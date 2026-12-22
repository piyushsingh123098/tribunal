import { z } from "zod";
import { isShareListingChange } from "@/lib/data/news-filter";
import { type DataPack, noteId } from "@/lib/data/pack";
import { LISTING_RULE_REASON, treatsListingAsBusiness } from "./listing-rule";
import type { CallLLM, LLMResult } from "./llm";
import { ENTAILMENT_SYSTEM } from "./prompts/entailment";
import { REBUTTAL_FIDELITY_SYSTEM } from "./prompts/rebuttal-fidelity";

export const ENTAILMENT_VERDICTS = [
  "supported",
  "partly",
  "not_supported",
] as const;

export type NewsClaim = {
  /** Field the claim is in, e.g. "arguments[1]". */
  where: string;
  text: string;
  evidence: string[];
};

export type NewsCheck = {
  where: string;
  claim: string;
  news: string[];
  /** "unchecked" when no model could be reached: treated as unproven. */
  verdict: (typeof ENTAILMENT_VERDICTS)[number] | "unchecked";
  reason: string;
};

const resultSchema = (claims: number) =>
  z
    .object({
      results: z.array(
        z.object({
          claim: z
            .number()
            .int()
            .min(0)
            .max(claims - 1),
          news_says: z.string().nullish(),
          rebuttal_says: z.string().nullish(),
          wrong_subject: z.boolean().nullish(),
          added_fact: z.string().nullish(),
          verdict: z.enum(ENTAILMENT_VERDICTS),
          reason: z.string(),
        }),
      ),
    })
    .refine((r) => new Set(r.results.map((x) => x.claim)).size === claims, {
      error: `need exactly one result for each of the ${claims} claims`,
    });

/** Small models miss this one when it is bundled with a true fact. */
const LISTING_HINT =
  "(an exchange changed which SHARES it lists; any claim that the company exited a business or lost income, reach or diversification is not_supported)";

const NOTE_STOPWORDS = new Set(
  "that this with from have been more than only which their they were while also into over under about after before both each such these those will would could should might does rely figure alone period latest quarter growth".split(
    " ",
  ),
);
const noteTokens = (text: string) =>
  new Set(
    (text.toLowerCase().match(/[a-z]{4,}/g) ?? [])
      .filter((t) => !NOTE_STOPWORDS.has(t))
      .map((t) => t.replace(/s$/, "")), // "ratios" and "ratio" match
  );
/** Shared words that mark a claim as restating a pack note. */
export const NOTE_OVERLAP = 3;

/** True when a claim restates a pack note, so it is checked against the notes. */
export function paraphrasesNote(text: string, notes: string[]): boolean {
  const words = noteTokens(text);
  return notes.some(
    (n) =>
      [...noteTokens(n)].filter((t) => words.has(t)).length >= NOTE_OVERLAP,
  );
}

/** Headlines a claim rests on: cited as evidence or named inside the sentence. */
const newsIds = (c: NewsClaim) => [
  ...new Set([...c.evidence, ...(c.text.match(/\bN\d+\b/g) ?? [])]),
];

/**
 * Ask a small model whether each claim's headlines support it, all claims of
 * one agent in one call. Makes no call when nothing cites news.
 */
export async function checkNewsClaims(
  pack: DataPack,
  claims: NewsClaim[],
  llm: CallLLM,
): Promise<{ checks: NewsCheck[]; call: LLMResult<unknown> | null }> {
  const items = claims.flatMap((c) => {
    const ids = newsIds(c);
    const news = pack.news.filter((n) => ids.includes(n.id));
    const aboutNotes =
      c.evidence.some((id) => id.startsWith("NOTE")) ||
      /\bNOTE\d+\b/.test(c.text) ||
      paraphrasesNote(c.text, pack.notes);
    return news.length || aboutNotes ? [{ ...c, news, aboutNotes }] : [];
  });
  if (items.length === 0) return { checks: [], call: null };

  const user = [
    `COMPANY: ${pack.name}`,
    ...(pack.notes.length
      ? [`NOTES\n${pack.notes.map((n, i) => `[${noteId(i)}] ${n}`).join("\n")}`]
      : []),
    ...items.map((c, i) =>
      [
        `CLAIM ${i}${c.aboutNotes ? " (restates the NOTES)" : ""}: ${c.text}`,
        ...pack.facts
          .filter((f) => c.evidence.includes(f.id))
          .map((f) => `  [${f.id}] ${f.label}: ${f.display}`),
        ...c.news.map(
          (n) =>
            `  [${n.id}] ${n.date}: ${n.headline}${isShareListingChange(n.headline) ? ` ${LISTING_HINT}` : ""}`,
        ),
      ].join("\n"),
    ),
  ].join("\n\n");

  const toCheck = (
    i: number,
    verdict: NewsCheck["verdict"],
    reason: string,
  ): NewsCheck => ({
    where: items[i]!.where,
    claim: items[i]!.text,
    news: items[i]!.news.map((n) => n.id),
    verdict,
    reason,
  });
  /** The code rule wins over the model, whichever way the model answered. */
  const withRule = (c: NewsCheck, i: number): NewsCheck =>
    items[i]!.news.some((n) => isShareListingChange(n.headline)) &&
    treatsListingAsBusiness(items[i]!.text)
      ? { ...c, verdict: "not_supported", reason: LISTING_RULE_REASON }
      : c;
  const checks = await askModel();
  return { checks: checks.checks.map(withRule), call: checks.call };

  async function askModel(): Promise<{
    checks: NewsCheck[];
    call: LLMResult<unknown> | null;
  }> {
    try {
      const call = await llm({
        role: "checker",
        system: ENTAILMENT_SYSTEM,
        user,
        schema: resultSchema(items.length),
      });
      return {
        checks: call.data.results
          .toSorted((a, b) => a.claim - b.claim)
          .map((r) =>
            // Giving a headline's number to something else is always a misreading.
            r.wrong_subject
              ? toCheck(r.claim, "not_supported", r.reason)
              : // "partly" must name what was made up; otherwise it is only opinion.
                r.verdict === "partly" && !r.added_fact
                ? toCheck(r.claim, "supported", r.reason)
                : toCheck(r.claim, r.verdict, r.reason),
          ),
        call,
      };
    } catch {
      // Fail closed: an unchecked claim is not a proven one.
      return {
        checks: items.map((_, i) =>
          toCheck(i, "unchecked", "the news check could not run"),
        ),
        call: null,
      };
    }
  }
}

export type RebuttalClaim = {
  /** "decisive_factors[1]" */
  where: string;
  /** The Judge's why_it_stands. */
  text: string;
  /** What the opposing side said in its rebuttal round. */
  rebuttal: string;
};

/** Ask the cheap model whether each description matches the rebuttal, in one call. */
export async function checkRebuttalDescriptions(
  items: RebuttalClaim[],
  llm: CallLLM,
): Promise<{ checks: NewsCheck[]; call: LLMResult<unknown> | null }> {
  if (items.length === 0) return { checks: [], call: null };
  const user = items
    .map(
      (c, i) => `ITEM ${i}\nREBUTTAL:\n${c.rebuttal}\nDESCRIPTION: ${c.text}`,
    )
    .join("\n\n");
  const toCheck = (
    i: number,
    verdict: NewsCheck["verdict"],
    reason: string,
  ): NewsCheck => ({
    where: items[i]!.where,
    claim: items[i]!.text,
    news: [],
    verdict,
    reason,
  });
  try {
    const call = await llm({
      role: "checker",
      system: REBUTTAL_FIDELITY_SYSTEM,
      user,
      schema: resultSchema(items.length),
    });
    return {
      checks: call.data.results
        .toSorted((a, b) => a.claim - b.claim)
        .map((r) => toCheck(r.claim, r.verdict, r.reason)),
      call,
    };
  } catch {
    // Unlike news, a description we couldn't check doesn't block the verdict.
    return {
      checks: items.map((_, i) =>
        toCheck(i, "unchecked", "the rebuttal check could not run"),
      ),
      call: null,
    };
  }
}
