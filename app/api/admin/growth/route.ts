import type { NextRequest } from "next/server"
import { addDays, db, fetchAll, istDayKey, json, serverError, session, unauthorized } from "@/lib/server/admin"

export const dynamic = "force-dynamic"

type Lead = { id: number; created_at: string; email: string | null; heard_from: string | null; call_status: string | null; ai_tier: string | null }
type Paid = { email: string; created_at: string; amount_paise: number; status: string }
type CallEvent = { lead_id: number; created_at: string }

const REACHED = new Set(["callback", "not_interested", "less_convinced", "interested", "very_convinced", "converted"])
const INTERESTED = new Set(["interested", "very_convinced", "converted"])
const norm = (e: string | null | undefined) => (e ?? "").trim().toLowerCase()
const SOURCE: Record<string, string> = { youtube: "YouTube", twitter: "X / Twitter", "twitter-linkedin": "X / Twitter", whatsapp: "WhatsApp", "friend-referral": "Referral" }

/** Growth funnel: website applicants → contacted → reached → interested → paid,
    plus sources, months, revenue and speed to first call. ?days=30|90|all */
export async function GET(req: NextRequest) {
  if (!session(req)) return unauthorized()
  try {
    const sb = db()
    const daysParam = req.nextUrl.searchParams.get("days")
    const windowDays = daysParam === "30" || daysParam === "90" ? Number(daysParam) : null
    const [leads, paid, events] = await Promise.all([
      fetchAll<Lead>((f, t) => sb.from("waitlist_applications").select("id,created_at,email,heard_from,call_status,ai_tier").range(f, t)),
      fetchAll<Paid>((f, t) => sb.from("fw_memberships").select("email,created_at,amount_paise,status").eq("status", "paid").order("created_at").range(f, t)),
      fetchAll<CallEvent>((f, t) => sb.from("lead_call_events").select("lead_id,created_at").order("created_at").range(f, t)),
    ])

    const today = istDayKey()
    const since = windowDays ? addDays(today, -windowDays + 1) : null
    const firstPaid = new Map<string, Paid>()
    for (const p of paid) if (!firstPaid.has(norm(p.email))) firstPaid.set(norm(p.email), p)
    const firstCall = new Map<number, string>()
    for (const e of events) if (!firstCall.has(e.lead_id)) firstCall.set(e.lead_id, e.created_at)

    const inWindow = leads.filter(l => !since || istDayKey(l.created_at) >= since)
    const stage = (l: Lead) => {
      const isPaid = firstPaid.has(norm(l.email)) || l.call_status === "converted"
      const cs = l.call_status ?? "not_called"
      const contacted = isPaid || cs !== "not_called" || firstCall.has(l.id)
      return { contacted, reached: isPaid || REACHED.has(cs), interested: isPaid || INTERESTED.has(cs), paid: isPaid }
    }
    const staged = inWindow.map(l => ({ l, s: stage(l) }))
    const count = (k: "contacted" | "reached" | "interested" | "paid") => staged.filter(x => x.s[k]).length

    // By source and by AI tier.
    const group = (key: (l: Lead) => string) => {
      const m = new Map<string, { leads: number; contacted: number; paid: number }>()
      for (const { l, s } of staged) {
        const k = key(l)
        const e = m.get(k) ?? { leads: 0, contacted: 0, paid: 0 }
        e.leads++; if (s.contacted) e.contacted++; if (s.paid) e.paid++
        m.set(k, e)
      }
      return [...m.entries()].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.leads - a.leads)
    }

    // Last 12 months (all-time view of trend, independent of the window).
    const months: { month: string; leads: number; members: number; revenue: number }[] = []
    const now = new Date(today + "T00:00:00Z")
    for (let i = 11; i >= 0; i--) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1))
      months.push({ month: d.toISOString().slice(0, 7), leads: 0, members: 0, revenue: 0 })
    }
    const mIndex = new Map(months.map((m, i) => [m.month, i]))
    for (const l of leads) { const i = mIndex.get(istDayKey(l.created_at).slice(0, 7)); if (i != null) months[i].leads++ }
    for (const p of paid) {
      const i = mIndex.get(istDayKey(p.created_at).slice(0, 7))
      if (i == null) continue
      months[i].revenue += Math.round(p.amount_paise / 100)
      if (firstPaid.get(norm(p.email)) === p) months[i].members++
    }

    // Speed to first call, for leads that were called.
    const hours = inWindow.filter(l => firstCall.has(l.id)).map(l => (new Date(firstCall.get(l.id)!).getTime() - new Date(l.created_at).getTime()) / 3_600_000).filter(h => h >= 0).sort((a, b) => a - b)
    const median = hours.length ? hours[Math.floor(hours.length / 2)] : null
    const lastCall = events.length ? events[events.length - 1].created_at : null

    return json({
      window: windowDays ?? "all",
      funnel: { applied: inWindow.length, contacted: count("contacted"), reached: count("reached"), interested: count("interested"), paid: count("paid") },
      sources: group(l => SOURCE[l.heard_from ?? ""] ?? "Other"),
      tiers: group(l => l.ai_tier ?? "unscored"),
      months,
      speed: { medianHours: median, within48h: hours.filter(h => h <= 48).length, called: hours.length, lastCallAt: lastCall },
      notContacted: staged.filter(x => !x.s.contacted).length,
      hotNotContacted: staged.filter(x => !x.s.contacted && x.l.ai_tier === "hot").length,
      revenueTotal: paid.reduce((s, p) => s + Math.round(p.amount_paise / 100), 0),
      paidMembers: firstPaid.size,
    })
  } catch (err) {
    return serverError("admin/growth", err)
  }
}
