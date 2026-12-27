-- The publishable key is in every visitor's browser. The browser reads two
-- tables, to follow a live trial; the pages read the rest on the server, with
-- the secret key. So nothing else is open: not the reports with their token
-- usage and model details, and not Yahoo's raw answers in `snapshots`.
revoke all on all tables in schema public from anon, authenticated;

drop policy "public read stocks" on public.stocks;
drop policy "public read snapshots" on public.snapshots;
drop policy "public read news" on public.news;
drop policy "public read reports" on public.reports;
drop policy "public read bank_metrics" on public.bank_metrics;
drop policy "public read price_history" on public.price_history;

-- The site has no accounts, so nobody is ever `authenticated`.
alter policy "public read live_runs" on public.live_runs to anon;
alter policy "public read report_events" on public.report_events to anon;
grant select (id, ticker, status, created_at) on public.live_runs to anon;
-- Realtime sends its rows, and only to those who may read them.
grant select on public.report_events to anon;
