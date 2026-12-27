# Tribunal

**Every Indian stock gets a trial.** A Bull argues for it, a Bear argues against it, and a Judge decides. All three are AI agents, and every claim they make can be checked against the evidence.

### [Open the live site](https://tribunalcheck.vercel.app) · [A finished trial](https://tribunalcheck.vercel.app/stock/IEX) · [How it works](https://tribunalcheck.vercel.app/method)

[![Tribunal's home page, with today's case and its verdict](docs/images/home.webp)](https://tribunalcheck.vercel.app)

> Educational research tool, not investment advice. Verdicts are only ever Favourable, Neutral or Cautious.

## Why it's different

- **The model never decides alone.** The Judge weighs each argument from 0 to 3. Code adds up the weights and sets the verdict and its confidence.
- **Every claim has a source.** Agents see only a numbered data pack (`F7`, `N2`) and must cite it. Click any ID to see the value, its source and its date.
- **Mistakes are shown, not hidden.** What still fails a check after one redo is marked as unverified on the page.
- **You can watch.** A live trial streams each argument, check and redo as it happens.
- **It costs nothing to run.** Everything fits in free tiers.

## Architecture

```mermaid
flowchart TD
  src["Yahoo Finance, Google News"] --> ingest["Evening ingest (GitHub Actions)"]
  bank["Bank filings, entered by hand"] --> db
  ingest --> db[("Supabase Postgres")]
  db -->|"numbered data pack"| debate
  subgraph trial ["One trial (GitHub Actions)"]
    debate["Bull and Bear: openings, then rebuttals"] --> judge["Judge weighs every argument"]
    judge --> code["Code sets the verdict"]
  end
  code -->|"report and live events"| db
  db -->|"pages and Realtime"| web["Next.js on Vercel"]
  web -->|"Convene the tribunal"| debate
```

Trials run in GitHub Actions because they can take longer than Vercel's free 300 seconds ([decision record](docs/adr/001-live-runs.md)). The models are Groq's gpt-oss-120b first and Gemini as the fallback.

## How verification works

![The Judge's weight on each argument, with its evidence IDs](docs/images/weights.webp)

Each answer is checked before the next step. If it fails, that agent gets one redo with the reason.

| Check       | What must hold                                                             |
| ----------- | -------------------------------------------------------------------------- |
| Citations   | Every ID exists in the data pack. An argument left without one is dropped. |
| Numbers     | Every number matches a fact, a cited headline or a note.                   |
| Comparisons | "A is above B" is true for today's values.                                 |
| News        | A second, smaller model confirms that the headline supports the claim.     |
| Wording     | No trading advice, no price targets, no "cheap" or "elite" without data.   |
| Votes       | A close call goes to three Judge votes. A split is marked as borderline.   |

In the [latest eval](evals/results/2026-12-25.md) (5 stocks, 25 answers), 12 answers were sent back, 1 unverified number was left and flagged, and no advice wording got through. The full rules are in [ENGINE.md](evals/ENGINE.md).

## Stack

Next.js 16, React 19, TypeScript (strict), Tailwind 4 · Supabase (Postgres, Realtime, row-level security) · Groq and Gemini · GitHub Actions · Vercel · Vitest and Playwright

Mobile PageSpeed, 26 December 2026: 100 on the home page and on a report, for performance, accessibility, best practices and SEO.

## Free-tier limits

- **Live trials:** 3 a day in total, 2 per visitor, one at a time. What is left is shown beside the button.
- **Reports:** 15 showcase stocks, 3 or 4 refreshed each weekday, so each is about a week old at most.
- **Prices:** updated on weekday evenings, not live.
- **Groq:** 200,000 tokens a day. A report takes about 48,000, part of it on Gemini.

## Known limits

- **Verdicts can vary between runs.** Three IEX runs on the same data agreed, but two were decided 2 votes to 1.
- **No peer, history or cash-flow data**, so a valuation is judged only against the company's own figures.
- **More arguments can outweigh stronger ones**, because the weights are summed.
- **A verdict can lag.** A refresh that isn't clear keeps the old stance and shows the new lean beside it.
- **Some headlines are weak evidence.** Lists of fund holdings and plain price moves can still get past the news filter.
- **Some checks use a small model**, which is sometimes wrong.

The [full list](evals/ENGINE.md#known-limits) has the evidence for each.

## Run it locally

Needs Node 22 or 24, pnpm, and free Supabase, Groq and Gemini accounts.

```bash
pnpm install
cp .env.example .env.local   # then fill in the Supabase, Groq and Gemini values
pnpm exec supabase link      # choose your own Supabase project
pnpm db:push                 # create the tables
pnpm ingest                  # fetch the 15 showcase stocks
pnpm import:banks            # add the bank figures from company filings
pnpm tribunal --ticker IEX   # hold one trial in the terminal
pnpm dev                     # http://localhost:3000
```

No keys? `pnpm smoke` builds the site on sample data and tests it in Chrome.

<details>
<summary>All commands</summary>

- `pnpm ingest` ingests all showcase stocks; `pnpm ingest --ticker IEX`, `--force` to re-fetch.
- `pnpm db:push` applies migrations to the linked Supabase project; `pnpm db:types` regenerates `lib/db/types.ts`.
- `pnpm llm:check` lists the available LLM models and tests both configured ones.
- `pnpm tribunal --ticker IEX` debates one stock and prints the report (cached per snapshot; `--force` to redo). `pnpm tribunal:showcase` runs today's share of the 15 (3, or 4 while some have no report), `--status` lists which have one, `--all` runs every stock.
- Live trials: the "Convene the tribunal" button claims a row in `live_runs` and starts `.github/workflows/live-run.yml`, which runs `pnpm live:run --run <id>` ([why](docs/adr/001-live-runs.md)). `pnpm dev` starts the job on your computer instead, with your own API keys. At most 3 a day and 2 per visitor.
- `pnpm eval` runs the five golden stocks and writes `evals/results/<date>.md`. Nothing reaches the database or the site (`--no-publish`, the default); `--publish` saves the reports as a refresh would, keeping a published stance unless the new votes are clear. Add `--provider groq` or `--provider gemini` to pin the debate to one provider.
- `pnpm eval:news` runs the news check on known misreadings, and the rebuttal check on known misdescriptions (`evals/entailment-cases.ts`).
- `pnpm eval:stability --ticker IEX --runs 3` runs one stock several times and writes `evals/results/stability-<date>.md` with the code's stance and the Judge's per run. Takes `--provider` too, and publishes nothing.
- `pnpm smoke` builds the site against a stand-in database (`tests/smoke/db.json`, public rows only) and opens it in Chrome at 390 and 1440 px, as CI does. It needs no keys and calls no models. It leaves that data in `.next`, so run `pnpm build` before `pnpm start`. `pnpm smoke:data` copies fresh rows; do that when the report format changes.
- Dev only: `GET /api/pack/IEX` returns the data pack the agents read.
- Units: percentages are stored as decimals (0.18 = 18%), money in INR, missing data is `null`.

</details>
