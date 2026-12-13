'use client'

import { Card, Empty, Kpi, SectionTitle, daysBetween, daysQuiet, fmtDay, fmtWhen, KIND_LABEL, pct, type Overview } from './shared'
import type { MemberFilter } from './members'

export type Section = 'home' | 'members' | 'renewals' | 'leads' | 'outreach' | 'sessions'

export function Home({ data, go }: { data: Overview; go: (s: Section, filter?: MemberFilter) => void }) {
  const { members, today } = data
  const renewals = members.filter(m => m.expires && daysBetween(today, m.expires) >= 0 && daysBetween(today, m.expires) <= 30)
  const expired = members.filter(m => m.expires && daysBetween(today, m.expires) < 0)
  const quiet = members.filter(m => { const q = daysQuiet(m, today); return q == null || q >= 14 })
  const lastSession = data.sessions[0]
  const recent = data.outreach.slice(0, 5)

  const attention = [
    ...expired.map(m => ({ m, why: `Membership expired ${fmtDay(m.expires)}`, tone: 'red' })),
    ...renewals.map(m => ({ m, why: `Renews ${fmtDay(m.expires)}`, tone: 'amber' })),
  ].slice(0, 8)

  return (
    <div>
      <SectionTitle title="Today" sub={`${fmtDay(today)} · next live session ${fmtDay(data.nextSession)}`} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi label="Active members" value={members.length} onClick={() => go('members', 'all')} />
        <Kpi label="Renewals in 30 days" value={renewals.length} tone={renewals.length ? 'warn' : 'default'} hint={expired.length ? `${expired.length} already expired` : undefined} onClick={() => go('renewals')} />
        <Kpi label="Quiet 14+ days" value={quiet.length} tone={quiet.length ? 'warn' : 'default'} hint="No message or session seen" onClick={() => go('members', 'quiet')} />
        <Kpi label="Last session" value={lastSession ? lastSession.attended : '—'} hint={lastSession ? `${fmtDay(lastSession.call_date)} · ${lastSession.speakersOnly ? 'spoke' : 'attended'}` : undefined} onClick={() => go('sessions')} />
        <Kpi label="New leads this week" value={data.leads.newThisWeek} hint={data.leads.hotUncalled ? `${data.leads.hotUncalled} hot, not called` : undefined} onClick={() => go('leads')} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="text-sm font-semibold text-neutral-900">Needs attention</h2>
          <p className="mb-3 text-xs text-neutral-500">Renewals and expired memberships</p>
          {attention.length === 0 ? (
            <Empty>Nothing urgent.</Empty>
          ) : (
            <ul className="divide-y divide-neutral-100">
              {attention.map(({ m, why, tone }) => (
                <li key={m.email + why} className="flex items-center justify-between py-2 text-sm">
                  <span className="font-medium text-neutral-800">{m.name}</span>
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
