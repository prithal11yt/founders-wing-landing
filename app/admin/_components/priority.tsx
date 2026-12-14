'use client'

import { useMemo, useState } from 'react'
import { Star } from 'lucide-react'
import { HELP_TAGS } from '@/lib/help-tags'
import { Badge, Card, Empty, Kpi, SectionTitle, TIER_TONE, daysBetween, daysQuiet, fmtDay, healthOf, savePriority, type Member, type PriorityFields as Fields, type Win } from './shared'
import { MemberDrawer } from './members'

const tagLabel = (k: string) => (HELP_TAGS as Record<string, string>)[k] ?? k
const lastTouch = (m: Member) => [m.lastContacted, m.lastOutreachAt?.slice(0, 10)].filter(Boolean).sort().pop() ?? null

/** Serious builders the founder focuses on first: who they are, what we're helping with, who needs a touch. */
export function Priority({ members, wins, today, onMemberChange, onUnauthorized }: {
  members: Member[]; wins: Win[]; today: string; onMemberChange: (email: string, fields: Partial<Member>) => void; onUnauthorized: () => void
}) {
  const [open, setOpen] = useState<Member | null>(null)
  const [pick, setPick] = useState('')
  const [reason, setReason] = useState('')

  const list = useMemo(() => {
    const touched = (m: Member) => { const t = lastTouch(m); return t ? daysBetween(t, today) : 999 }
    // Longest since we last reached out comes first.
    return members.filter(m => m.priority).sort((a, b) => touched(b) - touched(a))
  }, [members, today])

  const others = members.filter(m => !m.priority)
  // Candidates: replied to a DM, or healthy and building something.
  const suggested = others
    .filter(m => m.outreach.replied > 0 || (healthOf(m, today).tier === 'healthy' && !!m.building))
    .sort((a, b) => healthOf(b, today).score - healthOf(a, today).score)
    .slice(0, 8)

  const needTouch = list.filter(m => { const t = lastTouch(m); return !t || daysBetween(t, today) >= 7 }).length
  const quiet = list.filter(m => { const d = daysQuiet(m, today); return d == null || d >= 14 }).length
  const noFocus = list.filter(m => !m.priorityFocus).length

  async function set(email: string, fields: Fields) {
    const saved = await savePriority(email, fields, onUnauthorized)
    if (saved) onMemberChange(email, saved)
    return !!saved
  }

  async function add() {
    if (!pick) return
    if (await set(pick, { priority: true, priorityReason: reason || undefined })) { setPick(''); setReason('') }
  }

  return (
    <div>
      <SectionTitle title="Priority members" sub="Serious builders we focus on first: check in often, solve their problems, keep them winning." />

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="On the list" value={list.length} />
        <Kpi label="Not contacted in 7d+" value={needTouch} tone={needTouch ? 'warn' : 'good'} />
        <Kpi label="Quiet 14d+" value={quiet} tone={quiet ? 'warn' : 'default'} />
        <Kpi label="No focus set" value={noFocus} hint="What are we helping with?" tone={noFocus ? 'warn' : 'default'} />
      </div>

      {list.length === 0 ? (
        <Empty>No priority members yet. Add someone below or star them on their profile.</Empty>
      ) : (
        <div className="space-y-3">
          {list.map(m => <Row key={m.email} m={m} today={today} onOpen={() => setOpen(m)} onSave={f => set(m.email, f)} />)}
        </div>
      )}

      <Card className="mt-8 p-4">
        <div className="mb-3 text-sm font-semibold text-neutral-900">Add a member</div>
        <div className="flex flex-wrap gap-2">
          <select value={pick} onChange={e => setPick(e.target.value)} className="min-w-[200px] rounded-lg border border-neutral-200 px-3 py-2 text-sm">
            <option value="">Choose a member…</option>
            {[...others].sort((a, b) => a.name.localeCompare(b.name)).map(m => <option key={m.email} value={m.email}>{m.name}</option>)}
          </select>
          <input value={reason} onChange={e => setReason(e.target.value)} placeholder="Why they're serious (optional)" className="min-w-[240px] flex-1 rounded-lg border border-neutral-200 px-3 py-2 text-sm" />
          <button onClick={add} disabled={!pick} className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-40">Add</button>
        </div>
        {suggested.length > 0 && (
          <div className="mt-4">
            <div className="mb-2 text-xs font-medium text-neutral-500">Suggested: replied to a DM, or healthy and building</div>
            <div className="flex flex-wrap gap-2">
              {suggested.map(m => (
                <button key={m.email} onClick={() => set(m.email, { priority: true })} className="inline-flex items-center gap-1.5 rounded-full border border-neutral-200 px-3 py-1 text-xs text-neutral-700 hover:border-neutral-400">
                  <Star className="h-3 w-3" />{m.name}{m.building ? <span className="text-neutral-400">· {m.building.slice(0, 28)}</span> : null}
                </button>
              ))}
            </div>
          </div>
        )}
      </Card>

      {open && (
        <MemberDrawer
          member={members.find(x => x.email === open.email) ?? open}
          wins={wins.filter(w => w.status === 'confirmed' && (w.member_email ?? '').toLowerCase() === open.email.toLowerCase())}
          today={today}
          onMemberChange={onMemberChange}
          onClose={() => setOpen(null)}
          onUnauthorized={onUnauthorized}
        />
      )}
    </div>
  )
}

function Row({ m, today, onOpen, onSave }: { m: Member; today: string; onOpen: () => void; onSave: (f: Fields) => Promise<boolean> }) {
  const h = healthOf(m, today)
  const touch = lastTouch(m)
  const touchDays = touch ? daysBetween(touch, today) : null
  const quiet = daysQuiet(m, today)
  const [editing, setEditing] = useState(false)
  const [reason, setReason] = useState(m.priorityReason ?? '')
  const [focus, setFocus] = useState(m.priorityFocus ?? '')

  async function save() {
    if (await onSave({ priorityReason: reason, priorityFocus: focus })) setEditing(false)
  }

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <button onClick={onOpen} className="text-left text-sm font-semibold text-neutral-900 hover:underline">{m.name}</button>
          <div className="text-xs text-neutral-500">{m.building ?? 'Not sure what they are building yet'}</div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone={TIER_TONE[h.tier]}>Health {h.score}</Badge>
          <Badge tone={touchDays == null || touchDays >= 7 ? 'amber' : 'neutral'}>{touch ? `Contacted ${fmtDay(touch)}` : 'Never contacted'}</Badge>
          <Badge tone={quiet == null || quiet >= 14 ? 'amber' : 'neutral'}>{quiet == null ? 'No activity seen' : `Active ${quiet}d ago`}</Badge>
          {m.outreach.replied > 0 && <Badge tone="green">Replied {m.outreach.replied}×</Badge>}
        </div>
      </div>

      {editing ? (
        <div className="mt-3 space-y-2">
          <input value={reason} onChange={e => setReason(e.target.value)} placeholder="Why they're serious" className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm" />
          <textarea value={focus} onChange={e => setFocus(e.target.value)} rows={2} placeholder="What we're helping them with right now" className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm" />
          <div className="flex gap-2">
            <button onClick={save} className="rounded-lg bg-neutral-900 px-3 py-1.5 text-xs font-medium text-white">Save</button>
            <button onClick={() => setEditing(false)} className="rounded-lg px-3 py-1.5 text-xs text-neutral-500 hover:bg-neutral-100">Cancel</button>
          </div>
        </div>
      ) : (
        <dl className="mt-3 grid gap-x-4 gap-y-1 text-sm md:grid-cols-[110px_1fr]">
          <dt className="text-neutral-400">Why</dt><dd className="text-neutral-700">{m.priorityReason || '—'}</dd>
          <dt className="text-neutral-400">Helping with</dt><dd className={m.priorityFocus ? 'text-neutral-700' : 'text-amber-600'}>{m.priorityFocus || 'Not set yet'}</dd>
          {(m.needs ?? []).length > 0 && (<><dt className="text-neutral-400">Needs</dt><dd className="text-neutral-700">{(m.needs ?? []).map(tagLabel).join(', ')}</dd></>)}
        </dl>
      )}

      <div className="mt-3 flex items-center justify-between text-xs text-neutral-400">
        <span>On the list since {fmtDay(m.prioritySince)}</span>
        <span className="flex gap-3">
          {!editing && <button onClick={() => setEditing(true)} className="hover:text-neutral-700">Edit</button>}
          <button onClick={() => { if (confirm(`Take ${m.name} off the priority list?`)) onSave({ priority: false }) }} className="hover:text-red-600">Remove</button>
        </span>
      </div>
    </Card>
  )
}
