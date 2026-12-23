import { describe, expect, it } from "vitest";
import { pickForToday, type Standing } from "./rotation";

const NOW = new Date("2026-12-28T14:00:00Z"); // Monday, 19:30 IST
const at = (ticker: string, latest: string | null, outdated?: boolean) =>
  ({ ticker, latest, outdated }) satisfies Standing;
const names = (stocks: Standing[], now = NOW) =>
  pickForToday(stocks, now).map((s) => s.ticker);

describe("the daily rotation", () => {
  it("takes stocks without a report first, outdated ones before the rest", () => {
    expect(
      names([
        at("A", "2026-12-20T10:00:00Z"),
        at("B", null),
        at("C", null, true),
        at("D", null),
        at("E", "2026-12-19T10:00:00Z"),
      ]),
    ).toEqual(["C", "B", "D", "E"]);
  });

  it("then takes the three oldest", () => {
    expect(
      names([
        at("A", "2026-12-24T10:00:00Z"),
        at("B", "2026-12-21T10:00:00Z"),
        at("C", "2026-12-23T10:00:00Z"),
        at("D", "2026-12-22T10:00:00Z"),
      ]),
    ).toEqual(["B", "D", "C"]);
  });

  it("counts reports already made on the same day in India", () => {
    const stocks = [
      at("A", "2026-12-27T19:00:00Z"), // 00:30 IST on the 28th
      at("B", "2026-12-28T05:00:00Z"),
      at("C", "2026-12-27T18:00:00Z"), // 23:30 IST on the 27th
      at("D", "2026-12-22T10:00:00Z"),
    ];
    expect(names(stocks)).toEqual(["D"]);
  });

  it("covers all 15 in five weekdays", () => {
    const stocks = Array.from({ length: 15 }, (_, i) =>
      at(`S${i}`, "2026-12-20T10:00:00Z"),
    );
    const seen = new Set<string>();
    for (let day = 0; day < 5; day++) {
      const now = new Date(NOW.getTime() + day * 86_400_000);
      for (const s of pickForToday(stocks, now)) {
        seen.add(s.ticker);
        s.latest = now.toISOString();
      }
    }
    expect(seen.size).toBe(15);
  });
});
