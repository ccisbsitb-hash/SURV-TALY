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
