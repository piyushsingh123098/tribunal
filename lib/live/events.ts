import type { Opening, Rebuttal, Stance, Verdict } from "@/lib/agents/schemas";
import type { TribunalEvent } from "@/lib/agents/tribunal";
import { problems } from "@/lib/view/checks";
import {
  describeVotes,
  type PackView,
  type Side,
  type Votes,
} from "@/lib/view/report";

/** Who is speaking when: "bull.opening", ..., "judge.vote2". */
export type StepKey =
  `${Side}.${"opening" | "rebuttal"}` | `judge.vote${number}`;

export type LiveVote = {
  stance: Stance;
  judge_stance: Stance;
  bull: number;
  bear: number;
};

export type LiveVerdict = Pick<
  Verdict,
  "stance" | "judge_stance" | "confidence" | "scores" | "summary"
> & { borderline: boolean; votes: Votes | null };

/** What the page is told, one row of `report_events` each. */
export type LiveEvent =
  /** Prices and news are being fetched: a stock's first time, or a refresh. */
  | { type: "gathering" }
  | { type: "pack"; pack: PackView }
  | { type: "started"; step: StepKey }
  /** `caught` is what the checks found; with `redo` the answer is sent back. */
  | { type: "checked"; step: StepKey; caught: string[]; redo: boolean }
  | { type: "opening"; side: Side; opening: Opening }
  | { type: "rebuttal"; side: Side; rebuttal: Rebuttal }
  | { type: "vote"; vote: number; result: LiveVote }
  | { type: "verdict"; verdict: LiveVerdict }
  /** The report is stored: the stock page can show it. */
  | { type: "saved" }
  | { type: "failed"; reason: FailReason };

export type FailReason = "no_data" | "debate" | "storage";

function stepOf(e: { agent: string; round: string; vote?: number }): StepKey {
  return e.agent === "judge"
    ? `judge.vote${e.vote ?? 1}`
    : (`${e.agent}.${e.round}` as StepKey);
}

/**
 * An engine event as the page needs it, or null when the page has no use for
 * it. Error texts stay in the job's log: they are written for developers.
 */
export function toLiveEvent(e: TribunalEvent): LiveEvent | null {
  switch (e.type) {
    case "agent_started":
      return { type: "started", step: stepOf(e) };
    case "verification":
      return {
        type: "checked",
        step: stepOf(e),
        redo: e.regenerating,
        caught: problems(e.result),
      };
    case "agent_done": {
      if (e.agent === "judge") {
        const v = e.output as Verdict;
        return {
          type: "vote",
          vote: e.vote ?? 1,
          result: {
            stance: v.stance,
            judge_stance: v.judge_stance,
            ...v.scores,
          },
        };
      }
      return e.round === "opening"
        ? { type: "opening", side: e.agent, opening: e.output as Opening }
        : { type: "rebuttal", side: e.agent, rebuttal: e.output as Rebuttal };
    }
    case "verdict": {
      const { stance, judge_stance, confidence, scores, summary, borderline } =
        e.verdict;
      return {
        type: "verdict",
        verdict: {
          stance,
          judge_stance,
          confidence,
          scores,
          summary,
          borderline: !!borderline,
          votes: describeVotes(e.verdict),
        },
      };
    }
    // The job sends its own versions of these: "pack" and "saved" or "failed".
    case "pack_ready":
    case "saved":
    case "error":
      return null;
  }
}
