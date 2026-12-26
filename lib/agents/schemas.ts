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

type Side = "bull" | "bear";

const weighing = z.object({
  side: z.enum(["bull", "bear"]),
  /** 0-based index into that side's opening arguments. */
  argument: z.number().int().min(0),
  rebuttal_effect: z.enum(REBUTTAL_EFFECTS),
  why_it_stands: words(40),
  weight: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
});

/** The Judge's answer to a debate with this many arguments a side: one weight for each. */
export const verdictSchema = (count: Record<Side, number>) =>
  z.object({
    /** The Judge's own call. Code sets the official stance from the weights. */
    stance: z.enum(STANCES),
    summary: words(90),
    weights: z.array(weighing).superRefine((given, ctx) => {
      const names = (["bull", "bear"] as const).flatMap((side) =>
        Array.from({ length: count[side] }, (_, i) => `${side} ${i}`),
      );
      const got = given.map((w) => `${w.side} ${w.argument}`);
      const wrong = [
        ["missing", names.filter((n) => !got.includes(n))],
        ["not an argument", got.filter((n) => !names.includes(n))],
        ["given twice", got.filter((n, i) => got.indexOf(n) !== i)],
      ] as const;
      for (const [what, which] of wrong)
        if (which.length)
          ctx.addIssue({
            code: "custom",
            message: `needs one entry for each argument; ${what}: ${which.join(", ")}`,
          });
    }),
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
type RawVerdict = z.infer<ReturnType<typeof verdictSchema>>;

/** One argument as the Judge weighed it. Before prompts v9.3: one of 3 factors the Judge picked. */
type Factor = {
  /** The argument's own words, filled in by code. */
  factor: string;
  favours: Side;
  evidence: string[];
  /** Its place in that side's opening (prompts v9.3+). */
  argument?: number;
} & Pick<
  z.infer<typeof weighing>,
  "rebuttal_effect" | "why_it_stands" | "weight"
>;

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

type OneVerdict = Omit<RawVerdict, "weights" | "stance"> &
  VerdictByCode & {
    /** Every argument of both sides, the Bull's first (prompts v9.3+). */
    decisive_factors: Flagged<Factor>[];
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
  /** A scheduled refresh that wasn't clear enough to change the stance, and what it gave. */
  kept_stance?: {
    lean: Stance;
    confidence: OneVerdict["confidence"];
    /** When the report that set the published stance was made. */
    since: string;
  };
};

/**
 * Parse a verdict on this debate. Each weight is joined to the argument it is
 * about, with the argument's evidence and any flag it carries. Code fields
 * start as the Judge's stance and empty totals; verification sets them.
 */
export const verdictInput = (
  openings: Record<Side, Opening>,
  rebuttals: Record<Side, Rebuttal>,
) =>
  verdictSchema({
    bull: openings.bull.arguments.length,
    bear: openings.bear.arguments.length,
  }).transform(({ weights, ...raw }): Verdict => {
    const other = { bull: rebuttals.bear, bear: rebuttals.bull };
    return {
      ...raw,
      decisive_factors: (["bull", "bear"] as const).flatMap((side) =>
        openings[side].arguments.map((a, i) => {
          const w = weights.find((x) => x.side === side && x.argument === i)!;
          const answered = other[side].rebuttals.some(
            (b) => b.target_argument === i,
          );
          return {
            factor: a.point,
            favours: side,
            evidence: a.evidence,
            argument: i,
            // Whether it was answered at all is a fact, not a judgment.
            rebuttal_effect: answered ? w.rebuttal_effect : "not_answered",
            why_it_stands: w.why_it_stands,
            weight: w.weight,
            ...(a.unverified ? { unverified: true as const } : {}),
          };
        }),
      ),
      judge_stance: raw.stance,
      confidence: "medium",
      scores: { bull: 0, bear: 0 },
    };
  });
