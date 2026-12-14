'use client'

import { Card, Empty, Kpi, SectionTitle, daysBetween, fmtDay, fmtWhen, healthOf, KIND_LABEL, pct, WIN_KIND, type Overview } from './shared'
import type { MemberFilter } from './members'

export type Section = 'home' | 'priority' | 'members' | 'onboarding' | 'renewals' | 'wins' | 'help' | 'pulse' | 'leads' | 'growth' | 'outreach' | 'sessions'

export function Home({ data, go }: { data: Overview; go: (s: Section, filter?: MemberFilter) => void }) {
  const { members, today } = data
  const renewals = members.filter(m => m.expires && daysBetween(today, m.expires) >= 0 && daysBetween(today, m.expires) <= 30)
  const expired = members.filter(m => m.expires && daysBetween(today, m.expires) < 0)
  const scored = members.map(m => ({ m, h: healthOf(m, today) }))
  const tierCount = (t: 'healthy' | 'watch' | 'at_risk') => scored.filter(x => x.h.tier === t).length
  const avgHealth = members.length ? Math.round(scored.reduce((s, x) => s + x.h.score, 0) / members.length) : 0
  const lowest = [...scored].sort((a, b) => a.h.score - b.h.score).slice(0, 5)
  const lastSession = data.sessions[0]
  const recentWins = (data.wins ?? []).filter(w => w.status === 'confirmed').slice(0, 4)
  const toReview = (data.wins ?? []).filter(w => w.status === 'suggested').length
  const recent = data.outreach.slice(0, 5)

  const openQs = (data.questions ?? []).filter(q => q.status === 'open')
  const touched = (m: (typeof members)[number]) => [m.lastContacted, m.lastOutreachAt?.slice(0, 10)].filter(Boolean).sort().pop()
  const priorityDue = members.filter(m => m.priority).filter(m => { const t = touched(m); return !t || daysBetween(t, today) >= 7 })
  const attention = [
    ...priorityDue.map(m => { const t = touched(m); return { key: m.email + 'p', who: `★ ${m.name}`, why: t ? `Priority · no contact for ${daysBetween(t, today)} days` : 'Priority · never contacted', tone: 'amber' } }),
    ...expired.map(m => ({ key: m.email + 'x', who: m.name, why: `Membership expired ${fmtDay(m.expires)}`, tone: 'red' })),
    ...openQs.slice(0, 3).map(q => ({ key: q.id, who: q.sender_name ?? 'Member', why: `Question unanswered since ${fmtDay(q.asked_at.slice(0, 10))}`, tone: 'red' })),
    ...renewals.map(m => ({ key: m.email + 'r', who: m.name, why: `Renews ${fmtDay(m.expires)}`, tone: 'amber' })),
  ].slice(0, 8)

  return (
    <div>
      <SectionTitle title="Today" sub={`${fmtDay(today)} · next live session ${fmtDay(data.nextSession)}`} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi label="Active members" value={members.length} onClick={() => go('members', 'all')} />
        <Kpi label="Renewals in 30 days" value={renewals.length} tone={renewals.length ? 'warn' : 'default'} hint={expired.length ? `${expired.length} already expired` : undefined} onClick={() => go('renewals')} />
        <Kpi label="At-risk members" value={tierCount('at_risk')} tone={tierCount('at_risk') ? 'warn' : 'default'} hint={`Avg health ${avgHealth}/100`} onClick={() => go('members', 'risk')} />
        <Kpi label="Last session" value={lastSession ? lastSession.attended : '—'} hint={lastSession ? `${fmtDay(lastSession.call_date)} · ${lastSession.speakersOnly ? 'spoke' : 'attended'}` : undefined} onClick={() => go('sessions')} />
        <Kpi label="New leads this week" value={data.leads.newThisWeek} hint={data.leads.hotUncalled ? `${data.leads.hotUncalled} hot, not called` : undefined} onClick={() => go('leads')} />
      </div>

      <Card className="mt-6 p-5">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-neutral-900">Member health</h2>
            <p className="text-xs text-neutral-500">Sessions, WhatsApp activity, replies and recent contact. WhatsApp activity fills in from the nightly sync.</p>
          </div>
          <button onClick={() => go('members', 'risk')} className="text-xs font-medium text-neutral-500 hover:text-neutral-900">See at-risk →</button>
        </div>
        <div className="mb-4 flex h-2.5 overflow-hidden rounded-full bg-neutral-100">
          <div className="bg-emerald-500" style={{ width: `${pct(tierCount('healthy'), members.length).replace('—', '0')}` }} />
          <div className="bg-amber-400" style={{ width: `${pct(tierCount('watch'), members.length).replace('—', '0')}` }} />
          <div className="bg-red-400" style={{ width: `${pct(tierCount('at_risk'), members.length).replace('—', '0')}` }} />
        </div>
        <div className="mb-4 flex gap-5 text-xs text-neutral-600">
          <button onClick={() => go('members', 'all')}><span className="mr-1 inline-block h-2 w-2 rounded-full bg-emerald-500" />Healthy {tierCount('healthy')}</button>
          <button onClick={() => go('members', 'watch')}><span className="mr-1 inline-block h-2 w-2 rounded-full bg-amber-400" />Watch {tierCount('watch')}</button>
          <button onClick={() => go('members', 'risk')}><span className="mr-1 inline-block h-2 w-2 rounded-full bg-red-400" />At risk {tierCount('at_risk')}</button>
        </div>
        <div className="text-xs font-medium text-neutral-500">Lowest scores</div>
        <ul className="mt-1 divide-y divide-neutral-100">
          {lowest.map(({ m, h }) => (
            <li key={m.email} className="flex items-center justify-between py-1.5 text-sm">
              <span className="text-neutral-800">{m.name}</span>
              <span className="text-xs text-neutral-500">{h.score}/100 · {h.parts.filter(p => p.points === 0).map(p => `no ${p.label === 'WhatsApp' ? 'WhatsApp' : p.label.toLowerCase()}`).join(', ') || 'low across the board'}</span>
            </li>
          ))}
        </ul>
      </Card>

      <Card className="mt-6 p-5">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-neutral-900">Recent wins</h2>
            <p className="text-xs text-neutral-500">{toReview ? `${toReview} suggested by Claude to review` : 'From the groups, session notes and your own entries'}</p>
          </div>
          <button onClick={() => go('wins')} className="text-xs font-medium text-neutral-500 hover:text-neutral-900">Wins board →</button>
        </div>
        {recentWins.length === 0 ? <Empty>No confirmed wins yet.</Empty> : (
          <ul className="divide-y divide-neutral-100">
            {recentWins.map(w => (
              <li key={w.id} className="flex items-center justify-between gap-3 py-1.5 text-sm">
                <span className="truncate text-neutral-800">{(WIN_KIND[w.kind] ?? WIN_KIND.other).emoji} <span className="font-medium">{w.member_name}</span>: {w.title}</span>
                <span className="shrink-0 text-xs text-neutral-400">{fmtDay(w.happened_on)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="text-sm font-semibold text-neutral-900">Needs attention</h2>
          <p className="mb-3 text-xs text-neutral-500">Expired memberships, unanswered questions and renewals</p>
          {attention.length === 0 ? (
            <Empty>Nothing urgent.</Empty>
          ) : (
            <ul className="divide-y divide-neutral-100">
              {attention.map(({ key, who, why, tone }) => (
                <li key={key} className="flex items-center justify-between py-2 text-sm">
                  <span className="font-medium text-neutral-800">{who}</span>
                  <span className={tone === 'red' ? 'text-red-600' : 'text-amber-600'}>{why}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-neutral-900">Recent outreach</h2>
              <p className="text-xs text-neutral-500">Logged automatically when Claude sends</p>
            </div>
            <button onClick={() => go('outreach')} className="text-xs font-medium text-neutral-500 hover:text-neutral-900">View all →</button>
          </div>
          {recent.length === 0 ? (
            <Empty>Nothing sent yet.</Empty>
          ) : (
            <ul className="divide-y divide-neutral-100">
              {recent.map(o => (
                <li key={o.id} className="py-2 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <span className="truncate font-medium text-neutral-800">{o.title || o.message.slice(0, 60)}</span>
                    <span className="shrink-0 text-xs text-neutral-400">{fmtWhen(o.sent_at)}</span>
                  </div>
                  <div className="text-xs text-neutral-500">
                    {KIND_LABEL[o.kind] ?? o.kind} · {o.recipients_count} sent · {pct(o.read, o.recipients_count)} read · {o.kind === 'group_post' ? `${o.replies} replies` : `${pct(o.replied, o.recipients_count)} replied`}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  )
}
