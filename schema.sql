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


-- ===== Shareable online survey links (same as schema-update-v4.sql) =====
-- Run this ONCE in Supabase > SQL Editor (safe to run again).
-- Adds shareable online survey links: who may answer, limits, and where answers came from.

alter table public.surveys
  add column if not exists online boolean not null default false,      -- accepting answers through the shared link
  add column if not exists closes_at timestamptz,                      -- optional closing date
  add column if not exists max_responses int check (max_responses is null or max_responses > 0),
  add column if not exists thanks text,                                -- thank-you message
  add column if not exists require_all boolean not null default false; -- every question must be answered

alter table public.responses add column if not exists source text not null default 'scan'; -- 'scan' or 'online'

-- Visitors who are not logged in may read ONLY surveys that are switched on and not archived.
grant usage on schema public to anon;
grant select on public.surveys to anon;
drop policy if exists s_public on public.surveys;
create policy s_public on public.surveys for select to anon using (online and not coalesce(archived, false));

-- Visitors cannot write to the table directly. They call this function, which checks everything first.
create or replace function public.submit_online(sid uuid, ans jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  sv public.surveys%rowtype; q jsonb; i int := 0; a jsonb; n int; allowed int; v int; anyone boolean := false;
begin
  select * into sv from public.surveys where id = sid;
  if not found or not sv.online or coalesce(sv.archived, false) then raise exception 'This survey is not accepting answers.'; end if;
  if sv.closes_at is not null and sv.closes_at < now() then raise exception 'This survey is closed.'; end if;
  if sv.max_responses is not null and (select count(*) from public.responses where survey_id = sid) >= sv.max_responses then
    raise exception 'This survey has reached its limit of answers.'; end if;
  if jsonb_typeof(ans) <> 'array' or jsonb_array_length(ans) <> jsonb_array_length(sv.questions) then raise exception 'Invalid answers.'; end if;

  for q in select value from jsonb_array_elements(sv.questions) loop
    a := ans -> i;
    if q ->> 'type' = 'text' then
      if jsonb_typeof(a) <> 'string' or length(a #>> '{}') > 1000 then raise exception 'Invalid answer to question %.', i + 1; end if;
      if btrim(a #>> '{}') <> '' then anyone := true;
      elsif sv.require_all then raise exception 'Please answer question %.', i + 1; end if;
    else
      if jsonb_typeof(a) <> 'array' then raise exception 'Invalid answer to question %.', i + 1; end if;
      n := jsonb_array_length(a);
      allowed := case when q ->> 'type' = 'multi' then jsonb_array_length(q -> 'choices') else 1 end;
      if n > allowed then raise exception 'Too many choices for question %.', i + 1; end if;
      if n = 0 and sv.require_all then raise exception 'Please answer question %.', i + 1; end if;
      if n > 0 then anyone := true; end if;
      if (select count(distinct t.val) from jsonb_array_elements_text(a) as t(val)) <> n then raise exception 'Invalid answer to question %.', i + 1; end if;
      for v in select t.val::int from jsonb_array_elements_text(a) as t(val) loop
        if v < 0 or v >= jsonb_array_length(q -> 'choices') then raise exception 'Invalid answer to question %.', i + 1; end if;
      end loop;
    end if;
    i := i + 1;
  end loop;
  if not anyone then raise exception 'Please answer at least one question.'; end if;

  insert into public.responses(survey_id, sheet_id, answers, source, verified_by)
  values (sid, 'web-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10), ans, 'online', null);
end $$;
revoke all on function public.submit_online(uuid, jsonb) from public;
grant execute on function public.submit_online(uuid, jsonb) to anon, authenticated;


-- ===== Live results page and targets (same as schema-update-v5.sql) =====
-- Run this ONCE in Supabase > SQL Editor (safe to run again). Run schema-update-v4.sql first.
-- Adds: a public live-results page (counts only) and a target number of answers per survey.

alter table public.surveys
  add column if not exists results_public boolean not null default false,
  add column if not exists target int check (target is null or target > 0);

-- Anyone with the results link can see COUNTS only. Names, written answers and single responses are never shared.
create or replace function public.public_results(sid uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  sv public.surveys%rowtype; q jsonb; i int := 0; j int; c int; counts jsonb; out jsonb := '[]'::jsonb; total int;
begin
  select * into sv from public.surveys where id = sid;
  if not found or not sv.results_public or coalesce(sv.archived, false) then raise exception 'These results are not public.'; end if;
  select count(*) into total from public.responses where survey_id = sid;
  for q in select value from jsonb_array_elements(sv.questions) loop
    if q ->> 'type' = 'text' then
      out := out || jsonb_build_object('text', q ->> 'text', 'type', 'text',
        'answered', (select count(*) from public.responses r where r.survey_id = sid and jsonb_typeof(r.answers -> i) = 'string' and btrim(r.answers ->> i) <> ''));
    else
      counts := '[]'::jsonb;
      for j in 0 .. jsonb_array_length(q -> 'choices') - 1 loop
        select count(*) into c from public.responses r where r.survey_id = sid and jsonb_typeof(r.answers -> i) = 'array' and (r.answers -> i) @> to_jsonb(j);
        counts := counts || to_jsonb(c);
      end loop;
      out := out || jsonb_build_object('text', q ->> 'text', 'type', q ->> 'type', 'choices', q -> 'choices', 'counts', counts,
        'answered', (select count(*) from public.responses r where r.survey_id = sid and jsonb_typeof(r.answers -> i) = 'array' and jsonb_array_length(r.answers -> i) > 0));
    end if;
    i := i + 1;
  end loop;
  return jsonb_build_object('title', sv.title, 'description', sv.description, 'location', sv.location, 'target', sv.target, 'total', total, 'questions', out);
end $$;
revoke all on function public.public_results(uuid) from public;
grant execute on function public.public_results(uuid) to anon, authenticated;


-- ===== Access code for online surveys (same as schema-update-v6.sql) =====
-- Run this ONCE in Supabase > SQL Editor (safe to run again). Run v4 and v5 first.
-- Adds an optional ACCESS CODE for online surveys: only people who were given the code can send answers.
-- The code is kept in a locked table. Visitors only learn that a code is needed, never what it is.

alter table public.surveys add column if not exists needs_code boolean not null default false;
create table if not exists public.survey_secrets (survey_id uuid primary key references public.surveys on delete cascade, access_code text not null);
alter table public.survey_secrets enable row level security;          -- no policies on purpose: nobody can read it directly
revoke all on public.survey_secrets from anon, authenticated;

create or replace function public.set_access_code(sid uuid, code text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if my_role() is distinct from 'admin' then raise exception 'Not allowed.'; end if;
  code := nullif(btrim(code), '');
  if code is null then
    delete from public.survey_secrets where survey_id = sid; update public.surveys set needs_code = false where id = sid;
  else
    if length(code) < 4 or length(code) > 40 then raise exception 'The access code must be 4 to 40 characters.'; end if;
    insert into public.survey_secrets values (sid, code) on conflict (survey_id) do update set access_code = excluded.access_code;
    update public.surveys set needs_code = true where id = sid;
  end if;
end $$;
create or replace function public.get_access_code(sid uuid) returns text
language plpgsql stable security definer set search_path = public as $$
begin
  if my_role() is distinct from 'admin' then raise exception 'Not allowed.'; end if;
  return (select access_code from public.survey_secrets where survey_id = sid);
end $$;
revoke all on function public.set_access_code(uuid, text), public.get_access_code(uuid) from public;
grant execute on function public.set_access_code(uuid, text), public.get_access_code(uuid) to authenticated;

-- submit_online now also takes the code (replaces the older two-argument version)
drop function if exists public.submit_online(uuid, jsonb);
create or replace function public.submit_online(sid uuid, ans jsonb, code text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  sv public.surveys%rowtype; q jsonb; i int := 0; a jsonb; n int; allowed int; v int; anyone boolean := false;
begin
  select * into sv from public.surveys where id = sid;
  if not found or not sv.online or coalesce(sv.archived, false) then raise exception 'This survey is not accepting answers.'; end if;
  if sv.closes_at is not null and sv.closes_at < now() then raise exception 'This survey is closed.'; end if;
  if sv.needs_code and lower(btrim(coalesce(code, ''))) <> lower(coalesce((select access_code from public.survey_secrets where survey_id = sid), '')) then
    raise exception 'That access code is not correct.'; end if;
  if sv.max_responses is not null and (select count(*) from public.responses where survey_id = sid) >= sv.max_responses then
    raise exception 'This survey has reached its limit of answers.'; end if;
  if jsonb_typeof(ans) <> 'array' or jsonb_array_length(ans) <> jsonb_array_length(sv.questions) then raise exception 'Invalid answers.'; end if;

  for q in select value from jsonb_array_elements(sv.questions) loop
    a := ans -> i;
    if q ->> 'type' = 'text' then
      if jsonb_typeof(a) <> 'string' or length(a #>> '{}') > 1000 then raise exception 'Invalid answer to question %.', i + 1; end if;
      if btrim(a #>> '{}') <> '' then anyone := true;
      elsif sv.require_all then raise exception 'Please answer question %.', i + 1; end if;
    else
      if jsonb_typeof(a) <> 'array' then raise exception 'Invalid answer to question %.', i + 1; end if;
      n := jsonb_array_length(a);
      allowed := case when q ->> 'type' = 'multi' then jsonb_array_length(q -> 'choices') else 1 end;
      if n > allowed then raise exception 'Too many choices for question %.', i + 1; end if;
      if n = 0 and sv.require_all then raise exception 'Please answer question %.', i + 1; end if;
      if n > 0 then anyone := true; end if;
      if (select count(distinct t.val) from jsonb_array_elements_text(a) as t(val)) <> n then raise exception 'Invalid answer to question %.', i + 1; end if;
      for v in select t.val::int from jsonb_array_elements_text(a) as t(val) loop
        if v < 0 or v >= jsonb_array_length(q -> 'choices') then raise exception 'Invalid answer to question %.', i + 1; end if;
      end loop;
    end if;
    i := i + 1;
  end loop;
  if not anyone then raise exception 'Please answer at least one question.'; end if;

  insert into public.responses(survey_id, sheet_id, answers, source, verified_by)
  values (sid, 'web-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10), ans, 'online', null);
end $$;
revoke all on function public.submit_online(uuid, jsonb, text) from public;
grant execute on function public.submit_online(uuid, jsonb, text) to anon, authenticated;


-- ===== Organization settings, open-on date (same as schema-update-v7.sql) =====
-- Run this ONCE in Supabase > SQL Editor (safe to run again). Run v4, v5 and v6 first.
-- Adds: organization settings (name, tagline, default instructions...) and "open on" date / one-answer-per-phone for shared surveys.

create table if not exists public.app_settings (key text primary key, value text check (length(value) <= 600), updated_at timestamptz default now());
alter table public.app_settings enable row level security;
drop policy if exists as_read on public.app_settings;   create policy as_read   on public.app_settings for select to authenticated using (true);
drop policy if exists as_public on public.app_settings; create policy as_public on public.app_settings for select to anon using (key in ('org_name', 'org_tagline', 'public_note'));  -- shown on public pages
drop policy if exists as_admin on public.app_settings;  create policy as_admin  on public.app_settings for all to authenticated using (my_role() = 'admin') with check (my_role() = 'admin');
grant select on public.app_settings to anon;
grant select, insert, update, delete on public.app_settings to authenticated;

alter table public.surveys
  add column if not exists opens_at timestamptz,                               -- optional start date for the shared link
  add column if not exists one_per_device boolean not null default false;      -- simple "already answered on this phone" check

create or replace function public.submit_online(sid uuid, ans jsonb, code text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  sv public.surveys%rowtype; q jsonb; i int := 0; a jsonb; n int; allowed int; v int; anyone boolean := false;
begin
  select * into sv from public.surveys where id = sid;
  if not found or not sv.online or coalesce(sv.archived, false) then raise exception 'This survey is not accepting answers.'; end if;
  if sv.opens_at is not null and sv.opens_at > now() then raise exception 'This survey is not open yet.'; end if;
  if sv.closes_at is not null and sv.closes_at < now() then raise exception 'This survey is closed.'; end if;
  if sv.needs_code and lower(btrim(coalesce(code, ''))) <> lower(coalesce((select access_code from public.survey_secrets where survey_id = sid), '')) then
    raise exception 'That access code is not correct.'; end if;
  if sv.max_responses is not null and (select count(*) from public.responses where survey_id = sid) >= sv.max_responses then
    raise exception 'This survey has reached its limit of answers.'; end if;
  if jsonb_typeof(ans) <> 'array' or jsonb_array_length(ans) <> jsonb_array_length(sv.questions) then raise exception 'Invalid answers.'; end if;

  for q in select value from jsonb_array_elements(sv.questions) loop
    a := ans -> i;
    if q ->> 'type' = 'text' then
      if jsonb_typeof(a) <> 'string' or length(a #>> '{}') > 1000 then raise exception 'Invalid answer to question %.', i + 1; end if;
      if btrim(a #>> '{}') <> '' then anyone := true;
      elsif sv.require_all then raise exception 'Please answer question %.', i + 1; end if;
    else
      if jsonb_typeof(a) <> 'array' then raise exception 'Invalid answer to question %.', i + 1; end if;
      n := jsonb_array_length(a);
      allowed := case when q ->> 'type' = 'multi' then jsonb_array_length(q -> 'choices') else 1 end;
      if n > allowed then raise exception 'Too many choices for question %.', i + 1; end if;
      if n = 0 and sv.require_all then raise exception 'Please answer question %.', i + 1; end if;
      if n > 0 then anyone := true; end if;
      if (select count(distinct t.val) from jsonb_array_elements_text(a) as t(val)) <> n then raise exception 'Invalid answer to question %.', i + 1; end if;
      for v in select t.val::int from jsonb_array_elements_text(a) as t(val) loop
        if v < 0 or v >= jsonb_array_length(q -> 'choices') then raise exception 'Invalid answer to question %.', i + 1; end if;
      end loop;
    end if;
    i := i + 1;
  end loop;
  if not anyone then raise exception 'Please answer at least one question.'; end if;

  insert into public.responses(survey_id, sheet_id, answers, source, verified_by)
  values (sid, 'web-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10), ans, 'online', null);
end $$;
revoke all on function public.submit_online(uuid, jsonb, text) from public;
grant execute on function public.submit_online(uuid, jsonb, text) to anon, authenticated;


-- ===== v8 =====
-- Run this ONCE in Supabase > SQL Editor (safe to run again). Run v4, v5, v6 and v7 first.
-- Adds: skip logic ("{if 2: Yes}") - the server refuses answers to questions that should have been skipped, and the live results use the right base.

create or replace function public.submit_online(sid uuid, ans jsonb, code text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  sv public.surveys%rowtype; q jsonb; i int := 0; a jsonb; n int; allowed int; v int; anyone boolean := false; vis boolean[] := '{}'; sh jsonb; shown boolean; pq int;
begin
  select * into sv from public.surveys where id = sid;
  if not found or not sv.online or coalesce(sv.archived, false) then raise exception 'This survey is not accepting answers.'; end if;
  if sv.opens_at is not null and sv.opens_at > now() then raise exception 'This survey is not open yet.'; end if;
  if sv.closes_at is not null and sv.closes_at < now() then raise exception 'This survey is closed.'; end if;
  if sv.needs_code and lower(btrim(coalesce(code, ''))) <> lower(coalesce((select access_code from public.survey_secrets where survey_id = sid), '')) then
    raise exception 'That access code is not correct.'; end if;
  if sv.max_responses is not null and (select count(*) from public.responses where survey_id = sid) >= sv.max_responses then
    raise exception 'This survey has reached its limit of answers.'; end if;
  if jsonb_typeof(ans) <> 'array' or jsonb_array_length(ans) <> jsonb_array_length(sv.questions) then raise exception 'Invalid answers.'; end if;

  for q in select value from jsonb_array_elements(sv.questions) loop
    a := ans -> i;
    -- skip logic: a question is asked only if its parent is asked AND the parent's answer includes the chosen option
    sh := q -> 'showIf'; shown := true;
    if sh is not null and jsonb_typeof(sh) = 'object' then
      pq := (sh ->> 'q')::int;
      shown := pq >= 0 and pq < i and vis[pq + 1] and jsonb_typeof(ans -> pq) = 'array' and (ans -> pq) @> to_jsonb((sh ->> 'c')::int);
    end if;
    vis := vis || shown;
    if not shown then
      if not ((jsonb_typeof(a) = 'array' and jsonb_array_length(a) = 0) or (jsonb_typeof(a) = 'string' and btrim(a #>> '{}') = '')) then
        raise exception 'Invalid answer to question %.', i + 1; end if;
      i := i + 1; continue;
    end if;
    if q ->> 'type' = 'text' then
      if jsonb_typeof(a) <> 'string' or length(a #>> '{}') > 1000 then raise exception 'Invalid answer to question %.', i + 1; end if;
      if btrim(a #>> '{}') <> '' then anyone := true;
      elsif sv.require_all then raise exception 'Please answer question %.', i + 1; end if;
    else
      if jsonb_typeof(a) <> 'array' then raise exception 'Invalid answer to question %.', i + 1; end if;
      n := jsonb_array_length(a);
      allowed := case when q ->> 'type' = 'multi' then jsonb_array_length(q -> 'choices') else 1 end;
      if n > allowed then raise exception 'Too many choices for question %.', i + 1; end if;
      if n = 0 and sv.require_all then raise exception 'Please answer question %.', i + 1; end if;
      if n > 0 then anyone := true; end if;
      if (select count(distinct t.val) from jsonb_array_elements_text(a) as t(val)) <> n then raise exception 'Invalid answer to question %.', i + 1; end if;
      for v in select t.val::int from jsonb_array_elements_text(a) as t(val) loop
        if v < 0 or v >= jsonb_array_length(q -> 'choices') then raise exception 'Invalid answer to question %.', i + 1; end if;
      end loop;
    end if;
    i := i + 1;
  end loop;
  if not anyone then raise exception 'Please answer at least one question.'; end if;

  insert into public.responses(survey_id, sheet_id, answers, source, verified_by)
  values (sid, 'web-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10), ans, 'online', null);
end $$;
create or replace function public.public_results(sid uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  sv public.surveys%rowtype; q jsonb; i int := 0; j int; c int; counts jsonb; base int; sh jsonb; out jsonb := '[]'::jsonb; total int;
begin
  select * into sv from public.surveys where id = sid;
  if not found or not sv.results_public or coalesce(sv.archived, false) then raise exception 'These results are not public.'; end if;
  select count(*) into total from public.responses where survey_id = sid;
  for q in select value from jsonb_array_elements(sv.questions) loop
    if q ->> 'type' = 'text' then
      out := out || jsonb_build_object('text', q ->> 'text', 'type', 'text',
        'answered', (select count(*) from public.responses r where r.survey_id = sid and jsonb_typeof(r.answers -> i) = 'string' and btrim(r.answers ->> i) <> ''));
    else
      sh := q -> 'showIf'; base := total;
      if sh is not null and jsonb_typeof(sh) = 'object' then
        select count(*) into base from public.responses r where r.survey_id = sid and jsonb_typeof(r.answers -> ((sh ->> 'q')::int)) = 'array' and (r.answers -> ((sh ->> 'q')::int)) @> to_jsonb((sh ->> 'c')::int);
      end if;
      counts := '[]'::jsonb;
      for j in 0 .. jsonb_array_length(q -> 'choices') - 1 loop
        select count(*) into c from public.responses r where r.survey_id = sid and jsonb_typeof(r.answers -> i) = 'array' and (r.answers -> i) @> to_jsonb(j);
        counts := counts || to_jsonb(c);
      end loop;
      out := out || jsonb_build_object('text', q ->> 'text', 'type', q ->> 'type', 'choices', q -> 'choices', 'counts', counts, 'base', base,
        'answered', (select count(*) from public.responses r where r.survey_id = sid and jsonb_typeof(r.answers -> i) = 'array' and jsonb_array_length(r.answers -> i) > 0));
    end if;
    i := i + 1;
  end loop;
  return jsonb_build_object('title', sv.title, 'description', sv.description, 'location', sv.location, 'target', sv.target, 'total', total, 'questions', out);
end $$;
revoke all on function public.submit_online(uuid, jsonb, text) from public;
grant execute on function public.submit_online(uuid, jsonb, text) to anon, authenticated;
revoke all on function public.public_results(uuid) from public;
grant execute on function public.public_results(uuid) to anon, authenticated;
