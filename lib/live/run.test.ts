import { afterEach, describe, expect, it, vi } from "vitest";
import { testPack, verdict } from "@/lib/agents/__fixtures__";
import type { TribunalEvent, TribunalReport } from "@/lib/agents/tribunal";
import type { IngestResult } from "@/lib/data/ingest";
import type { AdminClient } from "@/lib/db/server";
import type { LiveEvent } from "./events";
import { holdLiveTrial } from "./run";

afterEach(() => vi.restoreAllMocks());

function fakeDb(ticker: string | null, flaky = 0) {
  const events: { seq: number; event: LiveEvent }[] = [];
  const updates: Record<string, unknown>[] = [];
  const from = () => {
    const q = {
      update: (row: Record<string, unknown>) => {
        updates.push(row);
        return q;
      },
      eq: () => q,
      select: () => q,
      maybeSingle: async () => ({ data: ticker && { ticker }, error: null }),
      upsert: async (row: { seq: number; event: LiveEvent }) => {
        if (flaky-- > 0) return { error: { message: "timeout" } };
        events.push(row);
        return { error: null };
      },
      then: (done: (v: unknown) => void) => done({ error: null }),
    };
    return q;
  };
  return { db: { from } as unknown as AdminClient, events, updates };
}

const ingest = vi.fn(async () => ({ errors: [] }) as unknown as IngestResult);
const pack = async () => testPack;
const engine =
  (report: Partial<TribunalReport>, events: TribunalEvent[] = []) =>
  async (
    _: string,
    { onEvent }: { onEvent?: (e: TribunalEvent) => void } = {},
  ) => {
    events.forEach((e) => onEvent?.(e));
    return report as TribunalReport;
  };
const types = (events: { event: LiveEvent }[]) =>
  events.map(({ event }) =>
    event.type === "failed" ? `failed:${event.reason}` : event.type,
  );

describe("holding a live trial", () => {
  it("stores the events in order and closes the run with its report", async () => {
    const { db, events, updates } = fakeDb("ITC.NS");
    const result = await holdLiveTrial("r1", db, {
      ingest,
      pack,
      tribunal: engine({ id: "rep1", judge: verdict(), status: "completed" }, [
        { type: "agent_started", agent: "bull", round: "opening" },
        { type: "verdict", verdict: verdict() },
      ]),
    });
    expect(result).toEqual({ ticker: "ITC.NS", saved: true });
    expect(types(events)).toEqual(["pack", "started", "verdict", "saved"]);
    expect(events.map((e) => e.seq)).toEqual([1, 2, 3, 4]);
    expect(updates.at(-1)).toMatchObject({ status: "done", report_id: "rep1" });
    // The docket's stocks get their data in the evening.
    expect(ingest).not.toHaveBeenCalled();
  });

  it("fetches data first for a stock off the docket", async () => {
    const { db, events } = fakeDb("ZOMATO.NS");
    await holdLiveTrial("r1", db, {
      ingest,
      pack,
      tribunal: engine({ id: "rep1", judge: verdict(), status: "completed" }),
    });
    expect(ingest).toHaveBeenCalledOnce();
    expect(types(events)).toEqual(["gathering", "pack", "saved"]);
  });

  it("doesn't count a run that found no data", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { db, events, updates } = fakeDb("ZOMATO.NS");
    const none = async () => {
      throw new Error("no snapshot");
    };
    await holdLiveTrial("r1", db, { ingest, pack: none, tribunal: engine({}) });
    expect(types(events)).toEqual(["gathering", "failed:no_data"]);
    expect(updates.at(-1)).toMatchObject({ status: "failed", counts: false });
  });

  it("says so when the debate breaks off or the report isn't saved", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const end = async (report: Partial<TribunalReport>) => {
      const { db, events, updates } = fakeDb("ITC.NS");
      await holdLiveTrial("r1", db, { ingest, pack, tribunal: engine(report) });
      expect(updates.at(-1)).toMatchObject({ status: "failed", counts: true });
      return types(events).at(-1);
    };
    expect(await end({ judge: null, status: "failed" })).toBe("failed:debate");
    expect(await end({ judge: verdict(), status: "completed", id: null })).toBe(
      "failed:storage",
    );
  });

  it("tries again when an event can't be stored", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { db, events } = fakeDb("ITC.NS", 1);
    await holdLiveTrial("r1", db, {
      ingest,
      pack,
      tribunal: engine({ id: "rep1", judge: verdict(), status: "completed" }),
    });
    expect(types(events)).toEqual(["pack", "saved"]);
  });

  it("won't hold the same run twice", async () => {
    const { db } = fakeDb(null);
    await expect(holdLiveTrial("r1", db)).rejects.toThrow("isn't waiting");
  });
});
