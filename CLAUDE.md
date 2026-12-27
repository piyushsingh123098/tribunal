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
- Never show "Buy", "Sell" or price targets on screen, either.
- Every claim on screen keeps its citation IDs, and every ID can be inspected.
- Unverified or flagged items are shown as such, never hidden. Transparency is the product.
- Show the published stance (code), with the Judge's own call, the factor weights and the confidence alongside it.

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
/lib/live    live trials: limits, job, event feed, page state
/lib/db      Supabase clients + queries
/lib/env.ts  env validation
/lib/share   share images (`next/og`); statues as PNG in /assets/share, from `pnpm art:share`
/scripts     jobs run by GitHub Actions (tsx)
/tests/smoke Playwright tests and their stand-in database, run by `pnpm smoke`
/evals       golden stocks, eval results, prompt changelog, manual rubric
/supabase    migrations
/docs        phase guides

## Design direction
See every token and component at `/design`. Tokens live in `app/globals.css`.
- One gradient per page, in the hero: ink #070B17 → navy #0B1F4D → royal #1546B0 → sky #8DBBF8 → paper #F4F6FB.
  Below it: paper ground, white cards, and blue cards for the seal, the debate and the run. Radius 20, no shadows.
- Sections open with a dotted rule, a white pill label on the left and a large heading on the right.
- Meaning-only colours: bull lime #D4F33A, bear oxblood #8E2B2B, judge gold #C9A45C. Buttons are white or ink.
- `data-ground="light|dark"` sets the text, rule and side colours for what sits on it.
- Hanken Grotesk for reading, headings and numbers. Instrument Serif only when the court speaks (stances, seal, "v.").
  JetBrains Mono for evidence IDs and run details.
- `/` and `/method` read `loadDocket()` and `lib/view/eval.json`; a test fails when a newer eval isn't copied into that file.
- Live trials (`docs/adr/001-live-runs.md`): the job in `lib/live/run.ts` maps engine events to `report_events`; the page rebuilds everything from those rows (`lib/live/state.ts`).
- Sculptures come from `pnpm art`; every photo needs a source in `public/art/CREDITS.md`.
- Motion explains something (scales tip, digits roll, dots follow the pointer) and stops for reduced motion.
- Links between pages use `CourtLink` (title of the next page; `opens` for a tile that grows into the report header). Transitions are native view transitions: `components/crier.tsx` and `globals.css`.
- A live trial fills the screen with `components/arena.tsx` while there is nothing to read, and shrinks to a banner for news. Its styles are a CSS module, so other pages never load them.
- Every wait shows `<Pulse />`, never a spinner.
- Headlines with advice wording ("buy", "price target") are shown as withheld, with their ID, source and link.
- Avoid: purple gradients, glassmorphism, glowing borders, emoji icons, generic 3-card icon grids, stock photos.

## Working rules
- Build only the current phase. Ask before adding dependencies outside the stack.
- When fixing bugs, make minimal changes. Don't restructure working code.

@AGENTS.md
