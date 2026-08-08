-- supabase/migrations/0007_collectables.sql
-- Account-wide collectable ownership + equipped loadout + Strava group-run signal.
begin;

-- Earned collectables only (unlockable characters + tier:"unlockable" items).
-- The free tier (current 11 heroes + default wardrobe) is implicit and NOT stored.
create table user_unlocks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  collectable_key text not null,
  unlocked_at timestamptz not null default now(),
  unique (user_id, collectable_key)
);
create index user_unlocks_user_idx on user_unlocks (user_id);

-- The equipped loadout: { [slot]: collectableKey }. Applies to whichever
-- character is chosen (items are universal).
alter table users add column equipped_items jsonb not null default '{}'::jsonb;

-- Strava's group-activity size on the source activity (1 = solo). Used to
-- detect "ran with someone". Existing rows default to 1 (solo) until re-synced.
alter table activities add column athlete_count int not null default 1;

-- House pattern: service-role only; RLS on, no policies (denies anon/auth).
alter table user_unlocks enable row level security;

commit;
