# Phase 0 — Foundations (Tribunal)

> **For Piyush, before you run this.** Do these by hand first. Claude Code can't create accounts for you.
>
> 1. Create free accounts: **Supabase** (new project, region: Mumbai), **Groq** (console.groq.com → API key), **Google AI Studio** (Gemini API key), **Vercel**, **GitHub**.
> 2. Telegram: message **@BotFather** → `/newbot` → copy the bot token. Then message your bot once, open `https://api.telegram.org/bot<TOKEN>/getUpdates` and copy your `chat.id`.
> 3. Install **Node 20+**, **pnpm**, **git**, and the **Supabase CLI**.
> 4. Make an empty folder `tribunal`, open Claude Code inside it and say:
>    _"Read phase-0-foundations.md and execute it fully. Ask me for anything you need."_

---

## Instructions for Claude Code

You are setting up the foundation of a production-quality web app. Build only what this phase asks for. **Don't start Phase 1 work** (no data fetching, no LLM calls, no UI pages beyond a placeholder).

### 1. Project context (save this as `CLAUDE.md` at the repo root)

Create `CLAUDE.md` with this content, so every future session has the context:

```md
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
- Supabase (Postgres + auth), migrations via Supabase CLI
- LLMs: Groq (primary) → Gemini (fallback), behind one `callLLM()` wrapper
- Data: yahoo-finance2 (prices/fundamentals), Google News RSS (news)
- Scheduling: GitHub Actions cron. Hosting: Vercel Hobby. Alerts: Telegram bot.
- Must run entirely on free tiers.

## Architecture rules

- One language: TypeScript everywhere (app, scripts, jobs).
- Agents only see a numbered "data pack" (facts F1..Fn, news N1..Nn).
  Every agent claim must cite an ID. Numbers are computed in code, never by the LLM.
- All external calls can fail: timeouts, retries, typed errors, graceful fallbacks.
- Secrets only via env vars, validated at startup with zod. Never commit keys.
- Keep functions small and typed. No `any`.

## Folder map

/app pages + API routes
/lib/data fetchers, metrics, data pack builder
/lib/agents bull, bear, judge, callLLM
/lib/db Supabase clients + queries
/lib/env.ts env validation
/scripts jobs run by GitHub Actions (tsx)
/supabase migrations
/docs phase guides

## Design direction (for later UI phases)

"Classical tribunal": dark editorial layout + clean fintech data cards.
Fonts: Instrument Serif (display), Hanken Grotesk (UI), JetBrains Mono (numbers).
Colors: ink #070B17, navy #0B1F4D, marble #E8E6E1,
bull lime #D4F33A, bear oxblood #8E2B2B, judge gold #C9A45C.
Avoid: purple gradients, glassmorphism, emoji icons, generic 3-card icon grids.

## Working rules

- Build only the current phase. Ask before adding dependencies outside the stack.
- When fixing bugs, make minimal changes. Don't restructure working code.
```

### 2. Scaffold

- Create the Next.js app in the current folder: TypeScript, App Router, Tailwind, ESLint, `src/` **not** used, import alias `@/*`, pnpm.
- Turn on TypeScript `strict: true` and `noUncheckedIndexedAccess: true`.
- Add Prettier (with the Tailwind plugin) and a `format` script.
- Create the folders from the folder map, each with a short `README.md` or `index.ts` stub so they're committed.
- Move this file and future phase guides into `/docs`.

### 3. Environment and validation

Create `.env.example` (committed) and `.env.local` (gitignored) with:

```
GROQ_API_KEY=
GEMINI_API_KEY=
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
SUPABASE_SECRET_KEY=
TELEGRAM_BOT_TOKEN=
TELEGRAM_CHAT_ID=
```

- Create `lib/env.ts` with **zod** that splits server vars from public vars. Server vars must never be importable from client components (use the `server-only` package).
- Fail fast with a readable error that lists the missing variable names.
- **Ask me to paste the real values** into `.env.local`. Don't invent placeholder keys that look real.

### 4. Supabase wiring

- Install `@supabase/supabase-js` and `@supabase/ssr`.
- `lib/db/server.ts` → admin client using the secret key (sb_secret_…) (server only, for scripts and API routes).
- `lib/db/browser.ts` → public client using the publishable key (sb_publishable_…).
- Initialise the Supabase CLI folder (`supabase/`) and link it to my project (ask me for the project ref). Create an empty first migration so the pipeline works. Real tables come in Phase 1.

### 5. Design tokens (foundation only, no real pages)

- Load the fonts with `next/font/google`: Instrument Serif, Hanken Grotesk, JetBrains Mono.
- Define the colour palette and font families as design tokens, in whatever way the installed Tailwind version expects (check the version first; don't assume the config format).
- Replace the default homepage with a minimal placeholder: ink background, "Tribunal" in the serif display font, one line in the UI font, a number in mono, and the disclaimer line. This only proves the tokens work.

### 6. Quality tooling

- **Vitest** with one trivial passing test, plus a `test` script.
- Scripts: `dev`, `build`, `lint`, `typecheck` (`tsc --noEmit`), `test`, `format`.
- Install `tsx` (Phase 1 scripts will use it).
- **GitHub Actions CI** (`.github/workflows/ci.yml`): on push and PR, run install → lint → typecheck → test → build. CI needs env vars for `build`; use the zod setup so CI can build with dummy _non-secret_ values, or skip validation when `CI=true` and `SKIP_ENV_VALIDATION=1`. Pick one and explain it in a comment.

### 7. Git

- `.gitignore` must cover `.env*` except `.env.example`, `.vercel`, `node_modules`, `.next`, `supabase/.temp`.
- Make the first commit. Tell me the commands to create the GitHub repo and push (or run them if `gh` is installed and logged in).

### Acceptance checklist (verify each, then report)

- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` all pass locally
- [ ] Removing a required env var gives a clear error naming it
- [ ] The placeholder page shows all three fonts and the palette correctly
- [ ] `CLAUDE.md` exists at the root and matches section 1
- [ ] No secrets in git history (`git log -p | grep -i key` shows nothing real)
- [ ] CI workflow file exists and is valid

### Out of scope for this phase

No yahoo-finance, no news fetching, no DB tables, no LLM calls, no real UI pages.

When done, give me a short summary: what was created, any decisions you made, and anything I need to do by hand.
