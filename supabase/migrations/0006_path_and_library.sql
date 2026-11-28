-- One call for the whole learning path, one for the sentence library, and
-- a way to save the level a placement check recommends.
--
-- Home used to make one call per unit (about 30). get_path returns every
-- level, unit and lesson, with the learner's completed lessons and their
-- starting level, in one go. get_sentence_library returns every published
-- sentence with where it is taught. set_start_level saves the learner's
-- level (enrollments.level_number, which the tutor also uses). All run with
-- the learner's own permissions; row-level security keeps drafts hidden and
-- each learner to their own enrollment.

create or replace function public.get_path(p_language text default 'kn')
returns json
language sql
stable
security invoker
set search_path = ''
as $$
  select json_build_object(
    'start_level', coalesce((select e.level_number from public.enrollments e
                              where e.user_id = (select auth.uid()) and e.language_code = p_language), 1),
    'levels', coalesce((select json_agg(lv order by lv.level) from (
    select l.number as level,
           json_agg(json_build_object(
             'slug', u.slug,
             'title', u.title,
             'position', u.position,
             'lessons', (
               select coalesce(json_agg(json_build_object(
                   'slug', le.slug,
                   'title', le.title,
                   'position', le.position,
                   'sentence_count', (select count(*) from public.sentences s where s.lesson_id = le.id),
                   'completed', exists (
                     select 1 from public.lesson_progress lp
                      where lp.lesson_id = le.id and lp.status = 'completed' and lp.user_id = (select auth.uid())
                   )
                 ) order by le.position), '[]'::json)
               from public.lessons le where le.unit_id = u.id
             )
           ) order by u.position) as units
      from public.levels l
      join public.units u on u.level_id = l.id
     where l.language_code = p_language
       and exists (select 1 from public.lessons le where le.unit_id = u.id)
     group by l.number
  ) lv), '[]'::json)
  );
$$;

create or replace function public.get_sentence_library(p_language text default 'kn')
returns json
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(json_agg(json_build_object(
      'id', s.id,
      'roman', s.text_roman,
      'script', s.text_script,
      'meaning', s.meaning_en,
      'formality', s.formality,
      'register', s.register,
      'level', l.number,
      'unit_slug', u.slug,
      'unit_title', u.title,
      'lesson_slug', le.slug,
      'lesson_title', le.title
    ) order by l.number, u.position, le.position, s.position), '[]'::json)
  from public.sentences s
  join public.lessons le on le.id = s.lesson_id
  join public.units u on u.id = le.unit_id
  join public.levels l on l.id = u.level_id
  where s.language_code = p_language and l.language_code = p_language;
$$;

create or replace function public.set_start_level(p_level integer, p_language text default 'kn')
returns json
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then raise exception 'not signed in'; end if;
  if p_level is null or p_level < 1 or p_level > 5 then raise exception 'level must be 1 to 5'; end if;
  insert into public.enrollments (user_id, language_code, level_number)
  values ((select auth.uid()), p_language, p_level)
  on conflict (user_id, language_code) do update set level_number = excluded.level_number;
  return json_build_object('start_level', p_level);
end
$$;

do $$
declare
  f text;
begin
  foreach f in array array['public.get_path(text)', 'public.get_sentence_library(text)', 'public.set_start_level(integer, text)']
  loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end
$$;

notify pgrst, 'reload schema';
