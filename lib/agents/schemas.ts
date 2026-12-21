import { z } from "zod";

const wordCount = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

/** Non-empty text with a word limit. */
const words = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .refine((s) => wordCount(s) <= max, {
      error: (issue) =>
        `must be at most ${max} words (was ${wordCount(String(issue.input))})`,
    });

const text = z.string().trim().min(1);
const evidence = z.array(z.string()).min(1);
const confidence = z.enum(["low", "medium", "high"]);

/** Set by verification, never by the model: a check failed twice on this item. */
type Flagged<T> = T & { unverified?: true };

export const openingSchema = z.object({
  thesis: words(40),
  arguments: z
    .array(
      z.object({
        point: words(60),
        evidence,
        strength: z.union([
          z.literal(1),
          z.literal(2),
          z.literal(3),
          z.literal(4),
          z.literal(5),
        ]),
      }),
    )
    .min(3)
    .max(5),
  weakest_point_of_own_case: text,
  confidence,
});

/** `target_argument` is a 0-based index into the opponent's arguments. */
export const rebuttalSchema = (opponentArguments: number) =>
  z.object({
    rebuttals: z
      .array(
        z.object({
          target_argument: z
            .number()
            .int()
            .min(0)
            .max(Math.max(0, opponentArguments - 1)),
          counter: words(60),
          evidence,
        }),
      )
      .min(Math.min(2, opponentArguments))
      .max(4),
    concessions: z.array(text),
  });

const score = z.number().min(1).max(10);

/** How the other side's rebuttal left a factor. */
export const REBUTTAL_EFFECTS = ["not_answered", "failed", "weakened"] as const;

export const STANCES = ["Favourable", "Neutral", "Cautious"] as const;

export const verdictSchema = z.object({
  stance: z.enum(STANCES),
  confidence,
  summary: words(90),
  decisive_factors: z
    .array(
      z.object({
        factor: text,
        favours: z.enum(["bull", "bear"]),
        evidence,
        rebuttal_effect: z.enum(REBUTTAL_EFFECTS),
        why_it_stands: words(50),
      }),
    )
    .length(3),
  scores: z.object({ bull: score, bear: score }),
  what_would_change_view: z.array(text).min(2).max(3),
  data_limitations: z.array(text),
});

type RawOpening = z.infer<typeof openingSchema>;
type RawRebuttal = z.infer<ReturnType<typeof rebuttalSchema>>;
type RawVerdict = z.infer<typeof verdictSchema>;

export type Opening = Omit<RawOpening, "arguments"> & {
  arguments: Flagged<RawOpening["arguments"][number]>[];
};
export type Rebuttal = Omit<RawRebuttal, "rebuttals"> & {
  rebuttals: Flagged<RawRebuttal["rebuttals"][number]>[];
};
export type Verdict = Omit<RawVerdict, "decisive_factors"> & {
  decisive_factors: Flagged<RawVerdict["decisive_factors"][number]>[];
  /** The Judge's own stance, when code changed it because the scores were too close. */
  stance_before_close_score_rule?: RawVerdict["stance"];
};
