# Prompt changelog

One entry per prompt version: what changed, why, and what the eval showed.
Numbers cover the five golden stocks.

| | v1 | v2 |
| --- | ---: | ---: |
| Results file | `2026-12-21.md` | `2026-12-21-2.md` |
| Outputs that fit the schema | 25/25 | 25/25 |
| Replies rejected and repaired | 3 | 0 |
| Answers redone after verification | 4 | 0 |
| Unverified numbers left | 0 | 0 |
| Banned terms left | 0 | 0 |
| Unsupported peer or sector claims (regex count) | 14 | 3 |
| Tokens per report | 16,206 | 13,484 |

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
