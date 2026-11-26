-- supabase/migrations/0008_push_notifications.sql
-- Per-user Web Push notification preference and browser push subscriptions.
begin;

alter table users
  add column if not exists push_enabled boolean not null default false;

create table if not exists push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists push_subscriptions_user_idx on push_subscriptions (user_id);

-- House pattern: service-role only; RLS on, no policies (denies anon/auth).
alter table push_subscriptions enable row level security;

commit;
