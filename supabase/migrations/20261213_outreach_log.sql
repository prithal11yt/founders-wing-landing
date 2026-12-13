-- Founder dashboard: log of everything sent to members through WhatsApp
-- (Periskope), written by Claude, and the per-recipient delivery state.
-- Service role only (RLS on, no policies), like the other fw_* tables.

create table if not exists public.fw_outreach (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'dm'
    check (kind in ('dm', 'broadcast', 'group_post', 'invite', 'reminder', 'nudge', 'other')),
  title text,
  message text not null,
  audience text,                 -- e.g. 'all members', 'Cohort ONE', 'quiet 14d+'
  category text,                 -- for group posts: poll, learning, question, win, resource, announcement, reminder, other
  chat_id text,                  -- group chat id for group posts
  message_id text,               -- WhatsApp message id for group posts
  session_id uuid references public.fw_calls(id) on delete set null,
  recipients_count integer not null default 0,
  replies integer not null default 0,
  reactions integer not null default 0,
  sent_at timestamptz not null default now(),
  synced_at timestamptz,
  created_by text not null default 'claude',
  meta jsonb not null default '{}'::jsonb
);
create index if not exists fw_outreach_sent_at_idx on public.fw_outreach (sent_at desc);

create table if not exists public.fw_outreach_recipients (
  id uuid primary key default gen_random_uuid(),
  outreach_id uuid not null references public.fw_outreach(id) on delete cascade,
  member_email text,
  phone text not null,
  message_id text,
  status text not null default 'sent'
    check (status in ('queued', 'sent', 'delivered', 'read', 'replied', 'failed')),
  read_at timestamptz,
  replied_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists fw_outreach_recipients_outreach_idx on public.fw_outreach_recipients (outreach_id);
create index if not exists fw_outreach_recipients_email_idx on public.fw_outreach_recipients (lower(member_email));

-- WhatsApp activity per member, filled by the sync.
alter table public.fw_crm_members
  add column if not exists last_whatsapp_at timestamptz,
  add column if not exists whatsapp_msgs_30d integer not null default 0;

alter table public.fw_outreach enable row level security;
alter table public.fw_outreach_recipients enable row level security;
