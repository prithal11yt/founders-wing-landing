-- Renewals pipeline: one row per member per membership cycle (keyed by the
-- expiry date of that cycle). A member whose current expiry is later than a
-- row's cycle_expires has renewed. Service role only, like the other fw_* tables.
create table if not exists public.fw_renewals (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  cycle_expires date not null,
  status text not null default 'not_contacted'
    check (status in ('not_contacted', 'reminded', 'interested', 'said_no')),
  reminded_at timestamptz,
  last_reply_at timestamptz,
  note text,
  updated_at timestamptz not null default now(),
  updated_by text,
  unique (email, cycle_expires)
);
create index if not exists fw_renewals_email_idx on public.fw_renewals (lower(email));
alter table public.fw_renewals enable row level security;
