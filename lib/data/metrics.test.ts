import { describe, expect, it } from "vitest";
import {
  annualisedVolatility,
  computeMetrics,
  maxDrawdown,
  monthsBefore,
  positionInRange,
  sma,
  trailingReturn,
  type Bar,
} from "./metrics";

/** Bars on consecutive calendar days starting at `start`. */
function bars(closes: number[], start = "2026-01-01"): Bar[] {
  const t0 = Date.parse(`${start}T00:00:00Z`);
  return closes.map((close, i) => ({
    date: new Date(t0 + i * 86_400_000).toISOString().slice(0, 10),
    open: null,
    high: null,
    low: null,
    close,
    volume: null,
  }));
}

describe("monthsBefore", () => {
  it("handles month ends and year boundaries", () => {
    expect(monthsBefore("2026-12-14", 1)).toBe("2026-11-14");
    expect(monthsBefore("2026-03-31", 1)).toBe("2026-02-28");
    expect(monthsBefore("2024-03-31", 1)).toBe("2024-02-29");
    expect(monthsBefore("2026-01-15", 12)).toBe("2025-01-15");
    expect(monthsBefore("2026-06-30", 6)).toBe("2025-12-30");
  });
});

describe("trailingReturn", () => {
  it("compares the latest close with the close one month earlier", () => {
    // 2026-01-01 .. 2026-02-01 (32 days). Base = 2026-01-01 close 100, last = 110.
    const b = bars([100, ...Array<number>(30).fill(105), 110]);
    expect(b.at(-1)!.date).toBe("2026-02-01");
    expect(trailingReturn(b, 1)).toBeCloseTo(0.1, 12);
  });

  it("uses the last bar on or before the target date (weekend gap)", () => {
    const b: Bar[] = [
      { ...bars([80])[0]!, date: "2026-01-09" }, // Friday
      { ...bars([200])[0]!, date: "2026-02-10" },
    ];
    // target = 2026-01-10 (Saturday) → base is Friday 01-09 (1 day gap).
    expect(trailingReturn(b, 1)).toBeCloseTo(1.5, 12);
  });

  it("returns null when history is too short", () => {
    expect(trailingReturn(bars([100, 101, 102]), 1)).toBeNull();
    expect(trailingReturn([], 1)).toBeNull();
  });

  it("returns null when the nearest earlier bar is more than a week old", () => {
    const b: Bar[] = [
      { ...bars([100])[0]!, date: "2025-12-01" },
      { ...bars([120])[0]!, date: "2026-02-01" },
    ];
    expect(trailingReturn(b, 1)).toBeNull();
  });
});

describe("sma", () => {
  it("averages the last n closes", () => {
    expect(sma(bars([1, 2, 3, 4, 5]), 3)).toBe(4);
    expect(sma(bars([1, 2, 3, 4, 5]), 5)).toBe(3);
  });
  it("returns null without n closes", () => {
    expect(sma(bars([1, 2]), 3)).toBeNull();
  });
});

describe("annualisedVolatility", () => {
  it("is 0 for a constant growth rate", () => {
    const closes = Array.from({ length: 100 }, (_, i) => 100 * 1.01 ** i);
    expect(annualisedVolatility(bars(closes))).toBeCloseTo(0, 10);
  });

  it("matches a hand-computed alternating series", () => {
    // Log returns alternate +ln(1.1), −ln(1.1): mean 0 for an even count.
    const closes = [100];
    for (let i = 0; i < 100; i++) closes.push(i % 2 === 0 ? 110 : 100);
    const r = Math.log(1.1);
    const n = 100;
    const expected = Math.sqrt((n * r * r) / (n - 1)) * Math.sqrt(252);
    expect(annualisedVolatility(bars(closes))).toBeCloseTo(expected, 10);
  });

  it("returns null with fewer than 60 returns", () => {
    expect(annualisedVolatility(bars(Array<number>(60).fill(100)))).toBeNull();
  });
});

describe("maxDrawdown", () => {
  it("finds the deepest peak-to-trough fall", () => {
    // Peak 120 → trough 60 = −50%; later 150 → 135 is only −10%.
    expect(maxDrawdown(bars([100, 120, 90, 60, 100, 150, 135]))).toBeCloseTo(
      -0.5,
      12,
    );
  });
  it("is 0 for a rising series", () => {
    expect(maxDrawdown(bars([1, 2, 3]))).toBe(0);
  });
  it("returns null for a single bar", () => {
    expect(maxDrawdown(bars([1]))).toBeNull();
  });
});

describe("positionInRange", () => {
  it("maps price into 0..1", () => {
    expect(positionInRange(150, 100, 200)).toBe(0.5);
    expect(positionInRange(100, 100, 200)).toBe(0);
    expect(positionInRange(250, 100, 200)).toBe(1);
  });
  it("returns null for missing or degenerate ranges", () => {
    expect(positionInRange(null, 100, 200)).toBeNull();
    expect(positionInRange(150, 200, 200)).toBeNull();
  });
});

describe("computeMetrics", () => {
  it("returns nulls, not zeros, for empty history", () => {
    const m = computeMetrics([]);
    expect(Object.values(m).every((v) => v === null)).toBe(true);
  });

  it("falls back to the bars' own range and last close", () => {
    const m = computeMetrics(bars([100, 200, 150]));
    expect(m.pos_in_52w_range).toBe(0.5);
    expect(m.dma_50).toBeNull();
  });
});
