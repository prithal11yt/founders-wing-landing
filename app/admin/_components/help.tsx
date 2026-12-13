'use client'

import { useMemo, useState } from 'react'
import { HELP_TAGS, NEED_MATCHES, type HelpTag } from '@/lib/help-tags'
import { Badge, Card, Chip, Empty, Kpi, SectionTitle, fmtDay, healthOf, type Intro, type Member } from './shared'

const INTRO_STATUS: Record<string, string> = {
  suggested: 'Suggested', asked_helper: 'Asked helper', connected: 'Connected', declined: 'Helper declined', dropped: 'Dropped',
}
const OPEN = new Set(['suggested', 'asked_helper'])

export function Help({ members, intros, today, onIntro, onUnauthorized }: {
  members: Member[]; intros: Intro[]; today: string; onIntro: (intro: Intro, created?: boolean) => void; onUnauthorized: () => void
}) {
  const [tag, setTag] = useState<HelpTag | 'all'>('all')
  const byEmail = useMemo(() => new Map(members.map(m => [m.email.toLowerCase(), m])), [members])
  const name = (e: string) => byEmail.get(e.toLowerCase())?.name ?? e

  const needing = members.filter(m => (m.needs ?? []).length > 0)
  const helpers = members.filter(m => (m.offers ?? []).length > 0)
  const gaps = members.filter(m => !(m.needs ?? []).length && !(m.offers ?? []).length)
  const openIntros = intros.filter(i => OPEN.has(i.status))
  const connected = intros.filter(i => i.status === 'connected')

  // How many open intros each helper already has, so the same people aren't asked every time.
  const load = useMemo(() => {
    const m = new Map<string, number>()
    for (const i of intros) if (OPEN.has(i.status) || i.status === 'connected') m.set(i.helper_email.toLowerCase(), (m.get(i.helper_email.toLowerCase()) ?? 0) + 1)
    return m
  }, [intros])

  function candidates(need: Member, t: HelpTag) {
    const covers = NEED_MATCHES[t] ?? [t]
    return helpers
      .filter(h => h.email !== need.email && (h.offers ?? []).some(o => covers.includes(o as HelpTag)))
      .map(h => ({ h, exact: (h.offers ?? []).includes(t), health: healthOf(h, today).score, busy: load.get(h.email.toLowerCase()) ?? 0 }))
      .sort((a, b) => Number(b.exact) - Number(a.exact) || a.busy - b.busy || b.health - a.health)
      .slice(0, 3)
  }

  async function suggest(need: Member, helper: Member, t: HelpTag) {
    const r = await fetch('/api/admin/intros', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ need_email: need.email, helper_email: helper.email, topic: t }) })
    if (r.status === 401) return onUnauthorized()
    const j = await r.json()
    if (!r.ok) return alert(j.error || 'Save failed')
    onIntro(j.intro, !j.existing)
  }

  async function setStatus(intro: Intro, status: string) {
    const r = await fetch('/api/admin/intros', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: intro.id, status }) })
    if (r.status === 401) return onUnauthorized()
    const j = await r.json()
    if (!r.ok) return alert(j.error || 'Save failed')
    onIntro(j.intro)
  }

  const shown = needing.filter(m => tag === 'all' || (m.needs ?? []).includes(tag))
  const hasIntro = (need: Member, helper: Member, t: string) =>
    intros.some(i => i.need_email.toLowerCase() === need.email.toLowerCase() && i.helper_email.toLowerCase() === helper.email.toLowerCase() && i.topic === t && i.status !== 'dropped')

  return (
    <div>
      <SectionTitle title="Help matching" sub="Who's stuck on what, and which members can help. Suggest an intro here; Claude asks the helper first and then connects them (/match)." />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Members asking for help" value={needing.length} />
        <Kpi label="Members offering help" value={helpers.length} />
        <Kpi label="Intros in progress" value={openIntros.length} tone={openIntros.length ? 'warn' : 'default'} />
        <Kpi label="Connected" value={connected.length} tone={connected.length ? 'good' : 'default'} hint={gaps.length ? `${gaps.length} ${gaps.length === 1 ? "member hasn't" : "members haven't"} said what they need or offer` : undefined} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
        <div>
          <div className="mb-3 flex flex-wrap gap-2">
            <Chip active={tag === 'all'} onClick={() => setTag('all')} count={needing.length}>All needs</Chip>
            {(Object.keys(HELP_TAGS) as HelpTag[]).map(t => {
              const n = needing.filter(m => (m.needs ?? []).includes(t)).length
              return n ? <Chip key={t} active={tag === t} onClick={() => setTag(t)} count={n}>{HELP_TAGS[t]}</Chip> : null
            })}
          </div>
          {shown.length === 0 ? <Empty>Nobody has listed a need yet. Ask Claude to /match to collect needs and offers from members.</Empty> : (
            <div className="space-y-3">
              {shown.map(m => (
                <Card key={m.email} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-medium text-neutral-900">{m.name}</div>
                      <div className="text-xs text-neutral-400">{m.building ?? 'Not sure what they are building'}</div>
                    </div>
                  </div>
                  {m.needsNote && <p className="mt-1 text-xs italic text-neutral-500">“{m.needsNote}”</p>}
                  <div className="mt-3 space-y-2">
                    {(m.needs ?? []).filter(t => tag === 'all' || t === tag).map(t => {
                      const c = candidates(m, t as HelpTag)
                      return (
                        <div key={t} className="rounded-lg bg-neutral-50 p-2.5">
                          <div className="mb-1.5 text-xs font-medium text-neutral-600">Needs: {HELP_TAGS[t as HelpTag] ?? t}</div>
                          {c.length === 0 ? <div className="text-xs text-neutral-400">No member offers this yet.</div> : (
                            <div className="flex flex-wrap gap-2">
                              {c.map(({ h, busy }) => {
                                const done = hasIntro(m, h, t)
                                return (
                                  <button
                                    key={h.email}
                                    disabled={done}
                                    onClick={() => suggest(m, h, t as HelpTag)}
                                    className={`rounded-md border px-2 py-1 text-xs ${done ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-400'}`}
                                    title={(h.offers ?? []).map(o => HELP_TAGS[o as HelpTag] ?? o).join(', ')}
                                  >
                                    {done ? '✓ ' : '+ '}{h.name}{busy ? ` · ${busy} intro${busy > 1 ? 's' : ''}` : ''}
                                  </button>
                                )
                              })}
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>

        <div>
          <Card className="p-4">
            <h2 className="mb-2 text-sm font-semibold text-neutral-900">Intros</h2>
            {intros.filter(i => i.status !== 'dropped').length === 0 ? <p className="text-sm text-neutral-400">No intros yet. Click a helper's name to suggest one.</p> : (
              <ul className="space-y-3">
                {intros.filter(i => i.status !== 'dropped').map(i => (
                  <li key={i.id} className="text-sm">
                    <div className="text-neutral-800"><span className="font-medium">{name(i.helper_email)}</span> → <span className="font-medium">{name(i.need_email)}</span></div>
                    <div className="mb-1 text-xs text-neutral-400">{HELP_TAGS[i.topic as HelpTag] ?? i.topic} · {fmtDay(i.created_at)}</div>
                    <div className="flex items-center gap-2">
                      <Badge tone={i.status === 'connected' ? 'green' : i.status === 'declined' ? 'red' : 'amber'}>{INTRO_STATUS[i.status] ?? i.status}</Badge>
                      <select value={i.status} onChange={e => setStatus(i, e.target.value)} className="rounded-md border border-neutral-200 bg-white px-1.5 py-0.5 text-xs">
                        {Object.entries(INTRO_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                      </select>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="mt-4 p-4">
            <h2 className="mb-2 text-sm font-semibold text-neutral-900">Who can help with what</h2>
            <ul className="space-y-1.5 text-sm">
              {(Object.keys(HELP_TAGS) as HelpTag[]).map(t => {
                const hs = helpers.filter(h => (h.offers ?? []).includes(t))
                return hs.length ? (
                  <li key={t}><span className="text-neutral-500">{HELP_TAGS[t]}:</span> <span className="text-neutral-800">{hs.map(h => h.name).join(', ')}</span></li>
                ) : null
              })}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  )
}
