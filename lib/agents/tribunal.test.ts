import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildDataPack } from "@/lib/data/pack";
import type { AdminClient } from "@/lib/db/server";
import { opening, rebuttal, ruling, testPack, verdict } from "./__fixtures__";
import { LLMUnavailableError } from "./errors";
import type { CallLLM, LLMCall } from "./llm";
import { verdictInput, type Stance, type Verdict } from "./schemas";
import {
  runTribunal,
  type TribunalEvent,
  type TribunalOptions,
} from "./tribunal";

vi.mock("@/lib/data/pack", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/data/pack")>()),
  buildDataPack: vi.fn(),
}));
beforeEach(() => void vi.mocked(buildDataPack).mockResolvedValue(testPack));

type Row = Record<string, unknown>;

/** In-memory reports table supporting just the calls the orchestrator makes. */
function fakeDb(rows: Row[] = [], broken = false) {
  const table = () => {
    const filters: [string, unknown][] = [];
    let patch: Row | undefined;
    // "model_info->>prompt_version" reads a JSON field, as Postgres does.
    const field = (r: Row, k: string) => {
      const [col, key] = k.split("->>");
      const v = r[col!];
      return key ? (v as Record<string, unknown> | null)?.[key] : v;
    };
    const match = () =>
      rows.filter((r) =>
        filters.every(([k, v]) =>
          Array.isArray(v) ? v.includes(field(r, k)) : field(r, k) === v,
        ),
      );
    const error = broken ? { message: "db down" } : null;
    const q = {
      select: () => q,
      order: () => q,
      limit: () => q,
      eq: (k: string, v: unknown) => {
        filters.push([k, v]);
        return q;
      },
      in: (k: string, v: unknown[]) => q.eq(k, v),
      insert: (row: Row) => {
        if (!broken) rows.push({ id: `r${rows.length + 1}`, ...row });
        return q;
      },
      update: (p: Row) => {
        patch = p;
        return q;
      },
      maybeSingle: async () => ({ data: match().at(-1) ?? null, error }),
      single: async () => ({ data: rows.at(-1) ?? null, error }),
      then: (resolve: (v: unknown) => void) => {
        if (patch) match().forEach((r) => Object.assign(r, patch));
        resolve({ error });
      },
    };
    return q;
  };
  return { db: { from: table } as unknown as AdminClient, rows };
}

type Kind = `${"bull" | "bear"}.${"opening" | "rebuttal"}` | "judge";
const kindOf = (call: LLMCall<unknown>): Kind =>
  call.role === "judge"
    ? "judge"
    : `${call.role as "bull" | "bear"}.${call.system.includes('"rebuttals"') ? "rebuttal" : "opening"}`;

/** LLM that answers cleanly unless told otherwise; queues are per agent step. */
function fakeLLM(overrides: Partial<Record<Kind, unknown[]>> = {}) {
  const calls: { kind: Kind; user: string }[] = [];
  const llm: CallLLM = async (call) => {
    const kind = kindOf(call);
    calls.push({ kind, user: call.user });
    const queue = overrides[kind];
    const fallback =
      kind === "judge"
        ? ruling()
        : kind.endsWith("rebuttal")
          ? rebuttal()
          : opening();
    const reply = queue?.length ? queue.shift() : fallback;
    if (reply instanceof Error) throw reply;
    return {
      data: call.schema.parse(reply),
      provider: "fake",
      model: "m",
      usage: { input: 100, output: 10 },
      latencyMs: 1,
      invalidReplies: 0,
    };
  };
  return { llm, calls };
}

/** News check that supports everything unless a claim's text matches `reject`. */
const fakeChecker =
  (
    reject?: RegExp,
    verdict: "not_supported" | "partly" = "not_supported",
  ): CallLLM =>
  async (call) => {
    // News claims are "CLAIM n: text"; rebuttal checks are "ITEM n" blocks.
    const claims =
      call.user.match(/^CLAIM \d+.*$/gm) ??
      call.user.split(/^ITEM \d+$/m).slice(1);
    return {
      data: call.schema.parse({
        results: claims.map((c, claim) => ({
          claim,
          verdict: reject?.test(c) ? verdict : "supported",
          added_fact: "something",
          reason: "because",
        })),
      }),
      provider: "fake",
      model: "small",
      usage: { input: 50, output: 5 },
      latencyMs: 1,
      invalidReplies: 0,
    };
  };

const badOpening = () => opening({ thesis: "The sector trades at 25x." });

const run = (options: TribunalOptions) =>
  runTribunal("TEST", { checker: fakeChecker(), ...options });

describe("runTribunal", () => {
  it("runs both rounds and the verdict, saves, and reports each step", async () => {
    const { db, rows } = fakeDb();
    const { llm, calls } = fakeLLM();
    const events: TribunalEvent[] = [];
    const r = await run({
      db,
      llm,
      onEvent: (e) => events.push(e),
    });

    expect(r).toMatchObject({ status: "completed", cached: false, id: "r1" });
    expect(calls.map((c) => c.kind)).toEqual([
      "bull.opening",
      "bear.opening",
      "bull.rebuttal",
      "bear.rebuttal",
      "judge",
      "judge",
      "judge",
    ]);
    expect(calls[2]!.user).toContain("BEAR OPENING");
    expect(calls[2]!.user).not.toContain("BULL OPENING");
    for (const part of ["BULL OPENING", "BEAR OPENING", "BULL REB", "BEAR REB"])
      expect(calls[4]!.user).toContain(part);
    expect(rows[0]).toMatchObject({
      ticker: "TEST.NS",
      as_of: "2026-12-21",
      status: "completed",
      bull: { opening: opening(), rebuttal: rebuttal() },
      judge: {
        stance: "Neutral",
        weight_stance: "Neutral",
        judge_stance: "Neutral",
      },
      model_info: { models: ["fake/m", "fake/small"] },
    });
    // 4 debate calls and 3 votes, a news check for each side's two rounds and
    // each vote's summary (they cite N2), and a check on how each vote
    // describes the rebuttals.
    expect(r.usage.filter((u) => u.agent !== "checker")).toHaveLength(7);
    expect(r.usage.filter((u) => u.agent === "checker")).toHaveLength(10);
    expect(rows[0]!.usage).toHaveLength(17);
    // Each weight is joined to its argument. Argument 1 had no rebuttal, so
    // "failed" is corrected.
    expect(r.judge!.scores).toEqual({ bull: 4, bear: 2 });
    expect(r.judge!.decisive_factors).toHaveLength(6);
    expect(r.judge!.decisive_factors[1]).toEqual({
      factor: opening().arguments[1]!.point,
      evidence: ["F15"],
      favours: "bull",
      argument: 1,
      rebuttal_effect: "not_answered",
      why_it_stands: "The rebuttal cited no evidence against it.",
      weight: 1,
    });
    expect(r.judge!.judge_votes).toHaveLength(3);
    expect(Object.keys(r.verification)).toContain("judge.verdict");
    expect(Object.keys(r.verification).join()).not.toContain("vote");

    const types = events.map((e) => e.type);
    expect(types[0]).toBe("pack_ready");
    expect(types.slice(-2)).toEqual(["verdict", "saved"]);
    expect(types.filter((t) => t === "agent_started")).toHaveLength(7);
    expect(types.filter((t) => t === "agent_done")).toHaveLength(7);
    expect(types.filter((t) => t === "verification")).toHaveLength(7);
  });

  it("returns the cached report unless forced or the snapshot changed", async () => {
    const { db, rows } = fakeDb();
    const { llm, calls } = fakeLLM();
    await run({ db, llm });
    const again = await run({ db, llm });
    expect(again).toMatchObject({ cached: true, id: "r1" });
    expect(again.judge).toMatchObject({
      stance: "Neutral",
      summary: verdict().summary,
    });
    expect(calls).toHaveLength(7);

    await run({ db, llm, force: true });
    expect(calls).toHaveLength(14);
    vi.mocked(buildDataPack).mockResolvedValue({
      ...testPack,
      asOf: "2026-12-22",
    });
    await run({ db, llm });
    expect(calls).toHaveLength(21);
    expect(rows).toHaveLength(3);
  });

  it("writes nothing to the database when told not to save", async () => {
    const { db, rows } = fakeDb();
    const events: TribunalEvent[] = [];
    const r = await run({
      db,
      llm: fakeLLM().llm,
      force: true,
      save: false,
      onEvent: (e) => events.push(e),
    });
    expect(r).toMatchObject({ id: null, status: "completed", errors: [] });
    expect(r.judge).not.toBeNull();
    expect(rows).toEqual([]);
    expect(events.some((e) => e.type === "saved")).toBe(false);
  });

  it("regenerates once with feedback and completes cleanly if fixed", async () => {
    const { db } = fakeDb();
    const { llm, calls } = fakeLLM({ "bull.opening": [badOpening()] });
    const r = await run({ db, llm });
    const bull = calls.filter((c) => c.kind === "bull.opening");
    expect(bull).toHaveLength(2);
    expect(bull[1]!.user).toContain('"25x" (thesis)');
    expect(r.status).toBe("completed");
    expect(r.verification["bull.opening"]).toMatchObject({
      warnings: false,
      unverified_numbers: [],
      first_attempt: { unverified_numbers: [{ text: "25x" }] },
    });
  });

  it("keeps a still-failing answer, marks it, and is not cached", async () => {
    const { db } = fakeDb();
    const bad = opening();
    bad.arguments[0]!.point = "ROE is 25%.";
    const { llm, calls } = fakeLLM({ "bear.opening": [bad, bad] });
    const r = await run({ db, llm });
    expect(calls.filter((c) => c.kind === "bear.opening")).toHaveLength(2);
    expect(r.status).toBe("completed_with_warnings");
    expect(r.bear.opening!.arguments[0]!.unverified).toBe(true);
    expect((await run({ db, llm })).cached).toBe(false);
  });

  it("keeps the first answer when the second try fails outright", async () => {
    const { db } = fakeDb();
    const { llm } = fakeLLM({
      "bull.opening": [badOpening(), new LLMUnavailableError("x", "down")],
    });
    const r = await run({ db, llm });
    expect(r.status).toBe("completed_with_warnings");
    expect(r.bull.opening!.thesis).toContain("25x");
  });

  it("asks again when too few arguments have a valid citation", async () => {
    const { db } = fakeDb();
    const uncited = opening();
    uncited.arguments.forEach((a) => (a.evidence = ["F99"]));
    const { llm } = fakeLLM({ "bull.opening": [uncited] });
    const r = await run({ db, llm });
    expect(r.status).toBe("completed");
    expect(r.bull.opening!.arguments).toHaveLength(3);
  });

  it.each([
    ["bear.opening", 2, ["bull"]],
    ["bull.rebuttal", 4, ["bull", "bear"]],
    ["judge", 7, ["bull", "bear"]],
  ] as const)(
    "saves a failed report with what exists when %s fails",
    async (kind, expectedCalls, sides) => {
      const { db, rows } = fakeDb();
      const { llm, calls } = fakeLLM({
        [kind]: Array(3).fill(new LLMUnavailableError("x", "down")),
      });
      const r = await run({ db, llm });
      expect(r).toMatchObject({ status: "failed", judge: null, id: "r1" });
      expect(r.errors[0]).toContain("x: down");
      expect(calls).toHaveLength(expectedCalls);
      expect(rows[0]!.status).toBe("failed");
      for (const s of sides) expect(r[s].opening).toBeDefined();
    },
  );

  it("still returns the report when the database is down", async () => {
    const { db } = fakeDb([], true);
    const r = await run({ db, llm: fakeLLM().llm });
    expect(r).toMatchObject({ status: "completed", id: null });
    expect(r.errors[0]).toContain("db down");
  });

  it("redoes an answer whose news claim is not supported, and flags it if it stays", async () => {
    const { db } = fakeDb();
    const { llm, calls } = fakeLLM();
    const r = await run({ db, llm, checker: fakeChecker(/Volumes rose/) });
    const bull = calls.filter((c) => c.kind === "bull.opening");
    expect(bull).toHaveLength(2);
    expect(bull[1]!.user).toContain(
      "arguments[2] misreads its news (N2): because",
    );
    expect(r.bull.opening!.arguments.map((a) => a.unverified)).toEqual([
      undefined,
      undefined,
      true,
    ]);
    expect(r.status).toBe("completed_with_warnings");
  });

  it("checks the thesis and summary against everything the answer cites", async () => {
    const { db } = fakeDb();
    const { llm } = fakeLLM();
    const r = await run({ db, llm });
    expect(
      r.verification["bull.opening"]!.news_checks.map((c) => c.where),
    ).toContain("thesis");
  });

  it("flags a partly supported claim without redoing it", async () => {
    const { db } = fakeDb();
    const { llm, calls } = fakeLLM();
    const checker = fakeChecker(/Volumes rose/, "partly");
    const r = await run({ db, llm, checker });
    expect(calls).toHaveLength(7);
    expect(r.bull.opening!.arguments[2]!.unverified).toBe(true);
    expect(r.status).toBe("completed_with_warnings");
  });

  it("treats claims as unproven when the news check can't run", async () => {
    const { db } = fakeDb();
    const { llm, calls } = fakeLLM();
    const r = await run({
      db,
      llm,
      checker: () => Promise.reject(new LLMUnavailableError("x", "down")),
    });
    expect(calls).toHaveLength(7);
    expect(r.verification["bull.opening"]!.news_checks).toMatchObject([
      { where: "arguments[2]", news: ["N2"], verdict: "unchecked" },
      { where: "thesis", news: ["N2"], verdict: "unchecked" },
    ]);
    expect(r.bull.opening!.arguments[2]!.unverified).toBe(true);
  });

  it("redoes a verdict that misdescribes a rebuttal", async () => {
    const { db } = fakeDb();
    const { llm, calls } = fakeLLM();
    const checker = fakeChecker(/DESCRIPTION: Growth explains/);
    const r = await run({ db, llm, checker });
    const judge = calls.filter((c) => c.kind === "judge");
    expect(judge).toHaveLength(6); // each of the 3 votes is redone
    const redo = judge.at(-1)!.user;
    expect(redo).toContain(
      "weights[3]: why_it_stands misdescribes the rebuttal",
    );
    // The redo still sees the Judge's own stance, not the one code set.
    expect(redo).toContain('"stance":"Neutral"');
    expect(redo).toContain('"side":"bear","argument":0');
    expect(redo).not.toContain('"judge_stance"');
    expect(redo).not.toContain('"decisive_factors"');
    const v = r.verification["judge.verdict"]!;
    expect(v.rebuttal_checks.map((c) => c.where)).toEqual([
      "decisive_factors[0]",
      "decisive_factors[2]",
      "decisive_factors[3]",
      "decisive_factors[5]",
    ]);
    expect(r.judge!.decisive_factors[3]!.unverified).toBe(true);
  });

  it("asks again when the Judge leaves an argument out or weighs one twice", () => {
    const schema = verdictInput(
      { bull: opening(), bear: opening() },
      { bull: rebuttal(), bear: rebuttal() },
    );
    const message = (weights: unknown[]) =>
      schema.safeParse({ ...ruling(), weights }).error?.issues[0]?.message;
    const { weights } = ruling();
    expect(message(weights)).toBeUndefined();
    expect(message(weights.slice(0, 5))).toContain("missing: bear 2");
    expect(message([...weights, weights[0]])).toContain("given twice: bull 0");
    expect(message([...weights, { ...weights[0], argument: 7 }])).toContain(
      "not an argument: bull 7",
    );
  });

  it("carries an argument's failed check over to its weight", async () => {
    const { db } = fakeDb();
    const { llm } = fakeLLM();
    const checker = fakeChecker(/Volumes rose/, "partly");
    const r = await run({ db, llm, checker });
    expect(r.judge!.decisive_factors.map((f) => !!f.unverified)).toEqual([
      false,
      false,
      true,
      false,
      false,
      true,
    ]);
  });

  it("publishes the majority of three votes on one debate", async () => {
    const { db } = fakeDb();
    const { llm, calls } = fakeLLM({
      judge: [ruling("Neutral", [3, 1, 0]), ruling("Neutral", [2, 0, 0])],
    });
    const r = await run({ db, llm });
    expect(calls.filter((c) => c.kind !== "judge")).toHaveLength(4);
    expect(r.judge!.stance).toBe("Neutral");
    expect(r.judge!.borderline).toBeUndefined();
    expect(r.judge!.judge_votes!.filter((v) => v.published)).toHaveLength(1);
    expect(r.judge!.judge_votes![0]!.checks).toMatchObject({ warnings: false });
  });

  it("asks for no more votes when the first has a clear lead", async () => {
    const { db } = fakeDb();
    const clear = ruling("Favourable", [3, 3, 0], [1, 0, 0]);
    const { llm, calls } = fakeLLM({ judge: [clear] });
    const r = await run({ db, llm });
    expect(calls.filter((c) => c.kind === "judge")).toHaveLength(1);
    expect(r.judge).toMatchObject({
      stance: "Favourable",
      scores: { bull: 6, bear: 1 },
    });
    expect(r.judge!.borderline).toBeUndefined();
    expect(r.status).toBe("completed");
  });

  it("stops after a level first vote, unless every vote is asked for", async () => {
    const votes = async (options: TribunalOptions) => {
      const { llm } = fakeLLM({
        judge: [ruling("Neutral", [2, 1, 0], [3, 0, 0])],
      });
      const r = await run({ db: fakeDb().db, llm, ...options });
      return r.judge!.judge_votes!.length;
    };
    expect(await votes({})).toBe(1);
    expect(await votes({ allVotes: true })).toBe(3);
  });

  it("still publishes with two votes, but doesn't call the report clean", async () => {
    const { db } = fakeDb();
    const { llm } = fakeLLM({ judge: [new LLMUnavailableError("x", "down")] });
    const r = await run({ db, llm });
    expect(r.judge!.judge_votes).toHaveLength(2);
    expect(r.judge!.borderline).toBeUndefined();
    expect(r.status).toBe("completed_with_warnings");
  });

  it("offers a list on the redo and drops a condition that still fails", async () => {
    const { db } = fakeDb();
    const bad = {
      ...ruling(),
      what_would_change_view: [
        ...verdict().what_would_change_view,
        { condition: "ROE [F11] falls below 12%", towards: "Cautious" },
      ],
    };
    const { llm, calls } = fakeLLM({ judge: Array(6).fill(bad) });
    const r = await run({ db, llm });
    const redo = calls.filter((c) => c.kind === "judge").at(-1)!.user;
    expect(redo).toContain('"ROE [F11] rises for two more quarters"');
    expect(r.judge!.what_would_change_view).toEqual(
      verdict().what_would_change_view,
    );
    expect(r.verification["judge.verdict"]).toMatchObject({
      dropped_conditions: ["ROE [F11] falls below 12%"],
      unverified_numbers: [],
      weak_conditions: [],
      warnings: true,
    });
  });

  describe("on a scheduled refresh", () => {
    /** Published before: this stance. Then a refresh whose votes are these. */
    const refresh = async (
      stance: Stance,
      judge: ReturnType<typeof ruling>[],
      {
        kept,
        ...options
      }: TribunalOptions & { kept?: Verdict["kept_stance"] } = {},
    ) => {
      vi.mocked(buildDataPack).mockResolvedValue({
        ...testPack,
        notes: [],
        missing: [],
      });
      const { db } = fakeDb([
        {
          id: "old",
          ticker: "TEST.NS",
          status: "completed",
          created_at: "2026-12-20T10:00:00Z",
          judge: { ...verdict(), stance, kept_stance: kept },
        },
      ]);
      const { llm, calls } = fakeLLM({ judge });
      const r = await run({ db, llm, steady: true, ...options });
      const votes = calls.filter((c) => c.kind === "judge").length;
      return { judge: r.judge!, votes };
    };
    const favourable = ruling("Favourable", [3, 3, 1], [1, 0, 0]);
    const neutral = ruling("Neutral", [3, 1, 0], [2, 0, 0]);

    it("changes the stance when all votes agree, and holds them all to find out", async () => {
      const { judge, votes } = await refresh("Neutral", [
        favourable,
        favourable,
        favourable,
      ]);
      expect(votes).toBe(3); // a lead of 6 would stand alone otherwise
      expect(judge.stance).toBe("Favourable");
      expect(judge.kept_stance).toBeUndefined();
    });

    it("keeps the old stance after a split vote, and records what the run gave", async () => {
      const { judge } = await refresh("Neutral", [
        favourable,
        neutral,
        favourable,
      ]);
      expect(judge).toMatchObject({
        stance: "Neutral",
        confidence: "low",
        borderline: true,
        kept_stance: {
          lean: "Favourable",
          confidence: "medium",
          since: "2026-12-20T10:00:00Z",
        },
      });
    });

    it("keeps the old stance when the run's confidence is low", async () => {
      const level = ruling("Neutral", [3, 0, 0], [3, 0, 0]);
      const { judge, votes } = await refresh("Favourable", [level]);
      expect(votes).toBe(1); // more votes can't be worth it
      expect(judge.stance).toBe("Favourable");
      expect(judge.kept_stance).toMatchObject({
        lean: "Neutral",
        confidence: "low",
      });
    });

    describe("after a refresh that already leaned away", () => {
      const level = ruling("Neutral", [3, 0, 0], [3, 0, 0]);
      const kept = (lean: Stance) => ({
        lean,
        confidence: "low" as const,
        since: "2026-12-13T10:00:00Z",
      });

      it("moves to Neutral on the second level case in a row", async () => {
        const { judge } = await refresh("Favourable", [level], {
          kept: kept("Neutral"),
        });
        expect(judge).toMatchObject({ stance: "Neutral", confidence: "low" });
        expect(judge.kept_stance).toBeUndefined();
      });

      it("changes the stance on the second split vote the same way", async () => {
        const { judge } = await refresh(
          "Neutral",
          [favourable, neutral, favourable],
          { kept: kept("Favourable") },
        );
        expect(judge).toMatchObject({ stance: "Favourable", borderline: true });
        expect(judge.kept_stance).toBeUndefined();
      });

      it("keeps the stance when the two lean different ways", async () => {
        const { judge } = await refresh("Favourable", [level], {
          kept: kept("Cautious"),
        });
        expect(judge.stance).toBe("Favourable");
        // The next refresh is compared with this one's lean, and the
        // stance is still as old as it was.
        expect(judge.kept_stance).toMatchObject({
          lean: "Neutral",
          since: "2026-12-13T10:00:00Z",
        });
      });
    });

    it("leaves other runs alone", async () => {
      const votes = [favourable, neutral, favourable];
      const { judge } = await refresh("Neutral", votes, { steady: false });
      expect(judge.stance).toBe("Favourable");
      expect(judge.kept_stance).toBeUndefined();
    });
  });
});
