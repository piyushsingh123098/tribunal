# Phase 1.5 — Data Hardening (Tribunal)

> **For Piyush.** Put this file in `/docs` (replacing the old version), then tell Claude Code:
> *"Read CLAUDE.md and docs/phase-1-5-data-hardening.md, then execute it fully."*
> Expect half a day. Do it before Phase 2: agents reasoning on bad numbers will be confidently wrong.
>
> **Your manual job (part B, step 9):** fill `data/bank-metrics.json` for HDFCBANK and ICICIBANK from each bank's latest quarterly results press release or investor presentation. About 15 minutes per bank. Every number needs its source link.

---

## Instructions for Claude Code

This phase fixes the data-quality problems found after Phase 1 and closes the biggest data gaps **using only free, legal sources**:
- Yahoo Finance (via yahoo-finance2) stays the only automated source.
- Bank-specific metrics come from a **curated file** filled from official company filings.
- **Don't scrape Screener.in, Tickertape, Trendlyne, NSE or any other site.** Their terms forbid it or they block bots.

**Make minimal changes** to working code. No LLM calls and no UI.

Add this to `CLAUDE.md` under "Architecture rules":
```md
- Data sources: Yahoo Finance (automated) + curated bank metrics from official filings (manual, quarterly).
  No scraping of Screener/Tickertape/Trendlyne/NSE. Missing data stays missing; never fill gaps with guesses.
- Every value has a source and an as-of date. Implausible source values are rejected, logged in quality_flags, and shown as missing.
```

---

## Part A — Clean what we already have

### 1. Plausibility checks (implausible values become null)

- Add `lib/data/bounds.ts` with a plausible range per metric. Starting points:
  - P/E 0–500, P/B 0–100, EV/EBITDA 0–150, dividend yield 0–0.25
  - ROE −1 to 1.5, ROCE −1 to 1.5, operating and net margin −1 to 1
  - Debt/equity 0–20, current ratio 0–20
  - Quarterly revenue growth −0.9 to 3, quarterly earnings growth −5 to 10
  - Annual revenue growth −0.9 to 3, annual earnings growth −5 to 10
- A value outside its range is stored as `null` in its column, and the original stays in `raw`.
- New migration: add a `quality_flags` jsonb column to `snapshots`, recording each rejected value: `{ field, value, reason: "out_of_range" }`.
- In the data pack, rejected fields appear in `missing` marked as implausible, e.g. `"EV/EBITDA (implausible source value, excluded)"`, so the agents know the gap exists and why.
- Unit-test the bounds, including INFY's EV/EBITDA of 995 being rejected.

### 2. Zeros audit

For every field stored as exactly `0`, check `raw`. If the source value was missing or undefined, store `null` instead. Report which zeros were real (e.g. DMART's dividend yield, since DMart pays no dividend) and which were fixed (check INFY's earnings growth).

### 3. Growth labels

Confirm which Yahoo fields feed `revenue_growth_yoy` and `earnings_growth_yoy`. If they compare the latest quarter with the same quarter a year earlier, the pack labels must say so: "Revenue growth (latest quarter, YoY)" and "Earnings growth (latest quarter, YoY)". Keep these fields; the annual versions come in step 6.

### 4. News relevance filter

Drop news items that:
- are share-price listing or quote pages (headline patterns like "share price today", "stock price live", "price chart"),
- are tip lists ("stocks to buy today", "top picks", "multibagger"),
- don't mention the company name or symbol in the headline. Allow common short forms with a small alias map, e.g. "Asian Paints" for ASIANPAINT, "IEX" for Indian Energy Exchange, "L&T"/"Larsen" for LT, "DMart"/"Avenue Supermarts" for DMART.

Collapse near-duplicate headlines (the same story from several outlets): keep the earliest and store a `sources_count`.
Delete already-stored news that fails the filter. Unit-test the filter with real headline fixtures from the current DB. Report before/after counts per ticker.

### 5. Freshness: only a post-close snapshot counts as fresh

- A snapshot counts as `fresh` only if `updated_at` is **after 15:45 IST on its `as_of` day**.
- Runs during market hours still write intraday data, but the evening cron then overwrites it with closing data instead of skipping.
- Test both cases.

---

## Part B — Close the data gaps (free sources only)

### 6. ROCE and annual growth from Yahoo's annual statements

- Fetch annual financial statements with yahoo-finance2. **Check the installed version's API and types for the right method** (e.g. the fundamentals time-series module); don't write calls from memory.
- Compute, for the latest full fiscal year:
  - **ROCE** = EBIT ÷ (total assets − current liabilities)
  - **Annual revenue growth** = (revenue FY − revenue FY−1) ÷ revenue FY−1
  - **Annual earnings growth** = (net income FY − net income FY−1) ÷ |net income FY−1|. If the earlier year was a loss or near zero, store `null` with a quality flag, because the percentage is meaningless.
- Also store `fiscal_year` (e.g. "FY26") so the pack can show which year the figures cover.
- New migration: add `roce` (already exists, so just start filling it), `revenue_growth_annual`, `earnings_growth_annual`, `fiscal_year`.
- **Skip ROCE for financial companies** (it doesn't apply to banks).
- Put ROCE and the annual growth figures back into the pack when available, labelled e.g. "ROCE (FY26)" and "Revenue growth (FY26 vs FY25)".
- Unit-test the formulas with hand-made fixtures, including the loss-year case.

### 7. Financial companies (banks, NBFCs, insurers)

- Detect them from Yahoo's sector or industry (e.g. "Financial Services", "Banks—Regional", "Credit Services", "Insurance").
- Add `is_financial` (boolean) to `stocks`.
- For financials, **exclude** EV/EBITDA, debt/equity, current ratio, operating margin and ROCE from the pack. These don't measure banks meaningfully.
- Add a pack-level `notes` array. `toPromptText()` prints the notes at the top.
- For financials **without** curated bank metrics (step 8), include this note:
  `"Financial company: bank-specific metrics (NPA, NIM, CASA, capital adequacy) are unavailable. Treat balance-sheet analysis as limited."`

### 8. Curated bank metrics from official filings

**File:** `data/bank-metrics.json`, committed to the repo:
```json
[
  {
    "ticker": "HDFCBANK.NS",
    "period": "Q2 FY27",
    "period_end": "2026-09-30",
    "gross_npa_pct": null,
    "net_npa_pct": null,
    "nim_pct": null,
    "casa_ratio_pct": null,
    "capital_adequacy_pct": null,
    "advances_growth_yoy_pct": null,
    "deposits_growth_yoy_pct": null,
    "source_url": "",
    "notes": ""
  }
]
```
- Create entries for **HDFCBANK.NS** and **ICICIBANK.NS**, with all values `null` and the `period` left for me to fill. Store percentages as written in the filing (e.g. `1.33` for 1.33%) and document that clearly in the file's README section.
- **Validation (zod):** every non-null metric needs a non-empty `source_url`; percentages must be within 0–100; `period_end` must be a valid date. The import fails loudly on bad entries.
- New migration: a `bank_metrics` table (ticker FK, period, period_end, the metric columns, source_url, notes, imported_at), unique on (`ticker`, `period`). RLS: public read-only, writes via the secret key.
- Script `pnpm import:banks` validates the JSON and upserts it.
- **In the pack** (financials only): add the latest period's metrics as facts, with source `"company filing"` and the period as their as-of, e.g.
  `[F27] Gross NPA: 1.33% (company filing, Q2 FY27)`.
  - When curated metrics exist, replace the "unavailable" note with: `"Bank metrics sourced from the company's quarterly filing (<period>)."`
  - If the latest `period_end` is **more than 6 months old**, add the note: `"Bank metrics are stale (<period>); newer results may be available."`
- Extend the fact-ID order with a **Banking** group after Balance sheet. IDs stay stable for each metric.
- Unit-test the validation (missing source URL, out-of-range values) and the stale rule.

### 9. (Piyush, manual) Fill the bank file

I'll fill `data/bank-metrics.json` from HDFC Bank's and ICICI Bank's latest quarterly results, then run `pnpm import:banks`. **Pause and ask me to do this** once steps 1–8 are done and the import script works with null values.

---

## Part C — Visibility

### 10. GitHub job summary and terminal table

- Write the ingest summary (ticker, status, missing count, flagged values, new news) to `$GITHUB_STEP_SUMMARY` as a markdown table, so it shows on the run page.
- Remove the `(index)` column from the terminal table.

### 11. Data coverage report

`pnpm coverage` prints, for all showcase stocks: each pack fact as present / missing / implausible / not applicable (financials), plus the overall coverage %. Also write it to `$GITHUB_STEP_SUMMARY` when run in CI. This is how we track gaps from now on.

---

## Acceptance checklist (verify each, then report)

- [ ] `pnpm ingest --force` runs clean for all 15 stocks
- [ ] INFY's EV/EBITDA is null, flagged in `quality_flags`, and listed as implausible in its pack
- [ ] The zeros audit is reported
- [ ] The news count dropped, with listing pages and tip lists gone (before/after per ticker)
- [ ] Freshness rule tests pass (intraday snapshot is not fresh; post-close is)
- [ ] ROCE and annual growth are filled for non-financial stocks; loss-year cases are handled
- [ ] HDFCBANK and ICICIBANK packs exclude the non-bank metrics and show the correct note
- [ ] `pnpm import:banks` rejects an entry without a source URL; accepts valid entries
- [ ] After I fill the bank file: both bank packs show the Banking facts with "company filing" as the source
- [ ] `pnpm coverage` prints the coverage table
- [ ] lint, typecheck, test and build pass; CI is green

## Out of scope

No LLM calls, no UI, no other data providers, no scraping, no announcement feeds.

**When done, report:**
1. The `pnpm coverage` table.
2. The full `toPromptText()` output for **INFY, ICICIBANK and IEX**.
3. Any value you think is still wrong, with the reason.
