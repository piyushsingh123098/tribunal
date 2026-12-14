-- Phase 1: data layer tables.
-- Conventions: percentages/ratios are stored as decimals (0.18 = 18%),
-- money in INR, missing data is NULL (never 0).

-- ---------------------------------------------------------------- helpers
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------- stocks
create table public.stocks (
  ticker      text primary key check (ticker ~ '^[A-Z0-9&-]{1,20}\.NS$'),
  symbol      text not null,
  name        text not null,
  sector      text,
  industry    text,
  is_showcase boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create trigger stocks_set_updated_at
  before update on public.stocks
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------- snapshots
create table public.snapshots (
  id     uuid primary key default gen_random_uuid(),
  ticker text not null references public.stocks (ticker) on delete cascade,
  as_of  date not null,

  -- price
  price          double precision,
  prev_close     double precision,
  day_change_pct double precision,   -- decimal
  week52_high    double precision,
  week52_low     double precision,
  market_cap     double precision,   -- INR

  -- valuation
  pe             double precision,
  pb             double precision,
  ev_ebitda      double precision,
  dividend_yield double precision,   -- decimal

  -- quality
  roe              double precision, -- decimal
  roce             double precision, -- decimal, null when unavailable
  operating_margin double precision, -- decimal
  net_margin       double precision, -- decimal

  -- balance sheet
  debt_to_equity double precision,   -- ratio (0.45 = 0.45x)
  current_ratio  double precision,

  -- growth
  revenue_growth_yoy  double precision, -- decimal
  earnings_growth_yoy double precision, -- decimal

  -- derived in code
  return_1m        double precision, -- decimal
  return_6m        double precision, -- decimal
  return_1y        double precision, -- decimal
  dma_50           double precision,
  dma_200          double precision,
  volatility_1y    double precision, -- annualised decimal
  max_drawdown_1y  double precision, -- decimal, <= 0
  pos_in_52w_range double precision, -- 0..1

  raw        jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  unique (ticker, as_of)
);

create index snapshots_ticker_as_of_idx on public.snapshots (ticker, as_of desc);

create trigger snapshots_set_updated_at
  before update on public.snapshots
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------- news
create table public.news (
  id           uuid primary key default gen_random_uuid(),
  ticker       text not null references public.stocks (ticker) on delete cascade,
  headline     text not null,
  source       text not null,
  url          text not null unique,
  published_at timestamptz not null,
  title_hash   text not null,
  fetched_at   timestamptz not null default now()
);

create index news_ticker_published_idx on public.news (ticker, published_at desc);
create index news_ticker_title_hash_idx on public.news (ticker, title_hash);

-- ---------------------------------------------------------------- reports (Phase 2)
create table public.reports (
  id         uuid primary key default gen_random_uuid(),
  ticker     text not null references public.stocks (ticker) on delete cascade,
  data_pack  jsonb,
  bull       jsonb,
  bear       jsonb,
  judge      jsonb,
  model_info jsonb,
  status     text not null default 'pending',
  created_at timestamptz not null default now()
);

create index reports_ticker_created_idx on public.reports (ticker, created_at desc);

-- ---------------------------------------------------------------- alerts (Phase 3)
create table public.alerts (
  id           uuid primary key default gen_random_uuid(),
  ticker       text not null references public.stocks (ticker) on delete cascade,
  news_id      uuid references public.news (id) on delete set null,
  event        text not null,
  impact_chain jsonb,
  sent_at      timestamptz,
  created_at   timestamptz not null default now()
);

create index alerts_ticker_created_idx on public.alerts (ticker, created_at desc);

-- ---------------------------------------------------------------- security
-- RLS everywhere. Public (anon/authenticated) may only SELECT stocks,
-- snapshots, news and reports. All writes go through the secret key
-- (service_role), which bypasses RLS. alerts has no public policy at all.
alter table public.stocks    enable row level security;
alter table public.snapshots enable row level security;
alter table public.news      enable row level security;
alter table public.reports   enable row level security;
alter table public.alerts    enable row level security;

create policy "public read stocks"    on public.stocks    for select to anon, authenticated using (true);
create policy "public read snapshots" on public.snapshots for select to anon, authenticated using (true);
create policy "public read news"      on public.news      for select to anon, authenticated using (true);
create policy "public read reports"   on public.reports   for select to anon, authenticated using (true);

-- Defence in depth: remove write privileges from public roles entirely.
revoke insert, update, delete, truncate on public.stocks, public.snapshots, public.news, public.reports
  from anon, authenticated;
revoke all on public.alerts from anon, authenticated;
