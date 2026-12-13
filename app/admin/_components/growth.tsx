'use client'

import { useEffect, useState } from 'react'
import { Card, Chip, Empty, Kpi, SectionTitle, fmtWhen, pct } from './shared'

type Row = { name: string; leads: number; contacted: number; paid: number }
type Growth = {
  window: number | 'all'
  funnel: { applied: number; contacted: number; reached: number; interested: number; paid: number }
  sources: Row[]
  tiers: Row[]
  months: { month: string; leads: number; members: number; revenue: number }[]
  speed: { medianHours: number | null; within48h: number; called: number; lastCallAt: string | null }
  notContacted: number
  hotNotContacted: number
  revenueTotal: number
  paidMembers: number
}

const monthLabel = (m: string) => new Date(m + '-01T00:00:00Z').toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' })
const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`

export function GrowthView({ onUnauthorized, goLeads }: { onUnauthorized: () => void; goLeads: () => void }) {
  const [days, setDays] = useState<'30' | '90' | 'all'>('all')
  const [g, setG] = useState<Growth | null>(null)
  const [err, setErr] = useState('')

  useEffect(() => {
    let live = true
    setErr('')
    fetch(`/api/admin/growth?days=${days}`)
      .then(async r => {
        if (r.status === 401) return onUnauthorized()
        if (!r.ok) throw new Error('Could not load growth data')
        const j = await r.json()
        if (live) setG(j)
      })
      .catch(e => live && setErr(e.message))
    return () => { live = false }
  }, [days, onUnauthorized])

  if (err) return <p className="text-sm text-red-600">{err}</p>
  if (!g) return <p className="text-sm text-neutral-400">Loading growth data…</p>

  const f = g.funnel
  // Drop empty months before the first lead or payment so the charts start where the data does.
  const firstActive = g.months.findIndex(m => m.leads || m.revenue)
  const months = firstActive > 0 ? g.months.slice(firstActive) : g.months
  const steps = [
    { label: 'Applied on the website', n: f.applied },
    { label: 'Contacted (called or messaged)', n: f.contacted },
    { label: 'Reached (picked up / replied)', n: f.reached },
    { label: 'Interested', n: f.interested },
    { label: 'Paid', n: f.paid },
  ]

  return (
    <div>
      <SectionTitle
        title="Growth"
        sub="From website application to paying member. Leads are matched to payments by email."
        right={
          <div className="flex gap-2">
            {(['30', '90', 'all'] as const).map(d => <Chip key={d} active={days === d} onClick={() => setDays(d)}>{d === 'all' ? 'All time' : `Last ${d} days`}</Chip>)}
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Lead → paid" value={pct(f.paid, f.applied)} hint={`${f.paid} of ${f.applied} applicants`} />
        <Kpi label="Never contacted" value={g.notContacted} tone={g.notContacted ? 'warn' : 'default'} hint={`${g.hotNotContacted} of them hot`} onClick={goLeads} />
        <Kpi label="Contacted → paid" value={pct(f.paid, f.contacted)} hint="Conversion once someone talks to them" tone="good" />
        <Kpi label="Revenue, all time" value={rupees(g.revenueTotal)} hint={`${g.paidMembers} paying members`} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
        <Card className="p-5">
          <h2 className="mb-4 text-sm font-semibold text-neutral-900">Funnel</h2>
          <ul className="space-y-3">
            {steps.map((s, i) => (
              <li key={s.label}>
                <div className="mb-1 flex items-baseline justify-between text-sm">
                  <span className="text-neutral-700">{s.label}</span>
                  <span className="tabular-nums text-neutral-900">
                    <span className="font-semibold">{s.n}</span>
                    {i > 0 && <span className="ml-2 text-xs text-neutral-400">{pct(s.n, steps[i - 1].n)} of previous</span>}
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-neutral-100">
                  <div className="h-2.5 rounded-full bg-neutral-800" style={{ width: `${f.applied ? Math.max((s.n / f.applied) * 100, s.n ? 1.5 : 0) : 0}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="p-5">
          <h2 className="mb-1 text-sm font-semibold text-neutral-900">Speed to first call</h2>
          <p className="mb-3 text-xs text-neutral-500">For leads in this period that got a logged call</p>
          {g.speed.called === 0 ? <p className="text-sm text-neutral-400">No logged calls in this period.</p> : (
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between"><dt className="text-neutral-500">Median time to call</dt><dd className="font-medium tabular-nums">{g.speed.medianHours == null ? '—' : g.speed.medianHours < 48 ? `${Math.round(g.speed.medianHours)} h` : `${Math.round(g.speed.medianHours / 24)} days`}</dd></div>
              <div className="flex justify-between"><dt className="text-neutral-500">Called within 48 h</dt><dd className="font-medium tabular-nums">{pct(g.speed.within48h, g.speed.called)}</dd></div>
            </dl>
          )}
          <p className="mt-3 text-xs text-neutral-400">Last logged call: {g.speed.lastCallAt ? fmtWhen(g.speed.lastCallAt) : 'never'}</p>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="mb-3 text-sm font-semibold text-neutral-900">New leads per month</h2>
          <Bars data={months.map(m => ({ label: monthLabel(m.month), value: m.leads, tip: `${m.leads} applicants · ${m.members} new members` }))} />
        </Card>
        <Card className="p-5">
          <h2 className="mb-3 text-sm font-semibold text-neutral-900">Revenue per month</h2>
          <Bars data={months.map(m => ({ label: monthLabel(m.month), value: m.revenue, tip: `${rupees(m.revenue)} · ${m.members} new members` }))} format={rupees} />
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <SplitTable title="By source" rows={g.sources} />
        <SplitTable title="By AI score" rows={g.tiers} capitalize />
      </div>
    </div>
  )
}

function SplitTable({ title, rows, capitalize }: { title: string; rows: Row[]; capitalize?: boolean }) {
  return (
    <Card className="p-5">
      <h2 className="mb-3 text-sm font-semibold text-neutral-900">{title}</h2>
      {rows.length === 0 ? <Empty>No leads in this period.</Empty> : (
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-neutral-400">
            <tr><th className="pb-1.5 font-normal" /><th className="pb-1.5 text-right font-normal">Leads</th><th className="pb-1.5 text-right font-normal">Contacted</th><th className="pb-1.5 text-right font-normal">Paid</th><th className="pb-1.5 text-right font-normal">Lead → paid</th></tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {rows.map(r => (
              <tr key={r.name}>
                <td className={`py-1.5 text-neutral-800 ${capitalize ? 'capitalize' : ''}`}>{r.name}</td>
                <td className="py-1.5 text-right tabular-nums">{r.leads}</td>
                <td className="py-1.5 text-right tabular-nums">{pct(r.contacted, r.leads)}</td>
                <td className="py-1.5 text-right tabular-nums">{r.paid}</td>
                <td className="py-1.5 text-right font-medium tabular-nums">{pct(r.paid, r.leads)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  )
}

/** Single-series vertical bars with a hover tooltip. */
function Bars({ data, format = (n: number) => String(n) }: { data: { label: string; value: number; tip: string }[]; format?: (n: number) => string }) {
  const [hover, setHover] = useState<number | null>(null)
  const H = 120
  const max = Math.max(1, ...data.map(d => d.value))
  const slot = 600 / data.length
  return (
    <div className="relative" onMouseLeave={() => setHover(null)}>
      <svg
        viewBox={`0 0 600 ${H + 18}`}
        className="w-full"
        role="img"
        aria-label="Bar chart by month"
        onMouseMove={e => { const r = e.currentTarget.getBoundingClientRect(); setHover(Math.min(data.length - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * data.length)))) }}
      >
        <line x1="0" x2="600" y1={H - (H - 12)} y2={H - (H - 12)} stroke="#e5e5e5" strokeWidth="1" />
        <text x="2" y={H - (H - 12) + 10} fontSize="9" fill="#a3a3a3">{format(max)}</text>
        <line x1="0" x2="600" y1={H} y2={H} stroke="#d4d4d4" strokeWidth="1" />
        {data.map((d, i) => {
          const bh = (d.value / max) * (H - 12)
          const x = i * slot + slot * 0.2, w = slot * 0.6
          return (
            <g key={d.label + i}>
              {d.value > 0 && <path d={`M${x},${H} v${-Math.max(bh - 4, 0)} q0,-4 4,-4 h${w - 8} q4,0 4,4 v${Math.max(bh - 4, 0)} z`} fill={hover === i ? '#171717' : '#525252'} />}
              <text x={i * slot + slot / 2} y={H + 13} fontSize="9" textAnchor="middle" fill="#a3a3a3">{d.label}</text>
            </g>
          )
        })}
      </svg>
      {hover != null && (
        <div className="pointer-events-none absolute top-0 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs shadow-sm" style={{ left: `min(calc(${(hover / data.length) * 100}% + 8px), calc(100% - 190px))` }}>
          <div className="font-medium text-neutral-900">{data[hover].label}</div>
          <div className="text-neutral-500">{data[hover].tip}</div>
        </div>
      )}
    </div>
  )
}
