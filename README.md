# Tribunal

AI equity research for Indian stocks (NSE): Bull, Bear and Judge agents debate a stock
from a numbered data pack. Educational research tool, not investment advice.

## Setup

1. `pnpm install`
2. Copy `.env.example` to `.env.local` and fill in every value.
3. `pnpm dev`

Scripts: `dev`, `build`, `lint`, `typecheck`, `test`, `format`. Phase guides live in `docs/`.

## Data (Phase 1)

- `pnpm ingest` ingests all showcase stocks; `pnpm ingest --ticker IEX`, `--force` to re-fetch.
- `pnpm db:push` applies migrations to the linked Supabase project; `pnpm db:types` regenerates `lib/db/types.ts`.
- `pnpm llm:check` lists the available LLM models and tests both configured ones.
- `pnpm tribunal --ticker IEX` debates one stock and prints the report (cached per snapshot; `--force` to redo). `pnpm tribunal:showcase` runs today's share of the 15 (3, or 4 while some have no report), `--status` lists which have one, `--all` runs every stock.
- Live trials: the "Convene the tribunal" button claims a row in `live_runs` and starts `.github/workflows/live-run.yml`, which runs `pnpm live:run --run <id>` ([why](docs/adr/001-live-runs.md)). `pnpm dev` starts the job on your computer instead, with your own API keys. At most 3 a day and 2 per visitor.
- `pnpm eval` runs the five golden stocks and writes `evals/results/<date>.md`. Add `--provider groq` or `--provider gemini` to pin the debate to one provider.
- `pnpm eval:news` runs the news check on known misreadings, and the rebuttal check on known misdescriptions (`evals/entailment-cases.ts`).
- `pnpm eval:stability --ticker IEX --runs 3` runs one stock several times and writes `evals/results/stability-<date>.md` with the code's stance and the Judge's per run. Takes `--provider` too.
- `pnpm smoke` builds the site against a stand-in database (`tests/smoke/db.json`, public rows only) and opens it in Chrome at 390 and 1440 px, as CI does. It needs no keys and calls no models. It leaves that data in `.next`, so run `pnpm build` before `pnpm start`. `pnpm smoke:data` copies fresh rows; do that when the report format changes.
- Dev only: `GET /api/pack/IEX` returns the data pack the agents read.
- Units: percentages are stored as decimals (0.18 = 18%), money in INR, missing data is `null`.
