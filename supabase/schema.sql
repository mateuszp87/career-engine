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
  where t.token = feed_token and s.key in ('ce.cal', 'ce.profile', 'ce.contacts', 'ce.apps');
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
