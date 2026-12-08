-- supabase/migrations/0010_santa_dialog.sql
-- Admin-editable categorized Santa dialog lines for Christmas Edition (PIDG-24).
begin;

create table if not exists santa_dialog_settings (
  id text primary key default 'default' check (id = 'default'),
  categories jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by_user_id uuid references users(id) on delete set null
);

create index if not exists santa_dialog_settings_updated_by_idx
  on santa_dialog_settings (updated_by_user_id);

-- House pattern: service-role only; RLS on, no policies (denies anon/auth).
alter table santa_dialog_settings enable row level security;

commit;
