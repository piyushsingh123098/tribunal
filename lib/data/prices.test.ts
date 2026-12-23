import { expect, it, vi } from "vitest";
import type { AdminClient } from "@/lib/db/server";
import { savePrices } from "./prices";

const dbThatReturns = (error: { message: string } | null) => {
  const upsert = vi.fn(async () => ({ error }));
  return { upsert, db: { from: () => ({ upsert }) } as unknown as AdminClient };
};
const bars = [
  { date: "2026-12-21", close: 100 },
  { date: "2026-12-22", close: 0 },
];

it("saves real closes and replaces earlier ones for the same day", async () => {
  const { db, upsert } = dbThatReturns(null);
  expect(await savePrices(db, "IEX.NS", bars)).toBe(1);
  expect(upsert).toHaveBeenCalledWith(
    [{ ticker: "IEX.NS", date: "2026-12-21", close: 100 }],
    { onConflict: "ticker,date" },
  );
});

it("says so when the database refuses", async () => {
  const { db } = dbThatReturns({ message: "nope" });
  await expect(savePrices(db, "IEX.NS", bars)).rejects.toThrow(/nope/);
});
