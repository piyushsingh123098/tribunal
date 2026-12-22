import { z } from "zod";
import { isShareListingChange } from "@/lib/data/news-filter";
import type { DataPack } from "@/lib/data/pack";
import { LISTING_RULE_REASON, treatsListingAsBusiness } from "./listing-rule";
import type { CallLLM, LLMResult } from "./llm";
import { ENTAILMENT_SYSTEM } from "./prompts/entailment";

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
    return news.length ? [{ ...c, news }] : [];
  });
  if (items.length === 0) return { checks: [], call: null };

  const user = [
    `COMPANY: ${pack.name}`,
    ...(pack.notes.length ? [`NOTES\n${pack.notes.join("\n")}`] : []),
    ...items.map((c, i) =>
      [
        `CLAIM ${i}: ${c.text}`,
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
