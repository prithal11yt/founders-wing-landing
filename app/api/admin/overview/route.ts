import type { NextRequest } from "next/server"
import { COHORT_1_SIZE } from "@/lib/cohort"
import { addDays, db, expiresOn, fetchAll, istDayKey, json, nextSessionDay, normalizePhone, serverError, session, unauthorized } from "@/lib/server/admin"

export const dynamic = "force-dynamic"

type Membership = { email: string; full_name: string; whatsapp: string | null; plan: string; amount_paise: number; status: string; created_at: string }
type Crm = {
  email: string; preferred_name: string | null; membership_status: string; project_name: string | null; building: string | null
  stage: string | null; blocker: string | null; last_contacted: string | null; next_follow_up: string | null; renewal_signal: string | null
  last_whatsapp_at: string | null; whatsapp_msgs_30d: number
  needs: string[] | null; offers: string[] | null; needs_note: string | null; offers_note: string | null
  in_group: boolean | null
  priority: boolean | null; priority_reason: string | null; priority_focus: string | null; priority_since: string | null
}
type Call = { id: string; title: string; call_date: string; topic: string | null }
type Attendance = { call_id: string; member_email: string; marked_by: string | null }
type Outreach = { id: string; kind: string; meta?: Record<string, unknown> | null; title: string | null; message: string; audience: string | null; category: string | null; recipients_count: number; replies: number; reactions: number; sent_at: string; session_id: string | null }
type Recipient = { outreach_id: string; member_email: string | null; status: string; created_at: string }
type Win = { id: string; member_email: string | null; member_name: string; kind: string; title: string; detail: string | null; amount_inr: number | null; happened_on: string; source: string; source_ref: string | null; status: string; testimonial_ok: boolean; spotlighted_at: string | null; created_at: string }
type Intro = { id: string; need_email: string; helper_email: string; topic: string; reason: string | null; status: string; chat_id: string | null; created_at: string; updated_at: string }
type GroupDay = { day: string; chat_id: string; chat_name: string | null; messages: number; member_messages: number; founder_messages: number; sender_emails: string[]; other_senders: number }
type Question = { id: string; chat_id: string; chat_name: string | null; message_id: string; sender_email: string | null; sender_name: string | null; question: string; asked_at: string; status: string; answered_at: string | null; answered_by: string | null }
type Renewal = { email: string; cycle_expires: string; status: string; reminded_at: string | null; last_reply_at: string | null; note: string | null; updated_at: string }

const norm = (e: string | null | undefined) => (e ?? "").trim().toLowerCase()

/** Everything the founder dashboard shows, in one read. The data is small (tens of
    members, hundreds of rows), so one round trip keeps every section instant. */
export async function GET(req: NextRequest) {
  if (!session(req)) return unauthorized()
  try {
    const sb = db()
    const today = istDayKey()
    const [memberships, crm, calls, attendance, outreach, recipients, leads, renewals, wins, intros, groupDaily, questions, marks, postedEver] = await Promise.all([
      fetchAll<Membership>((f, t) => sb.from("fw_memberships").select("email,full_name,whatsapp,plan,amount_paise,status,created_at").order("created_at").range(f, t)),
      fetchAll<Crm>((f, t) => sb.from("fw_crm_members").select("email,preferred_name,membership_status,project_name,building,stage,blocker,last_contacted,next_follow_up,renewal_signal,last_whatsapp_at,whatsapp_msgs_30d,needs,offers,needs_note,offers_note,in_group,priority,priority_reason,priority_focus,priority_since").range(f, t)),
      fetchAll<Call>((f, t) => sb.from("fw_calls").select("id,title,call_date,topic").order("call_date", { ascending: false }).range(f, t)),
      fetchAll<Attendance>((f, t) => sb.from("fw_attendance").select("call_id,member_email,marked_by").range(f, t)),
      fetchAll<Outreach>((f, t) => sb.from("fw_outreach").select("id,kind,meta,title,message,audience,category,recipients_count,replies,reactions,sent_at,session_id").order("sent_at", { ascending: false }).range(f, t)),
      fetchAll<Recipient>((f, t) => sb.from("fw_outreach_recipients").select("outreach_id,member_email,status,created_at").range(f, t)),
      fetchAll<{ id: number; created_at: string; ai_tier: string | null; status: string | null; call_status: string | null; email: string | null }>((f, t) =>
        sb.from("waitlist_applications").select("id,created_at,ai_tier,status,call_status,email").range(f, t)),
      fetchAll<Renewal>((f, t) => sb.from("fw_renewals").select("email,cycle_expires,status,reminded_at,last_reply_at,note,updated_at").range(f, t)),
      fetchAll<Win>((f, t) => sb.from("fw_wins").select("id,member_email,member_name,kind,title,detail,amount_inr,happened_on,source,source_ref,status,testimonial_ok,spotlighted_at,created_at").neq("status", "hidden").order("happened_on", { ascending: false }).range(f, t)),
      fetchAll<Intro>((f, t) => sb.from("fw_intros").select("id,need_email,helper_email,topic,reason,status,chat_id,created_at,updated_at").order("created_at", { ascending: false }).range(f, t)),
      fetchAll<GroupDay>((f, t) => sb.from("fw_group_daily").select("day,chat_id,chat_name,messages,member_messages,founder_messages,sender_emails,other_senders").gte("day", addDays(istDayKey(), -60)).order("day").range(f, t)),
      fetchAll<Question>((f, t) => sb.from("fw_group_questions").select("id,chat_id,chat_name,message_id,sender_email,sender_name,question,asked_at,status,answered_at,answered_by").gte("asked_at", addDays(istDayKey(), -60)).order("asked_at", { ascending: false }).range(f, t)),
      fetchAll<{ email: string; step: string; done_at: string }>((f, t) => sb.from("fw_onboarding_marks").select("email,step,done_at").range(f, t)),
      fetchAll<{ sender_emails: string[] }>((f, t) => sb.from("fw_group_daily").select("sender_emails").range(f, t)),
    ])

    // Paid memberships, earliest first: member number decides the cohort,
    // the latest payment decides plan and expiry.
    const paid = memberships.filter(m => m.status === "paid")
    const firstPaid = new Map<string, Membership>()
    const lastPaid = new Map<string, Membership>()
    for (const m of paid) {
      const e = norm(m.email)
      if (!firstPaid.has(e)) firstPaid.set(e, m)
      lastPaid.set(e, m)
    }
    const paymentsBy = new Map<string, number>()
    for (const m of paid) paymentsBy.set(norm(m.email), (paymentsBy.get(norm(m.email)) ?? 0) + 1)
    // Renewal state is keyed by member + the expiry of the cycle it is about.
    const renewalFor = new Map(renewals.map(r => [`${norm(r.email)}|${r.cycle_expires}`, r]))
    // Onboarding signals.
    const welcomeIds = new Set(outreach.filter(o => o.meta?.welcome === true || /welcome/i.test(o.title ?? "")).map(o => o.id))
    const welcomed = new Set(recipients.filter(r => welcomeIds.has(r.outreach_id)).map(r => norm(r.member_email)))
    const posted = new Set(postedEver.flatMap(d => d.sender_emails.map(norm)))
    const marksBy = new Map<string, string[]>()
    for (const mk of marks) marksBy.set(norm(mk.email), [...(marksBy.get(norm(mk.email)) ?? []), mk.step])
    const memberNo = new Map<string, number>()
    ;[...firstPaid.keys()].forEach((e, i) => memberNo.set(e, i + 1))

    const callDate = new Map(calls.map(c => [c.id, c.call_date]))
    const attendedBy = new Map<string, string[]>()
    for (const a of attendance) {
      const e = norm(a.member_email)
      const d = callDate.get(a.call_id)
      if (!d) continue
      attendedBy.set(e, [...(attendedBy.get(e) ?? []), d])
    }
    const reachedBy = new Map<string, { sent: number; read: number; replied: number }>()
    const lastOutreachAt = new Map<string, string>()
    for (const r of recipients) {
      const e = norm(r.member_email)
      if (!e) continue
      const s = reachedBy.get(e) ?? { sent: 0, read: 0, replied: 0 }
      s.sent++
      if (r.status === "read" || r.status === "replied") s.read++
      if (r.status === "replied") s.replied++
      reachedBy.set(e, s)
      if (!lastOutreachAt.has(e) || r.created_at > (lastOutreachAt.get(e) ?? "")) lastOutreachAt.set(e, r.created_at)
    }

    const members = crm
      .filter(c => c.membership_status === "active")
      .map(c => {
        const e = norm(c.email)
        const first = firstPaid.get(e)
        const last = lastPaid.get(e)
        const no = memberNo.get(e) ?? null
        const attended = (attendedBy.get(e) ?? []).sort().reverse()
        const expires = last ? expiresOn(last.created_at, last.plan) : null
        const r = expires ? renewalFor.get(`${e}|${expires}`) : undefined
        return {
          email: c.email,
          name: c.preferred_name || last?.full_name || first?.full_name || c.email.split("@")[0],
          phone: normalizePhone(last?.whatsapp),
          plan: last?.plan ?? null,
          paidOn: first ? first.created_at.slice(0, 10) : null,
          expires,
          lastPaidOn: last ? last.created_at.slice(0, 10) : null,
          lastAmountPaise: last?.amount_paise ?? null,
          payments: paymentsBy.get(e) ?? 0,
          renewal: { status: r?.status ?? "not_contacted", remindedAt: r?.reminded_at ?? null, lastReplyAt: r?.last_reply_at ?? null, note: r?.note ?? null },
          memberNo: no,
          cohort: no == null ? null : no <= COHORT_1_SIZE ? 1 : 2,
          building: c.project_name || c.building || null,
          stage: c.stage,
          blocker: c.blocker,
          lastContacted: c.last_contacted,
          nextFollowUp: c.next_follow_up,
          lastWhatsapp: c.last_whatsapp_at,
          whatsappMsgs30d: c.whatsapp_msgs_30d ?? 0,
          sessionsAttended: attended.length,
          lastAttended: attended[0] ?? null,
          attended45: attended.filter(d => d >= addDays(today, -45)).length,
          lastOutreachAt: lastOutreachAt.get(e) ?? null,
          outreach: reachedBy.get(e) ?? { sent: 0, read: 0, replied: 0 },
          onboarding: { welcomed: welcomed.has(e), inGroup: c.in_group, posted: posted.has(e) || !!c.last_whatsapp_at, marks: marksBy.get(e) ?? [] },
          needs: c.needs ?? [],
          offers: c.offers ?? [],
          needsNote: c.needs_note,
          offersNote: c.offers_note,
          priority: !!c.priority,
          priorityReason: c.priority_reason,
          priorityFocus: c.priority_focus,
          prioritySince: c.priority_since,
        }
      })
      .sort((a, b) => (a.memberNo ?? 9999) - (b.memberNo ?? 9999))

    const attendCount = new Map<string, number>()
    const fullCount = new Set<string>() // calls with at least one row not taken from a transcript
    for (const a of attendance) {
      attendCount.set(a.call_id, (attendCount.get(a.call_id) ?? 0) + 1)
      if (a.marked_by !== "gemini-transcript") fullCount.add(a.call_id)
    }
    const invitedBySession = new Map<string, number>()
    for (const o of outreach) if (o.session_id && o.kind !== "group_post") invitedBySession.set(o.session_id, (invitedBySession.get(o.session_id) ?? 0) + o.recipients_count)

    const statsFor = new Map<string, { read: number; replied: number }>()
    for (const r of recipients) {
      const s = statsFor.get(r.outreach_id) ?? { read: 0, replied: 0 }
      if (r.status === "read" || r.status === "replied") s.read++
      if (r.status === "replied") s.replied++
      statsFor.set(r.outreach_id, s)
    }

    const weekAgo = addDays(today, -7)
    return json({
      today,
      nextSession: nextSessionDay(today),
      members,
      sessions: calls.map(c => ({ ...c, attended: attendCount.get(c.id) ?? 0, invited: invitedBySession.get(c.id) ?? 0, speakersOnly: (attendCount.get(c.id) ?? 0) > 0 && !fullCount.has(c.id) })),
      wins,
      intros,
      groupDaily,
      questions,
      outreach: outreach.map(o => ({ ...o, ...(statsFor.get(o.id) ?? { read: 0, replied: 0 }) })),
      leads: {
        total: leads.length,
        newThisWeek: leads.filter(l => istDayKey(l.created_at) >= weekAgo).length,
        hotUncalled: leads.filter(l => l.ai_tier === "hot" && (!l.call_status || l.call_status === "not_called")).length,
      },
    })
  } catch (err) {
    return serverError("admin/overview", err)
  }
}
