import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildDataPack } from "@/lib/data/pack";
import type { AdminClient } from "@/lib/db/server";
import { opening, rebuttal, testPack, verdict } from "./__fixtures__";
import { LLMUnavailableError } from "./errors";
import type { CallLLM, LLMCall } from "./llm";
import { runTribunal, type TribunalEvent } from "./tribunal";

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
    const match = () =>
      rows.filter((r) => filters.every(([k, v]) => r[k] === v));
    const error = broken ? { message: "db down" } : null;
    const q = {
      select: () => q,
      order: () => q,
      limit: () => q,
      eq: (k: string, v: unknown) => {
        filters.push([k, v]);
        return q;
      },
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
    : `${call.role}.${call.system.includes('"rebuttals"') ? "rebuttal" : "opening"}`;

/** LLM that answers cleanly unless told otherwise; queues are per agent step. */
function fakeLLM(overrides: Partial<Record<Kind, unknown[]>> = {}) {
  const calls: { kind: Kind; user: string }[] = [];
  const llm: CallLLM = async (call) => {
    const kind = kindOf(call);
    calls.push({ kind, user: call.user });
    const queue = overrides[kind];
    const fallback =
      kind === "judge"
        ? verdict()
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

const badOpening = () => opening({ thesis: "The sector trades at 25x." });

describe("runTribunal", () => {
  it("runs both rounds and the verdict, saves, and reports each step", async () => {
    const { db, rows } = fakeDb();
    const { llm, calls } = fakeLLM();
    const events: TribunalEvent[] = [];
    const r = await runTribunal("TEST", {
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
      judge: { stance: "Neutral" },
      model_info: { models: ["fake/m"] },
    });
    expect(rows[0]!.usage).toHaveLength(5);

    const types = events.map((e) => e.type);
    expect(types[0]).toBe("pack_ready");
    expect(types.slice(-2)).toEqual(["verdict", "saved"]);
    expect(types.filter((t) => t === "agent_started")).toHaveLength(5);
    expect(types.filter((t) => t === "agent_done")).toHaveLength(5);
    expect(types.filter((t) => t === "verification")).toHaveLength(5);
  });

  it("returns the cached report unless forced or the snapshot changed", async () => {
    const { db, rows } = fakeDb();
    const { llm, calls } = fakeLLM();
    await runTribunal("TEST", { db, llm });
    const again = await runTribunal("TEST", { db, llm });
    expect(again).toMatchObject({ cached: true, id: "r1" });
    expect(again.judge).toEqual(verdict());
    expect(calls).toHaveLength(5);

    await runTribunal("TEST", { db, llm, force: true });
    expect(calls).toHaveLength(10);
    vi.mocked(buildDataPack).mockResolvedValue({
      ...testPack,
      asOf: "2026-12-22",
    });
    await runTribunal("TEST", { db, llm });
    expect(calls).toHaveLength(15);
    expect(rows).toHaveLength(3);
  });

  it("regenerates once with feedback and completes cleanly if fixed", async () => {
    const { db } = fakeDb();
    const { llm, calls } = fakeLLM({ "bull.opening": [badOpening()] });
    const r = await runTribunal("TEST", { db, llm });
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
    const r = await runTribunal("TEST", { db, llm });
    expect(calls.filter((c) => c.kind === "bear.opening")).toHaveLength(2);
    expect(r.status).toBe("completed_with_warnings");
    expect(r.bear.opening!.arguments[0]!.unverified).toBe(true);
    expect((await runTribunal("TEST", { db, llm })).cached).toBe(false);
  });

  it("keeps the first answer when the second try fails outright", async () => {
    const { db } = fakeDb();
    const { llm } = fakeLLM({
      "bull.opening": [badOpening(), new LLMUnavailableError("x", "down")],
    });
    const r = await runTribunal("TEST", { db, llm });
    expect(r.status).toBe("completed_with_warnings");
    expect(r.bull.opening!.thesis).toContain("25x");
  });

  it("asks again when too few arguments have a valid citation", async () => {
    const { db } = fakeDb();
    const uncited = opening();
    uncited.arguments.forEach((a) => (a.evidence = ["F99"]));
    const { llm } = fakeLLM({ "bull.opening": [uncited] });
    const r = await runTribunal("TEST", { db, llm });
    expect(r.status).toBe("completed");
    expect(r.bull.opening!.arguments).toHaveLength(3);
  });

  it.each([
    ["bear.opening", 2, ["bull"]],
    ["bull.rebuttal", 4, ["bull", "bear"]],
    ["judge", 5, ["bull", "bear"]],
  ] as const)(
    "saves a failed report with what exists when %s fails",
    async (kind, expectedCalls, sides) => {
      const { db, rows } = fakeDb();
      const { llm, calls } = fakeLLM({
        [kind]: [new LLMUnavailableError("x", "down")],
      });
      const r = await runTribunal("TEST", { db, llm });
      expect(r).toMatchObject({ status: "failed", judge: null, id: "r1" });
      expect(r.errors[0]).toContain("x: down");
      expect(calls).toHaveLength(expectedCalls);
      expect(rows[0]!.status).toBe("failed");
      for (const s of sides) expect(r[s].opening).toBeDefined();
    },
  );

  it("still returns the report when the database is down", async () => {
    const { db } = fakeDb([], true);
    const r = await runTribunal("TEST", { db, llm: fakeLLM().llm });
    expect(r).toMatchObject({ status: "completed", id: null });
    expect(r.errors[0]).toContain("db down");
  });
});
