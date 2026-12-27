import type { Opening, Rebuttal } from "@/lib/agents/schemas";
import type { PackView, Side } from "@/lib/view/report";
import type {
  FailReason,
  LiveEvent,
  LiveVerdict,
  LiveVote,
  StepKey,
} from "./events";

/** A row of `report_events`. */
export type EventRow = { seq: number; event: LiveEvent; created_at: string };

export type StepNote = { text: string; outcome: "sent_back" | "marked" };
export type StepState = {
  status: "working" | "redoing" | "done";
  notes: StepNote[];
};

export const STAGES = [
  "Data",
  "Opening",
  "Rebuttal",
  "Verdict",
  "Checked",
] as const;

export type LiveState = {
  /** The last event applied. */
  last: number;
  gathering: boolean;
  pack?: PackView;
  steps: Partial<Record<StepKey, StepState>>;
  openings: Partial<Record<Side, Opening>>;
  rebuttals: Partial<Record<Side, Rebuttal>>;
  /** By vote number, starting at 1. */
  votes: Record<number, LiveVote>;
  verdict?: LiveVerdict;
  end?: "saved" | FailReason;
  /** When each finished stage ended, in order. */
  finished: string[];
};

export const START: LiveState = {
  last: 0,
  gathering: false,
  steps: {},
  openings: {},
  rebuttals: {},
  votes: {},
  finished: [],
};

/** How many stages are over. */
function stagesDone(s: LiveState): number {
  const over = [
    !!s.pack,
    !!s.openings.bull && !!s.openings.bear,
    !!s.rebuttals.bull && !!s.rebuttals.bear,
    !!s.verdict,
    s.end === "saved",
  ];
  const next = over.indexOf(false);
  return next === -1 ? over.length : next;
}

function change(s: LiveState, e: LiveEvent): LiveState {
  const step = (key: StepKey, next: Partial<StepState>): LiveState => ({
    ...s,
    steps: {
      ...s.steps,
      [key]: { status: "working", notes: [], ...s.steps[key], ...next },
    },
  });
  const done = (key: StepKey) => step(key, { status: "done" }).steps;
  switch (e.type) {
    case "gathering":
      return { ...s, gathering: true };
    case "pack":
      return { ...s, pack: e.pack };
    case "started":
      return step(e.step, { status: "working" });
    case "checked": {
      const outcome = e.redo ? "sent_back" : "marked";
      const notes = [...(s.steps[e.step]?.notes ?? [])];
      for (const text of e.caught)
        if (!notes.some((n) => n.text === text && n.outcome === outcome))
          notes.push({ text, outcome });
      return step(e.step, { status: e.redo ? "redoing" : "working", notes });
    }
    case "opening":
      return {
        ...s,
        steps: done(`${e.side}.opening`),
        openings: { ...s.openings, [e.side]: e.opening },
      };
    case "rebuttal":
      return {
        ...s,
        steps: done(`${e.side}.rebuttal`),
        rebuttals: { ...s.rebuttals, [e.side]: e.rebuttal },
      };
    case "vote":
      return {
        ...s,
        steps: done(`judge.vote${e.vote}`),
        votes: { ...s.votes, [e.vote]: e.result },
      };
    case "verdict":
      return { ...s, verdict: e.verdict };
    case "saved":
      return { ...s, end: "saved" };
    case "failed":
      return { ...s, end: e.reason };
  }
}

/** Apply new rows in order. Rows seen before change nothing. */
export function applyRows(state: LiveState, rows: EventRow[]): LiveState {
  return rows.reduce((s, row) => {
    if (row.seq <= s.last) return s;
    const next = { ...change(s, row.event), last: row.seq };
    const more = Math.max(0, stagesDone(next) - s.finished.length);
    return {
      ...next,
      finished: [...s.finished, ...Array<string>(more).fill(row.created_at)],
    };
  }, state);
}

/** Whether an event puts something on the page to read. */
export function isNews(e: LiveEvent): boolean {
  switch (e.type) {
    case "gathering":
    case "pack":
    case "started":
      return false;
    // A clean check leaves no note.
    case "checked":
      return e.caught.length > 0;
    default:
      return true;
  }
}

const NAME = { bull: "The Bull", bear: "The Bear" } as const;

export const FAILED: Record<FailReason, string> = {
  no_data: "There wasn't enough data on this stock to hold a trial.",
  debate:
    "The trial broke off: the AI models didn't give a usable answer. Nothing was published.",
  storage: "The trial ended, but its report couldn't be saved.",
};

/** What a round is doing, in one sentence. */
function roundLine(s: LiveState, round: "opening" | "rebuttal"): string {
  const sides = ["bull", "bear"] as const;
  const status = (side: Side) => s.steps[`${side}.${round}`]?.status;
  const word = round === "opening" ? "opening" : "answer";
  const redoing = sides.filter((x) => status(x) === "redoing");
  if (redoing.length === 2)
    return `Both sides failed a check. They are writing their ${word}s again.`;
  if (redoing.length)
    return `${NAME[redoing[0]!]}'s ${word} failed a check. It is writing it again.`;
  const ready = sides.find((x) => status(x) === "done");
  if (ready)
    return `${NAME[ready]} is done. ${NAME[ready === "bull" ? "bear" : "bull"]} is still writing.`;
  return round === "opening"
    ? "Both sides are writing their openings, from the same evidence."
    : "Now they answer each other.";
}

/** Said beside the button and for as long as a trial is on. */
export const WAIT =
  "This takes 5-10 minutes. You can leave; the report will be here when you return.";

/** Where the trial is, in one sentence. */
export function statusLine(s: LiveState): string {
  if (s.end === "saved") return "The report is saved.";
  if (s.end) return FAILED[s.end];
  if (s.verdict)
    return `The Judge has ruled: ${s.verdict.stance}${s.verdict.borderline ? ", borderline" : ""}.`;
  switch (stagesDone(s)) {
    case 0:
      return s.gathering
        ? "Fetching prices, accounts and headlines."
        : "The clerk is opening the courtroom.";
    case 1:
      return roundLine(s, "opening");
    case 2:
      return roundLine(s, "rebuttal");
    default:
      if (s.steps["judge.vote2"])
        return "The first vote left room for doubt, so the Judge votes twice more.";
      return s.steps["judge.vote1"]?.status === "redoing"
        ? "The Judge's answer failed a check. It is weighing the case again."
        : "The Judge is weighing the arguments.";
  }
}
