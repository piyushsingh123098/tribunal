# Engine v1.1 (tag `engine-v1.1`)

Version v9.3, the last change to the engine. The earlier frozen release is tag `engine-v1` (v9); its notes are in this file at that tag. Changing a prompt or a check after this needs a new version, a full `pnpm eval --provider groq` and a CHANGELOG entry.

## Pipeline

1. **Pack** (`lib/data/pack.ts`): facts F1-F36, news N1.., notes NOTE1... Implausible values are excluded and listed under MISSING. Share-listing and analyst or valuation-opinion headlines are left out.
2. **Openings**: Bull and Bear, 3 to 5 cited arguments each.
3. **Rebuttals**: each side answers the other's arguments.
4. **Verdict**: the Judge rules once, or 3 times on the same debate when its first vote leaves doubt. Each time it weighs every argument of both sides from 0 to 3, says what the rebuttal did to it, and gives its own stance. Code sets each vote's stance and confidence, then publishes the majority.

Every step is checked. A failed check gets that agent one redo; the better of the two answers is kept, and whatever still fails is flagged `unverified` in the report.

## Checks

| Check             | What it does                                                                                                                                                                                      | On failure                                                                        |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Citations         | Every evidence ID must exist in the pack (F, N or NOTE). Unknown IDs are removed; an item left with none is dropped.                                                                              | Remove or drop                                                                    |
| Numbers           | Every number in the text must match a pack fact, a cited headline or a note.                                                                                                                      | Redo                                                                              |
| Banned terms      | buy, sell, target price, multibagger, guaranteed.                                                                                                                                                 | Redo                                                                              |
| Qualifiers        | A right number described wrongly: forward for trailing, QoQ or YTD for YoY, quarter for full year, average for period end.                                                                        | Redo                                                                              |
| News check        | A small model checks each claim against the headlines it cites (and the notes it restates or cites). Code backstop: treating a share-listing headline (F&O, index) as business news always fails. | Redo if not supported; flag if partly                                             |
| Comparison words  | thin, premium, cheap, expensive, world-class, elite, historically, peer-leading need two pack facts or "the pack has no peer or history data".                                                    | Redo                                                                              |
| Valuation         | Each opening compares P/E or P/B with ROE, ROCE or growth (banks: P/B with ROE); the verdict summary states a valuation view.                                                                     | Redo                                                                              |
| Market context    | An opening argument citing only price facts (F1-F5, F19-F26) is labelled market context, strength at most 2.                                                                                      | Label, no redo                                                                    |
| Comparisons       | "A exceeds, is above, below, higher or lower than B" between two pack metrics in the same unit must hold for today's values. Conditional, negated and scaled comparisons are left alone.          | Redo, then flag                                                                   |
| Price-only points | An argument whose facts are all price facts, whatever news or notes it also cites, gets no weight.                                                                                                | No weight, no redo                                                                |
| Every argument    | The Judge gives exactly one weight to each argument. Code sets "not answered" where no rebuttal addressed it.                                                                                     | Ask again                                                                         |
| Rebuttal fidelity | The small model checks that each "failed" or "weakened" factor describes what the other side said about that argument.                                                                            | Redo, then flag                                                                   |
| Conditions        | "What would change the view" has at least one condition each way; each compares two pack values or gives one with a trend, isn't already true, and can actually happen.                           | Redo with a list of conditions that aren't true today; then drop what still fails |
| Data limitations  | If the Judge lists none but the pack has MISSING items or notes, code copies them in. Below 80% of the figures (bank facts aside) or 3 headlines, code always adds a warning.                     | Fill                                                                              |

## Stance and confidence (code, not the model)

- The weights of all arguments are summed per side (price-only ones excluded). A lead of 3 or more gives Favourable or Cautious; less is Neutral.
- **Votes**: the Judge rules once. If the lead is 2, 3 or 4, it rules twice more on the same debate. A stance at least 2 of 3 votes gave is published, with the reasoning of the vote that has the fewest failed checks; a 2 to 1 split is marked `borderline: true`. No majority is published as Neutral, also borderline. A first vote with a lead of 0 or 1 (level sides: Neutral) or of 5 or more stands alone. Stability runs always hold all 3 votes, so agreement can be measured.
- All votes are kept in `judge_votes` with their factor weights and checks. `pnpm recompute` applies the current rules to them without any model calls (`--write` saves). It counts every stored vote, and also shows what the first vote alone would have given.
- **Scheduled refreshes** (`pnpm tribunal:showcase`) change the published stance when the new votes are unanimous and the new confidence is medium or high, or when two refreshes in a row lean to the same new stance. Otherwise the previous stance stays, at low confidence, and the report records what the run gave in `kept_stance`. A first vote that would change the stance always gets the other two. Live trials, `pnpm tribunal`, evals and stability runs publish what they find.
- The Judge's own stance is kept. If it differs from the weights' stance, the published stance is Neutral.
- Confidence: low if a key fact (P/E, P/B, ROE, ROCE, margins, growth, debt to equity, NPA, capital adequacy) is missing or the lead is 1 or less; high if the Judge agrees, the lead is 3 or more and the pack has no notes or missing items; medium otherwise. Never high when borderline.

## Cost per report

For `engine-v1`, from its freeze run on Groq (`evals/results/2026-12-22-8.md`), five golden stocks. Voting adds up to two more Judge runs, each with its own checks; on v9.3 an IEX report with all 3 votes took 72,220 tokens, about 45,500 of them on Groq gpt-oss-120b (`stability-2026-12-25.md`). One ITC run on v9.2 on Gemini took 74,309 tokens (v9: 39,207 per report).

|                                             |                Per report |
| ------------------------------------------- | ------------------------: |
| Total tokens                                | 33,125 (23,279 to 42,086) |
| Debate on Groq gpt-oss-120b (6 to 9 calls)  |              about 25,800 |
| Checker on Gemini flash-lite (2 to 9 calls) |                     7,334 |
| Wall time (8k tokens a minute limit)        |            3 to 5 minutes |
| Money                                       |            0 (free tiers) |

Redos drive the spread: IEX and INFY needed 2-3, DMART 4. On Gemini for the debate (fallback) a report took 39,207 tokens.

## Known limits

- **Weak headlines**: lists of fund holdings and plain price moves can still get past the news filter.
- **Comparison words**: an item citing two facts passes even if it doesn't compare them.
- **gpt-oss-20b**, the third news-check fallback, raises false alarms on some fair claims (an opinion or a cited company figure counted as an added fact). It runs only when both Gemini models fail.
- **Rebuttals aren't checked for momentum**: a side can still answer a business argument with price moves; only openings and decisive factors are covered.
- **"Partly" news claims** are flagged, not redone.
- **Invented thresholds** in "what would change the view" ("ROE rises above 20%") sometimes survive the redo and are flagged unverified (1 in the freeze run).
- **Stances vary between runs.** On v9.2, three IEX runs on the same data gave Favourable, Neutral, Favourable (`stability-2026-12-24-2.md`): the Judge picked 3 factors, and 2 to 1 either way decided the stance. On v9.3, with every argument weighed, three IEX runs gave Favourable each time (`stability-2026-12-25.md`), but two of them on a 2 to 1 vote, so a flip is still possible. Only IEX was repeated on v9.3. Earlier, two Groq runs a day apart, with the same business figures, gave different stances for 4 of 5 stocks (`2026-12-22-8.md`, `2026-12-23.md`). Voting evens out the Judge, not the debate: Bull and Bear argue once.
- **Adaptive voting saves votes on level cases only.** 4 of the 18 votes in the v9 to v9.2 runs had a lead of 0 or 1; none had more than 3. A level first vote is published as Neutral even if two more votes might have leaned the same way.
- **More arguments, more weight.** A side may bring 3 to 5 arguments and the weights are summed, so 5 modest points can outweigh 3 strong ones. The Judge is told to give repeats 0, but code doesn't check it.
- **A kept stance can lag.** A lead of 0 or 1 is always low confidence, so a stock moves to Neutral on a level case only after two refreshes in a row, usually a week apart. Until then the page shows the old stance with the new lean beside it.
- **Comparisons are read from wording.** Unusual phrasing is missed, and a comparison in different units (P/E against ROE) can't be checked. A true comparison can still support a wrong conclusion.
- **Conditions can point the wrong way** ("ROCE falls below ROE" towards Favourable). The redo list gives the right direction, but a first answer isn't checked for it.
- **Rebuttal fidelity** is judged by a small model: 2 of 4 flags in the freeze run survived the redo, and one of those looks like a checker misread.
- **The pack has no peer, history or cash-flow data**, so the agents can't judge valuation against anything but the company's own figures.
- **Groq's free tier** (200k tokens a day on gpt-oss-120b) covered about 7 reports a day before voting; fewer now. The showcase job makes 3 a day, or 4 while some stocks have none.
