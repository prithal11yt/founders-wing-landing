'use client'

import { useState } from 'react'
import { Check, Circle } from 'lucide-react'
import { Card, Chip, Empty, Kpi, SectionTitle, daysBetween, ONBOARDING_STEPS, onboardingOf, type Member } from './shared'

type View = 'new' | 'incomplete' | 'all'

export function Onboarding({ members, today, onChange, onUnauthorized }: {
  members: Member[]; today: string; onChange: (email: string, marks: string[]) => void; onUnauthorized: () => void
}) {
  const [view, setView] = useState<View>('new')
  const [saving, setSaving] = useState<string | null>(null)

  const joined = (m: Member) => (m.paidOn ? daysBetween(m.paidOn, today) : 999)
  const rows = members
    .map(m => ({ m, o: onboardingOf(m), age: joined(m) }))
    .filter(({ o, age }) => (view === 'new' ? age <= 60 : view === 'incomplete' ? o.done < o.total : true))
    .sort((a, b) => a.age - b.age)

  const recent = members.filter(m => joined(m) <= 60).map(m => onboardingOf(m))
  const complete = recent.filter(o => o.done === o.total).length
  const stuck = members.filter(m => joined(m) > 14 && joined(m) <= 60 && onboardingOf(m).done < 3).length
  const stepCounts = ONBOARDING_STEPS.map(s => ({ ...s, n: members.filter(m => onboardingOf(m).steps.find(x => x.key === s.key)?.done).length }))

  async function toggle(m: Member, step: string, done: boolean) {
    setSaving(m.email + step)
    try {
      const r = await fetch('/api/admin/onboarding', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: m.email, step, done }) })
      if (r.status === 401) return onUnauthorized()
      const j = await r.json()
      if (!r.ok) throw new Error(j.error || 'Save failed')
      onChange(m.email, j.marks)
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Save failed')
    } finally {
      setSaving(null)
    }
  }

  return (
    <div>
      <SectionTitle title="Onboarding" sub="Five steps for every new member. Ticks come from the data automatically; click an empty step to tick it by hand. Ask Claude to /onboard to work through the next steps." />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Joined in the last 60 days" value={recent.length} />
        <Kpi label="Fully onboarded" value={recent.length ? `${complete}/${recent.length}` : '—'} tone={recent.length && complete === recent.length ? 'good' : 'default'} />
        <Kpi label="Stuck (14+ days, under 3 steps)" value={stuck} tone={stuck ? 'warn' : 'default'} />
        <Kpi label="Never posted in the group" value={members.length - (stepCounts.find(s => s.key === 'posted')?.n ?? 0)} hint={`of ${members.length} members`} />
      </div>

      <Card className="mt-6 p-5">
        <h2 className="mb-3 text-sm font-semibold text-neutral-900">All members, by step</h2>
        <div className="grid grid-cols-5 gap-3">
          {stepCounts.map(s => (
            <div key={s.key}>
              <div className="mb-1 flex justify-between text-xs"><span className="text-neutral-600">{s.label}</span><span className="tabular-nums text-neutral-400">{s.n}/{members.length}</span></div>
              <div className="h-2 rounded-full bg-neutral-100"><div className="h-2 rounded-full bg-neutral-800" style={{ width: `${members.length ? (s.n / members.length) * 100 : 0}%` }} /></div>
            </div>
          ))}
        </div>
      </Card>

      <div className="mb-3 mt-6 flex gap-2">
        <Chip active={view === 'new'} onClick={() => setView('new')} count={members.filter(m => joined(m) <= 60).length}>New (60 days)</Chip>
        <Chip active={view === 'incomplete'} onClick={() => setView('incomplete')} count={members.filter(m => onboardingOf(m).done < 5).length}>Anyone incomplete</Chip>
        <Chip active={view === 'all'} onClick={() => setView('all')} count={members.length}>All</Chip>
      </div>

      {rows.length === 0 ? <Empty>Nobody here.</Empty> : (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-neutral-200 text-left text-xs font-medium text-neutral-500">
              <tr>
                <th className="px-4 py-2.5">Member</th>
                <th className="px-3 py-2.5">Joined</th>
                {ONBOARDING_STEPS.map(s => <th key={s.key} className="px-2 py-2.5 text-center">{s.label}</th>)}
                <th className="px-3 py-2.5">Next step</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {rows.map(({ m, o, age }) => (
                <tr key={m.email}>
                  <td className="px-4 py-2.5">
                    <div className="font-medium text-neutral-900">{m.name}</div>
                    <div className="text-xs text-neutral-400">{o.done}/{o.total} done</div>
                  </td>
                  <td className="px-3 py-2.5 text-neutral-600">{age === 0 ? 'today' : `${age}d ago`}</td>
                  {o.steps.map(s => (
                    <td key={s.key} className="px-2 py-2.5 text-center">
                      {s.auto ? (
                        <span title="Done (from data)" className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-50 text-emerald-600"><Check className="h-3.5 w-3.5" /></span>
                      ) : (
                        <button
                          disabled={saving === m.email + s.key}
                          onClick={() => toggle(m, s.key, !s.manual)}
                          title={s.manual ? 'Ticked by you. Click to untick' : 'Click to mark done'}
                          className={`inline-flex h-6 w-6 items-center justify-center rounded-full ${s.manual ? 'bg-neutral-900 text-white' : 'text-neutral-300 hover:text-neutral-500'}`}
                        >
                          {s.manual ? <Check className="h-3.5 w-3.5" /> : <Circle className="h-4 w-4" />}
                        </button>
                      )}
                    </td>
                  ))}
                  <td className="px-3 py-2.5 text-xs text-neutral-500">{o.next ? o.next.next : <span className="text-emerald-600">All done</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  )
}
