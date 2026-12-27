import { describe, expect, it } from "vitest";
import type { AdminClient } from "@/lib/db/server";
import { readQuota } from "./claim";
import { quotaLines } from "./quota-lines";

/** Counts per table, and the filters each was asked with. */
function fakeDb(counts: Record<string, number | null>) {
  const asked: Record<string, Record<string, unknown>> = {};
  const from = (table: string) => {
    const filters: Record<string, unknown> = (asked[table] = {});
    const q = {
      select: () => q,
      eq: (k: string, v: unknown) => ((filters[k] = v), q),
      gte: (k: string, v: unknown) => ((filters[k] = v), q),
      then: (done: (v: unknown) => void) =>
        done({
          count: counts[table],
          error: counts[table] === null ? { message: "" } : null,
        }),
    };
    return q;
  };
  return { db: { from } as unknown as AdminClient, asked };
}
const limits = { perDay: 3, perVisitor: 2 };
// Already the 28th in India.
const now = new Date("2026-12-27T19:30:00Z");

describe("what is left of the day's trials", () => {
  it("counts the Indian day, and only runs that count", async () => {
    const { db, asked } = fakeDb({ live_runs: 1, run_quota: 1 });
    expect(await readQuota(db, "v", limits, now)).toEqual({
      open: true,
      day: { left: 2, limit: 3 },
      visitor: { left: 1, limit: 2 },
      resetsAt: "2026-12-28T18:30:00.000Z",
    });
    expect(asked).toEqual({
      live_runs: { counts: true, created_at: "2026-12-27T18:30:00.000Z" },
      run_quota: { visitor: "v", day: "2026-12-28", "live_runs.counts": true },
    });
  });

  it("promises a visitor no more than the day has left", async () => {
    for (const [held, day, mine] of [
      [2, 1, 1],
      [3, 0, 0],
      [5, 0, 0],
    ] as const)
      expect(
        await readQuota(
          fakeDb({ live_runs: held, run_quota: 0 }).db,
          "v",
          limits,
          now,
        ),
      ).toMatchObject({ day: { left: day }, visitor: { left: mine } });
  });

  it("fails rather than guess when the count is missing", async () => {
    const { db } = fakeDb({ live_runs: 0, run_quota: null });
    await expect(readQuota(db, "v", limits, now)).rejects.toThrow("no count");
  });

  it("says it in two lines", () => {
    const say = (day: number, visitor: number, resetsAt: string) =>
      quotaLines(
        {
          open: true,
          day: { left: day, limit: 3 },
          visitor: { left: visitor, limit: 2 },
          resetsAt,
        },
        now.getTime(),
      );
    expect(say(3, 2, "2026-12-28T18:30:00Z")).toEqual([
      "3 of 3 live trials left today, 2 for you.",
      "Resets at midnight IST, in 23 hours.",
    ]);
    expect(say(1, 0, "2026-12-27T21:00:00Z")).toEqual([
      "1 of 3 live trials left today, 0 for you.",
      "Resets at midnight IST, in 2 hours.",
    ]);
    expect(say(0, 0, "2026-12-27T20:00:00Z")).toEqual([
      "0 of 3 live trials left today.",
      "Resets at midnight IST, in under 1 hour.",
    ]);
    expect(quotaLines({ open: false })).toEqual([
      "Live trials are closed right now.",
    ]);
  });
});
