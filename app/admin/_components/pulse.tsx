'use client'

import { useMemo, useState } from 'react'
import { Check, X } from 'lucide-react'
import { Card, Empty, Kpi, SectionTitle, addDay, daysBetween, fmtDay, fmtWhen, pct, type GroupDay, type Member, type Question } from './shared'

export function Pulse({ days, questions, members, today, onQuestion, onUnauthorized }: {
  days: GroupDay[]; questions: Question[]; members: Member[]; today: string; onQuestion: (q: Question) => void; onUnauthorized: () => void
}) {
  const [hover, setHover] = useState<number | null>(null)
  const names = useMemo(() => new Map(members.map(m => [m.email.toLowerCase(), m.name])), [members])

  // Totals per calendar day across groups, for the last 30 days (zero-filled).
  const series = useMemo(() => {
    const byDay = new Map<string, { total: number; members: number; founder: number; senders: Set<string>; groups: Map<string, number> }>()
    for (const d of days) {
      const e = byDay.get(d.day) ?? { total: 0, members: 0, founder: 0, senders: new Set<string>(), groups: new Map() }
      e.total += d.messages; e.members += d.member_messages; e.founder += d.founder_messages
      d.sender_emails.forEach(s => e.senders.add(s.toLowerCase()))
      e.groups.set(d.chat_name ?? d.chat_id, (e.groups.get(d.chat_name ?? d.chat_id) ?? 0) + d.messages)
      byDay.set(d.day, e)
    }
    return Array.from({ length: 30 }, (_, i) => {
      const day = addDay(today, i - 29)
      const e = byDay.get(day)
      return { day, total: e?.total ?? 0, members: e?.members ?? 0, founder: e?.founder ?? 0, active: e?.senders.size ?? 0, groups: e ? [...e.groups.entries()] : [] }
    })
  }, [days, today])

  const windowStats = (from: number, to: number) => {
    const ds = days.filter(d => { const n = daysBetween(d.day, today); return n >= from && n <= to })
    const senders = new Set(ds.flatMap(d => d.sender_emails.map(s => s.toLowerCase())))
    return { messages: ds.reduce((s, d) => s + d.messages, 0), founder: ds.reduce((s, d) => s + d.founder_messages, 0), senders }
  }
  const w7 = windowStats(0, 6), prev7 = windowStats(7, 13), w30 = windowStats(0, 29)
  const delta = prev7.messages ? Math.round(((w7.messages - prev7.messages) / prev7.messages) * 100) : null
  const open = questions.filter(q => q.status === 'open')

  // Most active members: number of days they posted in the last 30.
  const activeDays = useMemo(() => {
    const m = new Map<string, number>()
    for (const d of days) if (daysBetween(d.day, today) <= 29) for (const s of new Set(d.sender_emails.map(x => x.toLowerCase()))) m.set(s, (m.get(s) ?? 0) + 1)
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)
  }, [days, today])

  const byGroup = useMemo(() => {
    const m = new Map<string, { messages: number; senders: Set<string> }>()
    for (const d of days) {
      if (daysBetween(d.day, today) > 29) continue
      const k = d.chat_name ?? d.chat_id
      const e = m.get(k) ?? { messages: 0, senders: new Set<string>() }
      e.messages += d.messages; d.sender_emails.forEach(s => e.senders.add(s.toLowerCase()))
      m.set(k, e)
    }
    return [...m.entries()].sort((a, b) => b[1].messages - a[1].messages)
  }, [days, today])

  async function setStatus(q: Question, status: string) {
    const r = await fetch('/api/admin/questions', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: q.id, status }) })
    if (r.status === 401) return onUnauthorized()
    const j = await r.json()
    if (!r.ok) return alert(j.error || 'Save failed')
    onQuestion(j.question)
  }

  const max = Math.max(1, ...series.map(s => s.total))
  const H = 140
  const h = hover != null ? series[hover] : null

  if (days.length === 0 && questions.length === 0) {
    return (
      <div>
        <SectionTitle title="Group pulse" />
        <Empty>No group activity synced yet. It fills in from Claude's nightly sync (or ask Claude to /sync).</Empty>
      </div>
    )
  }

  return (
    <div>
      <SectionTitle title="Group pulse" sub="WhatsApp group activity, synced nightly by Claude from Cohort ONE, Cohort TWO and announcements." />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Messages, last 7 days" value={w7.messages} hint={delta == null ? undefined : `${delta >= 0 ? '+' : ''}${delta}% vs the week before`} tone={delta != null && delta < -20 ? 'warn' : 'default'} />
        <Kpi label="Members who posted, 7 days" value={w7.senders.size} hint={`${pct(w30.senders.size, members.length)} posted in 30 days`} />
        <Kpi label="Unanswered questions" value={open.length} tone={open.length ? 'warn' : 'default'} />
        <Kpi label="Your share of messages" value={pct(w30.founder, w30.messages)} hint="Last 30 days. Lower means members carry the chat" />
      </div>

      <Card className="mt-6 p-5">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="text-sm font-semibold text-neutral-900">Messages per day</h2>
          <span className="text-xs text-neutral-400">Last 30 days, all groups</span>
        </div>
        <div className="relative" onMouseLeave={() => setHover(null)}>
          <svg
            viewBox={`0 0 600 ${H + 20}`}
            className="w-full"
            role="img"
            aria-label="Messages per day for the last 30 days"
            onMouseMove={e => {
              const r = e.currentTarget.getBoundingClientRect()
              const i = Math.floor(((e.clientX - r.left) / r.width) * series.length)
              setHover(Math.min(series.length - 1, Math.max(0, i)))
            }}
          >
            {[0.5, 1].map(f => (
              <g key={f}>
                <line x1="0" x2="600" y1={H - (H - 12) * f} y2={H - (H - 12) * f} stroke="#e5e5e5" strokeWidth="1" />
                <text x="2" y={H - (H - 12) * f + 10} fontSize="9" fill="#a3a3a3">{Math.round(max * f)}</text>
              </g>
            ))}
            <line x1="0" x2="600" y1={H} y2={H} stroke="#d4d4d4" strokeWidth="1" />
            {series.map((s, i) => {
              const slot = 600 / series.length
              const bh = (s.total / max) * (H - 12)
              const x = i * slot + 1, w = slot - 2
              return (
                <g key={s.day}>
                  <rect x={i * slot} y="0" width={slot} height={H} fill="transparent" />
                  {s.total > 0 && <path d={`M${x},${H} v${-Math.max(bh - 4, 0)} q0,-4 4,-4 h${w - 8} q4,0 4,4 v${Math.max(bh - 4, 0)} z`} fill={hover === i ? '#171717' : '#525252'} />}
                  {(series.length - 1 - i) % 7 === 0 && <text x={i * slot + slot / 2} y={H + 13} fontSize="9" textAnchor="middle" fill="#a3a3a3">{fmtDay(s.day)}</text>}
                </g>
              )
            })}
          </svg>
          {h && (
            <div className="pointer-events-none absolute top-0 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs shadow-sm" style={{ left: `min(calc(${((hover ?? 0) / series.length) * 100}% + 8px), calc(100% - 180px))` }}>
              <div className="font-medium text-neutral-900">{fmtDay(h.day)} · {h.total} messages</div>
              <div className="text-neutral-500">Members {h.members} · You {h.founder} · {h.active} members posted</div>
              {h.groups.map(([g, n]) => <div key={g} className="text-neutral-400">{g}: {n}</div>)}
            </div>
          )}
        </div>
      </Card>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
        <Card className="p-5">
          <h2 className="text-sm font-semibold text-neutral-900">Unanswered questions</h2>
          <p className="mb-3 text-xs text-neutral-500">Member questions in the groups that nobody replied to</p>
          {open.length === 0 ? <Empty>Every question got an answer.</Empty> : (
            <ul className="divide-y divide-neutral-100">
              {open.map(q => (
                <li key={q.id} className="py-3">
                  <div className="flex items-center justify-between gap-3 text-xs text-neutral-400">
                    <span><span className="font-medium text-neutral-700">{q.sender_name ?? 'Member'}</span> · {q.chat_name ?? 'group'} · {fmtWhen(q.asked_at)}</span>
                    <span className={daysBetween(q.asked_at.slice(0, 10), today) >= 2 ? 'text-red-600' : ''}>{daysBetween(q.asked_at.slice(0, 10), today)}d</span>
                  </div>
                  <p className="mt-1 text-sm text-neutral-700">{q.question}</p>
                  <div className="mt-2 flex gap-2">
                    <button onClick={() => setStatus(q, 'answered')} className="inline-flex items-center gap-1 rounded-md border border-neutral-200 px-2 py-1 text-xs text-neutral-600 hover:border-neutral-400"><Check className="h-3.5 w-3.5" />Answered</button>
                    <button onClick={() => setStatus(q, 'dismissed')} className="inline-flex items-center gap-1 rounded-md border border-neutral-200 px-2 py-1 text-xs text-neutral-600 hover:border-neutral-400"><X className="h-3.5 w-3.5" />Not a question</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="space-y-6">
          <Card className="p-5">
            <h2 className="mb-1 text-sm font-semibold text-neutral-900">Most active members</h2>
            <p className="mb-3 text-xs text-neutral-500">Days they posted, last 30</p>
            {activeDays.length === 0 ? <p className="text-sm text-neutral-400">No member posts yet.</p> : (
              <ul className="space-y-1.5 text-sm">
                {activeDays.map(([e, n]) => (
                  <li key={e} className="flex justify-between"><span className="text-neutral-800">{names.get(e) ?? e}</span><span className="tabular-nums text-neutral-500">{n}d</span></li>
                ))}
              </ul>
            )}
          </Card>
          <Card className="p-5">
            <h2 className="mb-3 text-sm font-semibold text-neutral-900">By group, last 30 days</h2>
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-neutral-400"><tr><th className="pb-1 font-normal">Group</th><th className="pb-1 text-right font-normal">Msgs</th><th className="pb-1 text-right font-normal">Members</th></tr></thead>
              <tbody>
                {byGroup.map(([g, s]) => <tr key={g}><td className="py-1 text-neutral-800">{g.replace('Founders Wing ', '')}</td><td className="py-1 text-right tabular-nums">{s.messages}</td><td className="py-1 text-right tabular-nums">{s.senders.size}</td></tr>)}
              </tbody>
            </table>
          </Card>
        </div>
      </div>
    </div>
  )
}
