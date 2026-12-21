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

## v4 (2026-12-21)

**Full five-stock eval still to run**: Groq's daily tokens were used up.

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
