-- Daily closes, so pages can plot the real year. The engine doesn't read these.
create table public.price_history (
  ticker text not null references public.stocks (ticker) on delete cascade,
  date   date not null,
  close  double precision not null check (close > 0), -- INR, adjusted for splits
  primary key (ticker, date)
);

alter table public.price_history enable row level security;
create policy "public read price_history" on public.price_history
  for select to anon, authenticated using (true);
grant select on public.price_history to anon, authenticated;
revoke insert, update, delete, truncate on public.price_history from anon, authenticated;
