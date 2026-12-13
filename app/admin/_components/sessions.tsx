'use client'

import { Card, Empty, SectionTitle, fmtDay, pct, type Session } from './shared'

export function Sessions({ sessions, members, nextSession }: { sessions: Session[]; members: number; nextSession: string }) {
  const max = Math.max(1, ...sessions.map(s => s.attended))
  return (
    <div>
      <SectionTitle title="Live sessions" sub={`Wednesdays · next on ${fmtDay(nextSession)}`} />
      {sessions.length === 0 ? <Empty>No sessions recorded yet.</Empty> : (
        <Card className="divide-y divide-neutral-100">
          {sessions.map(s => (
            <div key={s.id} className="grid grid-cols-[90px_1fr_auto] items-center gap-4 px-4 py-3 text-sm">
              <span className="text-neutral-500">{fmtDay(s.call_date)}</span>
              <div className="min-w-0">
                <div className="truncate font-medium text-neutral-800">{s.title}</div>
                {s.topic && <div className="truncate text-xs text-neutral-400">{s.topic}</div>}
                <div className="mt-1.5 h-1.5 rounded-full bg-neutral-100"><div className="h-1.5 rounded-full bg-neutral-800" style={{ width: `${(s.attended / max) * 100}%` }} /></div>
              </div>
              <div className="text-right">
                <div className="font-semibold tabular-nums text-neutral-900">{s.attended}</div>
                <div className="text-xs text-neutral-400">{s.speakersOnly ? 'spoke (from notes)' : s.invited ? `of ${s.invited} invited` : `${pct(s.attended, members)} of members`}</div>
              </div>
            </div>
          ))}
        </Card>
      )}
    </div>
  )
}
