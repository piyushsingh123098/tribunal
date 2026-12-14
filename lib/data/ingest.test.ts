import { describe, expect, it } from "vitest";
import {
  buildSnapshotMetrics,
  missingFields,
  SNAPSHOT_METRIC_FIELDS,
  todayIst,
} from "./ingest";
import type { QuoteData } from "./yahoo";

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
