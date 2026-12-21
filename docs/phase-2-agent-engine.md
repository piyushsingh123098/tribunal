# Phase 2 — Agent Engine (Tribunal)

> **For Piyush.** Run this only after Phase 1.5 is done and you've reviewed the INFY, ICICIBANK and IEX packs.
> Put this file in `/docs`, then tell Claude Code:
> *"Read CLAUDE.md and docs/phase-2-agent-engine.md, then execute Phase 2 fully."*
> This is the core of the product. Expect 3–4 days, mostly spent on prompt tuning in step 9.

---

## Instructions for Claude Code

Goal: `runTribunal("IEX")` builds the data pack, runs a two-round debate (Bull vs Bear), gets a Judge verdict, **verifies every claim against the data**, and saves the report. It must be reliable on free-tier LLMs.

**No UI, no public API route and no streaming endpoint in this phase.** The orchestrator emits events so Phase 4 can stream them later.

### Non-negotiable rules (also add them to CLAUDE.md)

1. Agents see **only** the data pack. No outside knowledge of prices, financials or events.
2. Every argument cites fact or news IDs (`F4`, `N2`). An argument without a valid citation is dropped.
3. Every number in an agent's output must trace back to the pack. Code checks this; the LLM's word is not enough.
4. No "buy", "sell", "target price", "multibagger", "guaranteed". The Judge's stance is one of **Favourable / Neutral / Cautious**.
5. Agents must acknowledge the pack's `missing` items and `notes` when relevant (e.g. a bank with limited metrics).

### 1. Check the LLM keys first

`scripts/llm-check.ts` (`pnpm llm:check`):
- List available models from Groq (`GET /openai/v1/models`) and Gemini (its list-models endpoint).
- Send one tiny prompt to each and print provider, model, latency and token usage.
- **Don't hardcode model names from memory.** Pick from what the list returns:
  - **Groq primary:** the strongest large general model available (a 70B-class or larger open model).
  - **Gemini fallback:** a current Flash-tier model available on the free tier.
- Put the choices in `lib/agents/config.ts`, with temperatures: Bull 0.7, Bear 0.7, Judge 0.2.

### 2. `callLLM()` — `lib/agents/llm.ts`

```ts
callLLM<T>({
  role: "bull" | "bear" | "judge",
  system: string,
  user: string,
  schema: ZodSchema<T>,
}): Promise<{ data: T; provider: string; model: string;
              usage: { input: number; output: number }; latencyMs: number }>
```

- Provider chain: **Groq → Gemini**. Fall back on a 429, a 5xx or a timeout. Timeout 60 s per call.
- Ask for JSON output (JSON mode where the provider supports it).
- Parse with zod. If parsing fails, retry **once** on the same provider, sending back the zod error. If it fails again, move to the next provider.
- Typed errors: `LLMRateLimitError`, `LLMInvalidOutputError`, `LLMUnavailableError`.
- Log each call's provider, model, tokens and latency.
- A simple in-process limiter that keeps calls under the free-tier requests-per-minute.

### 3. Output schemas — `lib/agents/schemas.ts` (zod)

**Opening (Bull and Bear share one schema):**
```ts
{
  thesis: string,                 // ≤ 40 words
  arguments: Array<{              // 3–5 items
    point: string,                // ≤ 60 words
    evidence: string[],           // ["F4","N2"], at least 1
    strength: 1 | 2 | 3 | 4 | 5
  }>,
  weakest_point_of_own_case: string,
  confidence: "low" | "medium" | "high"
}
```

**Rebuttal:**
```ts
{
  rebuttals: Array<{              // 2–4 items
    target_argument: number,      // index into the opponent's arguments
    counter: string,              // ≤ 60 words
    evidence: string[]
  }>,
  concessions: string[]           // points the opponent got right (honesty signal)
}
```

**Verdict (Judge):**
```ts
{
  stance: "Favourable" | "Neutral" | "Cautious",
  confidence: "low" | "medium" | "high",
  summary: string,                // ≤ 90 words
  decisive_factors: Array<{       // exactly 3
    factor: string,
    favours: "bull" | "bear",
    evidence: string[]
  }>,
  scores: { bull: number, bear: number },   // 0–10, see the rubric in the prompt
  what_would_change_view: string[],          // 2–3 concrete, checkable conditions
  data_limitations: string[]                 // from missing/notes plus anything else
}
```

### 4. Prompts — `lib/agents/prompts/` (one file per role)

Shared rules for all three:
- "You are analysing an Indian listed company using ONLY the data pack below."
- The citation rule, the no-advice rule and the banned words.
- "If the data doesn't support a claim, don't make it. If a key metric is missing, say so instead of guessing."
- Indian context: amounts in ₹ crore, and Indian market and sector norms.

Role-specific:
- **Bull:** "Build the strongest honest case for owning this business. Identify the real weak point of your own case."
- **Bear:** "Build the strongest honest case against. Focus on valuation, risks, quality issues and negative news. Don't treat missing data as evidence of a problem."
- **Rebuttal round:** each side gets the other's opening and attacks its weakest arguments, conceding what's true.
- **Judge:** "You are neutral. Weigh evidence quality, not rhetoric." A scoring rubric: strength of evidence, relevance to long-term value, honest handling of the counter-case. Judge must name what would change the view. Low data quality means low confidence.

Keep prompts compact. Every token counts against the free tier.

### 5. Verification — `lib/agents/verify.ts` (pure functions, the key engineering piece)

1. **Citation check:** every evidence ID exists in the pack. Remove invalid IDs; drop arguments left with no valid evidence.
2. **Number check:** extract every number from the agent text (handle `%`, `x`, `₹`, `Cr`, `lakh`, commas, decimals). Each must match a pack fact within tolerance (±1% relative, or a rounding of the displayed value), or appear in a cited news headline. Small counting numbers (1–10) and years are exempt.
3. **Banned words:** the advice terms from the rules.
4. Result per agent output: `{ valid_citations, removed_citations, unverified_numbers: [{ text, value }], banned_terms }`.

Policy:
- Unverified numbers or banned terms → regenerate that agent **once**, with feedback listing the problems.
- Still failing → keep the output, but mark the affected arguments `unverified: true` (the UI will show this) and set the report status to `completed_with_warnings`.

### 6. Orchestrator — `lib/agents/tribunal.ts`

```ts
runTribunal(ticker, { force?: boolean, onEvent?: (e: TribunalEvent) => void })
```

1. Normalise the ticker and build the data pack from the DB.
2. **Cache:** if a report exists for this ticker with the same snapshot `as_of` and status `completed`, return it unless `force` is set.
3. Round 1: Bull and Bear openings **in parallel** → verify.
4. Round 2: Bull and Bear rebuttals **in parallel** (each gets the other's opening) → verify.
5. Judge gets the pack plus all four outputs → verdict → verify.
6. Save to `reports`.
7. Emit events at each step: `pack_ready`, `agent_started`, `agent_done`, `verification`, `verdict`, `saved`, `error`.

If one agent fails completely, save the report as `failed` with whatever exists, and never crash.

**Migration:** add to `reports`: `as_of date`, `verification jsonb`, `usage jsonb` (tokens per call), `duration_ms int`. Store each side's rounds as `{ opening, rebuttal }` in the existing `bull` and `bear` columns. Status values: `running | completed | completed_with_warnings | failed`.

### 7. Scripts

- `pnpm tribunal --ticker IEX [--force]` runs one and prints a **readable** report in the terminal: thesis per side, arguments with citations, rebuttals, verdict, verification warnings, tokens and duration.
- `pnpm tribunal:showcase [--force]` runs all 15 **one at a time**, with a pause between stocks sized to stay under the free limits. Print a summary of ticker, stance, confidence, warnings, tokens and seconds.
- Print the total tokens used, so I can see how many reports per day the free tier allows.

### 8. Tests (no network)

- `verify.ts`: citation validity; number extraction across formats (`18.0%`, `42.3x`, `₹1,82,340 Cr`, `0.18`); tolerance matching; banned words.
- `callLLM`: fallback on 429, the zod-repair retry, and the error types, using a fake provider.
- Orchestrator: full run with a fake LLM, including caching, one agent failing, and the regenerate-once policy.

### 9. Evaluation harness (this is where quality comes from)

- `evals/golden.ts`: IEX, ITC, ICICIBANK, DMART, INFY. A mix of sectors plus a bank, and INFY has a flagged value.
- `pnpm eval` runs the tribunal on all five (force) and writes `evals/results/<date>.md` with:
  - automated checks: schema-valid rate, citation-validity rate, unverified-number count, banned-term count, tokens and time per report;
  - every verdict laid out side by side, for my manual review.
- `evals/RUBRIC.md`: a template for my manual scoring of accuracy, depth, balance and usefulness, 1–5 each.
- **Tuning loop:** run the eval → I review → adjust prompts → re-run. Don't change prompts without re-running the eval, and record each prompt change and its effect in `evals/CHANGELOG.md`.

**Targets before Phase 3:** 100% schema-valid, 100% valid citations after cleanup, 0 banned terms, at most 1 unverified number per report on average, and the stances are not all identical across the five stocks.

### Acceptance checklist (verify each, then report)

- [ ] `pnpm llm:check` works for both providers and the chosen models are recorded in config
- [ ] `pnpm tribunal --ticker IEX` produces a full, readable report saved in `reports`
- [ ] A second run returns the cached report instantly; `--force` regenerates it
- [ ] Fallback is proven: with a deliberately broken Groq key, the run completes on Gemini
- [ ] The ICICIBANK verdict mentions the data limitations from the pack notes
- [ ] INFY's agents don't use the excluded EV/EBITDA value
- [ ] `pnpm eval` writes a results file that meets the targets above
- [ ] All tests pass, lint, typecheck and build pass, CI is green

### Out of scope

No UI pages, no API route, no streaming endpoint, no Telegram, no news-impact chains (Phase 3).

**When done, send me:** the eval results file, one full terminal report (IEX), total tokens per report, and the cases where verification caught problems.
