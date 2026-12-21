import { describe, expect, it, vi } from "vitest";
import type { AdminClient } from "@/lib/db/server";
import {
  buildSnapshotMetrics,
  ingestTicker,
  isPostCloseSnapshot,
  missingFields,
  SNAPSHOT_METRIC_FIELDS,
  todayIst,
} from "./ingest";
import { fetchNews } from "./news";
import { fetchQuote, type QuoteData } from "./yahoo";

// Fetchers fail instantly so tests never touch the network or wait on retries.
vi.mock("./yahoo", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./yahoo")>()),
  fetchQuote: vi.fn(() => Promise.reject(new Error("offline"))),
  fetchFundamentals: vi.fn(() => Promise.reject(new Error("offline"))),
  fetchHistory: vi.fn(() => Promise.reject(new Error("offline"))),
  fetchAnnualFinancials: vi.fn(() => Promise.reject(new Error("offline"))),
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
// Snapshot for 2026-12-14 last written at 16:40 IST (post-close) unless overridden.
const NOW = new Date("2026-12-14T12:00:00Z"); // 17:30 IST
const POST_CLOSE = "2026-12-14T11:10:00+00:00"; // 16:40 IST
const INTRADAY = "2026-12-14T08:00:00+00:00"; // 13:30 IST

function fakeDb(calls: string[], updatedAt = POST_CLOSE): AdminClient {
  const query = (table: string) => {
    const q = {
      select: () => q,
      eq: () => q,
      gte: () => Promise.resolve({ data: [], error: null }),
      maybeSingle: () => {
        calls.push(`read ${table}`);
        return Promise.resolve({
          data:
            table === "snapshots" ? { id: "x", updated_at: updatedAt } : null,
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

describe("saving news", () => {
  it("dedupes URLs per stock and counts only rows actually added", async () => {
    const item = (n: number) => ({
      headline: `Infosys story ${n}`,
      source: "Mint",
      url: `https://example.com/${n}`,
      publishedAt: NOW,
      titleHash: `h${n}`,
      sourcesCount: 1,
    });
    vi.mocked(fetchNews).mockResolvedValueOnce([item(1), item(2)]);
    const upsert = vi.fn(() => ({
      // One of the two URLs was already stored for this stock.
      select: () => Promise.resolve({ data: [{ id: "new" }], error: null }),
    }));
    const q = {
      select: () => q,
      eq: () => q,
      gte: () => Promise.resolve({ data: [], error: null }),
      maybeSingle: () =>
        Promise.resolve({
          data: { name: "Infosys Limited", is_financial: false },
          error: null,
        }),
      upsert,
    };
    const db = { from: () => q } as unknown as AdminClient;

    const r = await ingestTicker("INFY", { db, force: true, now: NOW });
    expect(r.newsCount).toBe(1);
    expect(upsert).toHaveBeenCalledWith(
      [
        expect.objectContaining({ ticker: "INFY.NS", url: item(1).url }),
        expect.objectContaining({ ticker: "INFY.NS", url: item(2).url }),
      ],
      { onConflict: "ticker,url", ignoreDuplicates: true },
    );
  });
});

describe("isPostCloseSnapshot", () => {
  it("is fresh only when written after 15:45 IST on its as_of day", () => {
    expect(isPostCloseSnapshot("2026-12-14", INTRADAY)).toBe(false);
    expect(isPostCloseSnapshot("2026-12-14", "2026-12-14T10:14:59Z")).toBe(
      false,
    ); // 15:44:59 IST
    expect(isPostCloseSnapshot("2026-12-14", "2026-12-14T10:15:00Z")).toBe(
      true,
    ); // 15:45 IST
    expect(isPostCloseSnapshot("2026-12-14", POST_CLOSE)).toBe(true);
  });
});

describe("ingestTicker freshness and force flag", () => {
  it("skips a stock whose post-close snapshot for today exists", async () => {
    vi.mocked(fetchQuote).mockClear();
    const calls: string[] = [];
    const r = await ingestTicker("IEX", { db: fakeDb(calls), now: NOW });
    expect(r).toMatchObject({
      ticker: "IEX.NS",
      status: "ok",
      fresh: true,
      errors: [],
    });
    expect(calls).toEqual(["read snapshots"]); // nothing fetched or written
    expect(fetchQuote).not.toHaveBeenCalled();
  });

  it("re-fetches when today's snapshot is intraday (written before 15:45 IST)", async () => {
    vi.mocked(fetchQuote).mockClear();
    const r = await ingestTicker("IEX", { db: fakeDb([], INTRADAY), now: NOW });
    expect(r.fresh).toBe(false);
    expect(fetchQuote).toHaveBeenCalledWith("IEX.NS");
  });

  it("re-fetches with force: true even though a post-close snapshot exists", async () => {
    vi.mocked(fetchQuote).mockClear();
    const calls: string[] = [];
    const r = await ingestTicker("IEX", {
      db: fakeDb(calls),
      force: true,
      now: NOW,
    });
    expect(r.fresh).toBe(false);
    expect(fetchQuote).toHaveBeenCalledWith("IEX.NS");
    // The mocked fetchers fail, so the result is a typed failure, not a skip.
    expect(r.status).toBe("failed");
    expect(r.errors).toContain("quote: offline");
  });
});
