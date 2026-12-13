import type { NextRequest } from "next/server"
import { bad, db, istDayKey, json, serverError, session, unauthorized } from "@/lib/server/admin"
import { HELP_TAG_KEYS } from "@/lib/help-tags"

export const dynamic = "force-dynamic"

const escapeLike = (s: string) => s.replace(/[\\%_]/g, "\\$&")

/** One member's profile: CRM record, application, attendance, everything sent to
    them, and the older team notes kept as "last known" history. */
export async function GET(req: NextRequest) {
  if (!session(req)) return unauthorized()
  const email = req.nextUrl.searchParams.get("email")?.trim()
  if (!email) return bad("email required")
  try {
    const sb = db()
    const like = escapeLike(email)
    const [crm, application, history, attendance, recipients, touchpoints, goals] = await Promise.all([
      sb.from("fw_crm_members").select("*").ilike("email", like).maybeSingle(),
      sb.from("waitlist_applications").select("what_building,join_reason,heard_from,created_at,twitter_handle").ilike("email", like).order("created_at", { ascending: false }).limit(1).maybeSingle(),
      sb.from("fw_crm_history").select("field,old_value,new_value,reason,changed_by,changed_at").ilike("email", like).order("changed_at", { ascending: false }).limit(50),
      sb.from("fw_attendance").select("call_id,created_at,fw_calls(title,call_date)").ilike("member_email", like),
      sb.from("fw_outreach_recipients").select("status,read_at,replied_at,created_at,fw_outreach(kind,title,message,sent_at)").ilike("member_email", like).order("created_at", { ascending: false }).limit(50),
      sb.from("fw_member_touchpoints").select("channel,outcome,note,reasons,wants,created_at").ilike("member_email", like).order("created_at", { ascending: false }).limit(20),
      sb.from("fw_crm_goals").select("goal,next_action,status,result,set_on,due_on").ilike("email", like).order("set_on", { ascending: false }).limit(10),
    ])
    for (const r of [crm, application, history, attendance, recipients, touchpoints, goals]) if (r.error) throw r.error
    if (!crm.data) return json({ error: "Not found" }, 404)
    return json({
      crm: crm.data,
      application: application.data,
      history: history.data ?? [],
      attendance: attendance.data ?? [],
      messages: recipients.data ?? [],
      touchpoints: touchpoints.data ?? [],
      goals: goals.data ?? [],
    })
  } catch (err) {
    return serverError("admin/member GET", err)
  }
}

/** Set a member's help tags. Body: { email, needs?: string[], offers?: string[] } */
export async function PATCH(req: NextRequest) {
  if (!session(req)) return unauthorized()
  try {
    const { email, needs, offers } = await req.json()
    if (typeof email !== "string" || !email.trim()) return bad("email required")
    const ok = (v: unknown) => v === undefined || (Array.isArray(v) && v.length <= 11 && v.every(t => HELP_TAG_KEYS.includes(t)))
    if (!ok(needs) || !ok(offers)) return bad("needs/offers must be lists of known tags")
    if (needs === undefined && offers === undefined) return bad("nothing to update")
    const row: Record<string, unknown> = { help_updated_at: new Date().toISOString(), updated_at: new Date().toISOString(), updated_by: "admin" }
    if (needs !== undefined) row.needs = [...new Set(needs as string[])]
    if (offers !== undefined) row.offers = [...new Set(offers as string[])]
    const { data, error } = await db().from("fw_crm_members").update(row).ilike("email", escapeLike(email.trim())).select("needs,offers").maybeSingle()
    if (error) throw error
    if (!data) return json({ error: "Not found" }, 404)
    return json({ ok: true, needs: data.needs, offers: data.offers })
  } catch (err) {
    return serverError("admin/member PATCH", err)
  }
}

/** Add a dated note to a member (appended to call_notes, also logged in history). */
export async function POST(req: NextRequest) {
  if (!session(req)) return unauthorized()
  try {
    const { email, note } = await req.json()
    if (typeof email !== "string" || !email.trim()) return bad("email required")
    if (typeof note !== "string" || !note.trim() || note.length > 2000) return bad("note required (max 2000 chars)")
    const sb = db()
    const { data: row, error } = await sb.from("fw_crm_members").select("email,call_notes").ilike("email", escapeLike(email.trim())).maybeSingle()
    if (error) throw error
    if (!row) return json({ error: "Not found" }, 404)
    const line = `[${istDayKey()}] ${note.trim()}`
    const call_notes = [row.call_notes, line].filter(Boolean).join("\n")
    const up = await sb.from("fw_crm_members").update({ call_notes, updated_at: new Date().toISOString(), updated_by: "admin" }).eq("email", row.email)
    if (up.error) throw up.error
    await sb.from("fw_crm_history").insert({ email: row.email, field: "note", old_value: null, new_value: note.trim(), reason: "Added on dashboard", changed_by: "admin" })
    return json({ ok: true, call_notes })
  } catch (err) {
    return serverError("admin/member POST", err)
  }
}
