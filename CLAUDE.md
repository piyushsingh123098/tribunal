# Tribunal — project context

## What it is
An AI equity research tool for Indian stocks (NSE). The user enters a stock and
three AI agents debate it: Bull (case for), Bear (case against) and Judge (verdict).
A daily scanner watches news for a watchlist and sends Telegram alerts with
cause-and-effect impact chains.

## Positioning
- Portfolio project at production quality. Free to run, not monetized.
- Educational research only. NEVER output "Buy"/"Sell"/price targets.
  Judge stances are limited to: Favourable / Neutral / Cautious.
- Every page shows: "Educational research tool, not investment advice."

## Stack (fixed, don't swap without asking)
- Next.js (App Router) + TypeScript (strict) + Tailwind, pnpm
- Supabase (Postgres + auth), migrations via Supabase CLI. Uses the new API keys:
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (sb_publishable_…, browser-safe, `anon` role)
  and SUPABASE_SECRET_KEY (sb_secret_…, server only, bypasses RLS).
- LLMs: Groq (primary) → Gemini (fallback), behind one `callLLM()` wrapper
- Data: yahoo-finance2 (prices/fundamentals), Google News RSS (news)
- Scheduling: GitHub Actions cron. Hosting: Vercel Hobby. Alerts: Telegram bot.
- Must run entirely on free tiers.

## Architecture rules
- One language: TypeScript everywhere (app, scripts, jobs).
- Agents only see a numbered "data pack" (facts F1..Fn, news N1..Nn, notes NOTE1..n).
  Every agent claim must cite an ID. Numbers are computed in code, never by the LLM.
- All external calls can fail: timeouts, retries, typed errors, graceful fallbacks.
- Secrets only via env vars, validated at startup with zod. Never commit keys.
- Keep functions small and typed. No `any`.
- Data sources: Yahoo Finance (automated) + curated bank metrics from official filings (manual, quarterly).
  No scraping of Screener/Tickertape/Trendlyne/NSE. Missing data stays missing; never fill gaps with guesses.
- Every value has a source and an as-of date. Implausible source values are rejected, logged in quality_flags, and shown as missing.

## Agent rules (non-negotiable)
1. Agents see only the data pack. No outside knowledge of prices, financials or events.
2. Every argument cites fact or news IDs (`F4`, `N2`). An argument without a valid citation is dropped.
3. Every number in an agent's output must trace back to the pack. Code checks this; the LLM's word is not enough.
4. No "buy", "sell", "target price", "multibagger", "guaranteed". The Judge's stance is Favourable / Neutral / Cautious.
5. Agents must acknowledge the pack's `missing` items and `notes` when relevant.
- Never change a prompt without bumping `PROMPT_VERSION`, re-running `pnpm eval` and logging the effect in `evals/CHANGELOG.md`.

## Folder map
/app         pages + API routes
/lib/data    fetchers, metrics, data pack builder
/lib/agents  bull, bear, judge, callLLM
/lib/db      Supabase clients + queries
/lib/env.ts  env validation
/scripts     jobs run by GitHub Actions (tsx)
/evals       golden stocks, eval results, prompt changelog, manual rubric
/supabase    migrations
/docs        phase guides

## Design direction (for later UI phases)
"Classical tribunal": dark editorial layout + clean fintech data cards.
Fonts: Instrument Serif (display), Hanken Grotesk (UI), JetBrains Mono (numbers).
Colors: ink #070B17, navy #0B1F4D, marble #E8E6E1,
bull lime #D4F33A, bear oxblood #8E2B2B, judge gold #C9A45C.
Avoid: purple gradients, glassmorphism, emoji icons, generic 3-card icon grids.

## Working rules
- Build only the current phase. Ask before adding dependencies outside the stack.
- When fixing bugs, make minimal changes. Don't restructure working code.

@AGENTS.md
