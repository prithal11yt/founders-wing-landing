-- Wins board: member wins (first customer, launch, revenue...) found by Claude in
-- the WhatsApp groups or session notes ("suggested") or added by the founder.
-- Service role only, like the other fw_* tables.
create table if not exists public.fw_wins (
  id uuid primary key default gen_random_uuid(),
  member_email text,
  member_name text not null,
  kind text not null default 'milestone'
    check (kind in ('first_customer', 'revenue', 'launch', 'shipped', 'milestone', 'other')),
  title text not null,
  detail text,
  amount_inr integer,
  happened_on date not null default current_date,
  source text not null default 'manual' check (source in ('manual', 'whatsapp', 'session')),
  source_ref text,
  status text not null default 'confirmed' check (status in ('suggested', 'confirmed', 'hidden')),
  testimonial_ok boolean not null default false,
  spotlighted_at timestamptz,
  created_by text not null default 'admin',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists fw_wins_source_ref_uidx on public.fw_wins (source_ref) where source_ref is not null;
create index if not exists fw_wins_happened_idx on public.fw_wins (happened_on desc);
alter table public.fw_wins enable row level security;
