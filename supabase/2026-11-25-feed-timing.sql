-- The live calendar feed also reads the student's recruiting-timing choices (which firms they're aiming for).
-- Safe to run more than once.
create or replace function calendar_feed(feed_token uuid) returns jsonb language sql security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(s.key, s.value), '{}'::jsonb)
  from cal_tokens t join user_state s on s.user_id = t.user_id
  where t.token = feed_token and s.key in ('ce.cal', 'ce.profile', 'ce.contacts', 'ce.apps', 'ce.timing');
$$;
revoke all on function calendar_feed(uuid) from public;
grant execute on function calendar_feed(uuid) to anon, authenticated;
