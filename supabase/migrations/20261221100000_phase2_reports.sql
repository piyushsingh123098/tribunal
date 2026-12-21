-- Phase 2: what a tribunal run needs besides the debate itself.
alter table public.reports
  add column as_of        date,
  add column verification jsonb,
  add column usage        jsonb,
  add column duration_ms  int;

alter table public.reports alter column status set default 'running';
alter table public.reports add constraint reports_status_check
  check (status in ('running', 'completed', 'completed_with_warnings', 'failed'));

-- Cache lookup: newest completed report for a ticker's snapshot.
create index reports_ticker_as_of_idx on public.reports (ticker, as_of, created_at desc);
