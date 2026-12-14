'use client'

import type React from 'react'

// ── Types returned by /api/admin/overview ──
export type Member = {
  email: string
  name: string
  phone: string
  plan: string | null
  paidOn: string | null
  expires: string | null
  memberNo: number | null
  cohort: 1 | 2 | null
  building: string | null
  stage: string | null
  blocker: string | null
  lastContacted: string | null
  nextFollowUp: string | null
  lastWhatsapp: string | null
  whatsappMsgs30d: number
  sessionsAttended: number
  lastAttended: string | null
  outreach: { sent: number; read: number; replied: number }
  attended45?: number
  onboarding?: { welcomed: boolean; inGroup: boolean | null; posted: boolean; marks: string[] }
  needs?: string[]
  offers?: string[]
  needsNote?: string | null
  offersNote?: string | null
  lastOutreachAt?: string | null
  lastPaidOn?: string | null
  lastAmountPaise?: number | null
  payments?: number
  renewal?: Renewal
  priority?: boolean
  priorityReason?: string | null
  priorityFocus?: string | null
  prioritySince?: string | null
}
// ── Member health (0–100). Keep in step with the definition in ~/founders-wing-ops/CLAUDE.md ──
// Sessions attended in the last 45 days   up to 40  (0 → 0, 1 → 20, 2 → 30, 3+ → 40)
// Last WhatsApp message (groups or DM)    up to 35  (≤7d 35, ≤14d 25, ≤30d 15, older/never 0)
// Replies to Claude's messages            up to 15  (any reply 15; nothing sent yet 8; sent, no reply 0)
// Recent contact or new member            up to 10  (joined in the last 30 days, or contacted in the last 30)
// Tiers: 60+ healthy, 30–59 watch, under 30 at risk.
export type Health = { score: number; tier: 'healthy' | 'watch' | 'at_risk'; parts: { label: string; points: number; max: number; why: string }[] }
export function healthOf(m: Member, today: string): Health {
  const n = m.attended45 ?? 0
  const sessions = n >= 3 ? 40 : n === 2 ? 30 : n === 1 ? 20 : 0
  const wa = m.lastWhatsapp ? daysBetween(m.lastWhatsapp.slice(0, 10), today) : null
  const whatsapp = wa == null ? 0 : wa <= 7 ? 35 : wa <= 14 ? 25 : wa <= 30 ? 15 : 0
  const replies = m.outreach.replied > 0 ? 15 : m.outreach.sent === 0 ? 8 : 0
  const joinedDays = m.paidOn ? daysBetween(m.paidOn, today) : 999
  const lastTouch = [m.lastContacted, m.lastOutreachAt?.slice(0, 10)].filter(Boolean).sort().pop()
  const touched = lastTouch ? daysBetween(lastTouch, today) <= 30 : false
  const contact = joinedDays <= 30 || touched ? 10 : 0
  const score = sessions + whatsapp + replies + contact
  return {
    score,
    tier: score >= 60 ? 'healthy' : score >= 30 ? 'watch' : 'at_risk',
    parts: [
      { label: 'Sessions', points: sessions, max: 40, why: `${n} in the last 45 days` },
      { label: 'WhatsApp', points: whatsapp, max: 35, why: wa == null ? 'no message seen yet' : `last message ${wa}d ago` },
      { label: 'Replies', points: replies, max: 15, why: m.outreach.sent === 0 ? 'nothing sent yet' : `${m.outreach.replied} of ${m.outreach.sent} replied` },
      { label: 'Contact', points: contact, max: 10, why: joinedDays <= 30 ? 'new member' : touched ? 'contacted in the last 30 days' : 'no contact in 30+ days' },
    ],
  }
}
// ── Onboarding checklist. Auto-ticked from data where possible; the founder can tick the rest. ──
export const ONBOARDING_STEPS = [
  { key: 'welcome_dm', label: 'Welcome DM', next: 'Send a welcome DM (/onboard)' },
  { key: 'in_group', label: 'In the group', next: 'Add them to the cohort WhatsApp group' },
  { key: 'posted', label: 'Posted intro', next: 'Nudge them to post an intro in the group' },
  { key: 'profile', label: 'Profile', next: 'Ask what they are building and need (/match)' },
  { key: 'first_session', label: 'First session', next: 'Invite them to the next live session' },
] as const
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number]['key']
export function onboardingOf(m: Member) {
  const o = m.onboarding
  const marks = new Set(o?.marks ?? [])
  const auto: Record<OnboardingStep, boolean> = {
    welcome_dm: !!o?.welcomed,
    in_group: o?.inGroup === true,
    posted: !!o?.posted,
    profile: !!m.building || (m.needs ?? []).length > 0 || (m.offers ?? []).length > 0,
    first_session: m.sessionsAttended > 0,
  }
  const steps = ONBOARDING_STEPS.map(s => ({ ...s, auto: auto[s.key], manual: marks.has(s.key), done: auto[s.key] || marks.has(s.key) }))
  const done = steps.filter(s => s.done).length
  return { steps, done, total: steps.length, next: steps.find(s => !s.done) ?? null }
}

export const TIER_LABEL ={ healthy: 'Healthy', watch: 'Watch', at_risk: 'At risk' } as const
export const TIER_TONE = { healthy: 'green', watch: 'amber', at_risk: 'red' } as const

export type RenewalStatus ='not_contacted' | 'reminded' | 'interested' | 'said_no'
export type Renewal = { status: RenewalStatus | string; remindedAt: string | null; lastReplyAt: string | null; note: string | null }
export const inr = (paise: number | null | undefined) => (paise == null ? '—' : `₹${Math.round(paise / 100).toLocaleString('en-IN')}`)
export type Session = { id: string; title: string; call_date: string; topic: string | null; attended: number; invited: number; speakersOnly?: boolean }
export type Outreach = {
  id: string; kind: string; title: string | null; message: string; audience: string | null; category: string | null
  recipients_count: number; replies: number; reactions: number; sent_at: string; session_id: string | null; read: number; replied: number
}
export type Win = {
  id: string; member_email: string | null; member_name: string; kind: string; title: string; detail: string | null
  amount_inr: number | null; happened_on: string; source: string; source_ref: string | null; status: 'suggested' | 'confirmed' | 'hidden' | string
  testimonial_ok: boolean; spotlighted_at: string | null; created_at: string
}
export const WIN_KIND: Record<string, { label: string; emoji: string }> = {
  first_customer: { label: 'First customer', emoji: '🎯' },
  revenue: { label: 'Revenue', emoji: '💰' },
  launch: { label: 'Launch', emoji: '🚀' },
  shipped: { label: 'Shipped', emoji: '📦' },
  milestone: { label: 'Milestone', emoji: '🏁' },
  other: { label: 'Other', emoji: '✨' },
}
export type Intro = { id: string; need_email: string; helper_email: string; topic: string; reason: string | null; status: string; chat_id: string | null; created_at: string; updated_at: string }
export type GroupDay = { day: string; chat_id: string; chat_name: string | null; messages: number; member_messages: number; founder_messages: number; sender_emails: string[]; other_senders: number }
export type Question = { id: string; chat_id: string; chat_name: string | null; message_id: string; sender_email: string | null; sender_name: string | null; question: string; asked_at: string; status: string; answered_at: string | null; answered_by: string | null }
export type Overview = {
  today: string
  nextSession: string
  members: Member[]
  sessions: Session[]
  outreach: Outreach[]
  wins?: Win[]
  intros?: Intro[]
  groupDaily?: GroupDay[]
  questions?: Question[]
  leads: { total: number; newThisWeek: number; hotUncalled: number }
}

export type PriorityFields = { priority?: boolean; priorityReason?: string; priorityFocus?: string }

/** PATCH a member's priority fields; returns the saved values or null on failure. */
export async function savePriority(email: string, fields: PriorityFields, onUnauthorized: () => void): Promise<Partial<Member> | null> {
  const r = await fetch('/api/admin/member', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, ...fields }) })
  if (r.status === 401) { onUnauthorized(); return null }
  const j = await r.json()
  if (!r.ok) { alert(j.error || 'Save failed'); return null }
  return { priority: j.priority, priorityReason: j.priorityReason, priorityFocus: j.priorityFocus, prioritySince: j.prioritySince }
}

// ── Date helpers (IST) ──
const DAY = 86_400_000
export function daysBetween(fromDay: string, toDay: string): number {
  return Math.round((new Date(toDay + 'T00:00:00Z').getTime() - new Date(fromDay + 'T00:00:00Z').getTime()) / DAY)
}
export function addDay(day: string, n: number): string {
  return new Date(new Date(day + 'T00:00:00Z').getTime() + n * DAY).toISOString().slice(0, 10)
}
export function fmtDay(day: string | null | undefined): string {
  if (!day) return '—'
  return new Date(day.slice(0, 10) + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })
}
export function fmtWhen(ts: string | null | undefined): string {
  if (!ts) return '—'
  return new Date(ts).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })
}
export const pct = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)}%` : '—')

/** Days since the member last did anything we can see (WhatsApp message or session). */
export function daysQuiet(m: Member, today: string): number | null {
  const last = [m.lastWhatsapp?.slice(0, 10), m.lastAttended].filter(Boolean).sort().pop()
  return last ? daysBetween(last, today) : null
}

export function phoneDisplay(p: string): string {
  if (p.startsWith('91') && p.length === 12) return `+91 ${p.slice(2, 7)} ${p.slice(7)}`
  return p ? `+${p}` : '—'
}

// ── Small UI primitives ──
export function Card({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={`rounded-xl border border-neutral-200 bg-white ${className}`}>{children}</div>
}

export function Kpi({ label, value, hint, tone = 'default', onClick }: { label: string; value: React.ReactNode; hint?: string; tone?: 'default' | 'warn' | 'good'; onClick?: () => void }) {
  const toneCls = tone === 'warn' ? 'text-amber-600' : tone === 'good' ? 'text-emerald-600' : 'text-neutral-900'
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag onClick={onClick} className={`rounded-xl border border-neutral-200 bg-white p-4 text-left ${onClick ? 'transition hover:border-neutral-400' : ''}`}>
      <div className="text-xs font-medium text-neutral-500">{label}</div>
      <div className={`mt-1 text-2xl font-semibold tabular-nums ${toneCls}`}>{value}</div>
      {hint && <div className="mt-1 text-xs text-neutral-400">{hint}</div>}
    </Tag>
  )
}

export function Chip({ active, onClick, children, count }: { active: boolean; onClick: () => void; children: React.ReactNode; count?: number }) {
  return (
    <button
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${active ? 'border-neutral-900 bg-neutral-900 text-white' : 'border-neutral-200 bg-white text-neutral-600 hover:border-neutral-400'}`}
    >
      {children}
      {count != null && <span className={active ? 'text-neutral-300' : 'text-neutral-400'}>{count}</span>}
    </button>
  )
}

export function Badge({ children, tone = 'neutral' }: { children: React.ReactNode; tone?: 'neutral' | 'green' | 'amber' | 'red' | 'blue' | 'violet' }) {
  const map = {
    neutral: 'bg-neutral-100 text-neutral-600',
    green: 'bg-emerald-50 text-emerald-700',
    amber: 'bg-amber-50 text-amber-700',
    red: 'bg-red-50 text-red-700',
    blue: 'bg-sky-50 text-sky-700',
    violet: 'bg-violet-50 text-violet-700',
  }
  return <span className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-medium ${map[tone]}`}>{children}</span>
}

export function SectionTitle({ title, sub, right }: { title: string; sub?: string; right?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold text-neutral-900">{title}</h1>
        {sub && <p className="mt-0.5 text-sm text-neutral-500">{sub}</p>}
      </div>
      {right}
    </div>
  )
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="rounded-xl border border-dashed border-neutral-200 p-8 text-center text-sm text-neutral-400">{children}</div>
}

export const KIND_LABEL: Record<string, string> = {
  dm: 'DM', broadcast: 'Broadcast', group_post: 'Group post', invite: 'Invite', reminder: 'Reminder', nudge: 'Nudge', other: 'Other',
}
