import type { NextRequest } from "next/server"
import { bad, db, isValidDayKey, json, serverError, session, unauthorized } from "@/lib/server/admin"

export const dynamic = "force-dynamic"

const KINDS = ["first_customer", "revenue", "launch", "shipped", "milestone", "other"] as const
const STATUSES = ["suggested", "confirmed", "hidden"] as const
const COLS = "id,member_email,member_name,kind,title,detail,amount_inr,happened_on,source,source_ref,status,testimonial_ok,spotlighted_at,created_at"

type Body = Record<string, unknown>

/** Validates the editable fields; returns an error message or the clean row. */
function clean(b: Body, creating: boolean): string | Record<string, unknown> {
  const row: Record<string, unknown> = {}
  const str = (k: string, max: number, required = false) => {
    const v = b[k]
    if (v === undefined) return required && creating ? `${k} required` : null
    if (v !== null && (typeof v !== "string" || v.length > max)) return `${k} must be text (max ${max})`
    if (required && (!v || !(v as string).trim())) return `${k} required`
    row[k] = typeof v === "string" ? v.trim() || null : null
    return null
  }
  for (const [k, max, req] of [["member_name", 120, true], ["member_email", 200, false], ["title", 200, true], ["detail", 2000, false]] as const) {
    const e = str(k, max, req)
    if (e) return e
  }
  if (b.kind !== undefined) { if (!KINDS.includes(b.kind as never)) return `kind must be one of ${KINDS.join(", ")}`; row.kind = b.kind }
  if (b.status !== undefined) { if (!STATUSES.includes(b.status as never)) return `status must be one of ${STATUSES.join(", ")}`; row.status = b.status }
  if (b.amount_inr !== undefined) {
    if (b.amount_inr !== null && (!Number.isInteger(b.amount_inr) || (b.amount_inr as number) < 0)) return "amount_inr must be a whole number"
    row.amount_inr = b.amount_inr
  }
  if (b.happened_on !== undefined) { if (!isValidDayKey(b.happened_on)) return "happened_on must be YYYY-MM-DD"; row.happened_on = b.happened_on }
  if (b.testimonial_ok !== undefined) { if (typeof b.testimonial_ok !== "boolean") return "testimonial_ok must be true/false"; row.testimonial_ok = b.testimonial_ok }
  if (b.spotlighted !== undefined) row.spotlighted_at = b.spotlighted ? new Date().toISOString() : null
  if (row.member_email) row.member_email = (row.member_email as string).toLowerCase()
  return row
}

/** Add a win by hand (founder). */
export async function POST(req: NextRequest) {
  if (!session(req)) return unauthorized()
  try {
    const row = clean(await req.json(), true)
    if (typeof row === "string") return bad(row)
    const { data, error } = await db().from("fw_wins").insert({ ...row, source: "manual", status: row.status ?? "confirmed", created_by: "admin" }).select(COLS).single()
    if (error) throw error
    return json({ ok: true, win: data })
  } catch (err) {
    return serverError("admin/wins POST", err)
  }
}

/** Edit a win: confirm/hide a suggestion, mark testimonial OK or spotlighted, fix details. Body: { id, ...fields } */
export async function PATCH(req: NextRequest) {
  if (!session(req)) return unauthorized()
  try {
    const body = await req.json()
    if (typeof body.id !== "string" || !body.id) return bad("id required")
    const row = clean(body, false)
    if (typeof row === "string") return bad(row)
    if (Object.keys(row).length === 0) return bad("nothing to update")
    const { data, error } = await db().from("fw_wins").update({ ...row, updated_at: new Date().toISOString() }).eq("id", body.id).select(COLS).single()
    if (error) throw error
    return json({ ok: true, win: data })
  } catch (err) {
    return serverError("admin/wins PATCH", err)
  }
}
