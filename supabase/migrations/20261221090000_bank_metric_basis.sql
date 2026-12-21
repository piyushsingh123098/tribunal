-- What each bank's NIM and CASA ratio are measured on, as stated in its filing.
alter table public.bank_metrics
  add column nim_basis text not null default 'unstated'
    check (nim_basis in ('interest_earning_assets', 'total_assets', 'unstated')),
  add column casa_basis text not null default 'unstated'
    check (casa_basis in ('average', 'period_end', 'unstated'));
