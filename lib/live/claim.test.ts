import { describe, expect, it, vi } from "vitest";
import { TickerNotFoundError } from "@/lib/data/errors";
import type { AdminClient } from "@/lib/db/server";
import { convene, visitorHash } from "./claim";
import { isDue } from "./due";

type Standing = { report?: string; data?: string };

/** Answers the two dates and the claim, and keeps what was updated. */
function fakeDb({ report, data }: Standing, claim: object = {}) {
  const updates: object[] = [];
  const rpc = vi.fn(() => ({
    single: async () => ({
      data: {
        outcome: "started",
        run_id: "r1",
        run_ticker: "ITC.NS",
        ...claim,
      },
      error: null,
    }),
  }));
  const from = (table: string) => {
    const date = table === "reports" ? report : data;
    const q = {
      select: () => q,
      eq: () => q,
      in: () => q,
      not: () => q,
      order: () => q,
      limit: () => q,
      maybeSingle: async () => ({
        data: date ? { as_of: date, date } : null,
        error: null,
      }),
      update: (row: object) => {
        updates.push(row);
        return q;
      },
      then: (done: (v: unknown) => void) => done({ error: null }),
    };
    return q;
  };
  return { db: { from, rpc } as unknown as AdminClient, rpc, updates };
}

const limits = { perVisitor: 2, perDay: 3 };
const launch = () => vi.fn(async () => {});

describe("convening a trial", () => {
  it("never argues over the same data twice", async () => {
    const { db, rpc } = fakeDb({ report: "2026-12-23", data: "2026-12-23" });
    const start = launch();
    expect(await convene("ITC.NS", "v", { db, launch: start, limits })).toEqual(
      { state: "cached" },
    );
    expect(rpc).not.toHaveBeenCalled();
    expect(start).not.toHaveBeenCalled();
  });

  it("starts one when there is newer data, or no report", async () => {
    for (const standing of [
      { report: "2026-12-22", data: "2026-12-23" },
      { data: "2026-12-23" },
    ]) {
      const { db } = fakeDb(standing);
      const start = launch();
      expect(
        await convene("ITC.NS", "v", { db, launch: start, limits }),
      ).toEqual({ state: "started", run: "r1" });
      expect(start).toHaveBeenCalledWith("r1");
    }
  });

  it("starts no job when it joins, waits or is over a limit", async () => {
    const start = launch();
    const ask = (claim: object) =>
      convene("ITC.NS", "v", {
        db: fakeDb({ data: "2026-12-23" }, claim).db,
        launch: start,
        limits,
      });
    expect(await ask({ outcome: "joined" })).toEqual({
      state: "joined",
      run: "r1",
    });
    expect(await ask({ outcome: "busy", run_ticker: "TCS.NS" })).toEqual({
      state: "busy",
      symbol: "TCS",
    });
    expect(await ask({ outcome: "visitor_limit" })).toEqual({
      state: "visitor_limit",
      limit: 2,
    });
    expect(await ask({ outcome: "day_limit" })).toEqual({
      state: "day_limit",
      limit: 3,
    });
    expect(start).not.toHaveBeenCalled();
  });

  it("looks a new symbol up before it can use up a run", async () => {
    const { db, rpc } = fakeDb({});
    const quote = vi.fn(async () => {
      throw new TickerNotFoundError("NOPE.NS", "yahoo");
    });
    expect(
      await convene("NOPE.NS", "v", { db, launch: launch(), limits, quote }),
    ).toEqual({ state: "no_such_stock" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("doesn't count a run whose job couldn't be started", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { db, updates } = fakeDb({ data: "2026-12-23" });
    const start = async () => {
      throw new Error("github dispatch: HTTP 404");
    };
    expect(await convene("ITC.NS", "v", { db, launch: start, limits })).toEqual(
      { state: "closed" },
    );
    expect(updates).toEqual([
      expect.objectContaining({ status: "failed", counts: false }),
    ]);
  });
});

describe("visitors", () => {
  it("can't be recognised by address, or from day to day", () => {
    const today = new Date("2026-12-24T06:00:00Z");
    const hash = visitorHash("203.0.113.7", "key", today);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(visitorHash("203.0.113.7", "key", today)).toBe(hash);
    expect(visitorHash("203.0.113.8", "key", today)).not.toBe(hash);
    expect(visitorHash("203.0.113.7", "other", today)).not.toBe(hash);
    expect(
      visitorHash("203.0.113.7", "key", new Date("2026-12-25T06:00:00Z")),
    ).not.toBe(hash);
  });
});

describe("whether a stock is due", () => {
  const now = new Date("2026-12-24T06:00:00Z");
  it("depends on newer data for the docket's stocks", () => {
    const report = { asOf: "2026-12-23" };
    expect(isDue("ITC.NS", report, "2026-12-23", now)).toBe(false);
    expect(isDue("ITC.NS", report, "2026-12-24", now)).toBe(true);
    expect(isDue("ITC.NS", report, null, now)).toBe(false);
  });
  it("comes round weekly for the others, which have no evening update", () => {
    const due = (asOf: string) => isDue("ZOMATO.NS", { asOf }, asOf, now);
    expect(due("2026-12-23")).toBe(false);
    expect(due("2026-12-17")).toBe(true);
  });
});
