'use client'

import { useCallback, useEffect, useState } from 'react'
import { Activity, Handshake, Star, Home as HomeIcon, ListChecks, TrendingUp, LogOut, Megaphone, RefreshCw, RotateCcw, Trophy, Users, UserPlus, Video } from 'lucide-react'
import { Home, type Section } from './_components/home'
import { Members, type MemberFilter } from './_components/members'
import { Leads } from './_components/leads'
import { Outreach } from './_components/outreach'
import { Sessions } from './_components/sessions'
import { Renewals } from './_components/renewals'
import { Wins } from './_components/wins'
import { Help } from './_components/help'
import { Pulse } from './_components/pulse'
import { GrowthView } from './_components/growth'
import { Onboarding } from './_components/onboarding'
import { Priority } from './_components/priority'
import type { Intro, Member, Overview, Question, Renewal, Win } from './_components/shared'

const NAV: { key: Section; label: string; icon: typeof HomeIcon }[] = [
  { key: 'home', label: 'Today', icon: HomeIcon },
  { key: 'priority', label: 'Priority', icon: Star },
  { key: 'members', label: 'Members', icon: Users },
  { key: 'onboarding', label: 'Onboarding', icon: ListChecks },
  { key: 'renewals', label: 'Renewals', icon: RotateCcw },
  { key: 'wins', label: 'Wins', icon: Trophy },
  { key: 'help', label: 'Help matching', icon: Handshake },
  { key: 'pulse', label: 'Group pulse', icon: Activity },
  { key: 'leads', label: 'Leads', icon: UserPlus },
  { key: 'growth', label: 'Growth', icon: TrendingUp },
  { key: 'outreach', label: 'Outreach', icon: Megaphone },
  { key: 'sessions', label: 'Sessions', icon: Video },
]

/** Founder dashboard: one page, twelve sections. Founder-only login. */
export default function AdminPage() {
  const [authed, setAuthed] = useState<boolean | null>(null)
  const [data, setData] = useState<Overview | null>(null)
  const [section, setSection] = useState<Section>('home')
  const [memberFilter, setMemberFilter] = useState<MemberFilter>('all')
  const [loading, setLoading] = useState(false)

  const signedOut = useCallback(() => { setAuthed(false); setData(null) }, [])

  useEffect(() => {
    fetch('/api/leads/verify').then(r => setAuthed(r.ok)).catch(() => setAuthed(false))
  }, [])

  // Keep the session alive while the tab is open (the verify call renews it).
  useEffect(() => {
    if (!authed) return
    const id = setInterval(() => { fetch('/api/leads/verify').then(r => { if (r.status === 401) signedOut() }) }, 30 * 60 * 1000)
    return () => clearInterval(id)
  }, [authed, signedOut])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const r = await fetch('/api/admin/overview')
      if (r.status === 401) return signedOut()
      if (r.ok) setData(await r.json())
    } finally {
      setLoading(false)
    }
  }, [signedOut])
  useEffect(() => { if (authed) load() }, [authed, load])

  const go = (s: Section, f?: MemberFilter) => { if (f) setMemberFilter(f); setSection(s) }

  // Wins: add, update in place, or drop when hidden.
  const setWin = (win: Win, created?: boolean) =>
    setData(d => {
      if (!d) return d
      const rest = (d.wins ?? []).filter(w => w.id !== win.id)
      const wins = win.status === 'hidden' ? rest : created ? [win, ...rest] : (d.wins ?? []).map(w => (w.id === win.id ? win : w))
      return { ...d, wins }
    })

  const setIntro = (intro: Intro, created?: boolean) =>
    setData(d => (d ? { ...d, intros: created ? [intro, ...(d.intros ?? [])] : (d.intros ?? []).map(i => (i.id === intro.id ? intro : i)) } : d))
  const setQuestion = (q: Question) =>
    setData(d => (d ? { ...d, questions: (d.questions ?? []).map(x => (x.id === q.id ? q : x)) } : d))
  const patchMember = (email: string, fields: Partial<Member>) =>
    setData(d => (d ? { ...d, members: d.members.map(m => (m.email === email ? { ...m, ...fields } : m)) } : d))

  // A renewal status change updates the member in place, no reload needed.
  const setRenewal = (email: string, renewal: Renewal) =>
    setData(d => (d ? { ...d, members: d.members.map(m => (m.email === email ? { ...m, renewal } : m)) } : d))

  async function logout() {
    await fetch('/api/leads/auth', { method: 'DELETE' })
    signedOut()
  }

  if (authed === null) return <div className="flex min-h-screen items-center justify-center bg-neutral-50 text-sm text-neutral-400">Loading…</div>
  if (!authed) return <Login onDone={() => setAuthed(true)} />

  return (
    <div className="flex min-h-screen bg-neutral-50 text-neutral-900">
      <aside className="sticky top-0 hidden h-screen w-56 shrink-0 flex-col border-r border-neutral-200 bg-white p-4 md:flex">
        <div className="mb-6 flex items-center gap-2 px-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-neutral-900 text-xs font-bold text-white">FW</div>
          <div className="text-sm font-semibold">Founders Wing</div>
        </div>
        <nav className="space-y-0.5">
          {NAV.map(n => (
            <button key={n.key} onClick={() => setSection(n.key)} className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition ${section === n.key ? 'bg-neutral-100 text-neutral-900' : 'text-neutral-500 hover:bg-neutral-50 hover:text-neutral-800'}`}>
              <n.icon className="h-4 w-4" />{n.label}
            </button>
          ))}
        </nav>
        <div className="mt-auto space-y-0.5">
          <button onClick={load} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-neutral-500 hover:bg-neutral-50"><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />Refresh</button>
          <button onClick={logout} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-neutral-500 hover:bg-neutral-50"><LogOut className="h-4 w-4" />Sign out</button>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        {/* Mobile nav */}
        <div className="sticky top-0 z-40 flex gap-1 overflow-x-auto border-b border-neutral-200 bg-white px-3 py-2 md:hidden">
          {NAV.map(n => (
            <button key={n.key} onClick={() => setSection(n.key)} className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${section === n.key ? 'bg-neutral-900 text-white' : 'text-neutral-500'}`}>{n.label}</button>
          ))}
        </div>

        <main className="mx-auto max-w-6xl p-5 md:p-8">
          {section === 'leads' ? (
            <Leads onUnauthorized={signedOut} />
          ) : section === 'growth' ? (
            <GrowthView onUnauthorized={signedOut} goLeads={() => setSection('leads')} />
          ) : !data ? (
            <p className="text-sm text-neutral-400">Loading…</p>
          ) : section === 'home' ? (
            <Home data={data} go={go} />
          ) : section === 'priority' ? (
            <Priority members={data.members} wins={data.wins ?? []} today={data.today} onMemberChange={patchMember} onUnauthorized={signedOut} />
          ) : section === 'members' ? (
            <Members members={data.members} wins={data.wins ?? []} today={data.today} filter={memberFilter} setFilter={setMemberFilter} onMemberChange={patchMember} onUnauthorized={signedOut} />
          ) : section === 'onboarding' ? (
            <Onboarding members={data.members} today={data.today} onChange={(email, marks) => patchMember(email, { onboarding: { ...(data.members.find(m => m.email === email)?.onboarding ?? { welcomed: false, inGroup: null, posted: false }), marks } })} onUnauthorized={signedOut} />
          ) : section === 'renewals' ? (
            <Renewals members={data.members} today={data.today} onChange={setRenewal} onUnauthorized={signedOut} />
          ) : section === 'pulse' ? (
            <Pulse days={data.groupDaily ?? []} questions={data.questions ?? []} members={data.members} today={data.today} onQuestion={setQuestion} onUnauthorized={signedOut} />
          ) : section === 'help' ? (
            <Help members={data.members} intros={data.intros ?? []} today={data.today} onIntro={setIntro} onUnauthorized={signedOut} />
          ) : section === 'wins' ? (
            <Wins wins={data.wins ?? []} members={data.members} today={data.today} onChange={setWin} onUnauthorized={signedOut} />
          ) : section === 'outreach' ? (
            <Outreach rows={data.outreach} />
          ) : (
            <Sessions sessions={data.sessions} members={data.members.length} nextSession={data.nextSession} />
          )}
        </main>
      </div>
    </div>
  )
}

function Login({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const r = await fetch('/api/leads/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) })
      const d = await r.json()
      if (d.success) onDone()
      else setError(d.error || 'Invalid credentials')
    } catch {
      setError('Connection failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-neutral-50 p-5">
      <form onSubmit={submit} className="w-full max-w-sm rounded-2xl border border-neutral-200 bg-white p-8">
        <div className="mb-6 flex h-10 w-10 items-center justify-center rounded-lg bg-neutral-900 text-sm font-bold text-white">FW</div>
        <h1 className="text-lg font-semibold text-neutral-900">Founders Wing admin</h1>
        <p className="mb-6 text-sm text-neutral-500">Founder access only</p>
        <input type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="Email" className="mb-3 w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-neutral-400" />
        <input type="password" required value={password} onChange={e => setPassword(e.target.value)} placeholder="Password" className="mb-4 w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-neutral-400" />
        <button disabled={busy} className="w-full rounded-lg bg-neutral-900 py-2 text-sm font-medium text-white disabled:opacity-60">{busy ? 'Signing in…' : 'Sign in'}</button>
        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      </form>
    </div>
  )
}
