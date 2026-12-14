-- Phase 1.5: data hardening.

-- ---------------------------------------------------------------- snapshots
-- Rejected/suspect source values: [{ field, value, reason }]. The column for
-- a rejected field is NULL; the original stays in `raw`.
alter table public.snapshots
  add column quality_flags          jsonb not null default '[]'::jsonb,
  add column revenue_growth_annual  double precision, -- decimal, latest FY vs FY-1
  add column earnings_growth_annual double precision, -- decimal, latest FY vs FY-1
  add column fiscal_year            text;             -- e.g. 'FY26' (period of roce + annual growth)

-- ---------------------------------------------------------------- stocks
-- Banks, NBFCs, insurers: balance-sheet ratios like EV/EBITDA, D/E and ROCE
-- don't apply, so the data pack leaves them out.
alter table public.stocks
  add column is_financial boolean not null default false;

-- ---------------------------------------------------------------- news
-- How many outlets carried the same story (near-duplicate headlines collapsed).
alter table public.news
  add column sources_count integer not null default 1 check (sources_count >= 1);

-- ---------------------------------------------------------------- bank_metrics
-- Curated by hand from official quarterly filings (data/bank-metrics.json).
-- Percentages are stored as written in the filing: 1.33 means 1.33%.
create table public.bank_metrics (
  id                       uuid primary key default gen_random_uuid(),
  ticker                   text not null references public.stocks (ticker) on delete cascade,
  period                   text not null,         -- e.g. 'Q2 FY27'
  period_end               date not null,
  gross_npa_pct            double precision,
  net_npa_pct              double precision,
  nim_pct                  double precision,
  casa_ratio_pct           double precision,
  capital_adequacy_pct     double precision,
  advances_growth_yoy_pct  double precision,
  deposits_growth_yoy_pct  double precision,
  source_url               text not null,
  notes                    text not null default '',
  imported_at              timestamptz not null default now(),
  unique (ticker, period)
);

create index bank_metrics_ticker_period_end_idx on public.bank_metrics (ticker, period_end desc);

alter table public.bank_metrics enable row level security;
create policy "public read bank_metrics" on public.bank_metrics
  for select to anon, authenticated using (true);
revoke insert, update, delete, truncate on public.bank_metrics from anon, authenticated;
