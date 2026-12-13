// Shared helpers for the founder dashboard API routes (/api/admin/*).
import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import { NextResponse, type NextRequest } from "next/server"
import { getSession, type LeadsSession } from "@/app/api/leads/verify/route"

export function db(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new Error("Supabase not configured")
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } })
}

/** The signed-in founder, or null. Only the admin role exists now. */
export function session(req: NextRequest): LeadsSession | null {
  const s = getSession(req)
  return s && s.role === "admin" ? s : null
}

export const json = (body: unknown, status = 200) => NextResponse.json(body, { status })
export const unauthorized = () => json({ error: "Unauthorized" }, 401)
export const bad = (msg: string) => json({ error: msg }, 400)
export const serverError = (where: string, err: unknown) => {
  console.error(`[${where}]`, err)
  return json({ error: "Server error" }, 500)
}

// ── Dates: reckoned in IST so "today" matches the founder's day. ──
export const IST_MS = 5.5 * 60 * 60 * 1000
export function istDayKey(d: Date | string | number = Date.now()): string {
  const t = typeof d === "number" ? d : new Date(d).getTime()
  return new Date(t + IST_MS).toISOString().slice(0, 10)
}
export const isValidDayKey = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s)
export function addDays(day: string, n: number): string {
  return new Date(new Date(day + "T00:00:00Z").getTime() + n * 86_400_000).toISOString().slice(0, 10)
}
function weekday(day: string): number {
  return new Date(day + "T00:00:00Z").getUTCDay()
}

// Live sessions run on Wednesdays.
export const SESSION_WEEKDAY = 3
export function nextSessionDay(from = istDayKey()): string {
  return addDays(from, (SESSION_WEEKDAY - weekday(from) + 7) % 7)
}

/** Reads every row of a query in pages of 1000 (Supabase caps a single read). */
export async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const size = 1000
  const rows: T[] = []
  for (let from = 0; ; from += size) {
    const { data, error } = await page(from, from + size - 1)
    if (error) throw error
    rows.push(...(data ?? []))
    if (!data || data.length < size) return rows
  }
}

/** Digits only, with India's country code added to bare 10-digit numbers. */
export function normalizePhone(raw: string | null | undefined): string {
  const d = (raw ?? "").replace(/\D/g, "")
  return d.length === 10 ? `91${d}` : d
}

/** Membership length by plan: starter = 6 months, annual = 12 months. */
export function planMonths(plan: string | null | undefined): number {
  return plan === "annual" ? 12 : 6
}
export function expiresOn(paidAt: string, plan: string | null | undefined): string {
  const d = new Date(paidAt)
  d.setUTCMonth(d.getUTCMonth() + planMonths(plan))
  return d.toISOString().slice(0, 10)
}
