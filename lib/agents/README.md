# lib/agents

`runTribunal(ticker)` builds the data pack, runs Bull vs Bear over two rounds, asks the Judge for a verdict, checks every claim against the pack and saves the report.

| File              | Purpose                                                                                                                               |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `tribunal.ts`     | Orchestrator: rounds, regenerate-once policy, cache, storage, events                                                                  |
| `llm.ts`          | `callLLM()`: Groq, then Gemini; zod validation with one repair retry                                                                  |
| `providers.ts`    | HTTP calls to Groq and Gemini, mapped to the typed errors in `errors.ts`                                                              |
| `limiter.ts`      | In-process requests and tokens per minute                                                                                             |
| `config.ts`       | Models, limits, temperatures, prompt version                                                                                          |
| `schemas.ts`      | zod schemas for openings, rebuttals and the verdict                                                                                   |
| `verify.ts`       | Citation, number and banned-word checks (pure functions)                                                                              |
| `qualifiers.ts`   | Is a right number described rightly? Trailing/forward, YoY/QoQ/YTD, FY/quarter, average/period-end                                    |
| `entailment.ts`   | Small model checks that cited headlines support each claim (one call per agent answer)                                                |
| `reasoning.ts`    | Phase 2.2 rules: momentum-only factors, valuation argument, comparison words, two-sided conditions, stance and confidence set by code |
| `listing-rule.ts` | Code backstop: a claim treating a share-listing headline (F&O, index) as business news always fails                                   |
| `prompts/`        | One file per role plus shared rules                                                                                                   |

A failed check gets the agent one retry; what still fails is flagged `unverified`. A news claim the headlines only partly support is flagged without a retry, and so is one the checker couldn't reach a model for.

The news check covers cited arguments and rebuttals, plus the thesis and summary against everything the answer cites. It also checks any claim that restates a pack note (three or more shared words) against the notes. It doesn't read concessions or a side's own weakest point.

The Judge weighs every argument of both sides from 0 to 3. Code joins each weight to its argument (`decisive_factors`) and sums them per side, leaving out arguments whose facts are all price and momentum (F1-F5, F19-F26), whatever news they also cite: a lead of 3 or more gives Favourable or Cautious (`weight_stance`), anything closer Neutral. The Judge also gives its own stance (`judge_stance`); a vote's stance is the one they agree on, else Neutral. When the first vote's lead is 2 to 4 the Judge votes twice more on the same debate, and the majority is published (`publishVotes`). A 2 to 1 split is marked `borderline: true`; no majority gives Neutral, also borderline. All votes are in `judge.judge_votes`, and `pnpm recompute` applies the current rules to them (`republish`). Confidence is low when a key fact is missing or the lead is 1 or less, high when they agree, the lead is 3 or more and the pack has no notes or missing items, medium otherwise; never high when borderline. A scheduled refresh (`steady`) keeps the published stance unless the new votes are unanimous and confidence is medium or high, or the refresh before leaned the same way; `kept_stance` records what the run gave.

An opening argument citing only price facts stays, labelled market context, with its strength capped at 2. A "what would change the view" condition must not be true already. The redo offers a list of open ones (`openConditions`), and any that still fail are dropped. Pack notes have IDs (NOTE1, NOTE2...) that agents cite like facts. For each factor whose rebuttal "failed" or was "weakened", the checker model confirms that `why_it_stands` matches what the rebuttal said; a mismatch gets the Judge one redo.

Reports are cached per snapshot and prompt version.

Changing a prompt: bump `PROMPT_VERSION`, run `pnpm eval` (`--provider groq` or `--provider gemini` pins one provider), run `pnpm eval:news` if the news check's prompt changed, record the effect in `evals/CHANGELOG.md`.
