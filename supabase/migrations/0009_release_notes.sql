-- supabase/migrations/0009_release_notes.sql
-- Release notes read tracking, opt-in release push sub-preference, and idempotent dispatch log.
begin;

alter table users
  add column if not exists seen_release_ids text[] not null default '{}',
  add column if not exists release_push_enabled boolean not null default false;

create table if not exists release_push_dispatches (
  release_id text primary key,
  sent_at timestamptz not null default now(),
  recipient_count integer not null default 0,
  sent_by_user_id uuid references users(id) on delete set null
);

create index if not exists release_push_dispatches_sent_by_idx
  on release_push_dispatches (sent_by_user_id);

-- House pattern: service-role only; RLS on, no policies (denies anon/auth).
alter table release_push_dispatches enable row level security;

commit;
