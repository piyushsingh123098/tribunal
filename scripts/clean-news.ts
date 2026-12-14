/**
 * One-off cleanup of stored news with the Phase 1.5 relevance rules:
 * deletes listing pages, tip lists and off-topic headlines, and collapses
 * near-duplicate rewrites into the earliest copy (sources_count updated).
 *   pnpm clean:news            dry run: prints what would change
 *   pnpm clean:news --apply    writes the changes
 */
import { existsSync } from "node:fs";
import {
  collapseNearDuplicates,
  irrelevanceReason,
} from "@/lib/data/news-filter";
import { symbolOf } from "@/lib/data/ticker";
import { getAdminClient } from "@/lib/db/server";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const APPLY =
  process.argv.includes("--apply") || process.env.npm_config_apply === "true";

type Row = {
  id: string;
  ticker: string;
  headline: string;
  published_at: string;
  sources_count: number;
};

async function main() {
  const db = getAdminClient();
  const [{ data: stocks, error: se }, rows] = await Promise.all([
    db.from("stocks").select("ticker, name").order("ticker"),
    loadAllNews(db),
  ]);
  if (se) throw new Error(`db stocks: ${se.message}`);

  const table: {
    ticker: string;
    before: number;
    irrelevant: number;
    collapsed: number;
    after: number;
  }[] = [];
  for (const s of stocks ?? []) {
    const mine = rows.filter((r) => r.ticker === s.ticker);
    const company = { symbol: symbolOf(s.ticker), name: s.name };
    const irrelevant = mine.filter((r) =>
      irrelevanceReason(r.headline, company),
    );
    const relevant = mine
      .filter((r) => !irrelevant.includes(r))
      .map((r) => ({
        ...r,
        publishedAt: new Date(r.published_at),
        sourcesCount: r.sources_count,
      }));
    const { kept, merged } = collapseNearDuplicates(relevant);
    const updates = kept.filter((k) => k.sourcesCount !== k.sources_count);
    const deleteIds = [
      ...irrelevant.map((r) => r.id),
      ...merged.map((m) => m.item.id),
    ];

    if (!APPLY)
      for (const r of irrelevant)
        console.log(
          `drop  ${s.ticker.padEnd(13)} ${irrelevanceReason(r.headline, company)!.padEnd(17)} ${r.headline.replace(/\s+/g, " ").slice(0, 90)}`,
        );

    if (APPLY) {
      for (const u of updates) {
        const { error } = await db
          .from("news")
          .update({ sources_count: u.sourcesCount })
          .eq("id", u.id);
        if (error) throw new Error(`db update news ${u.id}: ${error.message}`);
      }
      if (deleteIds.length) {
        const { error } = await db.from("news").delete().in("id", deleteIds);
        if (error)
          throw new Error(`db delete news (${s.ticker}): ${error.message}`);
      }
    }
    table.push({
      ticker: s.ticker,
      before: mine.length,
      irrelevant: irrelevant.length,
      collapsed: merged.length,
      after: kept.length,
    });
  }

  const tot = (k: "before" | "irrelevant" | "collapsed" | "after") =>
    table.reduce((a, r) => a + r[k], 0);
  const line = (c: (string | number)[]) =>
    c
      .map((v, i) => (i === 0 ? String(v).padEnd(13) : String(v).padStart(10)))
      .join(" ");
  console.log(`\n${APPLY ? "Applied" : "Dry run (use --apply to write)"}:\n`);
  console.log(line(["ticker", "before", "irrelevant", "collapsed", "after"]));
  for (const r of table)
    console.log(line([r.ticker, r.before, r.irrelevant, r.collapsed, r.after]));
  console.log(
    line([
      "TOTAL",
      tot("before"),
      tot("irrelevant"),
      tot("collapsed"),
      tot("after"),
    ]),
  );
}

async function loadAllNews(
  db: ReturnType<typeof getAdminClient>,
): Promise<Row[]> {
  const out: Row[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from("news")
      .select("id, ticker, headline, published_at, sources_count")
      .order("id")
      .range(from, from + 999);
    if (error) throw new Error(`db news: ${error.message}`);
    out.push(...(data ?? []));
    if (!data || data.length < 1000) return out;
  }
}

main().catch((e: unknown) => {
  console.error(e);
  process.exitCode = 1;
});
