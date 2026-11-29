-- Holidays now come from more than one calendar. 'custom' is for manual entries.
alter table public.holidays
  add column category text not null default 'jewish'
  check (category in ('jewish', 'muslim', 'custom'));
