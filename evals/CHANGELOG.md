# Prompt changelog

One entry per prompt version: what changed, why, and what the eval showed.
Numbers cover the five golden stocks.

|                                                 |              v1 |                v2 |                v3 |
| ----------------------------------------------- | --------------: | ----------------: | ----------------: |
| Results file                                    | `2026-12-21.md` | `2026-12-21-2.md` | `2026-12-21-3.md` |
| Outputs that fit the schema                     |           25/25 |             25/25 |             25/25 |
| Replies rejected and repaired                   |               3 |                 0 |                 0 |
| Answers redone after verification               |               4 |                 0 |                 2 |
| Unverified numbers left                         |               0 |                 0 |                 0 |
| Banned terms left                               |               0 |                 0 |                 0 |
| Unsupported peer or sector claims (regex count) |              14 |                 3 |                 3 |
| IEX F&O headline read as a business event       |             yes |               yes |           **yes** |
| Tokens per report                               |          16,206 |            13,484 |            15,536 |

## v9.3: every argument weighed, comparison check, steady refreshes (branch `engine-v1.1`)

The last engine change. IEX stability and the eval ran on 2026-12-25; results below.

- **Why**: v9.2 on 2026-12-24, 3 runs each on the same data. ITC on Gemini: Neutral 3 of 3, all 9 votes Neutral (`stability-2026-12-24.md`). IEX on Groq: Favourable, Neutral, Favourable (`stability-2026-12-24-2.md`); runs 2 and 3 were each unanimous. The Judge picked 3 factors, so 2 bull and 1 bear gave Favourable and the reverse Neutral. 46,000 Groq tokens per report with all votes.
- **Judge**: gives every argument of both sides a weight from 0 to 3 and says what the rebuttal did to it. Code sums them. The lead of 3 and the voting rules are unchanged. Price-only arguments get no weight.
- **Comparison check**: the direction of "A exceeds B" between two pack metrics is checked against today's values: one redo, then flagged. IEX run 3 argued that its "earnings yield far exceeds return on capital" (5.5% against 45.7%) and passed every check. New fact F36, earnings yield (1/P/E).
- **Replay of the comparison check** on the 92 stored reports, 2,494 texts, no model calls: catches that claim and raised one false alarm ("organic loan growth"), since fixed.
- **Scheduled refreshes** keep the published stance unless the new votes are unanimous and confidence is medium or high (`kept_stance`). Changed on 2026-12-26 (tag `engine-v1.1.1`): two refreshes in a row that lean to the same new stance change it too. No prompt changed, and evals and stability runs don't use this rule, so their results stand.
- **2026-12-27, no prompt changed and no eval run**: the news filter matches everyday company names and drops trading signals and share ratings; code adds a warning to the data limitations when a stock has little data (none of the golden stocks does). The effect on verdicts will be read from the weekday showcase reports. `pnpm eval` and `pnpm eval:stability` no longer save to the reports table; before this, the 2026-12-25 eval replaced the published reports of the five golden stocks.

### v9.3 IEX stability on Groq (2026-12-25, `stability-2026-12-25.md`)

| Run | Stance     | Votes                   | Weights of the published vote | Confidence | Borderline | Tokens |
| --: | ---------- | ----------------------- | ----------------------------- | ---------- | ---------- | -----: |
|   1 | Favourable | Favourable 3            | bull 11, bear 7               | high       | no         | 73,039 |
|   2 | Favourable | Favourable 2, Neutral 1 | bull 11, bear 4               | medium     | yes        | 62,618 |
|   3 | Favourable | Favourable 2, Neutral 1 | bull 13, bear 9               | medium     | yes        | 81,002 |

- **The published stance held**: Favourable 3 of 3 (v9.2: Favourable, Neutral, Favourable). The Judge's own stance agreed each time.
- **The votes are not unanimous**: 7 of 9 Favourable, 2 Neutral. Two runs of three were one vote from a different result, and confidence moved between high and medium. Three runs of one stock on one day don't prove stability in general.
- Tokens per run: 72,220 on average, all 3 votes held (v9.2: 61,295). About 45,500 of them on Groq gpt-oss-120b (v9.2: 46,000); the rest is the checker.
- 3 Judge replies in run 3 didn't fit the schema (arguments without a reason or a weight) and were asked again.

### v9.3 eval, Groq then Gemini (2026-12-25, `2026-12-25.md`)

|                                      | v9.1 (`2026-12-23.md`) |              v9.3 |
| ------------------------------------ | ---------------------: | ----------------: |
| Debate model                         |               all Groq | Groq, then Gemini |
| IEX                                  |            Neutral 3-4 |   Favourable 14-5 |
| ITC                                  |           Cautious 2-5 |     Neutral 10-10 |
| ICICIBANK                            |            Neutral 3-4 |    Favourable 9-4 |
| DMART                                |           Cautious 2-5 |       Neutral 6-7 |
| INFY                                 |            Neutral 2-4 |       Neutral 8-6 |
| Code stance agrees with the Judge    |                    3/5 |               5/5 |
| Answers redone                       |                     11 |                12 |
| Unverified numbers left              |                      0 |                 1 |
| Banned terms left                    |                      0 |                 0 |
| Wrong comparisons caught / left      |            not checked |             0 / 0 |
| Conditions already true, left        |                      5 |                 0 |
| Weak or one-sided conditions, left   |                      3 |                 0 |
| Misdescribed rebuttals caught / left |                  2 / 1 |             3 / 1 |
| Tokens per report                    |                 33,001 |            48,116 |

- **Not a like-for-like comparison.** The stability runs had used most of the day's Groq tokens. IEX was debated on gpt-oss-120b; ITC too, except its last Judge answer; ICICIBANK, DMART and INFY entirely on Gemini 3.5 and 3.1 Flash-Lite. A v9.3 eval on Groq alone has not been run.
- **4 of 5 stances differ from v9.1.** With the prompts, the weighing, the models and the prices all changed, this run can't say which caused it. No stock is Cautious.
- All targets pass; all 25 outputs fit the schema. 4 of 5 reports are `completed_with_warnings`.
- **Left after the redo**: 1 unverified number (DMART "525" stores, in a bear concession), 1 misdescribed rebuttal and 1 partly wrong (DMART), 1 wrong qualifier (IEX), 3 "partly" news claims (ICICIBANK 2, INFY 1).
- The IEX qualifier flag looks like a false alarm: "revenue and earnings grew ~14% YoY" was matched to the 6-month return (-13.8%) instead of growth of 14.6% and 14.9%.
- The comparison check caught nothing, so this run doesn't show it working on a live answer.
- Votes: 4 of 5 first votes stood alone (leads 9, 0, 5 and 1). INFY had a lead of 2 and got all three, all Neutral (77,201 tokens).
- 240,581 tokens in all, 15,559 per report for the checker (v9.1: 8,554).

## v9.2, stance rules updated: split votes, adaptive voting (branch `engine-v1.1`)

Nothing the models read changed and stored votes can be recomputed, so the version stays v9.2. No new eval; the stability runs of 2026-12-24 are the first on these rules, with all 3 votes held each time.

- **Borderline**: a lead of 3 or more decides a vote again, also at exactly 3. All votes agree: that stance. 2 to 1: the majority stance, `borderline`, confidence at most medium. No majority: Neutral, `borderline`.
- **Adaptive votes**: votes 2 and 3 run only when the first vote's lead is 2 to 4. (First written as "4 or less"; changed on 2026-12-24, because a lead of 0 or 1 is plainly Neutral.)
- **Recomputable**: each vote keeps its weights, checks and failed-check count, and `pnpm recompute` works the published stance out again without model calls.
- **Effect on past runs**: the 5 of 18 votes with a lead of exactly 3 count again. None had a lead of 5 and 4 had a lead of 0 or 1, so about 1 vote in 5 would have stood alone.

## v9.2: open conditions, Judge voting (branch `engine-v1.1`)

Agent prompts unchanged; the redo message changed.

- **Conditions**: the redo lists comparisons that aren't true for this stock today, computed from the pack, with their direction. A condition that still fails is dropped and recorded (`dropped_conditions`). Net NPA against gross NPA and net against operating margin are rejected: they can't cross in practice.
- **Momentum**: a decisive factor fails when all its fact citations are price facts, even if it also cites news. Openings are unchanged.
- **Voting**: 3 Judge runs on one debate, majority published, all kept in `judge_votes`. No majority, or a lead of exactly 3 in the published vote, gives Neutral with `borderline`, and confidence is never high.
- **Effect on past runs**: all 4 non-Neutral stances among 15 v9 and v9.1 reports had a lead of exactly 3, so each would now be Neutral and borderline.

### v9.2 on Gemini, one ITC run (2026-12-23, `stability-2026-12-23.md`)

- Votes Neutral 3 of 3 (weights 5-3, 3-5, 3-5), not borderline. First published answer had 2 invented thresholds; the redo replaced them from the list. No already-true or dropped conditions; status `completed`.
- 74,309 tokens: sides 18,131, Judge 31,218, checker 24,960 (v9 on Gemini: 39,207 per report). Not a full eval: one stock, one provider.

## v9.1: conditions that are already true (not released)

- Code: a "what would change the view" condition the pack already meets ("ROCE stays above ROE" at 45.7% against 38.6%) is sent back once with today's figures (`met_conditions`). Agent prompts unchanged; the redo message is new.
- Replay on 63 saved v8 and v9 conditions: flags the 6 known cases in the v9 Groq run and 2 in v8, no false flags.

### v9.1 on Groq (2026-12-23, `2026-12-23.md`)

- **The fix doesn't work yet.** Already-true conditions left: 5 of 18 (v9: 6 of 18). None were in the first answers. The redo added them all: told to drop invented thresholds ("ROE falls below 12%"), the Judge swapped in comparisons that already hold, and there is no second redo.
- **Stances aren't stable.** 4 of 5 differ from the v9 run a day earlier (IEX Favourable to Neutral, ITC Neutral to Cautious, ICICIBANK Cautious to Neutral, DMART Neutral to Cautious). No business figure changed, only price-driven ones and 0 to 4 headlines per stock.
- **Gap in the momentum rule**: INFY has a decisive factor on price moves alone that passes because it also cites a headline about falling IT shares (N1). Weight 1, no effect on the stance.
- 0 unverified numbers, 0 banned terms, 25/25 fit the schema. Tokens per report: 33,001 (24,447 on Groq gpt-oss-120b).

## Phase 2.3 (v9): final engine fixes, then freeze

### 1. Balanced verdicts

- Judge: at least one decisive factor must favour each side, including the strongest point against its own stance, weighted 1-3.
- Code: a verdict whose factors all favour one side gets one redo (`unbalanced_factors`). In v8, 3 of 5 Gemini verdicts and all 3 IEX stability runs were one-sided.

### 2. Stance threshold and agreement

- A weight lead of 3 or more decides (`weight_stance`); anything less is Neutral. Was 2.
- If the weights and the Judge's own stance disagree, the published stance is Neutral and confidence is at most medium. All three are kept in the report.

### 3. Momentum in openings

- No redo. An argument citing only price facts (F1-F5, F19-F26) keeps its place, labelled "market context", with strength capped at 2. The Judge sees the label and is told such arguments can't be decisive factors; a momentum-only decisive factor still gets a redo and no weight (Phase 2.2).

### 4. Notes as evidence

- Pack notes have IDs NOTE1..n in `toPromptText()`. Agents cite them like facts, so items resting on a note are no longer dropped (ICICIBANK lost 3 items this way in v8). A claim citing a NOTE ID always goes through the note check.

### v9 on Gemini (2026-12-22, `2026-12-22-7.md`)

- All 25 outputs fit the schema; 0 unverified numbers or banned terms left; stock checks pass.
- Caught and fixed on redo: 2 one-sided factor lists, 8 weak or one-sided condition lists, 3 comparison words, 1 missing valuation argument, 1 misdescribed rebuttal. 1 citation removed (v8: 5), 0 items dropped.
- **Every stance is Neutral.** Weights: IEX 5-2 (weights Favourable, Judge Neutral, published Neutral), ITC 5-3, ICICIBANK 3-4, DMART 3-5, INFY 5-3. The Judge's own call is Neutral for all five (v8: 2 Favourable, 1 Cautious, 2 Neutral). With one factor per side required, a lead of 3 needs weights like 3+3 against 2 or 3+2 against 1, and the Judge now names a strong counterpoint. The eval's "different stances" target fails.
- Tokens per report: 39,207 (v8: 31,944), 12,249 of them the checker.

### v9 on Groq (2026-12-22, `2026-12-22-8.md`): the freeze run

- All 25 outputs fit the schema (1 reply rejected and repaired); citations valid; 0 banned terms; stock checks pass.
- **Stances differ**: IEX Favourable 5-2 (Judge agrees, high), ITC Neutral 4-2 (Judge Neutral), ICICIBANK Cautious 2-5 (Judge agrees), DMART Neutral 3-5 (Judge Cautious), INFY Neutral 2-3 (Judge Cautious, low). Code and Judge agree 3/5. On Groq the Judge commits; Gemini's all-Neutral run looks like a model trait, not the threshold.
- Caught on redo: 9 condition lists, 3 comparison words, 2 missing valuation arguments, 1 wrong qualifier, 3 unsupported news claims. Rebuttal fidelity: 2 caught, 2 left (ICICIBANK, INFY).
- Unverified numbers left: 6 as run (1.2 per report, target at most 1). Five were checker false alarms, fixed in code (no prompt change): "FY-26" read as the number 26 (3), and "near-zero debt 0.01x" checked against P/B because bare "debt" didn't name debt to equity (2). Re-checking the saved reports with the fix leaves 1 (ICICIBANK's invented "20%" threshold): 0.2 per report.
- Tokens per report: 33,125, of which 7,334 checker (mostly Gemini) and about 25,800 Groq debate.

### 5. Known limits (logged, not fixed)

- The comparison-word check is lenient: an item citing two facts passes even if it doesn't compare them ("elite ... ROE 38.6% and ROCE 45.7%").
- gpt-oss-20b, the third checker fallback, raises false alarms on 4 fair claims in `pnpm eval:news` (opinion or a cited company figure counted as an added fact). It runs only when both Gemini models fail.

## Phase 2.2 (v8): reasoning quality and stability

Each step below is one change. Results come after the steps.

### 1. Momentum is context (prompts + code)

- Shared rule: returns, moving averages, volatility, drawdown and the 52-week range describe how the share traded. They may support an argument only when tied to a fundamental fact ("price fell while earnings grew 14.9%, so the P/E has de-rated").
- Judge: a decisive factor must be about the business; momentum can't be one on its own.
- Code (`reasoning.ts`): a decisive factor whose evidence is only price facts (F1-F5, F19-F26) fails and gets one redo. If it survives, it gets no weight in the stance. F1-F5 (price, previous close, day change, 52-week high and low) count as price facts too.

### 2. Rebuttal fidelity (prompt + model check)

- Judge: `why_it_stands` must quote or closely paraphrase the rebuttal it calls failed or weakened.
- New check (`checkRebuttalDescriptions`, same small model as the news check, one call per verdict): for each factor whose rebuttal "failed" or was "weakened", does the description match what the other side said in its rebuttal round, concessions included? Not supported gets the Judge one redo; if still wrong, the factor is flagged.
- First live run raised a false alarm: the Judge described the rebuttal correctly, then gave its own reason, which the checker counted against it. The prompt now separates the account of the rebuttal from the Judge's own reasons and writes `rebuttal_says` first. Added as a case.
- `pnpm eval:news` runs 5 rebuttal cases. Gemini 3.1 Flash-Lite: 5/5.

### 3. Stance from weights (schema + code)

- The Judge gives each decisive factor a weight (1 = minor, 2 = clear, 3 = central) and its own stance. It no longer gives 0-10 scores or confidence.
- Code sums the weights per side (momentum-only factors excluded). A lead of 2 or more decides Favourable or Cautious; anything closer is Neutral. This replaces the close-score rule. The Judge's call is kept as `judge_stance`, and the eval counts how often code and Judge agree.
- `pnpm eval:stability --ticker IEX --runs 3` runs one stock several times and writes the stance per run.
- The redo prompt shows the Judge its answer as it wrote it, without the fields code adds.
- Reports are cached per prompt version, so an old-format verdict is never served.

### 4. Confidence by code

- Low: a key fact (P/E, P/B, ROE, ROCE, margins, revenue or earnings growth, debt to equity, NPA, capital adequacy) is missing or implausible, or the weights are within 1 point.
- High: a lead of 3 or more and no data-limitation notes (no pack notes, nothing missing).
- Medium otherwise.

### 5. Two-sided conditions

- `what_would_change_view` is now a list of `{condition, towards}` with at least one condition towards Favourable and one towards Cautious.
- Each condition compares two pack values ("ROCE [F12] falls below ROE [F11]") or gives one with a direction over time ("Net NPA [F28] rises for two more quarters"). "Falls below its current value" fails. Code checks both and redoes once.

### 7. Valuation is required

- Openings: one argument must compare P/E or P/B with ROE, ROCE or growth, citing both IDs (for banks, P/B with ROE). Code checks the citations and redoes once. It is skipped when the pack lacks either side of the pair.
- Judge: the summary must state a valuation view. Code checks for valuation words (valuation, P/E, P/B, multiple).

### 8. Comparison words

- Thin, premium, cheap, expensive, world-class, elite, historically and peer-leading need a comparison between two pack facts, citing both. Otherwise the agent writes "the pack has no peer or history data".
- Code: an item passes with two or more fact IDs; a prose sentence (thesis, summary) passes with two IDs or two numbers. Otherwise one redo.

### 9. Note fidelity (no debate prompt change)

- The news check now also covers claims that restate a pack note (three or more shared words with a note, with or without news). Such a claim must keep the note's basis, scope, cause and figure.
- The test case "NPA ratios are on customer assets based strictly on advances only" passed on all three checker models. The cause was the note itself: "NPA ratios on customer assets (on advances only, gross NPA is 1.23%)" reads as if "advances only" qualifies the ratios. It now says "NPA ratios are on customer assets; on advances alone, gross NPA is 1.23%." (`data/bank-metrics.json`, re-imported). Both Gemini checkers now fail the claim.
- gpt-oss-20b (third fallback) still raises the same false alarms on 4 fair claims as before this change (checked against the committed prompt).

### 10. One-off warning (data, no prompt change)

- When earnings and revenue growth for the same period differ by more than 30 points, the pack adds a note: "Earnings moved far more than revenue; the period may include one-off items (e.g. demergers, exceptional gains). Don't rely on this figure alone."
- ITC FY26 (revenue +4.8%, earnings -40.5%) gets it. When revenue is the outlier the note says "Revenue moved far more than earnings" instead (HDFCBANK and BPCL quarters). Also BPCL FY26 and JYOTHYLAB's quarter.

### 11. Valuation-opinion headlines (data, no prompt change)

- Headlines with "premium to", "discount to", "fair value", "intrinsic value", "undervalued" or "overvalued" are left out of the pack and labelled `analyst_opinion` at ingest. 5 stored headlines match, including ITC's "May Be Trading At A Premium To Cash Flow" and the Jefferies "discount to global peers" pieces on ICICIBANK and HDFCBANK. They stay in the database.

### v8 on Gemini (2026-12-22, `2026-12-22-6.md`)

Gemini only, as a check before the Groq run; not comparable with Groq.

- All 25 outputs fit the schema; 0 unverified numbers and 0 banned terms left; all stock checks pass.
- Caught and fixed on redo: 5 weak or one-sided condition lists, 2 rebuttals misdescribed by the Judge, 1 comparison word. 0 momentum-only factors and 0 missing valuation arguments: the prompts alone were enough there.
- Stances (code / Judge): IEX Favourable / Favourable 7-0, ITC Favourable / Neutral 5-3, ICICIBANK Favourable / Favourable 8-0, DMART Cautious / Cautious 0-7, INFY Favourable / Neutral 5-3. Code and Judge agree 3 of 5 times; where they differ, the Judge called a 2-point lead Neutral.
- In three of five verdicts all decisive factors favour one side. The rules allow it.
- Confidence: high for IEX and DMART (lead of 7, no notes), low for INFY (latest-quarter earnings growth is missing), medium otherwise.
- ITC's verdict lists the new one-off note under data limitations.
- Tokens per report rose from 21,842 (v7) to 31,944, 8,806 of them the checker: more redos and one more checker call per verdict.

## Phase 2.1 (v5 to v7)

### Data limitations from the pack (2026-12-22, no prompt change, `2026-12-22-5.md`)

- When the Judge lists no data limitations but the pack has MISSING items or NOTES, code copies them in word for word and records `limitations_filled`. No redo: it would cost a Judge call and could still come back empty. Every non-empty list in earlier runs did include the notes; the failure was always an empty list (ICICIBANK, 2 of 3 v7 Gemini runs).
- Gemini eval: it happened again for ICICIBANK and the notes were filled in, so the bank check passes. All stock checks pass.
- The listing rule caught IEX's Bear twice more (thesis and a rebuttal), both clean after the redo.

### Listing rule (2026-12-22, no prompt change, `2026-12-22-4.md`)

- **Code backstop for the news check** (`lib/agents/listing-rule.ts`): a claim citing a share-listing headline (F&O, index) fails when a clause names the listing and a clause speaks of business (fees, revenue, diversification, strategy, execution, distraction), unless that clause denies it. It overrides the model either way and still applies when no model is reachable.
- Replaying stored reports: it fails all 8 earlier IEX misreadings (v1, v2 x2, v3 x2, v5 x2, v7) and passes all 13 fair claims citing the headline.
- Gemini eval: the rule caught IEX's Bear thesis ("structural exits, regulatory vulnerability in derivatives"), and the model caught another F&O misreading. Both were redone clean, and the IEX check passed. News check 39 claims, 2 not supported, 1 partly.
- Caveat: `golden.ts` checks IEX with a separate but overlapping pattern, so the IEX pass is weaker evidence now.
- ICICIBANK's verdict left out the bank notes, in 2 of 3 v7 Gemini runs (fixed below).

### v7 on Groq (2026-12-22, `2026-12-22-3.md`)

The one-go run on gpt-oss-120b; the news check ran on Gemini.

- All 25 outputs fit the schema; 0 replies rejected; 0 citations removed; 0 banned terms.
- **Qualifier check caught 3, all fixed on redo:** "fell 21.2% YTD" twice (Bull and Bear, it's the 1-year return) and ICICIBANK's "forward P/E of 19.9x" (trailing).
- News check: 31 claims, 0 not supported, 3 partly. 4,508 tokens per report out of 23,036.
- Stances: IEX Favourable 7-5, ITC Neutral 5-5, ICICIBANK Neutral 6-5 (Neutral by the close-score rule), DMART Neutral 6-7, INFY Favourable 7-5. Confidence medium for all five; gpt-oss-120b still scores closer than Gemini.
- **IEX check FAILED.** The Bear's opening said "exploring a mineral-exchange subsidiary and exiting the derivatives segment introduce execution risk", and the news check passed it. That check ran on Gemini's backup model (3.1 Flash-Lite) after a 503. On the known cases the backup model scores 13/14 and catches a near-identical claim, so it is inconsistent rather than blind. The Judge didn't repeat the claim. Added as a case.
- ICICIBANK's verdict named the bank notes again.

The other Phase 2.1 runs were all on Gemini only, because Groq's daily tokens were used up. Gemini runs are not comparable with the Groq runs above. One run each, so small differences are noise.

|                                     |       v4 baseline |   v4 + qualifiers |   v5 + news check |      v6 + Judge | v7 news check fixed |
| ----------------------------------- | ----------------: | ----------------: | ----------------: | --------------: | ------------------: |
| Results file                        | `2026-12-21-4.md` | `2026-12-21-5.md` | `2026-12-21-6.md` | `2026-12-22.md` |   `2026-12-22-2.md` |
| Outputs that fit the schema         |             25/25 |             25/25 |             25/25 |           25/25 |               25/25 |
| Unverified numbers left, per report |               0.0 |               0.0 |               0.0 |             0.2 |                 0.2 |
| Wrong qualifiers caught             |                 - |                 0 |                 0 |               0 |                   0 |
| News claims checked                 |                 - |                 - |                43 |              40 |                  39 |
| Not supported / partly              |                 - |                 - |             5 / 5 |           8 / 5 |               2 / 2 |
| News check tokens per report        |                 - |                 - |             4,991 |           4,928 |               4,960 |
| Tokens per report                   |            16,710 |            17,289 |            23,732 |          24,017 |              21,842 |

### v7 (2026-12-22): news check fixes

- **The checker sees each claim's cited facts and the pack notes.** In v5 and v6 it saw only headlines, so it objected to figures such as "a dividend yield of 5.3%". Most of those flags were false alarms.
- **The thesis and summary are checked too.** They carry no citations, and v5's Bear thesis said "structural derivatives exit pressures" unchecked.
- **The fallback model (gpt-oss-20b) restates the headline first and reasons more.** Before that it passed four known F&O misreadings when Gemini was down. It now catches them, but raises false alarms on some fair claims.
- `evals/entailment-cases.ts`: Gemini 13/14 on the last run.
- Regression: ICICIBANK's verdict didn't mention the bank notes, which every earlier Gemini run did.
- The IEX check in `golden.ts` now fails on treating the F&O exit as a business event, not on any mention of it. It still fails v1, v2, v3 and v5.

### v6 (2026-12-22): Judge

- Each decisive factor says how the opposing rebuttal left it (not answered, failed, weakened) and why it still stands.
- New score anchors. Scores in the first run: 8-4, 4-6, 8-6, 4-7, 5-5.
- "What would change the view" must give a current pack value with its ID. Code checks it. No entry has failed.

### v5 (2026-12-21): news check

- A small model checks every cited news claim, in one call per answer. Not supported: redo once. Partly: flagged.
- The F&O headline is back in the pack, so v4's exclusion rule is gone.

### Qualifier check (2026-12-21, no prompt change)

- Code compares trailing/forward, YoY/QoQ/YTD, quarter/full year and average/period-end with the pack. Live evals haven't triggered it yet. Replaying 22 stored reports found 6 real mistakes (v1: 3, v2: 1, v3: 2) and 1 false alarm, since fixed.

## v4 (2026-12-21)

Baseline eval on Gemini: `2026-12-21-4.md`.

- **Share-listing headlines are left out of the pack** (`isShareListingChange`). Only 1 of 545 stored headlines matches: IEX leaving the F&O list. Labelling it was tried first and wasn't reliable: on gpt-oss-20b the misreading appeared in 2 of 5 Bear openings without the label and 1 of 5 with it. gpt-oss-120b was clean in its single labelled run.
- **Close scores are Neutral.** Code records a lead of one point or less as Neutral and keeps the Judge's own call in `stance_before_close_score_rule`. The Judge prompt says so. Applied to v3, only ITC changes (Favourable 6-5 becomes Neutral).
- One full IEX run on Gemini: Neutral 7-7, no mention of derivatives.

## v3 (2026-12-21)

Not a like-for-like comparison: Groq's 200,000 tokens/day ran out, so DMART and INFY ran on Gemini.

- **Separate share news from business news. Did not work on gpt-oss-120b.** IEX's Bear wrote that leaving the "NSE derivatives segment removes a stable fee source", and the Judge repeated it. The headline means IEX's stock left the F&O list. A prompt rule isn't enough; the pack should label or drop such headlines in code.
- **Scoring anchors and "equal scores only if..."** Ties are gone (6-5, 4-7, 5-7) and all three stances appear, but the three Groq reports are all 6-5. The wider scores came from Gemini. ITC went from Cautious to Favourable on 6-5 while its own summary says "mixed picture", so single-point leads are not a reliable basis for a stance.
- **Data limitations** no longer list generic gaps for IEX, ITC and DMART.
- Other misreadings: IEX's Bull gave the new mineral unit the exchange's 19.3% volume growth (one headline, two facts), and the Bear called the trailing P/E "forward".

## v2 (2026-12-21)

- **No peer claims.** v1 told agents to use "Indian sector norms", so they invented them ("well below typical IT multiples"). The prompt now says the pack has no peer, sector, historical-valuation or cash-flow data.
- **Conditions in words.** v1's Judge made up thresholds ("P/E below 15x"), which caused all 4 redone answers, or echoed current values ("debt-to-equity rises above 0.09x"). Thresholds are now banned.
- **Data limitations** list MISSING and NOTES first, with at most one other gap.
- **Bear** may use the fallen share price once and must look for the business reason.
- **Cleaner JSON shapes**, without `//` comments, and "never more" than 4 rebuttals.
- Quarterly growth is year-on-year, never QoQ.
- Verifier change in the same run: a multiple must match the metric it is said about. v1's ITC verdict passed "P/E below 15x" because EV/EBITDA was 14.8x.

Still weak in v2, for the next round:

- Scores bunch at 5-5 or 4-6 and confidence is always medium.
- Some causal leaps: IEX's Bull credits the new mineral exchange for volume growth that came earlier.
- "24.5% YTD" for a 1-year return (ITC). The number is right, the period is not, and code doesn't check periods.
- The Judge still lists generic gaps ("no forward-looking guidance") when nothing is missing.

## v1 (2026-12-21)

Baseline.
