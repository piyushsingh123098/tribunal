-- Rate limits for the routes that ask Yahoo Finance, and an end date for
-- everything stored about visitors.

-- ---------------------------------------------------------------- api_hits
-- Requests per visitor and minute. `visitor` is the same keyed daily hash as in
-- run_quota, never the address.
create table public.api_hits (
  route   text not null,
  minute  timestamptz not null,
  visitor text not null,
  hits    int not null default 1,
  primary key (route, minute, visitor)
);
alter table public.api_hits enable row level security;
revoke all on public.api_hits from anon, authenticated;
grant all on public.api_hits to service_role;

/*
 * Count a request and say whether it may go ahead. A visitor's count is raised
 * in one statement, so simultaneous requests can't slip past it. The total for
 * everyone may be passed by a few at the same instant, which does no harm.
 */
create function public.allow_request(
  p_route text,
  p_visitor text,
  p_per_visitor int,
  p_total int
) returns boolean
language plpgsql
set search_path = ''
as $$
declare
  this_minute timestamptz := date_trunc('minute', now());
  mine int;
begin
  insert into public.api_hits as h (route, minute, visitor)
    values (p_route, this_minute, p_visitor)
    on conflict (route, minute, visitor) do update set hits = h.hits + 1
    returning h.hits into mine;
  return mine <= p_per_visitor and p_total >= (
    -- What was refused didn't go ahead, so one visitor can't use up the total.
    select sum(least(h.hits, p_per_visitor)) from public.api_hits h
      where h.route = p_route and h.minute = this_minute
  );
end;
$$;
revoke all on function public.allow_request(text, text, int, int)
  from public, anon, authenticated;
grant execute on function public.allow_request(text, text, int, int)
  to service_role;

-- ---------------------------------------------------------------- retention
-- Hourly: a quota row is gone within two days, a rate-limit row within two hours.
create extension if not exists pg_cron;
select cron.schedule(
  'forget-visitors',
  '23 * * * *',
  $$
    delete from public.run_quota
      where day <= (now() at time zone 'Asia/Kolkata')::date - 2;
    delete from public.api_hits where minute < now() - interval '1 hour';
    delete from cron.job_run_details where end_time < now() - interval '7 days';
  $$
);

-- ---------------------------------------------------------------- defaults
-- Nothing new is open to the public roles unless a migration says so.
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on functions from anon, authenticated;
alter default privileges for role postgres revoke execute on functions from public;

-- Supabase's own trigger function, which only its event trigger has to run.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable()
      from public, anon, authenticated;
  end if;
end;
$$;
