# Phase 1 — Data Layer (Tribunal)

> **For Piyush.** Run this only after Phase 0's acceptance checklist passes.
> Put this file in `/docs`, then tell Claude Code:
> _"Read CLAUDE.md and docs/phase-1-data-layer.md, then execute Phase 1 fully."_

---

## Instructions for Claude Code

Goal: given an NSE stock, reliably fetch its data, compute metrics **in code**, store everything in Supabase, and produce a clean, numbered **data pack** that the AI agents will read in Phase 2.

**No LLM calls in this phase. No UI pages** (one JSON debug route only).

### Core rules

- **Never invent or default values.** A missing field is `null`, never `0`. Missing facts are left out of the pack and listed under `missing`.
- **All math happens in code**: returns, ratios, moving averages, drawdowns.
- **Every external call** gets a timeout (10 s), 2 retries with backoff, and a typed error.
- **Library APIs change.** Before using `yahoo-finance2`, check the installed version's types and docs. Don't write calls from memory.
- Each fact keeps its **source** and **as-of date**.

### 1. Database schema (Supabase migration)

Create a migration with these tables:

**`stocks`**

- `ticker` text PK (e.g. `IEX.NS`), `symbol` text (`IEX`), `name` text, `sector` text null, `industry` text null, `is_showcase` boolean default false, `created_at`, `updated_at`

**`snapshots`** (one per stock per day)

- `id` uuid PK, `ticker` FK → stocks, `as_of` date
- Price: `price`, `prev_close`, `day_change_pct`, `week52_high`, `week52_low`, `market_cap`
- Valuation: `pe`, `pb`, `ev_ebitda`, `dividend_yield`
- Quality: `roe`, `roce` (null if unavailable), `operating_margin`, `net_margin`
- Balance sheet: `debt_to_equity`, `current_ratio`
- Growth: `revenue_growth_yoy`, `earnings_growth_yoy`
- Derived (computed in code): `return_1m`, `return_6m`, `return_1y`, `dma_50`, `dma_200`, `volatility_1y`, `max_drawdown_1y`, `pos_in_52w_range`
- `raw` jsonb (the untouched API response, for debugging)
- Unique (`ticker`, `as_of`)

**`news`**

- `id` uuid PK, `ticker` FK, `headline`, `source`, `url` (unique), `published_at` timestamptz, `title_hash` text, `fetched_at`
- Index on (`ticker`, `published_at desc`)

**`reports`** (filled in Phase 2; create it now)

- `id` uuid PK, `ticker` FK, `data_pack` jsonb, `bull` jsonb, `bear` jsonb, `judge` jsonb, `model_info` jsonb, `status` text, `created_at`

**`alerts`** (filled in Phase 3; create it now)

- `id` uuid PK, `ticker` FK, `news_id` FK null, `event` text, `impact_chain` jsonb, `sent_at` timestamptz null, `created_at`

**Security:** enable RLS on every table. Public (the `anon` role, i.e. requests made with the publishable key) gets **read-only** access to `stocks`, `snapshots`, `news` and `reports`. Writes only through the secret key (`service_role`). `alerts` is not public.

Generate TypeScript types from the schema (`supabase gen types`) into `lib/db/types.ts`.

### 2. Ticker handling — `lib/data/ticker.ts`

- `normalizeTicker("iex")` → `"IEX.NS"`. Accept `IEX`, `iex`, `IEX.NS`, `NSE:IEX`.
- Validate the symbol format; throw a typed `InvalidTickerError` otherwise.
- Unit tests for every input form.

### 3. Market data — `lib/data/yahoo.ts`

Using `yahoo-finance2`:

- `fetchQuote(ticker)` → price, previous close, 52-week range, market cap
- `fetchFundamentals(ticker)` → valuation, profitability, balance sheet, growth, plus sector/industry/name (from the relevant summary modules in the installed version)
- `fetchHistory(ticker, 1 year, daily)` → OHLCV array
- Map every field into a typed `MarketData` object. Convert percentages consistently (store as decimals, e.g. 0.18, and document it).
- Unknown ticker → typed `TickerNotFoundError`.

### 4. Derived metrics — `lib/data/metrics.ts` (pure functions, no I/O)

From the daily history compute: 1M/6M/1Y return, 50-day and 200-day moving averages, annualised volatility (std dev of daily log returns × √252), 1-year max drawdown, and position in the 52-week range (0–1).

- If there isn't enough history for a metric, return `null`.
- **Unit-test each function** with small hand-made fixtures where the answer is known.

### 5. News — `lib/data/news.ts`

- Google News RSS:
  `https://news.google.com/rss/search?q=<QUERY>&hl=en-IN&gl=IN&ceid=IN:en`
  Query: `"<Company Name>" stock OR shares` (URL-encoded).
- Parse with a maintained RSS/XML parser.
- Keep only the last 30 days, max 25 items.
- **Dedupe**: normalise titles (lowercase, strip the source suffix like " - Moneycontrol", strip punctuation) → hash → skip duplicates.
- Return `{ headline, source, url, publishedAt }`.
- Unit-test the dedupe and normalisation with fixtures (no network).

### 6. Ingestion — `lib/data/ingest.ts`

`ingestTicker(ticker, { force?: boolean })`:

1. Normalise the ticker.
2. If today's snapshot exists and `force` is false → skip (log "fresh").
3. Fetch quote, fundamentals, history and news **in parallel** (`Promise.allSettled`).
4. Compute metrics.
5. Upsert `stocks`, insert `snapshots` (on conflict: update), upsert `news` (on conflict on url: ignore).
6. Return a result: `{ ticker, status: "ok" | "partial" | "failed", missingFields: string[], newsCount, errors }`.

A partial failure (for example news down but prices fine) must still save what worked.

### 7. Data pack builder — `lib/data/pack.ts` (the key output of this phase)

`buildDataPack(ticker)` reads from the DB (not the APIs) and returns:

```ts
type DataPack = {
  ticker: string;
  name: string;
  sector: string | null;
  asOf: string; // snapshot date
  facts: Fact[]; // F1..Fn
  news: NewsItem[]; // N1..Nn, newest first, max 15
  missing: string[]; // fact labels that were null
};
type Fact = {
  id: string; // "F1"
  label: string; // "P/E ratio"
  value: number;
  unit: "INR" | "%" | "x" | "ratio" | "days";
  display: string; // "42.3x" / "18.0%" / "₹1,82,340 Cr"
  source: "yahoo" | "computed";
  asOf: string;
};
type NewsItem = {
  id: string;
  headline: string;
  source: string;
  date: string;
  url: string;
};
```

- Fact IDs are **stable in a fixed order** (the same metric always gets the same position when present), grouped as: Price → Valuation → Quality → Balance sheet → Growth → Technical.
- Format Indian numbers properly (₹, lakh/crore for market cap).
- `toPromptText(pack)` → a compact plain-text version for LLM prompts, e.g.
  `[F4] P/E ratio: 42.3x (yahoo, 2026-12-14)`
  `[N2] 2026-12-10 · Moneycontrol · IEX volumes rise 12% in November`
- Snapshot-test `toPromptText` with a fixture pack.

### 8. Showcase list and ingest script

- `lib/data/showcase.ts`:
  `RELIANCE, TCS, INFY, HDFCBANK, ICICIBANK, ITC, LT, ASIANPAINT, BPCL, ONGC, IEX, CAMS, INDIAMART, JYOTHYLAB, DMART`
  Verify that each one resolves. If any fails, report it and drop it instead of guessing a replacement ticker.
- `scripts/ingest.ts` (run with `tsx`):
  - With no arguments, ingests all showcase stocks, **one at a time with a 1–2 s pause** (be gentle with free sources).
  - `--ticker IEX` ingests one; `--force` re-fetches.
  - Prints a summary table: ticker · status · missing fields · news count.
  - Exit code is non-zero only if **every** ticker failed.
- Add the script `"ingest": "tsx scripts/ingest.ts"` to package.json.

### 9. Scheduled job — `.github/workflows/ingest.yml`

- Cron: weekdays after Indian market close → `7 11 * * 1-5` (UTC = 16:37 IST). Also allow `workflow_dispatch` for manual runs.
- Uses repo secrets `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SECRET_KEY`.
- Runs `pnpm ingest`. Tell me exactly which secrets to add in GitHub.

### 10. Debug route

- `app/api/pack/[ticker]/route.ts` → returns `buildDataPack()` as JSON.
- **Development only**: return 404 when `NODE_ENV === "production"`.

### Acceptance checklist (verify each, then report)

- [ ] Migration applied; types generated; RLS on; the publishable key (anon role) can read but not write (prove it with a quick test)
- [ ] `pnpm ingest` runs for all showcase stocks and prints the summary table
- [ ] Running it twice the same day skips fresh tickers (no duplicate snapshots or news)
- [ ] `/api/pack/IEX` returns a pack with stable fact IDs, correct Indian formatting and a `missing` list
- [ ] Metrics tests pass with known answers; dedupe tests pass; no network calls in tests
- [ ] Killing the network mid-run produces `partial`/`failed` statuses, not a crash
- [ ] lint, typecheck, test and build all pass; CI is green

### Out of scope for this phase

No LLM calls or agents, no UI pages, no Telegram, no NSE/BSE announcement scraping (NSE blocks bots; revisit in v2).

When done, report: the summary table from a real run, which fields are most often missing, and any data-quality problems I should know about before Phase 2.
