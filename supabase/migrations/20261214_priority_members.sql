-- Priority members: the serious builders the founder focuses on first.
-- Set on the dashboard (Priority section / member profile) or by Claude after
-- the founder agrees. Broadcasts "to priority members" select priority = true.
alter table public.fw_crm_members
  add column if not exists priority boolean not null default false,
  add column if not exists priority_reason text,
  add column if not exists priority_focus text,
  add column if not exists priority_since date;
create index if not exists fw_crm_members_priority_idx on public.fw_crm_members (priority) where priority;
