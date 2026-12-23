-- Live trials (docs/adr/001-live-runs.md): a run, its events, and who asked.
create table public.live_runs (
  id          uuid primary key default gen_random_uuid(),
  -- No foreign key: a stock's first trial starts before the stock is stored.
  ticker      text not null check (ticker ~ '^[A-Z0-9][A-Z0-9&-]{0,19}\.NS$'),
  status      text not null default 'queued'
              check (status in ('queued', 'running', 'done', 'failed')),
  -- False when it never reached the models, so it doesn't use up the day.
  counts      boolean not null default true,
  report_id   uuid references public.reports (id) on delete set null,
  created_at  timestamptz not null default now(),
  finished_at timestamptz
);
create index live_runs_created_idx on public.live_runs (created_at desc);
-- One trial at a time, whatever the code does.
create unique index live_runs_one_open_idx on public.live_runs ((true))
  where status in ('queued', 'running');

create table public.report_events (
  run_id     uuid not null references public.live_runs (id) on delete cascade,
  seq        int not null,
  event      jsonb not null,
  created_at timestamptz not null default now(),
  primary key (run_id, seq)
);

-- `visitor` is a keyed hash of the IP address and the date, never the address.
create table public.run_quota (
  run_id  uuid primary key references public.live_runs (id) on delete cascade,
  visitor text not null,
  day     date not null
);
create index run_quota_visitor_idx on public.run_quota (visitor, day);

alter table public.live_runs enable row level security;
alter table public.report_events enable row level security;
alter table public.run_quota enable row level security;

create policy "public read live_runs" on public.live_runs
  for select to anon, authenticated using (true);
create policy "public read report_events" on public.report_events
  for select to anon, authenticated using (true);

revoke all on public.live_runs, public.report_events, public.run_quota
  from anon, authenticated;
grant select on public.live_runs, public.report_events to anon, authenticated;
grant all on public.live_runs, public.report_events, public.run_quota
  to service_role;

alter publication supabase_realtime add table public.report_events;

/*
 * Check the limits and take a run, in one step. `outcome` is:
 *   started        `run_id` is the new run
 *   joined         this stock's trial is already on: `run_id`
 *   busy           another stock's trial is on: `run_ticker`
 *   visitor_limit, day_limit
 */
create function public.claim_live_run(
  p_ticker text,
  p_visitor text,
  p_per_visitor int,
  p_per_day int
) returns table (outcome text, run_id uuid, run_ticker text)
language plpgsql
set search_path = ''
as $$
declare
  today date := (now() at time zone 'Asia/Kolkata')::date;
  midnight timestamptz := today::timestamp at time zone 'Asia/Kolkata';
  open_run public.live_runs;
  new_id uuid;
begin
  perform pg_advisory_xact_lock(hashtext('claim_live_run'));

  -- A run this old has died without saying so: the job's own limit is 25 minutes.
  update public.live_runs set status = 'failed', finished_at = now()
    where status in ('queued', 'running')
      and created_at < now() - interval '30 minutes';

  select * into open_run from public.live_runs r
    where r.status in ('queued', 'running') limit 1;
  if found then
    return query select
      case when open_run.ticker = p_ticker then 'joined' else 'busy' end,
      open_run.id, open_run.ticker;
    return;
  end if;

  if (select count(*) from public.run_quota q
        join public.live_runs r on r.id = q.run_id
        where q.visitor = p_visitor and q.day = today and r.counts)
     >= p_per_visitor then
    return query select 'visitor_limit', null::uuid, null::text;
    return;
  end if;
  if (select count(*) from public.live_runs r
        where r.created_at >= midnight and r.counts) >= p_per_day then
    return query select 'day_limit', null::uuid, null::text;
    return;
  end if;

  insert into public.live_runs (ticker) values (p_ticker) returning id into new_id;
  insert into public.run_quota values (new_id, p_visitor, today);
  return query select 'started', new_id, p_ticker;
end;
$$;

revoke all on function public.claim_live_run(text, text, int, int)
  from public, anon, authenticated;
grant execute on function public.claim_live_run(text, text, int, int)
  to service_role;
