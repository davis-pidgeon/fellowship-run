-- supabase/migrations/0011_unlock_seen.sql
-- Track whether a user has seen each unlock reveal modal (for auto-synced & retroactive unlocks).
begin;

alter table user_unlocks
  add column if not exists seen_at timestamptz null;

-- Backfill historical unlocks so existing users don't get old reveal popups.
update user_unlocks
  set seen_at = unlocked_at
  where seen_at is null;

commit;
