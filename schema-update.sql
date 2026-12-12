-- Run this ONCE in Supabase > SQL Editor if your database already exists.
-- It adds the Activity log (who edited / deleted what). Nothing else changes.
create table if not exists public.audit_log(
  id bigint generated always as identity primary key,
  created_at timestamptz default now(),
  actor uuid default auth.uid(),
  actor_email text,
  action text not null,
  detail text
);
alter table public.audit_log enable row level security;
drop policy if exists a_add on public.audit_log;
drop policy if exists a_read on public.audit_log;
create policy a_add on public.audit_log for insert to authenticated with check(public.my_role() in('admin','encoder'));
create policy a_read on public.audit_log for select to authenticated using(public.my_role()='admin');
grant select, insert on public.audit_log to authenticated;

-- v4: survey targets, flag-for-review and notes on responses
alter table public.surveys add column if not exists target int;
alter table public.responses add column if not exists flagged boolean default false;
alter table public.responses add column if not exists note text;
