import type { NextRequest } from "next/server"
import { bad, db, json, serverError, session, unauthorized } from "@/lib/server/admin"
import { HELP_TAG_KEYS } from "@/lib/help-tags"

export const dynamic = "force-dynamic"

const STATUSES = ["suggested", "asked_helper", "connected", "declined", "dropped"] as const
const COLS = "id,need_email,helper_email,topic,reason,status,chat_id,created_at,updated_at"
const escapeLike = (v: string) => v.replace(/[\\%_]/g, "\\$&")

/** Suggest an intro between a member who needs help and a helper. Body: { need_email, helper_email, topic, reason? } */
export async function POST(req: NextRequest) {
  if (!session(req)) return unauthorized()
  try {
    const { need_email, helper_email, topic, reason } = await req.json()
    if (typeof need_email !== "string" || typeof helper_email !== "string" || !need_email || !helper_email) return bad("need_email and helper_email required")
    if (need_email.toLowerCase() === helper_email.toLowerCase()) return bad("a member can't be introduced to themselves")
    if (!HELP_TAG_KEYS.includes(topic)) return bad("unknown topic")
    if (reason !== undefined && reason !== null && (typeof reason !== "string" || reason.length > 500)) return bad("reason must be text (max 500)")
    const sb = db()
    // One open intro per pair and topic is enough.
    const { data: open } = await sb.from("fw_intros").select(COLS)
      .ilike("need_email", escapeLike(need_email)).ilike("helper_email", escapeLike(helper_email)).eq("topic", topic)
      .in("status", ["suggested", "asked_helper", "connected"]).limit(1)
    if (open && open.length) return json({ ok: true, intro: open[0], existing: true })
    const { data, error } = await sb.from("fw_intros")
      .insert({ need_email: need_email.toLowerCase(), helper_email: helper_email.toLowerCase(), topic, reason: reason || null, created_by: "admin" })
      .select(COLS).single()
    if (error) throw error
    return json({ ok: true, intro: data })
  } catch (err) {
    return serverError("admin/intros POST", err)
  }
}

/** Move an intro along. Body: { id, status } */
export async function PATCH(req: NextRequest) {
  if (!session(req)) return unauthorized()
  try {
    const { id, status } = await req.json()
    if (typeof id !== "string" || !id) return bad("id required")
    if (!STATUSES.includes(status)) return bad(`status must be one of ${STATUSES.join(", ")}`)
    const { data, error } = await db().from("fw_intros").update({ status, updated_at: new Date().toISOString() }).eq("id", id).select(COLS).single()
    if (error) throw error
    return json({ ok: true, intro: data })
  } catch (err) {
    return serverError("admin/intros PATCH", err)
  }
}
