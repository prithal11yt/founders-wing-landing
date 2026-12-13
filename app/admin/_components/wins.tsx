'use client'

import { useState } from 'react'
import type React from 'react'
import { Check, EyeOff, Megaphone, Plus, Quote, X } from 'lucide-react'
import { Badge, Card, Chip, Empty, Kpi, SectionTitle, daysBetween, fmtDay, type Member, type Win, WIN_KIND } from './shared'

type Filter = 'confirmed' | 'suggested' | 'testimonials' | 'unspotlighted'

export function Wins({ wins, members, today, onChange, onUnauthorized }: {
  wins: Win[]; members: Member[]; today: string; onChange: (win: Win, created?: boolean) => void; onUnauthorized: () => void
}) {
  const suggested = wins.filter(w => w.status === 'suggested')
  const confirmed = wins.filter(w => w.status === 'confirmed')
  const [filter, setFilter] = useState<Filter>(suggested.length ? 'suggested' : 'confirmed')
  const [kind, setKind] = useState<string>('all')
  const [adding, setAdding] = useState(false)

  const thisMonth = confirmed.filter(w => w.happened_on.slice(0, 7) === today.slice(0, 7))
  const withWin = new Set(confirmed.map(w => (w.member_email || w.member_name).toLowerCase())).size
  const revenue = confirmed.reduce((s, w) => s + (w.amount_inr ?? 0), 0)

  const base = filter === 'suggested' ? suggested
    : filter === 'testimonials' ? confirmed.filter(w => w.testimonial_ok)
    : filter === 'unspotlighted' ? confirmed.filter(w => !w.spotlighted_at)
    : confirmed
  const rows = base.filter(w => kind === 'all' || w.kind === kind)

  async function patch(win: Win, fields: Record<string, unknown>) {
    const r = await fetch('/api/admin/wins', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: win.id, ...fields }) })
    if (r.status === 401) return onUnauthorized()
    const j = await r.json()
    if (!r.ok) return alert(j.error || 'Save failed')
    onChange(j.win)
  }

  return (
    <div>
      <SectionTitle
        title="Wins"
        sub="Member wins found by Claude in the groups and session notes, or added by you. Confirm them, then spotlight or use as testimonials."
        right={<button onClick={() => setAdding(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white"><Plus className="h-4 w-4" />Add win</button>}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Wins this month" value={thisMonth.length} tone={thisMonth.length ? 'good' : 'default'} />
        <Kpi label="Members with a win" value={withWin} hint={`of ${members.length}`} />
        <Kpi label="Revenue reported" value={revenue ? `₹${revenue.toLocaleString('en-IN')}` : '—'} hint="Sum of amounts members shared" />
        <Kpi label="To review" value={suggested.length} tone={suggested.length ? 'warn' : 'default'} hint="Suggested by Claude" />
      </div>

      <div className="mb-3 mt-6 flex flex-wrap items-center gap-2">
        <Chip active={filter === 'suggested'} onClick={() => setFilter('suggested')} count={suggested.length}>To review</Chip>
        <Chip active={filter === 'confirmed'} onClick={() => setFilter('confirmed')} count={confirmed.length}>Confirmed</Chip>
        <Chip active={filter === 'unspotlighted'} onClick={() => setFilter('unspotlighted')} count={confirmed.filter(w => !w.spotlighted_at).length}>Not spotlighted</Chip>
        <Chip active={filter === 'testimonials'} onClick={() => setFilter('testimonials')} count={confirmed.filter(w => w.testimonial_ok).length}>Testimonial OK</Chip>
        <select value={kind} onChange={e => setKind(e.target.value)} className="ml-auto rounded-lg border border-neutral-200 bg-white px-2 py-1.5 text-xs text-neutral-700">
          <option value="all">All kinds</option>
          {Object.entries(WIN_KIND).map(([k, v]) => <option key={k} value={k}>{v.emoji} {v.label}</option>)}
        </select>
      </div>

      {rows.length === 0 ? (
        <Empty>{filter === 'suggested' ? 'Nothing to review. Claude adds suggestions from the groups and session notes every night.' : 'No wins here yet. Ask Claude to /wins to scan the groups, or add one.'}</Empty>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {rows.map(w => {
            const k = WIN_KIND[w.kind] ?? WIN_KIND.other
            return (
              <Card key={w.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs text-neutral-400">{k.emoji} {k.label} · {fmtDay(w.happened_on)}{daysBetween(w.happened_on, today) <= 7 ? ' · new' : ''}</div>
                    <div className="mt-0.5 font-medium text-neutral-900">{w.title}</div>
                    <div className="text-sm text-neutral-600">{w.member_name}{w.amount_inr ? ` · ₹${w.amount_inr.toLocaleString('en-IN')}` : ''}</div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    {w.status === 'suggested' && <Badge tone="amber">Suggested</Badge>}
                    {w.spotlighted_at && <Badge tone="violet">Spotlighted</Badge>}
                    {w.testimonial_ok && <Badge tone="green">Testimonial OK</Badge>}
                  </div>
                </div>
                {w.detail && <p className="mt-2 line-clamp-4 whitespace-pre-wrap text-sm text-neutral-600">{w.detail}</p>}
                <div className="mt-2 text-[11px] text-neutral-400">Source: {w.source === 'whatsapp' ? 'WhatsApp group' : w.source === 'session' ? 'live session notes' : 'added by you'}</div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {w.status === 'suggested' ? (
                    <>
                      <Btn onClick={() => patch(w, { status: 'confirmed' })}><Check className="h-3.5 w-3.5" />Confirm</Btn>
                      <Btn onClick={() => patch(w, { status: 'hidden' })}><X className="h-3.5 w-3.5" />Not a win</Btn>
                    </>
                  ) : (
                    <>
                      <Btn onClick={() => patch(w, { spotlighted: !w.spotlighted_at })}><Megaphone className="h-3.5 w-3.5" />{w.spotlighted_at ? 'Unmark spotlight' : 'Mark spotlighted'}</Btn>
                      <Btn onClick={() => patch(w, { testimonial_ok: !w.testimonial_ok })}><Quote className="h-3.5 w-3.5" />{w.testimonial_ok ? 'Remove testimonial OK' : 'Testimonial OK'}</Btn>
                      <Btn onClick={() => patch(w, { status: 'hidden' })}><EyeOff className="h-3.5 w-3.5" />Hide</Btn>
                    </>
                  )}
                </div>
              </Card>
            )
          })}
        </div>
      )}

      {adding && <AddWin members={members} today={today} onClose={() => setAdding(false)} onSaved={w => { onChange(w, true); setAdding(false) }} onUnauthorized={onUnauthorized} />}
    </div>
  )
}

function Btn({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return <button onClick={onClick} className="inline-flex items-center gap-1 rounded-md border border-neutral-200 px-2 py-1 text-xs font-medium text-neutral-600 hover:border-neutral-400 hover:text-neutral-900">{children}</button>
}

function AddWin({ members, today, onClose, onSaved, onUnauthorized }: { members: Member[]; today: string; onClose: () => void; onSaved: (w: Win) => void; onUnauthorized: () => void }) {
  const [email, setEmail] = useState('')
  const [kind, setKind] = useState('first_customer')
  const [title, setTitle] = useState('')
  const [detail, setDetail] = useState('')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(today)
  const [busy, setBusy] = useState(false)

  async function save() {
    const m = members.find(x => x.email === email)
    if (!m || !title.trim()) return alert('Pick a member and add a title')
    setBusy(true)
    try {
      const r = await fetch('/api/admin/wins', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ member_email: m.email, member_name: m.name, kind, title, detail: detail || null, amount_inr: amount ? Math.round(Number(amount)) : null, happened_on: date }),
      })
      if (r.status === 401) return onUnauthorized()
      const j = await r.json()
      if (!r.ok) throw new Error(j.error || 'Save failed')
      onSaved(j.win)
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Save failed')
    } finally {
      setBusy(false)
    }
  }

  const input = 'w-full rounded-lg border border-neutral-200 px-3 py-1.5 text-sm outline-none focus:border-neutral-400'
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/20 p-4" onClick={onClose}>
      <div onClick={e => e.stopPropagation()} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
        <h2 className="mb-4 text-lg font-semibold text-neutral-900">Add a win</h2>
        <div className="space-y-3">
          <select value={email} onChange={e => setEmail(e.target.value)} className={input}>
            <option value="">Member…</option>
            {[...members].sort((a, b) => a.name.localeCompare(b.name)).map(m => <option key={m.email} value={m.email}>{m.name}</option>)}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <select value={kind} onChange={e => setKind(e.target.value)} className={input}>
              {Object.entries(WIN_KIND).map(([k, v]) => <option key={k} value={k}>{v.emoji} {v.label}</option>)}
            </select>
            <input type="date" value={date} onChange={e => setDate(e.target.value)} className={input} />
          </div>
          <input value={title} onChange={e => setTitle(e.target.value)} placeholder="What happened? e.g. Got first paying client for MeraHRMS" className={input} />
          <textarea value={detail} onChange={e => setDetail(e.target.value)} placeholder="Details (optional)" rows={3} className={input} />
          <input value={amount} onChange={e => setAmount(e.target.value.replace(/[^\d]/g, ''))} placeholder="Amount in ₹ (optional)" className={input} />
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button onClick={onClose} className="rounded-lg px-3 py-1.5 text-sm text-neutral-600">Cancel</button>
          <button onClick={save} disabled={busy} className="rounded-lg bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50">{busy ? 'Saving…' : 'Save win'}</button>
        </div>
      </div>
    </div>
  )
}
