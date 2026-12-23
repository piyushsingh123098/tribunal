import { z } from "zod";
import type { StepVerification } from "./tribunal";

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

/** How the other side's rebuttal left a factor. */
export const REBUTTAL_EFFECTS = ["not_answered", "failed", "weakened"] as const;

export const STANCES = ["Favourable", "Neutral", "Cautious"] as const;
export type Stance = (typeof STANCES)[number];

export const verdictSchema = z.object({
  /** The Judge's own call. Code sets the official stance from the weights. */
  stance: z.enum(STANCES),
  summary: words(90),
  decisive_factors: z
    .array(
      z.object({
        factor: text,
        favours: z.enum(["bull", "bear"]),
        evidence,
        rebuttal_effect: z.enum(REBUTTAL_EFFECTS),
        why_it_stands: words(50),
        weight: z.union([z.literal(1), z.literal(2), z.literal(3)]),
      }),
    )
    .length(3),
  what_would_change_view: z
    .array(
      z.object({
        condition: text,
        towards: z.enum(["Favourable", "Cautious"]),
      }),
    )
    .min(2)
    .max(4),
  data_limitations: z.array(text),
});

type RawOpening = z.infer<typeof openingSchema>;
type RawRebuttal = z.infer<ReturnType<typeof rebuttalSchema>>;
type RawVerdict = z.infer<typeof verdictSchema>;

export type Opening = Omit<RawOpening, "arguments"> & {
  arguments: (Flagged<RawOpening["arguments"][number]> & {
    /** Cites only price facts: strength capped at 2, can't decide the verdict. */
    market_context?: true;
  })[];
};
export type Rebuttal = Omit<RawRebuttal, "rebuttals"> & {
  rebuttals: Flagged<RawRebuttal["rebuttals"][number]>[];
};
/** What code adds to the Judge's answer: the official stance, confidence and weight totals. */
export type VerdictByCode = {
  stance: Stance;
  confidence: z.infer<typeof confidence>;
  /** Sum of factor weights per side. */
  scores: { bull: number; bear: number };
  judge_stance: Stance;
  /** The stance the weights give; published only when the Judge agrees (prompts v9+). */
  weight_stance?: Stance;
};

type OneVerdict = Omit<RawVerdict, "decisive_factors" | "stance"> &
  VerdictByCode & {
    decisive_factors: Flagged<RawVerdict["decisive_factors"][number]>[];
    /** Reports before prompts v8: the Judge's call when a near tie was recorded as Neutral. */
    stance_before_close_score_rule?: Stance;
  };

/**
 * One of the Judge's independent runs on the same debate (prompts v9.2+), with
 * all that `republish` needs to work out the stance again.
 */
export type JudgeVote = OneVerdict & {
  /** A check still failed on this answer. */
  warnings: boolean;
  /** How many checks still failed, and which. */
  problems?: number;
  checks?: StepVerification;
  /** The report shows this vote's reasoning. */
  published?: true;
};

export type Verdict = OneVerdict & {
  /** The votes were split: 2 to 1, or no majority (then Neutral). */
  borderline?: true;
  judge_votes?: JudgeVote[];
};

/**
 * Parse a verdict. Code fields start as the Judge's stance and empty totals;
 * verification sets them from the factor weights.
 */
export const verdictInput = verdictSchema.transform((raw): Verdict => ({
  ...raw,
  judge_stance: raw.stance,
  confidence: "medium",
  scores: { bull: 0, bear: 0 },
}));
