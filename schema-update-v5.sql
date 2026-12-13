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
