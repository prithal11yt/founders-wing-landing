-- Onboarding checklist. Most steps are worked out from existing data (welcome
-- DM in fw_outreach, group posts in fw_group_daily, fw_attendance, help tags);
-- fw_crm_members.in_group is kept current by Claude's nightly sync, and
-- fw_onboarding_marks holds steps the founder ticked by hand.
alter table public.fw_crm_members
  add column if not exists in_group boolean,
  add column if not exists in_group_checked_at timestamptz;

create table if not exists public.fw_onboarding_marks (
  email text not null,
  step text not null check (step in ('welcome_dm', 'in_group', 'posted', 'profile', 'first_session')),
  done_at timestamptz not null default now(),
  done_by text not null default 'admin',
  primary key (email, step)
);
alter table public.fw_onboarding_marks enable row level security;
