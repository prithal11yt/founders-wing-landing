import type { NextRequest } from "next/server"
import { bad, db, isValidDayKey, json, serverError, session, unauthorized } from "@/lib/server/admin"

export const dynamic = "force-dynamic"

const STATUSES = ["not_contacted", "reminded", "interested", "said_no"] as const

/** Set a member's renewal status and/or note for one membership cycle.
    Body: { email, expires: "YYYY-MM-DD", status?, note? } */
export async function PATCH(req: NextRequest) {
  if (!session(req)) return unauthorized()
  try {
    const { email, expires, status, note } = await req.json()
    if (typeof email !== "string" || !email.trim()) return bad("email required")
    if (!isValidDayKey(expires)) return bad("expires must be YYYY-MM-DD")
    if (status !== undefined && !STATUSES.includes(status)) return bad(`status must be one of ${STATUSES.join(", ")}`)
    if (note !== undefined && (typeof note !== "string" || note.length > 1000)) return bad("note must be text (max 1000 chars)")
    if (status === undefined && note === undefined) return bad("nothing to update")

    const row: Record<string, unknown> = {
      email: email.trim().toLowerCase(),
      cycle_expires: expires,
      updated_at: new Date().toISOString(),
      updated_by: "admin",
    }
    if (status !== undefined) row.status = status
    if (status === "reminded") row.reminded_at = new Date().toISOString()
    if (note !== undefined) row.note = note.trim() || null

    const { data, error } = await db()
      .from("fw_renewals")
      .upsert(row, { onConflict: "email,cycle_expires" })
      .select("status,reminded_at,last_reply_at,note")
      .single()
    if (error) throw error
    return json({ ok: true, renewal: { status: data.status, remindedAt: data.reminded_at, lastReplyAt: data.last_reply_at, note: data.note } })
  } catch (err) {
    return serverError("admin/renewal PATCH", err)
  }
}
