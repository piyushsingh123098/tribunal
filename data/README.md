# data/

## bank-metrics.json — curated bank metrics (manual, quarterly)

Yahoo has no bank-specific metrics, so these come by hand from each bank's
**official quarterly results** (press release or investor presentation on the
bank's own website or its stock-exchange filing). Never copy from Screener,
Tickertape, Trendlyne or similar sites.

One object per bank per quarter. Keep older quarters; the data pack uses the
entry with the latest `period_end`.

| Field                     | Meaning                                                                          | Example         |
| ------------------------- | -------------------------------------------------------------------------------- | --------------- |
| `ticker`                  | NSE ticker                                                                       | `"HDFCBANK.NS"` |
| `period`                  | Quarter label as the bank writes it                                              | `"Q2 FY27"`     |
| `period_end`              | Last day of that quarter, `YYYY-MM-DD`                                           | `"2026-09-30"`  |
| `gross_npa_pct`           | Gross NPA ratio                                                                  | `1.33`          |
| `net_npa_pct`             | Net NPA ratio                                                                    | `0.43`          |
| `nim_pct`                 | Net interest margin (core NIM if both are given; say so in `notes`)              | `3.40`          |
| `nim_basis` | Optional. What NIM is measured on: `interest_earning_assets`, `total_assets` or `unstated` (default) | `"interest_earning_assets"` |
| `casa_ratio_pct`          | CASA ratio                                                                       | `34.5`          |
| `casa_basis` | Optional. `average` (quarterly average), `period_end` or `unstated` (default) | `"average"` |
| `capital_adequacy_pct`    | Total capital adequacy ratio (CRAR), Basel III                                   | `19.6`          |
| `advances_growth_yoy_pct` | Gross advances growth vs the same quarter last year                              | `9.9`           |
| `deposits_growth_yoy_pct` | Deposits growth vs the same quarter last year                                    | `15.1`          |
| `source_url`              | Link to the filing the numbers came from                                         | `"https://..."` |
| `notes`                   | Shown to the agents in the data pack. Anything unusual (standalone vs consolidated, core vs reported NIM, page number) |                 |

**Percentages are written exactly as in the filing: `1.33` means 1.33%, not 0.0133.**
Use standalone (bank-only) figures unless the filing only gives consolidated ones.

Rules (enforced by `pnpm import:banks`, which fails loudly on any violation):

- Every entry with at least one number needs `period`, a valid `period_end` and an http(s) `source_url`.
- Ratios must be within 0–100; growth figures within −100 to 100.
- Leave a metric `null` if the filing doesn't state it. Never estimate.
- An entry whose metrics are all `null` is a placeholder and is skipped.

After editing: `pnpm import:banks`, then check `GET /api/pack/HDFCBANK` (dev) or `pnpm coverage`.
