-- Group pulse: daily activity per WhatsApp group and member questions that
-- nobody answered, filled by Claude's nightly sync from Periskope.
-- Service role only, like the other fw_* tables.
create table if not exists public.fw_group_daily (
  day date not null,
  chat_id text not null,
  chat_name text,
  messages integer not null default 0,
  member_messages integer not null default 0,
  founder_messages integer not null default 0,
  sender_emails text[] not null default '{}',  -- active members who posted that day
  other_senders integer not null default 0,     -- senders not matched to a member
  synced_at timestamptz not null default now(),
  primary key (day, chat_id)
);

create table if not exists public.fw_group_questions (
  id uuid primary key default gen_random_uuid(),
  chat_id text not null,
  chat_name text,
  message_id text not null unique,
  sender_email text,
  sender_name text,
  question text not null,
  asked_at timestamptz not null,
  status text not null default 'open' check (status in ('open', 'answered', 'dismissed')),
  answered_at timestamptz,
  answered_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists fw_group_questions_status_idx on public.fw_group_questions (status, asked_at desc);

alter table public.fw_group_daily enable row level security;
alter table public.fw_group_questions enable row level security;
