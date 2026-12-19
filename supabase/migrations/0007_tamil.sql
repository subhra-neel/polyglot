-- Tamil: the second course language.
--
-- Adds Tamil's five levels (its units and lessons arrive through
-- supabase/content.sql, like Kannada's from Level 2 on), opens Tamil as a
-- beta language, and lets revision be read one language at a time so a
-- learner of both doesn't get Kannada cards on the Tamil side.
-- Safe to run more than once. Changes nothing for Kannada.

insert into public.levels (language_code, number, title, can_do) values
  ('ta', 1, 'Absolute beginner',   'Greet, introduce yourself, ask for things, ask where and how much'),
  ('ta', 2, 'Basic communication', 'Describe your day, family and plans; talk about yesterday'),
  ('ta', 3, 'Conversational',      'Shop, bargain, give and follow directions, explain a simple problem'),
  ('ta', 4, 'Intermediate',        'Handle work, phone calls, complaints and a clinic visit; give opinions'),
  ('ta', 5, 'Advanced',            'Converse spontaneously, joke, disagree politely, follow films and news')
on conflict (language_code, number) do nothing;

update public.languages set status = 'beta' where code = 'ta' and status = 'hidden';

-- Cards due now, soonest first, optionally for one language. Called with
-- p_limit alone (as before) it still returns every language's cards.
drop function if exists public.get_review_queue(integer);
create or replace function public.get_review_queue(p_limit integer default 20, p_language text default null)
returns json
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(json_agg(public.card_json(q) order by q.due), '[]'::json)
  from (
    select c.* from public.review_cards c
    join public.sentences s on s.id = c.sentence_id
    where c.user_id = (select auth.uid()) and c.due <= now()
      and (p_language is null or s.language_code = p_language)
    order by c.due
    limit greatest(1, least(p_limit, 100))
  ) q;
$$;

revoke execute on function public.get_review_queue(integer, text) from public, anon;
grant execute on function public.get_review_queue(integer, text) to authenticated;
