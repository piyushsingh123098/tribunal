# Prompt changelog

One entry per prompt version: what changed, why, and what the eval showed.
Numbers cover the five golden stocks.

| | v1 | v2 | v3 |
| --- | ---: | ---: | ---: |
| Results file | `2026-12-21.md` | `2026-12-21-2.md` | `2026-12-21-3.md` |
| Outputs that fit the schema | 25/25 | 25/25 | 25/25 |
| Replies rejected and repaired | 3 | 0 | 0 |
| Answers redone after verification | 4 | 0 | 2 |
| Unverified numbers left | 0 | 0 | 0 |
| Banned terms left | 0 | 0 | 0 |
| Unsupported peer or sector claims (regex count) | 14 | 3 | 3 |
| IEX F&O headline read as a business event | yes | yes | **yes** |
| Tokens per report | 16,206 | 13,484 | 15,536 |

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

| | v4 baseline | v4 + qualifiers | v5 + news check | v6 + Judge | v7 news check fixed |
| --- | ---: | ---: | ---: | ---: | ---: |
| Results file | `2026-12-21-4.md` | `2026-12-21-5.md` | `2026-12-21-6.md` | `2026-12-22.md` | `2026-12-22-2.md` |
| Outputs that fit the schema | 25/25 | 25/25 | 25/25 | 25/25 | 25/25 |
| Unverified numbers left, per report | 0.0 | 0.0 | 0.0 | 0.2 | 0.2 |
| Wrong qualifiers caught | - | 0 | 0 | 0 | 0 |
| News claims checked | - | - | 43 | 40 | 39 |
| Not supported / partly | - | - | 5 / 5 | 8 / 5 | 2 / 2 |
| News check tokens per report | - | - | 4,991 | 4,928 | 4,960 |
| Tokens per report | 16,710 | 17,289 | 23,732 | 24,017 | 21,842 |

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
