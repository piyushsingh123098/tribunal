import { describe, expect, it, vi } from "vitest";
import type { AdminClient } from "@/lib/db/server";
import {
  buildSnapshotMetrics,
  ingestTicker,
  missingFields,
  SNAPSHOT_METRIC_FIELDS,
  todayIst,
} from "./ingest";
import { fetchQuote, type QuoteData } from "./yahoo";

// Fetchers fail instantly so tests never touch the network or wait on retries.
vi.mock("./yahoo", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./yahoo")>()),
  fetchQuote: vi.fn(() => Promise.reject(new Error("offline"))),
  fetchFundamentals: vi.fn(() => Promise.reject(new Error("offline"))),
  fetchHistory: vi.fn(() => Promise.reject(new Error("offline"))),
}));
vi.mock("./news", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./news")>()),
  fetchNews: vi.fn(() => Promise.reject(new Error("offline"))),
}));

const quote: QuoteData = {
  name: "X",
  currency: "INR",
  price: 100,
  prevClose: 98,
  dayChangePct: 100 / 98 - 1,
  week52High: 120,
  week52Low: 80,
  marketCap: 1e12,
  marketTime: null,
};

describe("buildSnapshotMetrics", () => {
  it("keeps quote data when fundamentals and history failed (partial)", () => {
    const m = buildSnapshotMetrics(quote, null, null);
    expect(m.price).toBe(100);
    expect(m.pe).toBeNull();
    expect(m.return_1m).toBeNull();
    expect(m.pos_in_52w_range).toBeNull(); // derived needs history
    expect(missingFields(m)).toContain("pe");
    expect(missingFields(m)).not.toContain("price");
  });

  it("lists every field as missing when nothing came back", () => {
    expect(missingFields(buildSnapshotMetrics(null, null, null))).toEqual([
      ...SNAPSHOT_METRIC_FIELDS,
    ]);
  });
});

describe("todayIst", () => {
  it("uses the IST calendar day", () => {
    expect(todayIst(new Date("2026-12-14T19:00:00Z"))).toBe("2026-12-15");
  });
});

/** Minimal fake Supabase client: today's snapshot exists; every query is logged. */
function fakeDb(calls: string[]): AdminClient {
  const query = (table: string) => {
    const q = {
      select: () => q,
      eq: () => q,
      gte: () => Promise.resolve({ data: [], error: null }),
      maybeSingle: () => {
        calls.push(`read ${table}`);
        return Promise.resolve({
          data: table === "snapshots" ? { id: "x" } : null,
          error: null,
        });
      },
      upsert: () => {
        calls.push(`write ${table}`);
        return Promise.resolve({ error: null });
      },
    };
    return q;
  };
  return { from: query } as unknown as AdminClient;
}

describe("ingestTicker force flag", () => {
  it("skips a stock whose snapshot for today exists", async () => {
    vi.mocked(fetchQuote).mockClear();
    const calls: string[] = [];
    const r = await ingestTicker("IEX", { db: fakeDb(calls) });
    expect(r).toMatchObject({
      ticker: "IEX.NS",
      status: "ok",
      fresh: true,
      errors: [],
    });
    expect(calls).toEqual(["read snapshots"]); // nothing fetched or written
    expect(fetchQuote).not.toHaveBeenCalled();
  });

  it("re-fetches with force: true even though the snapshot exists", async () => {
    vi.mocked(fetchQuote).mockClear();
    const calls: string[] = [];
    const r = await ingestTicker("IEX", { db: fakeDb(calls), force: true });
    expect(r.fresh).toBe(false);
    expect(fetchQuote).toHaveBeenCalledWith("IEX.NS");
    // The mocked fetchers fail, so the result is a typed failure, not a skip.
    expect(r.status).toBe("failed");
    expect(r.errors).toContain("quote: offline");
  });
});
