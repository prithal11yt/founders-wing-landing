-- Help matching: what each member needs help with and can help others with
-- (shared tag vocabulary, see app/admin/_components/shared.tsx HELP_TAGS), and
-- the intros made between them. Service role only, like the other fw_* tables.
alter table public.fw_crm_members
  add column if not exists needs text[] not null default '{}',
  add column if not exists offers text[] not null default '{}',
  add column if not exists needs_note text,
  add column if not exists offers_note text,
  add column if not exists help_updated_at timestamptz;

create table if not exists public.fw_intros (
  id uuid primary key default gen_random_uuid(),
  need_email text not null,
  helper_email text not null,
  topic text not null,
  reason text,
  status text not null default 'suggested'
    check (status in ('suggested', 'asked_helper', 'connected', 'declined', 'dropped')),
  chat_id text,
  created_by text not null default 'admin',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists fw_intros_need_idx on public.fw_intros (lower(need_email));
create index if not exists fw_intros_helper_idx on public.fw_intros (lower(helper_email));
alter table public.fw_intros enable row level security;
