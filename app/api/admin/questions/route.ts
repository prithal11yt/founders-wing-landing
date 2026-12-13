import type { NextRequest } from "next/server"
import { bad, db, json, serverError, session, unauthorized } from "@/lib/server/admin"

export const dynamic = "force-dynamic"

const STATUSES = ["open", "answered", "dismissed"] as const

/** Mark a group question answered, dismissed or open again. Body: { id, status } */
export async function PATCH(req: NextRequest) {
  if (!session(req)) return unauthorized()
  try {
    const { id, status } = await req.json()
    if (typeof id !== "string" || !id) return bad("id required")
    if (!STATUSES.includes(status)) return bad(`status must be one of ${STATUSES.join(", ")}`)
    const now = new Date().toISOString()
    const { data, error } = await db()
      .from("fw_group_questions")
      .update({ status, answered_at: status === "answered" ? now : null, answered_by: status === "answered" ? "Prithal (dashboard)" : null, updated_at: now })
      .eq("id", id)
      .select("id,chat_id,chat_name,message_id,sender_email,sender_name,question,asked_at,status,answered_at,answered_by")
      .single()
    if (error) throw error
    return json({ ok: true, question: data })
  } catch (err) {
    return serverError("admin/questions PATCH", err)
  }
}
