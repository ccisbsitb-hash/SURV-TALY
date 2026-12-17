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
