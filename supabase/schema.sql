-- Career Engine database. Paste into Supabase > SQL Editor > New query > Run.
-- Safe to run twice (everything is "if not exists").

-- ---------- shared data (written by the nightly job, readable by everyone) ----------
create table if not exists companies (
  slug text primary key,
  name text not null,
  size text,
  industry text,
  path_ids text[] default '{}',
  entry_salary int,          -- DOL median Level I salary
  visa_filings int,          -- DOL business-role LCA filings
  tracked_since date
);

create table if not exists feeds (
  id bigint generated always as identity primary key,
  company_slug text references companies(slug) on delete cascade,
  ats text not null,
  board text not null,
  last_ok date,
  last_count int,
  status text,
  unique (ats, board)
);

create table if not exists paths (
  id text primary key,
  name text not null,
  family text,
  adjacent text[] default '{}',
  search_terms text[] default '{}',
  resume_signals text[] default '{}'
);

create table if not exists jobs (
  key text primary key,                -- ats:board:job id
  company_slug text references companies(slug) on delete set null,
  company text not null,
  title text not null,
  location text,
  department text,
  url text not null,
  first_seen date not null,
  last_seen date not null,
  closed_on date,
  closes date,
  reopened int default 0,
  description text
);
create index if not exists jobs_open on jobs (closed_on) where closed_on is null;
create index if not exists jobs_company on jobs (company_slug);

create table if not exists job_tags (
  key text primary key references jobs(key) on delete cascade,
  paths text[] default '{}',
  region text,
  level text,
  degree text,
  term text,
  class_year text
);
create index if not exists job_tags_paths on job_tags using gin (paths);
create index if not exists job_tags_level on job_tags (level);

-- Facts pulled from postings. Every fact keeps the exact sentence it came from.
create table if not exists job_facts (
  key text references jobs(key) on delete cascade,
  field text not null,                 -- e.g. sponsorship, pay_min, pay_max, deadline, gpa_min
  value text not null,
  source_sentence text not null,
  extracted_on date default current_date,
  primary key (key, field)
);

create table if not exists predictions (
  company_slug text references companies(slug) on delete cascade,
  path_id text references paths(id) on delete cascade,
  level text,
  expected_open date,
  based_on int,                        -- how many past openings this is built from
  primary key (company_slug, path_id, level)
);

-- ---------- per-student data (only the owner can see it) ----------
create table if not exists profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  name text,
  class_year text,
  levels text[] default '{}',
  paths text[] default '{}',
  show_adjacent boolean default true,
  cities text[] default '{}',
  remote_ok boolean default true,
  industries text[] default '{}',
  companies text[] default '{}',
  needs_sponsorship boolean,
  us_only boolean default true,
  created_at timestamptz default now()
);

create table if not exists applications (
  user_id uuid references auth.users(id) on delete cascade,
  job_key text not null,
  company text,
  title text,
  url text,
  closes date,
  stage text default 'Saved',
  saved_on date default current_date,
  applied_on date,
  notes text,
  primary key (user_id, job_key)
);

create table if not exists calendar_events (
  id text not null,
  user_id uuid references auth.users(id) on delete cascade,
  date date not null,
  title text not null,
  kind text,
  job_key text,
  external_id text,                    -- Google / Outlook event id once synced
  primary key (user_id, id)
);

-- Only what the inbox classifier found. Never the email body.
create table if not exists inbox_events (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users(id) on delete cascade,
  received_at timestamptz,
  type text,                           -- offer, rejection, assessment, interview, applied
  company text,
  deadline date,
  evidence text,                       -- the one line that triggered it
  link text,
  job_key text
);

-- ---------- access rules ----------
alter table companies enable row level security;
alter table feeds enable row level security;
alter table paths enable row level security;
alter table jobs enable row level security;
alter table job_tags enable row level security;
alter table job_facts enable row level security;
alter table predictions enable row level security;
alter table profiles enable row level security;
alter table applications enable row level security;
alter table calendar_events enable row level security;
alter table inbox_events enable row level security;

do $$
declare t text;
begin
  -- shared tables: anyone can read, only the nightly job (secret key) can write
  foreach t in array array['companies','feeds','paths','jobs','job_tags','job_facts','predictions'] loop
    execute format('drop policy if exists "read all" on %I', t);
    execute format('create policy "read all" on %I for select using (true)', t);
  end loop;
  -- student tables: you only ever see and change your own rows
  foreach t in array array['profiles','applications','calendar_events','inbox_events'] loop
    execute format('drop policy if exists "own rows" on %I', t);
    execute format('create policy "own rows" on %I for all using (auth.uid() = user_id) with check (auth.uid() = user_id)', t);
  end loop;
end $$;

-- ---------- synced app state (added for accounts) ----------
create table if not exists user_state (
  user_id uuid not null references auth.users(id) on delete cascade,
  key text not null,
  value jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);
alter table user_state enable row level security;
drop policy if exists "own state" on user_state;
create policy "own state" on user_state for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ---------- private calendar feed links ----------
create table if not exists cal_tokens (
  user_id uuid primary key references auth.users(id) on delete cascade,
  token uuid not null unique default gen_random_uuid(),
  created_at timestamptz default now()
);
alter table cal_tokens enable row level security;
drop policy if exists "own token" on cal_tokens;
create policy "own token" on cal_tokens for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create or replace function calendar_feed(feed_token uuid) returns jsonb language sql security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(s.key, s.value), '{}'::jsonb)
  from cal_tokens t join user_state s on s.user_id = t.user_id
  where t.token = feed_token and s.key in ('ce.cal', 'ce.profile', 'ce.contacts', 'ce.apps', 'ce.timing');
$$;
revoke all on function calendar_feed(uuid) from public;
grant execute on function calendar_feed(uuid) to anon, authenticated;

-- ---------- email updates: one-click unsubscribe from the link in every email ----------
-- The private calendar token doubles as the unsubscribe token, so no new secret is needed.
create or replace function digest_unsubscribe(feed_token uuid) returns boolean language sql security definer set search_path = public as $$
  insert into user_state (user_id, key, value, updated_at)
  select user_id, 'ce.digest', '{"freq":"off"}'::jsonb, now() from cal_tokens where token = feed_token
  on conflict (user_id, key) do update set value = excluded.value, updated_at = now()
  returning true;
$$;
revoke all on function digest_unsubscribe(uuid) from public;
grant execute on function digest_unsubscribe(uuid) to anon, authenticated;

-- ---------- errors students hit in their browser (so we see what breaks) ----------
-- Anyone can add a row; nobody can read them except you in the dashboard. No personal data: page, message, browser.
create table if not exists client_errors (
  id bigint generated always as identity primary key,
  at timestamptz default now(),
  page text,
  message text,
  stack text,
  agent text
);
alter table client_errors enable row level security;
drop policy if exists "anyone can report" on client_errors;
create policy "anyone can report" on client_errors for insert to anon, authenticated with check (length(coalesce(message, '')) < 2000 and length(coalesce(stack, '')) < 4000);

-- ---------- staying connected to Google / Microsoft (layer 5) ----------
-- The long-lived "refresh" token each provider gives once at connect time. Students can save and remove their own,
-- but nobody can read tokens through the API: only the token-exchange route (as that student) and the morning job.
create table if not exists oauth_links (
  user_id uuid not null references auth.users on delete cascade,
  provider text not null check (provider in ('google', 'microsoft')),
  refresh_token text not null,
  updated_at timestamptz default now(),
  primary key (user_id, provider)
);
alter table oauth_links enable row level security;
drop policy if exists "save own link" on oauth_links;
create policy "save own link" on oauth_links for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "update own link" on oauth_links;
create policy "update own link" on oauth_links for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "remove own link" on oauth_links;
create policy "remove own link" on oauth_links for delete to authenticated using (auth.uid() = user_id);

create or replace function my_links() returns table (provider text, updated_at timestamptz) language sql security definer set search_path = public as $$
  select provider, updated_at from oauth_links where user_id = auth.uid();
$$;
create or replace function my_refresh_token(p text) returns text language sql security definer set search_path = public as $$
  select refresh_token from oauth_links where user_id = auth.uid() and provider = p;
$$;
revoke all on function my_links() from public;
revoke all on function my_refresh_token(text) from public;
grant execute on function my_links() to authenticated;
grant execute on function my_refresh_token(text) to authenticated;

-- ---------- forward-to-GradRise inbox (layer 4) ----------
-- Each student gets a private address. Mail sent there is held here only until their next visit, where it's read
-- in their browser, turned into tracker updates, and deleted. Anything unread is deleted after 14 days.
create table if not exists forward_addresses (
  user_id uuid primary key references auth.users on delete cascade,
  token text unique not null default lower(substr(md5(gen_random_uuid()::text), 1, 10))
);
alter table forward_addresses enable row level security;
drop policy if exists "own address" on forward_addresses;
create policy "own address" on forward_addresses for select to authenticated using (auth.uid() = user_id);
drop policy if exists "make own address" on forward_addresses;
create policy "make own address" on forward_addresses for insert to authenticated with check (auth.uid() = user_id);

create table if not exists forwarded_mail (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  received timestamptz default now(),
  sender text, subject text, body text, invite text
);
alter table forwarded_mail enable row level security;
drop policy if exists "read own mail" on forwarded_mail;
create policy "read own mail" on forwarded_mail for select to authenticated using (auth.uid() = user_id);
drop policy if exists "clear own mail" on forwarded_mail;
create policy "clear own mail" on forwarded_mail for delete to authenticated using (auth.uid() = user_id);

-- Called by the email worker with the public key: the address token is the only way in
create or replace function ingest_forward(addr text, sender text, subject text, body text, invite text) returns boolean
language plpgsql security definer set search_path = public as $$
declare uid uuid;
begin
  select user_id into uid from forward_addresses where token = lower(addr);
  if uid is null then return false; end if;
  delete from forwarded_mail where received < now() - interval '14 days';
  if (select count(*) from forwarded_mail where user_id = uid) >= 200 then return false; end if;
  insert into forwarded_mail (user_id, sender, subject, body, invite)
  values (uid, left(sender, 300), left(subject, 500), left(body, 20000), left(invite, 20000));
  return true;
end $$;
revoke all on function ingest_forward(text, text, text, text, text) from public;
grant execute on function ingest_forward(text, text, text, text, text) to anon;

-- ---------- work blocks: calendar invites the student accepts or declines ----------
-- GradRise emails a real invite ("Apply: Analyst at Ramp, Tue 7pm"). The Yes/No reply comes back to
-- rsvp-<token>@gradrise.app, the email worker records it here, and a No gets rebooked at the next good time.
create table if not exists work_blocks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  ref text not null,
  title text not null,
  kind text not null,
  link text,
  starts timestamptz not null,
  ends timestamptz not null,
  seq int not null default 0,
  status text not null default 'sent' check (status in ('sent', 'accepted', 'declined', 'done', 'cancelled', 'replaced')),
  rsvp_token text unique not null default lower(substr(md5(gen_random_uuid()::text), 1, 16)),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create index if not exists work_blocks_user on work_blocks (user_id, starts);
alter table work_blocks enable row level security;
drop policy if exists "read own blocks" on work_blocks;
create policy "read own blocks" on work_blocks for select to authenticated using (auth.uid() = user_id);
drop policy if exists "update own blocks" on work_blocks;
create policy "update own blocks" on work_blocks for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Yes / No from the student's calendar app, via the email worker (public key; the token is the only way in)
create or replace function ingest_rsvp(tok text, partstat text) returns boolean
language sql security definer set search_path = public as $$
  update work_blocks set status = case upper(partstat) when 'ACCEPTED' then 'accepted' when 'DECLINED' then 'declined' else status end, updated_at = now()
  where rsvp_token = lower(tok) and status in ('sent', 'accepted', 'declined')
  returning true;
$$;
-- "I did it" from the link in the invite
create or replace function block_done(tok text) returns text
language sql security definer set search_path = public as $$
  update work_blocks set status = 'done', updated_at = now() where rsvp_token = lower(tok) and status <> 'cancelled' returning title;
$$;
revoke all on function ingest_rsvp(text, text) from public;
revoke all on function block_done(text) from public;
grant execute on function ingest_rsvp(text, text) to anon;
grant execute on function block_done(text) to anon;

-- ---------- pilot usage: what students do (opened a job, clicked Apply, applied, saved, came back) ----------
-- Students can add their own rows; nobody can read them through the API. You read them with the "Pilot stats" workflow.
create table if not exists usage_events (
  id bigint generated always as identity primary key,
  at timestamptz default now(),
  user_id uuid references auth.users(id) on delete cascade,
  anon_id text,
  kind text not null,
  job_key text,
  meta jsonb
);
create index if not exists usage_events_at on usage_events (at);
alter table usage_events enable row level security;
drop policy if exists "add own events" on usage_events;
create policy "add own events" on usage_events for insert to anon, authenticated
  with check ((user_id is null or user_id = auth.uid()) and length(kind) < 30 and length(coalesce(job_key, '')) < 300
              and length(coalesce(meta::text, '')) < 1000);

-- ---------- phone and browser notifications (new roles at big firms) ----------
-- One row per device a student turned notifications on for. Only they can add, see or remove theirs;
-- the sending job (service key) reads them and records when it last sent.
create table if not exists push_subs (
  endpoint text primary key,
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  p256dh text not null,
  auth text not null,
  created timestamptz default now(),
  last_sent timestamptz
);
alter table push_subs enable row level security;
drop policy if exists "own push subs" on push_subs;
create policy "own push subs" on push_subs for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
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
