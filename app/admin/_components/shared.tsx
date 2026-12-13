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
  lastPaidOn?: string | null
  lastAmountPaise?: number | null
  payments?: number
  renewal?: Renewal
}
export type RenewalStatus = 'not_contacted' | 'reminded' | 'interested' | 'said_no'
export type Renewal = { status: RenewalStatus | string; remindedAt: string | null; lastReplyAt: string | null; note: string | null }
export const inr = (paise: number | null | undefined) => (paise == null ? '—' : `₹${Math.round(paise / 100).toLocaleString('en-IN')}`)
export type Session = { id: string; title: string; call_date: string; topic: string | null; attended: number; invited: number; speakersOnly?: boolean }
export type Outreach = {
  id: string; kind: string; title: string | null; message: string; audience: string | null; category: string | null
  recipients_count: number; replies: number; reactions: number; sent_at: string; session_id: string | null; read: number; replied: number
}
export type Overview = {
  today: string
  nextSession: string
  members: Member[]
  sessions: Session[]
  outreach: Outreach[]
  leads: { total: number; newThisWeek: number; hotUncalled: number }
}

// ── Date helpers (IST) ──
const DAY = 86_400_000
export function daysBetween(fromDay: string, toDay: string): number {
  return Math.round((new Date(toDay + 'T00:00:00Z').getTime() - new Date(fromDay + 'T00:00:00Z').getTime()) / DAY)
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
