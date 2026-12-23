import type { AdminClient } from "@/lib/db/server";
import type { Bar } from "./metrics";

/**
 * Store a stock's daily closes. Always the whole fetched range: after a split
 * the source restates earlier closes, and those rows must change too.
 * Returns how many were saved.
 */
export async function savePrices(
  db: AdminClient,
  ticker: string,
  bars: Pick<Bar, "date" | "close">[],
): Promise<number> {
  const rows = bars.flatMap(({ date, close }) =>
    close > 0 ? [{ ticker, date, close }] : [],
  );
  if (!rows.length) return 0;
  const { error } = await db
    .from("price_history")
    .upsert(rows, { onConflict: "ticker,date" });
  if (error) throw new Error(`db upsert price_history: ${error.message}`);
  return rows.length;
}
