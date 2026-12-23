# Engine v1

Frozen at prompts v9, tag `engine-v1`. Changing a prompt or a check after this needs a new version, a full `pnpm eval --provider groq` and a CHANGELOG entry.

## Pipeline

1. **Pack** (`lib/data/pack.ts`): facts F1-F35, news N1.., notes NOTE1... Implausible values are excluded and listed under MISSING. Share-listing and analyst or valuation-opinion headlines are left out.
2. **Openings**: Bull and Bear, 3 to 5 cited arguments each.
3. **Rebuttals**: each side answers the other's arguments.
4. **Verdict**: the Judge picks 3 decisive factors, weighs them, gives its own stance. Code sets the published stance and confidence.

Every step is checked. A failed check gets that agent one redo; the better of the two answers is kept, and whatever still fails is flagged `unverified` in the report.

## Checks

| Check             | What it does                                                                                                                                                                                      | On failure                            |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| Citations         | Every evidence ID must exist in the pack (F, N or NOTE). Unknown IDs are removed; an item left with none is dropped.                                                                              | Remove or drop                        |
| Numbers           | Every number in the text must match a pack fact, a cited headline or a note.                                                                                                                      | Redo                                  |
| Banned terms      | buy, sell, target price, multibagger, guaranteed.                                                                                                                                                 | Redo                                  |
| Qualifiers        | A right number described wrongly: forward for trailing, QoQ or YTD for YoY, quarter for full year, average for period end.                                                                        | Redo                                  |
| News check        | A small model checks each claim against the headlines it cites (and the notes it restates or cites). Code backstop: treating a share-listing headline (F&O, index) as business news always fails. | Redo if not supported; flag if partly |
| Comparison words  | thin, premium, cheap, expensive, world-class, elite, historically, peer-leading need two pack facts or "the pack has no peer or history data".                                                    | Redo                                  |
| Valuation         | Each opening compares P/E or P/B with ROE, ROCE or growth (banks: P/B with ROE); the verdict summary states a valuation view.                                                                     | Redo                                  |
| Market context    | An opening argument citing only price facts (F1-F5, F19-F26) is labelled market context, strength at most 2.                                                                                      | Label, no redo                        |
| Momentum factors  | A decisive factor citing only price facts.                                                                                                                                                        | Redo; no weight                       |
| Balanced factors  | At least one decisive factor for each side.                                                                                                                                                       | Redo                                  |
| Rebuttal fidelity | The small model checks that each "failed" or "weakened" factor describes the other side's rebuttal as it was said.                                                                                | Redo, then flag                       |
| Conditions        | "What would change the view" has at least one condition each way; each compares two pack values or gives one with a trend.                                                                        | Redo                                  |
| Data limitations  | If the Judge lists none but the pack has MISSING items or notes, code copies them in.                                                                                                             | Fill                                  |

## Stance and confidence (code, not the model)

- Weights per side are summed (momentum-only factors excluded). A lead of 3 or more gives Favourable or Cautious; less is Neutral.
- The Judge's own stance is kept. If it differs from the weights' stance, the published stance is Neutral.
- Confidence: low if a key fact (P/E, P/B, ROE, ROCE, margins, growth, debt to equity, NPA, capital adequacy) is missing or the lead is 1 or less; high if the Judge agrees, the lead is 3 or more and the pack has no notes or missing items; medium otherwise.

## Cost per report

From the freeze run on Groq (`evals/results/2026-12-22-8.md`), five golden stocks:

|                                             |                Per report |
| ------------------------------------------- | ------------------------: |
| Total tokens                                | 33,125 (23,279 to 42,086) |
| Debate on Groq gpt-oss-120b (6 to 9 calls)  |              about 25,800 |
| Checker on Gemini flash-lite (2 to 9 calls) |                     7,334 |
| Wall time (8k tokens a minute limit)        |            3 to 5 minutes |
| Money                                       |            0 (free tiers) |

Redos drive the spread: IEX and INFY needed 2-3, DMART 4. On Gemini for the debate (fallback) a report took 39,207 tokens.

## Known limits

- **Comparison words**: an item citing two facts passes even if it doesn't compare them.
- **gpt-oss-20b**, the third news-check fallback, raises false alarms on some fair claims (an opinion or a cited company figure counted as an added fact). It runs only when both Gemini models fail.
- **Rebuttals aren't checked for momentum**: a side can still answer a business argument with price moves; only openings and decisive factors are covered.
- **"Partly" news claims** are flagged, not redone.
- **Invented thresholds** in "what would change the view" ("ROE rises above 20%") sometimes survive the redo and are flagged unverified (1 in the freeze run).
- **Stances vary between runs.** Two Groq runs a day apart, with the same business figures, gave different stances for 4 of 5 stocks (`2026-12-22-8.md`, `2026-12-23.md`). Treat a single verdict as one opinion.
- **Price moves can still decide** if the factor also cites a headline about the share price.
- **Conditions can already be true or point the wrong way.** The check only looks at the form (two pack values, or one with a trend), not whether the comparison already holds. In the freeze run 6 of 18 were already true (IEX 3, ITC 2, DMART 1; "ROCE stays above ROE"), and INFY had one backwards ("ROCE falls below ROE" towards Favourable).
- **Rebuttal fidelity** is judged by a small model: 2 of 4 flags in the freeze run survived the redo, and one of those looks like a checker misread.
- **The pack has no peer, history or cash-flow data**, so the agents can't judge valuation against anything but the company's own figures.
- **Groq's free tier** (200k tokens a day on gpt-oss-120b) covers about 7 reports a day.
