-- Paste this whole file into Supabase > SQL Editor > Run. Safe to run more than once.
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
