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
