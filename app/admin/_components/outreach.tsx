'use client'

import { useMemo, useState } from 'react'
import { Badge, Card, Chip, Empty, Kpi, SectionTitle, fmtWhen, KIND_LABEL, pct, type Outreach as Row } from './shared'

type Filter = 'all' | 'direct' | 'group_post'

export function Outreach({ rows }: { rows: Row[] }) {
  const [filter, setFilter] = useState<Filter>('all')
  const [open, setOpen] = useState<string | null>(null)

  const direct = rows.filter(r => r.kind !== 'group_post')
  const posts = rows.filter(r => r.kind === 'group_post')
  const sent = direct.reduce((s, r) => s + r.recipients_count, 0)
  const read = direct.reduce((s, r) => s + r.read, 0)
  const replied = direct.reduce((s, r) => s + r.replied, 0)

  // Which kinds of group post get the most conversation.
  const byCategory = useMemo(() => {
    const m = new Map<string, { posts: number; replies: number; reactions: number }>()
    for (const p of posts) {
      const k = p.category || 'other'
      const s = m.get(k) ?? { posts: 0, replies: 0, reactions: 0 }
      s.posts++; s.replies += p.replies; s.reactions += p.reactions
      m.set(k, s)
    }
    return [...m.entries()].map(([k, s]) => ({ k, ...s, avg: s.posts ? (s.replies + s.reactions) / s.posts : 0 })).sort((a, b) => b.avg - a.avg)
  }, [posts])

  const shown = rows.filter(r => filter === 'all' || (filter === 'group_post' ? r.kind === 'group_post' : r.kind !== 'group_post'))

  return (
    <div>
      <SectionTitle title="Outreach & posts" sub="Everything Claude sends is logged here. Reads and replies fill in from the WhatsApp sync." />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Messages sent" value={sent} hint={`${direct.length} campaigns`} />
        <Kpi label="Read rate" value={pct(read, sent)} />
        <Kpi label="Reply rate" value={pct(replied, sent)} tone={replied ? 'good' : 'default'} />
        <Kpi label="Group posts" value={posts.length} hint={`${posts.reduce((s, p) => s + p.replies, 0)} replies · ${posts.reduce((s, p) => s + p.reactions, 0)} reactions`} />
      </div>

      {byCategory.length > 0 && (
        <Card className="mt-6 p-5">
          <h2 className="mb-3 text-sm font-semibold text-neutral-900">What works in the group</h2>
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-neutral-500"><tr><th className="py-1.5">Post type</th><th className="py-1.5 text-right">Posts</th><th className="py-1.5 text-right">Replies</th><th className="py-1.5 text-right">Reactions</th><th className="py-1.5 text-right">Avg engagement</th></tr></thead>
            <tbody className="divide-y divide-neutral-100">
              {byCategory.map(c => (
                <tr key={c.k}><td className="py-1.5 capitalize text-neutral-800">{c.k}</td><td className="py-1.5 text-right tabular-nums">{c.posts}</td><td className="py-1.5 text-right tabular-nums">{c.replies}</td><td className="py-1.5 text-right tabular-nums">{c.reactions}</td><td className="py-1.5 text-right font-medium tabular-nums">{c.avg.toFixed(1)}</td></tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <div className="mb-3 mt-6 flex gap-2">
        <Chip active={filter === 'all'} onClick={() => setFilter('all')} count={rows.length}>All</Chip>
        <Chip active={filter === 'direct'} onClick={() => setFilter('direct')} count={direct.length}>DMs & broadcasts</Chip>
        <Chip active={filter === 'group_post'} onClick={() => setFilter('group_post')} count={posts.length}>Group posts</Chip>
      </div>

      {shown.length === 0 ? <Empty>Nothing logged yet. Ask Claude to send something and it shows up here.</Empty> : (
        <Card className="divide-y divide-neutral-100">
          {shown.map(r => (
            <button key={r.id} onClick={() => setOpen(open === r.id ? null : r.id)} className="block w-full px-4 py-3 text-left hover:bg-neutral-50">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2">
                  <Badge tone={r.kind === 'group_post' ? 'violet' : r.kind === 'invite' ? 'blue' : 'neutral'}>{KIND_LABEL[r.kind] ?? r.kind}</Badge>
                  <span className="truncate text-sm font-medium text-neutral-800">{r.title || r.message.split('\n')[0]}</span>
                </div>
                <span className="shrink-0 text-xs text-neutral-400">{fmtWhen(r.sent_at)}</span>
              </div>
              <div className="mt-1 text-xs text-neutral-500">
                {r.audience ? `${r.audience} · ` : ''}
                {r.kind === 'group_post'
                  ? `${r.replies} replies · ${r.reactions} reactions`
                  : `${r.recipients_count} sent · ${pct(r.read, r.recipients_count)} read · ${pct(r.replied, r.recipients_count)} replied`}
              </div>
              {open === r.id && <pre className="mt-2 whitespace-pre-wrap rounded-lg bg-neutral-50 p-3 font-sans text-sm text-neutral-700">{r.message}</pre>}
            </button>
          ))}
        </Card>
      )}
    </div>
  )
}
