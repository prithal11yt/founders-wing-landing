import type { NextRequest } from "next/server"
import { bad, db, json, serverError, session, unauthorized } from "@/lib/server/admin"

export const dynamic = "force-dynamic"

const STEPS = ["welcome_dm", "in_group", "posted", "profile", "first_session"] as const

/** Tick or untick an onboarding step by hand. Body: { email, step, done } */
export async function PATCH(req: NextRequest) {
  if (!session(req)) return unauthorized()
  try {
    const { email, step, done } = await req.json()
    if (typeof email !== "string" || !email.trim()) return bad("email required")
    if (!STEPS.includes(step)) return bad(`step must be one of ${STEPS.join(", ")}`)
    if (typeof done !== "boolean") return bad("done must be true/false")
    const sb = db()
    const key = email.trim().toLowerCase()
    const { error } = done
      ? await sb.from("fw_onboarding_marks").upsert({ email: key, step, done_at: new Date().toISOString(), done_by: "admin" }, { onConflict: "email,step" })
      : await sb.from("fw_onboarding_marks").delete().eq("email", key).eq("step", step)
    if (error) throw error
    const { data, error: e2 } = await sb.from("fw_onboarding_marks").select("step").eq("email", key)
    if (e2) throw e2
    return json({ ok: true, marks: (data ?? []).map(r => r.step) })
  } catch (err) {
    return serverError("admin/onboarding PATCH", err)
  }
}
