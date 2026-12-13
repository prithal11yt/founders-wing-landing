'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Download, Search, Sparkles, Star, X } from 'lucide-react'
import { Badge, Card, Chip, Empty, SectionTitle, fmtDay } from './shared'

type Lead = {
  id: number
  created_at: string
  full_name: string
  email: string
  whatsapp?: string
  what_building: string
  join_reason: string
  heard_from: string
  status?: string
  call_status?: string
  starred?: boolean
  notes?: string
  ai_score?: number | null
  ai_tier?: string | null
  ai_reason?: string | null
}

const CALL_STATUSES = [
  ['not_called', 'Not called'], ['no_answer', 'No answer'], ['callback', 'Callback'], ['not_interested', 'Not interested'],
  ['less_convinced', 'Less convinced'], ['interested', 'Interested'], ['very_convinced', 'Very convinced'], ['converted', 'Converted'],
] as const
const STATUSES = ['new', 'reviewed', 'shortlisted', 'rejected'] as const
const TIER_TONE: Record<string, 'amber' | 'green' | 'neutral' | 'red'> = { hot: 'amber', warm: 'green', cold: 'neutral', junk: 'red' }

type Filter = 'all' | 'hot' | 'warm' | 'new' | 'callback' | 'starred'

export function Leads({ onUnauthorized }: { onUnauthorized: () => void }) {
  const [leads, setLeads] = useState<Lead[] | null>(null)
  const [filter, setFilter] = useState<Filter>('hot')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<Lead | null>(null)
  const [scoring, setScoring] = useState(false)

  const load = useCallback(async () => {
    const r = await fetch('/api/leads/data')
    if (r.status === 401) return onUnauthorized()
    if (r.ok) setLeads(await r.json())
  }, [onUnauthorized])
  useEffect(() => { load() }, [load])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(null) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  async function update(id: number, field: string, value: string | boolean) {
    const r = await fetch('/api/leads/update', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, field, value }) })
    if (r.status === 401) return onUnauthorized()
    if (!r.ok) { const e = await r.json().catch(() => ({})); alert(`Save failed: ${e.error || r.status}`); return }
    setLeads(prev => prev?.map(l => (l.id === id ? { ...l, [field]: value } : l)) ?? prev)
    setOpen(prev => (prev && prev.id === id ? { ...prev, [field]: value } : prev))
  }

  async function score() {
    setScoring(true)
    try {
      const r = await fetch('/api/leads/qualify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
      const j = await r.json()
      if (!r.ok) throw new Error(j.error || 'Failed')
      alert(`Scored ${j.scored ?? 0} lead(s)`)
      load()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Scoring failed')
    } finally {
      setScoring(false)
    }
  }

  // Leads who already paid show up as members, not here.
  const open_ = useMemo(() => (leads ?? []).filter(l => l.call_status !== 'converted'), [leads])
  const tests: Record<Filter, (l: Lead) => boolean> = {
    all: () => true,
    hot: l => l.ai_tier === 'hot',
    warm: l => l.ai_tier === 'warm',
    new: l => (l.status || 'new') === 'new',
    callback: l => l.call_status === 'callback',
    starred: l => !!l.starred,
  }
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase()
    return open_.filter(tests[filter]).filter(l => !s || [l.full_name, l.email, l.whatsapp, l.what_building, l.heard_from].join(' ').toLowerCase().includes(s))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open_, filter, q])

  function exportCSV() {
    const head = ['Date', 'Name', 'Email', 'WhatsApp', 'Building', 'Goal', 'Source', 'Status', 'Call status', 'AI tier', 'AI score', 'Notes']
    const body = rows.map(l => [l.created_at, l.full_name, l.email, l.whatsapp ?? '', l.what_building, l.join_reason, l.heard_from, l.status ?? 'new', l.call_status ?? 'not_called', l.ai_tier ?? '', l.ai_score ?? '', l.notes ?? '']
      .map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([[head.join(','), ...body].join('\n')], { type: 'text/csv' }))
    a.download = `fw-leads-${filter}-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
  }

  if (!leads) return <p className="text-sm text-neutral-400">Loading leads…</p>

  return (
    <div>
      <SectionTitle
        title="Leads"
        sub={`${open_.length} applicants from the website form`}
        right={
          <div className="flex gap-2">
            <button onClick={score} disabled={scoring} className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-sm font-medium text-neutral-700 hover:border-neutral-400 disabled:opacity-50"><Sparkles className="h-4 w-4" />{scoring ? 'Scoring…' : 'Score new'}</button>
            <button onClick={exportCSV} className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-sm font-medium text-neutral-700 hover:border-neutral-400"><Download className="h-4 w-4" />CSV</button>
          </div>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {(['hot', 'warm', 'new', 'callback', 'starred', 'all'] as Filter[]).map(f => (
          <Chip key={f} active={filter === f} onClick={() => setFilter(f)} count={open_.filter(tests[f]).length}>{f === 'all' ? 'All' : f[0].toUpperCase() + f.slice(1)}</Chip>
        ))}
        <div className="relative ml-auto">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-neutral-400" />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search leads…" className="w-64 rounded-lg border border-neutral-200 bg-white py-1.5 pl-8 pr-3 text-sm outline-none focus:border-neutral-400" />
        </div>
      </div>

      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-neutral-200 text-left text-xs font-medium text-neutral-500">
            <tr>
              <th className="px-4 py-2.5">Name</th>
              <th className="px-3 py-2.5">Applied</th>
              <th className="px-3 py-2.5">AI</th>
              <th className="px-3 py-2.5">Building</th>
              <th className="px-3 py-2.5">Call status</th>
              <th className="px-3 py-2.5">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {rows.slice(0, 300).map(l => (
              <tr key={l.id} onClick={() => setOpen(l)} className="cursor-pointer hover:bg-neutral-50">
                <td className="px-4 py-2.5">
                  <div className="flex items-center gap-1.5 font-medium text-neutral-900">{l.starred && <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />}{l.full_name}</div>
                  <div className="text-xs text-neutral-400">{l.heard_from}</div>
                </td>
                <td className="px-3 py-2.5 text-neutral-600">{fmtDay(l.created_at)}</td>
                <td className="px-3 py-2.5">{l.ai_tier ? <Badge tone={TIER_TONE[l.ai_tier] ?? 'neutral'}>{l.ai_tier}{l.ai_score != null ? ` ${l.ai_score}` : ''}</Badge> : <span className="text-neutral-300">—</span>}</td>
                <td className="max-w-[260px] truncate px-3 py-2.5 text-neutral-500">{l.what_building}</td>
                <td className="px-3 py-2.5 text-neutral-600" onClick={e => e.stopPropagation()}>
                  <select value={l.call_status || 'not_called'} onChange={e => update(l.id, 'call_status', e.target.value)} className="rounded-md border border-neutral-200 bg-white px-1.5 py-1 text-xs">
                    {CALL_STATUSES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
                  </select>
                </td>
                <td className="px-3 py-2.5 capitalize text-neutral-600">{l.status || 'new'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <div className="p-6"><Empty>No leads match.</Empty></div>}
        {rows.length > 300 && <p className="p-3 text-center text-xs text-neutral-400">Showing 300 of {rows.length}. Search to narrow down.</p>}
      </Card>

      {open && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/20" onClick={() => setOpen(null)}>
          <aside onClick={e => e.stopPropagation()} className="h-full w-full max-w-lg overflow-y-auto bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-start justify-between">
              <div>
                <h2 className="text-lg font-semibold text-neutral-900">{open.full_name}</h2>
                <p className="text-sm text-neutral-500">{open.email}</p>
                <p className="text-sm text-neutral-500">{open.whatsapp || '—'}</p>
              </div>
              <div className="flex items-center gap-1">
                <button onClick={() => update(open.id, 'starred', !open.starred)} className="rounded-md p-1 hover:bg-neutral-100" title="Star"><Star className={`h-5 w-5 ${open.starred ? 'fill-amber-400 text-amber-400' : 'text-neutral-400'}`} /></button>
                <button onClick={() => setOpen(null)} className="rounded-md p-1 text-neutral-400 hover:bg-neutral-100"><X className="h-5 w-5" /></button>
              </div>
            </div>
            <dl className="space-y-3 text-sm">
              <Field k="Building" v={open.what_building} />
              <Field k="Success in 3 months" v={open.join_reason} />
              <Field k="Heard from" v={open.heard_from} />
              <Field k="Applied" v={fmtDay(open.created_at)} />
              {open.ai_reason && <Field k={`AI: ${open.ai_tier ?? ''} ${open.ai_score ?? ''}`} v={open.ai_reason} />}
            </dl>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <label className="text-xs text-neutral-500">Status
                <select value={open.status || 'new'} onChange={e => update(open.id, 'status', e.target.value)} className="mt-1 w-full rounded-md border border-neutral-200 bg-white px-2 py-1.5 text-sm capitalize text-neutral-800">
                  {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </label>
              <label className="text-xs text-neutral-500">Call status
                <select value={open.call_status || 'not_called'} onChange={e => update(open.id, 'call_status', e.target.value)} className="mt-1 w-full rounded-md border border-neutral-200 bg-white px-2 py-1.5 text-sm text-neutral-800">
                  {CALL_STATUSES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
                </select>
              </label>
            </div>
            <label className="mt-4 block text-xs text-neutral-500">Notes
              <textarea defaultValue={open.notes ?? ''} onBlur={e => e.target.value !== (open.notes ?? '') && update(open.id, 'notes', e.target.value)} rows={5} className="mt-1 w-full rounded-md border border-neutral-200 p-2 text-sm text-neutral-800 outline-none focus:border-neutral-400" placeholder="Saved when you click away" />
            </label>
          </aside>
        </div>
      )}
    </div>
  )
}

function Field({ k, v }: { k: string; v?: string | null }) {
  return (
    <div>
      <dt className="text-xs text-neutral-400">{k}</dt>
      <dd className="whitespace-pre-wrap text-neutral-700">{v || '—'}</dd>
    </div>
  )
}
