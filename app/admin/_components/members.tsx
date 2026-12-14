'use client'

import { Fragment, useEffect, useMemo, useState } from 'react'
import type React from 'react'
import { Search, Star, X } from 'lucide-react'
import { HELP_TAGS, type HelpTag } from '@/lib/help-tags'
import { Badge, Card, Chip, Empty, SectionTitle, daysBetween, daysQuiet, fmtDay, fmtWhen, healthOf, KIND_LABEL, phoneDisplay, savePriority, TIER_LABEL, TIER_TONE, WIN_KIND, type Member, type Win } from './shared'

export type MemberFilter = 'all' | 'priority' | 'risk' | 'watch' | 'c1' | 'c2' | 'quiet' | 'renewal' | 'never'

export function Members({ members, wins, today, filter, setFilter, onMemberChange, onUnauthorized }: {
  members: Member[]; wins: Win[]; today: string; onMemberChange: (email: string, fields: Partial<Member>) => void; filter: MemberFilter; setFilter: (f: MemberFilter) => void; onUnauthorized: () => void
}) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<Member | null>(null)

  const tests: Record<MemberFilter, (m: Member) => boolean> = {
    all: () => true,
    priority: m => !!m.priority,
    risk: m => healthOf(m, today).tier === 'at_risk',
    watch: m => healthOf(m, today).tier === 'watch',
    c1: m => m.cohort === 1,
    c2: m => m.cohort === 2,
    quiet: m => { const d = daysQuiet(m, today); return d == null || d >= 14 },
    renewal: m => !!m.expires && daysBetween(today, m.expires) <= 30,
    never: m => m.sessionsAttended === 0,
  }
  const counts = Object.fromEntries((Object.keys(tests) as MemberFilter[]).map(k => [k, members.filter(tests[k]).length])) as Record<MemberFilter, number>

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase()
    return members.filter(tests[filter]).filter(m => !s || [m.name, m.email, m.phone, m.building].join(' ').toLowerCase().includes(s))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [members, filter, q, today])

  return (
    <div>
      <SectionTitle title="Members" sub={`${members.length} active paying members`} />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Chip active={filter === 'all'} onClick={() => setFilter('all')} count={counts.all}>All</Chip>
        <Chip active={filter === 'priority'} onClick={() => setFilter('priority')} count={counts.priority}>★ Priority</Chip>
        <Chip active={filter === 'risk'} onClick={() => setFilter('risk')} count={counts.risk}>At risk</Chip>
        <Chip active={filter === 'watch'} onClick={() => setFilter('watch')} count={counts.watch}>Watch</Chip>
        <Chip active={filter === 'c1'} onClick={() => setFilter('c1')} count={counts.c1}>Cohort 1</Chip>
        <Chip active={filter === 'c2'} onClick={() => setFilter('c2')} count={counts.c2}>Cohort 2</Chip>
        <Chip active={filter === 'quiet'} onClick={() => setFilter('quiet')} count={counts.quiet}>Quiet 14d+</Chip>
        <Chip active={filter === 'renewal'} onClick={() => setFilter('renewal')} count={counts.renewal}>Renewal ≤30d</Chip>
        <Chip active={filter === 'never'} onClick={() => setFilter('never')} count={counts.never}>Never attended</Chip>
        <div className="relative ml-auto">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-neutral-400" />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search name, email, phone…" className="w-64 rounded-lg border border-neutral-200 bg-white py-1.5 pl-8 pr-3 text-sm outline-none focus:border-neutral-400" />
        </div>
      </div>

      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-neutral-200 text-left text-xs font-medium text-neutral-500">
            <tr>
              <th className="px-4 py-2.5">Name</th>
              <th className="px-3 py-2.5">Health</th>
              <th className="px-3 py-2.5">Cohort</th>
              <th className="px-3 py-2.5">Plan</th>
              <th className="px-3 py-2.5">Expires</th>
              <th className="px-3 py-2.5">Last active</th>
              <th className="px-3 py-2.5 text-right">Sessions</th>
              <th className="px-3 py-2.5">Building</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {rows.map(m => {
              const left = m.expires ? daysBetween(today, m.expires) : null
              const quiet = daysQuiet(m, today)
              return (
                <tr key={m.email} onClick={() => setOpen(m)} className="cursor-pointer hover:bg-neutral-50">
                  <td className="px-4 py-2.5">
                    <div className="font-medium text-neutral-900">{m.name}{m.priority && <Star className="ml-1 inline h-3 w-3 fill-amber-400 text-amber-400" />}</div>
                    <div className="text-xs text-neutral-400">{phoneDisplay(m.phone)}</div>
                  </td>
                  <td className="px-3 py-2.5">{(() => { const h = healthOf(m, today); return <Badge tone={TIER_TONE[h.tier]}>{h.score} · {TIER_LABEL[h.tier]}</Badge> })()}</td>
                  <td className="px-3 py-2.5">{m.cohort ? <Badge tone={m.cohort === 1 ? 'violet' : 'blue'}>C{m.cohort}</Badge> : '—'}</td>
                  <td className="px-3 py-2.5 capitalize text-neutral-600">{m.plan ?? '—'}</td>
                  <td className="px-3 py-2.5">
                    {left == null ? '—' : left < 0 ? <Badge tone="red">Expired {fmtDay(m.expires)}</Badge> : left <= 30 ? <Badge tone="amber">{fmtDay(m.expires)}</Badge> : <span className="text-neutral-600">{fmtDay(m.expires)}</span>}
                  </td>
                  <td className="px-3 py-2.5 text-neutral-600">{quiet == null ? <span className="text-neutral-400">Not seen</span> : quiet === 0 ? 'Today' : `${quiet}d ago`}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-neutral-600">{m.sessionsAttended}</td>
                  <td className="max-w-[220px] truncate px-3 py-2.5 text-neutral-500">{m.building ?? '—'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {rows.length === 0 && <div className="p-6"><Empty>No members match.</Empty></div>}
      </Card>

      {open && <MemberDrawer member={members.find(x => x.email === open.email) ?? open} onMemberChange={onMemberChange} wins={wins.filter(w => w.status === 'confirmed' && (w.member_email ?? '').toLowerCase() === open.email.toLowerCase())} today={today} onClose={() => setOpen(null)} onUnauthorized={onUnauthorized} />}
    </div>
  )
}

type Detail = {
  crm: Record<string, unknown> & { call_notes?: string | null }
  application: { what_building?: string; join_reason?: string; heard_from?: string; created_at?: string } | null
  history: { field: string; old_value: string | null; new_value: string | null; reason: string | null; changed_at: string }[]
  attendance: { created_at: string; fw_calls: { title: string; call_date: string } | null }[]
  messages: { status: string; created_at: string; fw_outreach: { kind: string; title: string | null; message: string; sent_at: string } | null }[]
  touchpoints: { channel: string; outcome: string; note: string | null; created_at: string }[]
  goals: { goal: string; status: string; set_on: string; result: string | null }[]
}

export function MemberDrawer({ member, wins, today, onClose, onMemberChange, onUnauthorized }: { member: Member; wins: Win[]; today: string; onClose: () => void; onMemberChange: (email: string, fields: Partial<Member>) => void; onUnauthorized: () => void }) {
  const health = healthOf(member, today)
  const [d, setD] = useState<Detail | null>(null)
  const [err, setErr] = useState('')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let live = true
    fetch(`/api/admin/member?email=${encodeURIComponent(member.email)}`)
      .then(async r => {
        if (r.status === 401) return onUnauthorized()
        if (!r.ok) throw new Error('Could not load')
        const j = await r.json()
        if (live) setD(j)
      })
      .catch(e => live && setErr(e.message))
    return () => { live = false }
  }, [member.email, onUnauthorized])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  async function saveTags(fields: { needs?: string[]; offers?: string[] }) {
    const r = await fetch('/api/admin/member', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: member.email, ...fields }) })
    if (r.status === 401) return onUnauthorized()
    const j = await r.json()
    if (!r.ok) return alert(j.error || 'Save failed')
    onMemberChange(member.email, { needs: j.needs, offers: j.offers })
  }

  async function addNote() {
    if (!note.trim()) return
    setSaving(true)
    try {
      const r = await fetch('/api/admin/member', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: member.email, note }) })
      if (r.status === 401) return onUnauthorized()
      const j = await r.json()
      if (!r.ok) throw new Error(j.error || 'Save failed')
      setD(prev => (prev ? { ...prev, crm: { ...prev.crm, call_notes: j.call_notes } } : prev))
      setNote('')
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  const crm = d?.crm as Record<string, string | null> | undefined
  const lastKnown: [string, string | null | undefined][] = crm ? [
    ['Building', crm.building || crm.project_name || d?.application?.what_building],
    ['Target user', crm.target_user],
    ['Stage', crm.stage],
    ['Main outcome', crm.main_outcome || d?.application?.join_reason],
    ['Blocker', crm.blocker],
    ['Skills', crm.skills],
    ['Can offer', crm.can_offer],
    ['Heard from', d?.application?.heard_from],
  ] : []

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/20" onClick={onClose}>
      <aside onClick={e => e.stopPropagation()} className="h-full w-full max-w-lg overflow-y-auto bg-white p-6 shadow-xl">
        <div className="mb-5 flex items-start justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-semibold text-neutral-900">
              {member.name}
              <button
                onClick={async () => { const s = await savePriority(member.email, { priority: !member.priority }, onUnauthorized); if (s) onMemberChange(member.email, s) }}
                title={member.priority ? 'On the priority list. Click to remove' : 'Add to priority members'}
                className={`rounded-md p-1 ${member.priority ? 'text-amber-500 hover:bg-amber-50' : 'text-neutral-300 hover:bg-neutral-100 hover:text-neutral-500'}`}
              >
                <Star className={`h-4 w-4 ${member.priority ? 'fill-current' : ''}`} />
              </button>
            </h2>
            <p className="text-sm text-neutral-500">{member.email}</p>
            <p className="text-sm text-neutral-500">{phoneDisplay(member.phone)}</p>
          </div>
          <button onClick={onClose} className="rounded-md p-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"><X className="h-5 w-5" /></button>
        </div>

        <div className="mb-6 grid grid-cols-3 gap-2 text-center">
          <Stat label="Member #" value={member.memberNo ?? '—'} />
          <Stat label="Plan" value={member.plan ?? '—'} />
          <Stat label="Expires" value={fmtDay(member.expires)} />
          <Stat label="Sessions" value={member.sessionsAttended} />
          <Stat label="Messages sent" value={member.outreach.sent} />
          <Stat label="Replied" value={member.outreach.replied} />
        </div>

        <div className="mb-6 rounded-lg border border-neutral-200 p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-semibold text-neutral-900">Health</span>
            <Badge tone={TIER_TONE[health.tier]}>{health.score}/100 · {TIER_LABEL[health.tier]}</Badge>
          </div>
          <ul className="space-y-1.5">
            {health.parts.map(p => (
              <li key={p.label} className="grid grid-cols-[72px_1fr_44px] items-center gap-2 text-xs">
                <span className="text-neutral-500">{p.label}</span>
                <div className="h-1.5 rounded-full bg-neutral-100"><div className="h-1.5 rounded-full bg-neutral-800" style={{ width: `${(p.points / p.max) * 100}%` }} /></div>
                <span className="text-right tabular-nums text-neutral-600">{p.points}/{p.max}</span>
                <span />
                <span className="col-span-2 -mt-1 text-[11px] text-neutral-400">{p.why}</span>
              </li>
            ))}
          </ul>
        </div>

        {err && <p className="text-sm text-red-600">{err}</p>}
        {!d && !err && <p className="text-sm text-neutral-400">Loading…</p>}

        {d && (
          <div className="space-y-6">
            <Block title="Last known" sub="From the old team CRM and the application. May be out of date.">
              <dl className="grid grid-cols-[110px_1fr] gap-x-3 gap-y-1.5 text-sm">
                {lastKnown.filter(([, v]) => v).map(([k, v]) => (<Fragment key={k}><dt className="text-neutral-400">{k}</dt><dd className="text-neutral-700">{tidy(v)}</dd></Fragment>))}
              </dl>
              {lastKnown.every(([, v]) => !v) && <p className="text-sm text-neutral-400">Nothing recorded.</p>}
            </Block>

            {wins.length > 0 && (
              <Block title="Wins">
                <ul className="space-y-1 text-sm text-neutral-700">
                  {wins.map(w => <li key={w.id}>{(WIN_KIND[w.kind] ?? WIN_KIND.other).emoji} {w.title} <span className="text-neutral-400">· {fmtDay(w.happened_on)}</span></li>)}
                </ul>
              </Block>
            )}

            <Block title="Help" sub="What they need help with and can offer others. Used for help matching.">
              <HelpTags label="Needs" value={member.needs ?? []} note={member.needsNote} onSave={v => saveTags({ needs: v })} />
              <div className="h-3" />
              <HelpTags label="Can offer" value={member.offers ?? []} note={member.offersNote} onSave={v => saveTags({ offers: v })} />
            </Block>

            <Block title="Notes">
              {crm?.call_notes ? <pre className="whitespace-pre-wrap font-sans text-sm text-neutral-700">{crm.call_notes}</pre> : <p className="text-sm text-neutral-400">No notes yet.</p>}
              <div className="mt-3 flex gap-2">
                <input value={note} onChange={e => setNote(e.target.value)} onKeyDown={e => e.key === 'Enter' && addNote()} placeholder="Add a note…" className="flex-1 rounded-lg border border-neutral-200 px-3 py-1.5 text-sm outline-none focus:border-neutral-400" />
                <button disabled={saving || !note.trim()} onClick={addNote} className="rounded-lg bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-40">{saving ? 'Saving…' : 'Add'}</button>
              </div>
            </Block>

            <Block title="Messages from Claude">
              {d.messages.length === 0 ? <p className="text-sm text-neutral-400">Nothing sent yet.</p> : (
                <ul className="space-y-2">
                  {d.messages.map((m, i) => (
                    <li key={i} className="rounded-lg bg-neutral-50 p-2.5 text-sm">
                      <div className="mb-0.5 flex items-center justify-between text-xs text-neutral-400">
                        <span>{KIND_LABEL[m.fw_outreach?.kind ?? ''] ?? 'Message'} · {fmtWhen(m.fw_outreach?.sent_at ?? m.created_at)}</span>
                        <Badge tone={m.status === 'replied' ? 'green' : m.status === 'read' ? 'blue' : m.status === 'failed' ? 'red' : 'neutral'}>{m.status}</Badge>
                      </div>
                      <p className="line-clamp-3 text-neutral-700">{m.fw_outreach?.message}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Block>

            <Block title="Sessions attended">
              {d.attendance.length === 0 ? <p className="text-sm text-neutral-400">None recorded.</p> : (
                <ul className="space-y-1 text-sm text-neutral-700">
                  {d.attendance.sort((a, b) => (b.fw_calls?.call_date ?? '').localeCompare(a.fw_calls?.call_date ?? '')).map((a, i) => (
                    <li key={i} className="flex justify-between"><span>{a.fw_calls?.title ?? 'Session'}</span><span className="text-neutral-400">{fmtDay(a.fw_calls?.call_date)}</span></li>
                  ))}
                </ul>
              )}
            </Block>

            {(d.touchpoints.length > 0 || d.goals.length > 0) && (
              <Block title="Old team history" sub="Calls and goals logged by the community manager.">
                <ul className="space-y-1.5 text-sm text-neutral-600">
                  {d.goals.map((g, i) => <li key={'g' + i}>🎯 {g.goal} <span className="text-neutral-400">({g.status}, {fmtDay(g.set_on)})</span></li>)}
                  {d.touchpoints.map((t, i) => <li key={'t' + i}>{t.channel === 'call' ? '📞' : '💬'} {t.outcome}{t.note ? `: ${t.note}` : ''} <span className="text-neutral-400">{fmtDay(t.created_at)}</span></li>)}
                </ul>
              </Block>
            )}

            {d.history.length > 0 && (
              <Block title="Change log">
                <ul className="space-y-1 text-xs text-neutral-500">
                  {d.history.map((h, i) => <li key={i}>{fmtDay(h.changed_at)} · {h.field}: {h.old_value ? `${h.old_value} → ` : ''}{h.new_value}{h.reason ? ` (${h.reason})` : ''}</li>)}
                </ul>
              </Block>
            )}
          </div>
        )}
      </aside>
    </div>
  )
}

function HelpTags({ label, value, note, onSave }: { label: string; value: string[]; note?: string | null; onSave: (v: string[]) => void }) {
  const toggle = (t: string) => onSave(value.includes(t) ? value.filter(x => x !== t) : [...value, t])
  return (
    <div>
      <div className="mb-1.5 text-xs font-medium text-neutral-500">{label}</div>
      <div className="flex flex-wrap gap-1.5">
        {(Object.keys(HELP_TAGS) as HelpTag[]).map(t => (
          <button key={t} onClick={() => toggle(t)} className={`rounded-full border px-2 py-0.5 text-[11px] ${value.includes(t) ? 'border-neutral-900 bg-neutral-900 text-white' : 'border-neutral-200 text-neutral-500 hover:border-neutral-400'}`}>{HELP_TAGS[t]}</button>
        ))}
      </div>
      {note && <p className="mt-1.5 text-[11px] italic text-neutral-400">From their profile: “{note}”</p>}
    </div>
  )
}

/** Stored vocab values like "finding_users" read as "Finding users". */
function tidy(v: string | null | undefined): string {
  if (!v) return ''
  return /^[a-z]+(_[a-z]+)*$/.test(v) ? (v[0].toUpperCase() + v.slice(1)).replace(/_/g, ' ') : v
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-lg bg-neutral-50 px-2 py-2">
      <div className="text-[11px] text-neutral-400">{label}</div>
      <div className="text-sm font-semibold capitalize text-neutral-800">{value}</div>
    </div>
  )
}

function Block({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="text-sm font-semibold text-neutral-900">{title}</h3>
      {sub && <p className="mb-2 text-xs text-neutral-400">{sub}</p>}
      <div className={sub ? '' : 'mt-2'}>{children}</div>
    </section>
  )
}
