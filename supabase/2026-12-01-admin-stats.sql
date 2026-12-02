-- Live usage page (gradrise.app/stats). Only accounts listed in app_admins can read anything through these.
-- Students' events stay unreadable to everyone else, exactly as before.
create table if not exists app_admins (email text primary key);
alter table app_admins enable row level security; -- no policies: nobody reads or edits this from the app
-- Add the admin accounts yourself in the SQL editor, so no email address lives in this repo:
--   insert into app_admins (email) values ('your-sign-in-email') on conflict do nothing;

create or replace function is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from app_admins where email = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;

create or replace function admin_events(since timestamptz) returns setof usage_events
language sql stable security definer set search_path = public as $$
  select * from usage_events where is_admin() and at >= since order by at, id;
$$;

create or replace function admin_people() returns table (id uuid, name text, joined timestamptz, email_on boolean)
language sql stable security definer set search_path = public, auth as $$
  select u.id, split_part(u.email, '@', 1), u.created_at,
         coalesce((select s.value ->> 'freq' in ('daily', 'weekly') from user_state s where s.user_id = u.id and s.key = 'ce.digest'), false)
  from auth.users u where is_admin();
$$;

revoke all on function is_admin(), admin_events(timestamptz), admin_people() from public, anon;
grant execute on function is_admin(), admin_events(timestamptz), admin_people() to authenticated;
