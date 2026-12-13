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
