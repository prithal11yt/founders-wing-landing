'use client'

import { useMemo, useState } from 'react'
import { Badge, Card, Chip, Empty, Kpi, SectionTitle, daysBetween, daysQuiet, fmtDay, fmtWhen, inr, type Member, type Renewal, type RenewalStatus } from './shared'

const COLUMNS: { key: RenewalStatus; label: string; hint: string }[] = [
  { key: 'not_contacted', label: 'Not contacted', hint: 'No reminder sent yet' },
  { key: 'reminded', label: 'Reminded', hint: 'Waiting for a reply' },
  { key: 'interested', label: 'Said yes', hint: 'Will renew; send the link' },
  { key: 'said_no', label: 'Said no', hint: 'Not renewing this time' },
]

type Window = 14 | 30 | 60 | 'expired'

export function Renewals({ members, today, onChange, onUnauthorized }: {
  members: Member[]; today: string; onChange: (email: string, renewal: Renewal) => void; onUnauthorized: () => void
}) {
  const [win, setWin] = useState<Window>(30)
  const [saving, setSaving] = useState<string | null>(null)

  const left = (m: Member) => (m.expires ? daysBetween(today, m.expires) : null)
  const inWindow = (m: Member, w: Window) => {
    const d = left(m)
    if (d == null) return false
    return w === 'expired' ? d < 0 : d >= 0 && d <= w
  }
  const due = useMemo(() => members.filter(m => inWindow(m, win)).sort((a, b) => (left(a) ?? 0) - (left(b) ?? 0)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [members, win, today])
  // Renewed = paid more than once, with the latest payment in the last 60 days.
  const renewed = members.filter(m => (m.payments ?? 0) > 1 && m.lastPaidOn && daysBetween(m.lastPaidOn, today) <= 60)

  const due30 = members.filter(m => inWindow(m, 30))
  const atRisk = due30.filter(m => m.renewal?.status !== 'said_no').reduce((s, m) => s + (m.lastAmountPaise ?? 0), 0)
  const count = (st: RenewalStatus) => due30.filter(m => (m.renewal?.status ?? 'not_contacted') === st).length

  async function setStatus(m: Member, status: RenewalStatus) {
    if (!m.expires) return
    setSaving(m.email)
    try {
      const r = await fetch('/api/admin/renewal', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: m.email, expires: m.expires, status }) })
      if (r.status === 401) return onUnauthorized()
      const j = await r.json()
      if (!r.ok) throw new Error(j.error || 'Save failed')
      onChange(m.email, j.renewal)
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Save failed')
    } finally {
      setSaving(null)
    }
  }

  return (
    <div>
      <SectionTitle title="Renewals" sub="No auto-renewal: every member has to pay again. Ask Claude to /renew to draft and send reminders." />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi label="Due in 30 days" value={due30.length} tone={due30.length ? 'warn' : 'default'} />
        <Kpi label="₹ at risk" value={inr(atRisk)} hint="Based on what they paid last" />
        <Kpi label="Not contacted" value={count('not_contacted')} tone={count('not_contacted') ? 'warn' : 'default'} />
        <Kpi label="Said yes" value={count('interested')} tone={count('interested') ? 'good' : 'default'} />
        <Kpi label="Renewed (60 days)" value={renewed.length} tone={renewed.length ? 'good' : 'default'} />
      </div>

      <div className="mb-3 mt-6 flex flex-wrap gap-2">
        {([14, 30, 60, 'expired'] as Window[]).map(w => (
          <Chip key={String(w)} active={win === w} onClick={() => setWin(w)} count={members.filter(m => inWindow(m, w)).length}>
            {w === 'expired' ? 'Expired' : `Next ${w} days`}
          </Chip>
        ))}
      </div>

      {due.length === 0 ? <Empty>Nobody in this window.</Empty> : (
        <div className="grid gap-3 lg:grid-cols-4">
          {COLUMNS.map(col => {
            const cards = due.filter(m => (m.renewal?.status ?? 'not_contacted') === col.key)
            return (
              <div key={col.key} className="rounded-xl bg-neutral-100/70 p-2">
                <div className="mb-2 px-1.5 pt-1">
                  <div className="flex items-center justify-between text-sm font-semibold text-neutral-800">{col.label}<span className="text-xs font-normal text-neutral-400">{cards.length}</span></div>
                  <div className="text-[11px] text-neutral-400">{col.hint}</div>
                </div>
                <div className="space-y-2">
                  {cards.map(m => {
                    const d = left(m) ?? 0
                    const q = daysQuiet(m, today)
                    return (
                      <Card key={m.email} className="p-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="truncate text-sm font-medium text-neutral-900">{m.name}</div>
                            <div className="text-xs text-neutral-400">C{m.cohort} · {m.plan ?? '—'} · {inr(m.lastAmountPaise)}</div>
                          </div>
                          <Badge tone={d < 0 ? 'red' : d <= 7 ? 'red' : d <= 14 ? 'amber' : 'neutral'}>{d < 0 ? `${-d}d ago` : d === 0 ? 'today' : `${d}d`}</Badge>
                        </div>
                        <div className="mt-2 text-xs text-neutral-500">
                          Expires {fmtDay(m.expires)} · {m.sessionsAttended} sessions · {q == null ? 'not seen' : `active ${q}d ago`}
                        </div>
                        {m.renewal?.remindedAt && <div className="mt-1 text-xs text-neutral-400">Reminded {fmtWhen(m.renewal.remindedAt)}{m.renewal.lastReplyAt ? ` · replied ${fmtWhen(m.renewal.lastReplyAt)}` : ''}</div>}
                        {m.renewal?.note && <div className="mt-1 text-xs italic text-neutral-500">{m.renewal.note}</div>}
                        <select
                          value={m.renewal?.status ?? 'not_contacted'}
                          disabled={saving === m.email}
                          onChange={e => setStatus(m, e.target.value as RenewalStatus)}
                          className="mt-2 w-full rounded-md border border-neutral-200 bg-white px-2 py-1 text-xs text-neutral-700"
                        >
                          {COLUMNS.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
                        </select>
                      </Card>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {renewed.length > 0 && (
        <Card className="mt-6 p-5">
          <h2 className="mb-2 text-sm font-semibold text-neutral-900">Renewed in the last 60 days</h2>
          <ul className="divide-y divide-neutral-100 text-sm">
            {renewed.map(m => <li key={m.email} className="flex justify-between py-1.5"><span>{m.name}</span><span className="text-neutral-500">{inr(m.lastAmountPaise)} · {fmtDay(m.lastPaidOn)}</span></li>)}
          </ul>
        </Card>
      )}
    </div>
  )
}
