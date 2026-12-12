create table profiles(id uuid primary key references auth.users on delete cascade, email text, role text not null default 'viewer' check(role in('admin','encoder','viewer')));
create table surveys(id uuid primary key default gen_random_uuid(), title text not null, description text, location text, questions jsonb not null, archived boolean default false, created_at timestamptz default now());
create table responses(id uuid primary key default gen_random_uuid(), survey_id uuid not null references surveys on delete cascade, sheet_id text not null unique, answers jsonb not null, image_path text, verified_by uuid default auth.uid(), created_at timestamptz default now());
create index on responses(survey_id);

create function my_role() returns text language sql stable security definer set search_path=public as $$ select role from profiles where id=auth.uid() $$;
create function new_user() returns trigger language plpgsql security definer set search_path=public as $$ begin insert into profiles(id,email) values(new.id,new.email); return new; end $$;
create trigger on_signup after insert on auth.users for each row execute function new_user();

alter table profiles enable row level security;
alter table surveys enable row level security;
alter table responses enable row level security;
create policy p_read on profiles for select using(id=auth.uid() or my_role()='admin');
create policy p_admin on profiles for update using(my_role()='admin');
create policy s_read on surveys for select to authenticated using(true);
create policy s_admin on surveys for all using(my_role()='admin') with check(my_role()='admin');
create policy r_read on responses for select to authenticated using(true);
create policy r_add on responses for insert with check(my_role() in('admin','encoder'));
create policy r_edit on responses for update using(my_role() in('admin','encoder'));
create policy r_del on responses for delete using(my_role()='admin');

insert into storage.buckets(id,name,public) values('scans','scans',false);
create policy f_read on storage.objects for select to authenticated using(bucket_id='scans');
create policy f_add on storage.objects for insert with check(bucket_id='scans' and public.my_role() in('admin','encoder'));
create policy f_edit on storage.objects for update using(bucket_id='scans' and public.my_role() in('admin','encoder'));

-- Table permissions (RLS policies above still limit which rows each role can use)
grant usage on schema public to authenticated;
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.surveys, public.responses to authenticated;

-- Verifier role (view only)
alter table public.profiles drop constraint profiles_role_check;
alter table public.profiles add constraint profiles_role_check check(role in('admin','encoder','verifier','viewer'));

-- Activity log (same as schema-update.sql)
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
