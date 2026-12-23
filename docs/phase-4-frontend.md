# Phase 4 — Frontend (Tribunal)

> **For Piyush.** Run this only after Phase 2.3 is done and the commit is tagged `engine-v1`.
> Put this file in `/docs`, then tell Claude Code:
> *"Read CLAUDE.md and docs/phase-4-frontend.md, then execute Phase 4 step by step. Stop at each checkpoint for my review."*
>
> **Before you start (15 minutes, by hand):** download 4–6 public-domain sculpture images from **The Met Open Access** (metmuseum.org → search → filter "Open Access"). Look for: a bronze or marble **bull**, a **bear**, and 2–3 **marble heads or busts** (philosophers, judges, emperors). Pick high-resolution, plain-background photos. Save them in `public/art/raw/` with names like `bull.jpg`, `bear.jpg`, `judge.jpg`. **Don't use the Wall Street "Charging Bull"**: it's a copyrighted modern artwork.
>
> Expect 3–4 days. There are 5 checkpoints where Claude Code stops and shows you screenshots.

---

## Instructions for Claude Code

Goal: a public, deployed web app where anyone can open a showcase stock's report, watch a live tribunal run, and understand exactly why the verdict was reached. It must look **art-directed and editorial, not AI-generated**, and work on a phone.

**The engine is frozen (`engine-v1`).** Don't change prompts, checks or schemas in this phase. If the UI needs data the engine doesn't expose, add a read-only mapping layer in `lib/view/`, not engine changes.

### Product rules (also add them to CLAUDE.md)

- Every page shows: "Educational research tool, not investment advice."
- Never show "Buy", "Sell" or price targets. Stances are only Favourable / Neutral / Cautious.
- Every claim on screen keeps its citation IDs, and every ID can be inspected (see "Evidence chips").
- Unverified or flagged items are shown as such, never hidden. Transparency is the product.
- Show the **published stance** (code). Show the Judge's own call, the factor weights and the confidence alongside it.

### Allowed new dependencies

`motion` (animation), `cmdk` (command palette), `sharp` (image processing, dev only), `@playwright/test` (already available), `@sentry/nextjs` (optional). Use `next/og` for share images. **Ask before adding anything else.** No UI kits (no shadcn, MUI, Chakra), no icon packs: the look must be built from the design tokens.

---

## Step 1 — Design system and art (checkpoint 1)

### Tokens (from CLAUDE.md, now made complete)

- **Colours:** ink `#070B17` (background), navy `#0B1F4D` (surfaces, gradient end), marble `#E8E6E1` (primary text), marble at 60% for secondary text, hairline rules at marble 12%.
  Role colours, used **only** for their meaning: bull lime `#D4F33A`, bear oxblood `#8E2B2B` (plus a lighter oxblood for text on ink, contrast-checked), judge gold `#C9A45C`.
- **Type:** Instrument Serif for display (huge, tight leading, used sparingly), Hanken Grotesk for UI and body, JetBrains Mono with tabular figures for **every number**.
- **Scale:** a fixed type scale (e.g. 12 / 14 / 16 / 20 / 28 / 44 / 72 / 120 px) and a 4 px spacing grid. No ad-hoc sizes.
- **Texture:** a halftone dot field (CSS `radial-gradient`, no images) and a fine grain overlay. Thin 1 px rules instead of card shadows. Corners: small radius (4–8 px) or square. No glassmorphism, no glow, no purple.

### Art pipeline — `scripts/art.ts`

Process `public/art/raw/*` with sharp into `public/art/`: crop, greyscale, slight cool tint toward navy, contrast lift, light grain, exported as AVIF + WebP at 2 sizes. Every image gets the **same** treatment; that consistency is what makes it feel art-directed. Keep a `public/art/CREDITS.md` listing each source URL (The Met, public domain).

### Components (build only these)

| Component | Purpose |
|---|---|
| `StanceSeal` | The verdict mark: a circular seal or stamp in judge gold with the stance in serif. It "lands" with a short stamp animation. |
| `ScaleBar` | Bull vs Bear factor weights as a horizontal balance, lime vs oxblood, with numbers in mono. |
| `EvidenceChip` | `F11`, `N9`, `NOTE1` chips. Hover or tap shows the fact: label, value, source, as-of date. Clicking scrolls to and highlights the item in the Evidence panel. |
| `ArgumentCard` | One argument: text, evidence chips, strength (1–5 shown as 5 small bars), and badges for "unverified" or "market context". |
| `RebuttalLink` | Shows which opposing argument a rebuttal targets, with a hairline connector on desktop. |
| `FactorRow` | Decisive factor: text, favours (colour), weight, rebuttal status (not answered / failed / weakened) with the Judge's reason. |
| `ConditionList` | "What would change the view", split into **Towards Favourable** and **Towards Cautious**. |
| `FactTable` | Evidence panel: facts grouped (Price, Valuation, Quality, Balance sheet, Banking, Growth, Technical), mono numbers, source and as-of. |
| `NewsList` | Headlines with date, source and an external link. |
| `ChecksPanel` | What verification caught and whether it was fixed, in plain words. |
| `Disclaimer` | Fixed footer line. |

### `/design` page

A style-guide page showing every token, type size, texture and component, using **real data** from a stored IEX report. It stays in the app (excluded from the sitemap).

**Checkpoint 1:** take Playwright screenshots of `/design` at 390 px and 1440 px width and show them to me. Wait for my approval before Step 2.

---

## Step 2 — Report page `/stock/[symbol]` (checkpoint 2)

Server component, reads the latest report and pack for the ticker from Supabase with the publishable key. Statically generated for the 15 showcase stocks, revalidated when a new report is saved.

**Layout, top to bottom:**

1. **Header:** company name in serif, symbol, sector / industry, price and day change in mono, data as-of date. A treated sculpture image (bull, bear or judge, depending on the stance) bleeds off the right edge on desktop, behind the text.
2. **Verdict:** `StanceSeal`, the Judge's summary, `ScaleBar`, confidence, and a small line "The Judge's own call: X" when it differs.
3. **Decisive factors:** `FactorRow` × 3+.
4. **The debate:** Bull and Bear side by side on desktop (lime and oxblood headers), tabs on mobile. A toggle for **Opening / Rebuttal**. Each side shows its thesis, arguments, weakest point and concessions.
5. **What would change the view:** `ConditionList`.
6. **Data limitations:** the pack notes and missing items, in plain words.
7. **Evidence:** `FactTable` + `NewsList`.
8. **How this report was checked:** `ChecksPanel`, plus models used, tokens and duration, in small mono text.

Vertical side labels (rotated small caps: "VERDICT", "DEBATE", "EVIDENCE") on desktop, like the Stoicism reference.

If no report exists yet for this symbol, show the header, the evidence, and a **"Convene the tribunal"** button (Step 4).

**Checkpoint 2:** screenshots of IEX, ICICIBANK and DMART at 390 px and 1440 px.

---

## Step 3 — Landing `/` and search (checkpoint 3)

### Landing

1. **Hero:** a huge serif headline (something like "Every stock gets a trial."), a one-line explanation, the search field, and on the right a **real** current verdict card for one showcase stock (rotating daily). No fake dashboard mockups.
2. **How it works:** three stages, Bull → Bear → Judge, each with its sculpture and one sentence. Not a 3-icon card grid: use a horizontal timeline with the T+0 / T+1 style from the Kelder reference.
3. **The docket:** the 15 showcase stocks as an asymmetric bento grid, each tile showing name, stance seal, weights and as-of date.
4. **Why trust it:** real numbers from the latest eval (claims checked, unverified numbers left, headline misreads caught), linking to `/method`.
5. Footer with disclaimer, GitHub link and credits.

### Search

A `cmdk` command palette (opens from the search field and with Ctrl/⌘ K): showcase stocks first, then any NSE symbol typed. Uses `normalizeTicker()`; invalid input gets a clear message.

### `/method`

One page explaining the pipeline: data sources, data pack, the debate, every verification check, the stance rule, confidence rule, the eval rubric, and the known limits from `evals/ENGINE.md`. Plain English, with a simple diagram (inline SVG). This page is for recruiters.

**Checkpoint 3:** screenshots of `/` and `/method` at both widths.

---

## Step 4 — Live tribunal (checkpoint 4)

Clicking "Convene the tribunal" runs a new report and streams it.

### Architecture

- **Check the current Vercel Hobby function duration limit** in Vercel's docs before choosing. A report takes 1–3 minutes.
  - If the limit comfortably covers 3 minutes, use a route handler `POST /api/tribunal/[symbol]` that calls `runTribunal()` and streams its events as **Server-Sent Events**.
  - If not, run the report in a background job (e.g. a GitHub Actions `workflow_dispatch` that calls `pnpm tribunal`), have the orchestrator write events to a `report_events` table, and stream them to the page with **Supabase Realtime**.
  - Explain the choice in a short ADR in `docs/adr/001-live-runs.md`.
- For a non-showcase ticker, run ingest first (with its own event), then the tribunal.
- **Instant updates:** after a report is saved, the live-run route calls `revalidatePath` for `/stock/[symbol]` and for `/` (the docket and today's case), so nobody waits for the hourly refresh. No engine change.

### Protecting the free tier

- **Per visitor:** 2 live runs per day, keyed by a hashed IP stored in a `run_quota` table (no raw IPs stored).
- **Global:** at most 3 live runs per day across all visitors. Configurable.
- **Cache first:** a report for the same ticker and the same data date is never regenerated; the visitor sees the cached one instantly.
- Over the limit: a calm message explaining the free-tier limit, showing the latest cached report if one exists.

### The live experience (this is the demo moment)

1. Stage indicator: Data → Opening → Rebuttal → Verdict → Checked.
2. Bull and Bear openings appear **at the same time** in their columns, argument by argument.
3. Rebuttals appear with connectors to the arguments they target.
4. Check results appear inline ("Redone: headline misread"). Show this honestly, it's a feature.
5. The verdict **lands**: the seal stamps in, the scale bar settles to its weights.
6. When saved, the page becomes the normal report page (same URL).

Respect `prefers-reduced-motion` (no stamp or slide animations, just fades). Handle disconnects: on reconnect, load whatever was saved.

**Checkpoint 4:** a short screen recording or a sequence of 5 screenshots of a live run, plus the ADR.

---

## Step 5 — Polish, share, deploy (checkpoint 5)

- **Share images:** `next/og` image per report: company, stance seal, weights, date, disclaimer. Also for `/` and `/method`.
- **SEO:** titles, descriptions, sitemap (showcase stocks, `/`, `/method`), robots.
- **States:** loading skeletons that match the final layout (no layout shift), empty states, a designed 404, an error boundary with a retry.
- **Accessibility:** WCAG AA contrast for every text colour on ink (check oxblood and gold especially), visible focus rings, full keyboard use (tabs, chips, palette), alt text for images, semantic headings.
- **Performance:** Lighthouse at least 90 for Performance, Accessibility, Best Practices and SEO on `/` and one report page (mobile). AVIF images, font subsetting, no client JS where a server component works.
- **Monitoring (optional):** Sentry free tier.
- **Deploy to Vercel Hobby:** list the exact env vars I need to add in Vercel (only the publishable Supabase key goes to the browser; the secret key and LLM keys stay server-side). Production URL on `*.vercel.app`.
- **Tests:** Playwright smoke tests for `/`, a report page, the command palette, the 404 and the quota message, at 390 px and 1440 px. Run them in CI against a production build.

### Acceptance checklist (verify each, then report)

- [ ] `/design`, `/`, `/method` and all 15 showcase report pages render with real data
- [ ] Every evidence chip opens its fact; every flagged item is visibly flagged
- [ ] A live run streams end to end on the deployed site; a repeat run is served from cache
- [ ] The per-visitor and global limits work (prove both)
- [ ] Works at 390 px: no horizontal scroll, debate becomes tabs
- [ ] Reduced-motion mode works
- [ ] Lighthouse ≥ 90 in all four categories on `/` and one report page (mobile)
- [ ] AA contrast everywhere; full keyboard navigation
- [ ] Share images render for a report
- [ ] No secret keys in the client bundle (check the build output)
- [ ] Playwright smoke tests pass in CI; lint, typecheck, tests and build pass

### Out of scope

Engine changes, user accounts, watchlists, Telegram alerts, the news-impact scanner, light mode, payments.

**When done, send me:** the production URL, final screenshots of `/` and the IEX report at both widths, the Lighthouse scores, the ADR, and the list of env vars set in Vercel.

---

## Design notes for Claude Code (read before Step 1)

The two reference sites the owner chose:

1. **Kelder (fintech):** deep navy-to-blue gradient used once, big bold numbers, a real data card in the hero, halftone dot fields, a T+1 style timeline card, a clean grotesk, an asymmetric bento grid where every tile holds real data.
2. **Stoicism (editorial):** near-black background, enormous serif words placed behind classical marble sculpture, small vertical side labels, tab navigation between sections, lots of empty space.

The product combines them through one metaphor: **a classical tribunal judging a stock.** Every design choice should trace back to it. Things that would make it look AI-generated and must be avoided: purple or rainbow gradients, glassmorphism, glowing borders, emoji or generic icons, a centred hero with three feature cards, stock photos, fake dashboard screenshots, every section the same width and rhythm. Vary the rhythm: some sections full-bleed, some narrow and text-only, one big serif moment per page.
