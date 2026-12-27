import { describe, expect, it } from "vitest";
import {
  opening,
  rebuttal,
  testPack,
  verdict,
} from "@/lib/agents/__fixtures__";
import { publishVotes } from "@/lib/agents/reasoning";
import type { Stance } from "@/lib/agents/schemas";
import type { TribunalEvent } from "@/lib/agents/tribunal";
import { verifyOpening } from "@/lib/agents/verify";
import { toPackView } from "@/lib/view/report";
import { toLiveEvent, type LiveEvent } from "./events";
import { applyRows, isNews, START, statusLine, type EventRow } from "./state";

const at = (seq: number) =>
  new Date(Date.UTC(2026, 11, 24, 5, 0, seq * 10)).toISOString();
const rows = (...events: LiveEvent[]): EventRow[] =>
  events.map((event, i) => ({ seq: i + 1, event, created_at: at(i + 1) }));

const vote = (stance: Stance, bull: number, bear: number) =>
  verdict({ stance, scores: { bull, bear } });
const live = (e: TribunalEvent) => toLiveEvent(e)!;
const cast = (n: number, v = vote("Cautious", 2, 5)) =>
  live({
    type: "agent_done",
    agent: "judge",
    round: "verdict",
    output: v,
    vote: n,
  });

const pack: LiveEvent = { type: "pack", pack: toPackView(testPack) };
const openings: LiveEvent[] = [
  { type: "opening", side: "bull", opening: opening() },
  { type: "opening", side: "bear", opening: opening() },
];
const rebuttals: LiveEvent[] = [
  { type: "rebuttal", side: "bull", rebuttal: rebuttal() },
  { type: "rebuttal", side: "bear", rebuttal: rebuttal() },
];
const split = publishVotes(
  [vote("Neutral", 3, 3), vote("Cautious", 2, 5), vote("Cautious", 2, 5)].map(
    (v) => ({ verdict: v, problems: 0, warnings: false }),
  ),
).verdict;

describe("a live trial's state", () => {
  it("tells news from work in progress", () => {
    const checked = (caught: string[]): LiveEvent => ({
      type: "checked",
      step: "bull.opening",
      caught,
      redo: false,
    });
    const quiet: LiveEvent[] = [
      { type: "gathering" },
      pack,
      { type: "started", step: "bull.opening" },
      checked([]),
    ];
    expect(quiet.filter(isNews)).toEqual([]);
    const news = [checked(["x"]), ...openings, ...rebuttals, cast(1)];
    expect([...news, { type: "saved" } as const].every(isNews)).toBe(true);
  });

  it("moves through the five stages, noting when each ended", () => {
    const all = rows(
      pack,
      ...openings,
      ...rebuttals,
      cast(1),
      live({ type: "verdict", verdict: split }),
      { type: "saved" },
    );
    const s = applyRows(START, all);
    expect(s.finished).toEqual([1, 3, 5, 7, 8].map(at));
    expect(applyRows(START, all.slice(0, 2)).finished).toHaveLength(1);
    expect(s.end).toBe("saved");
  });

  it("ends up the same however the rows arrive, also after a reconnect", () => {
    const all = rows(pack, ...openings, ...rebuttals, cast(1));
    const whole = applyRows(START, all);
    const early = applyRows(START, all.slice(0, 3));
    // The reconnect reads some rows again.
    expect(applyRows(early, all.slice(1))).toEqual(whole);
  });

  it("shows what a check caught and that the answer is being redone", () => {
    const { result } = verifyOpening(
      testPack,
      opening({ thesis: "The sector trades at 25x." }),
    );
    const at = { agent: "bull", round: "opening" } as const;
    const sent = rows(
      pack,
      { type: "started", step: "bull.opening" },
      { type: "started", step: "bear.opening" },
      live({ type: "verification", ...at, result, regenerating: true }),
      live({ type: "verification", ...at, result, regenerating: true }),
    );
    const s = applyRows(START, sent);
    const step = s.steps["bull.opening"]!;
    expect(step.status).toBe("redoing");
    // Said once, however often it is found.
    expect(step.notes).toEqual([
      { text: expect.stringContaining("25x"), outcome: "sent_back" },
    ]);
    expect(statusLine(s)).toBe(
      "The Bull's opening failed a check. It is writing it again.",
    );
  });

  it("collects the Judge's votes and the borderline verdict", () => {
    let s = applyRows(
      START,
      rows(pack, ...openings, ...rebuttals, cast(1), {
        type: "started",
        step: "judge.vote2",
      }),
    );
    expect(s.votes[1]).toEqual({
      stance: "Cautious",
      judge_stance: "Neutral",
      bull: 2,
      bear: 5,
    });
    expect(statusLine(s)).toContain("votes twice more");
    s = applyRows(START, rows(live({ type: "verdict", verdict: split })));
    expect(s.verdict).toMatchObject({
      stance: "Cautious",
      borderline: true,
      votes: { tally: "2–1" },
    });
    expect(statusLine(s)).toBe("The Judge has ruled: Cautious, borderline.");
  });

  it("says plainly that a trial failed", () => {
    const s = applyRows(
      START,
      rows(pack, { type: "failed", reason: "debate" }),
    );
    expect(s.end).toBe("debate");
    expect(statusLine(s)).toContain("Nothing was published");
  });
});

describe("events for the page", () => {
  it("never carries the engine's error texts", () => {
    expect(
      toLiveEvent({ type: "error", message: "groq: HTTP 429 key …" }),
    ).toBeNull();
  });

  it("keeps the forbidden word itself off the screen", () => {
    const { result } = verifyOpening(
      testPack,
      opening({ thesis: "A multibagger in the making." }),
    );
    const e = live({
      type: "verification",
      agent: "bull",
      round: "opening",
      result,
      regenerating: true,
    });
    expect(JSON.stringify(e)).toContain("advice wording");
    expect(JSON.stringify(e)).not.toMatch(/multibagger/i);
  });
});
