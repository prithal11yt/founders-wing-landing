# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

- **Dev server**: `npm run dev` (runs on port 3001)
- **Build**: `npm run build`
- **Lint**: `npm run lint` (eslint)
- **Security tests**: `npm run test:security` (admin login and that every admin/leads API refuses non-founders). No other test framework is configured.

## Architecture

Next.js 16 (app router) + React 19 landing page for the Founders Wing AI-first founder community, hosted on a **Hostinger VPS** since 16 Nov 2026 (nginx + pm2; see `deploy/hostinger/README.md`). A cron job on the server deploys every push to `main` within about 2 minutes. Vercel still builds each push as a fallback copy, and `netlify.toml` is unused.

### Stack
- **Styling**: Tailwind CSS v4 via `@tailwindcss/postcss` — config is in `app/globals.css`, not a separate tailwind.config file
- **UI primitives**: shadcn/ui components in `components/ui/`
- **Headless components**: Radix UI (accordion, dialog, tabs, select, etc.)
- **Animations**: Framer Motion + custom IntersectionObserver-based `ScrollReveal` component
- **Forms**: plain React state, validated again on the server
- **Database**: Supabase (table: `waitlist_applications`)
- **Fonts**: Space Grotesk (display), Inter (body), JetBrains Mono (mono) — loaded via `next/font/google` in `app/layout.tsx`

### Key directories
- `app/page.tsx` — Main landing page, orchestrates all sections
- `app/api/waitlist/` — Waitlist form submission → Supabase insert (deduplicates by email)
- `app/admin/` — Founder dashboard (single page, founder-only login). `app/leads/` just redirects here.
- `app/api/admin/` — Dashboard data (`overview`, `member`). `app/api/leads/` — login (`auth`, `verify`) and the leads API.
- `app/blog/` + `app/[category]/[slug]/` — MDX blog; source files in `content/blog/`, parsed via `lib/blog.ts` using gray-matter + next-mdx-remote
- `components/` — Section components (challenge-spotlight, meet-founder, faq-section, value-stack, interactive-bento, etc.)
- `components/mdx/` — MDX-specific render components
- `hooks/` — Custom hooks (use-scroll-reveal, use-mobile, use-toast)
- `lib/utils.ts` — `cn()` utility (clsx + tailwind-merge)
- `scripts/generate-seo-content.mjs` — Run with `npm run generate-seo` to generate blog/SEO content

### Neumorphic design system
Custom CSS classes defined in `globals.css` — use these instead of raw shadows/borders:
- `.neu-flat` — Glassmorphism card (blur, subtle border/shadow)
- `.neu-pressed` — Inset/pressed state
- `.neu-convex` — Raised/3D element
- `.neu-concave` — Sunken element
- `.neu-interactive` — Adds hover/active transforms and glow

Accent color tokens: `text-accent-cyan` (#0ea5e9), `text-violet-400`, `text-amber-400`.

### ScrollReveal pattern
Components use `<ScrollReveal variant="fade-up">` for scroll-triggered animations. The `InteractiveBento` component has its own IntersectionObserver — do NOT wrap it in an additional ScrollReveal (causes double-opacity-zero and cards won't appear).

### Leads dashboard call_status field
`waitlist_applications` Supabase table has a `call_status` column with values: `not_called | no_answer | callback | not_interested | less_convinced | interested | very_convinced | converted`. The `allowedFields` list in `app/api/leads/update/route.ts` must include any field you want to update — adding a field to the UI without adding it here silently returns 403.

### Founder dashboard (`/admin`, `/api/admin/*`)
One page for the founder only; there are no human community managers since Dec 2026 and the team tracker, member portal (`/members`, journeys) and `/analytics` were removed. Old tables (`fw_member_touchpoints`, `fw_crm_goals`, `fw_daily_checkins`, `fw_ideas`, etc.) were kept and are shown read-only as "last known" history on member profiles.
- **Login:** `/api/leads/auth` (cookie `fw_leads_token`), admin role only. `TEAM_EMAIL`/`TEAM_PASSWORD` are ignored and any team token is rejected in `verifyToken`.
- **Sections** (client-side, `app/admin/_components/`): Today (`home.tsx`), Priority members (`priority.tsx`), Members CRM with filter chips and a profile drawer (`members.tsx`), Onboarding (`onboarding.tsx`), Renewals board (`renewals.tsx`), Wins board (`wins.tsx`), Help matching (`help.tsx`), Group pulse (`pulse.tsx`), Leads, Growth (`growth.tsx`) (`leads.tsx`, uses `/api/leads/*`), Outreach & posts (`outreach.tsx`), Sessions (`sessions.tsx`). Shared types and primitives in `shared.tsx`.
- **Data:** `/api/admin/overview` returns everything in one read (members, sessions, outreach, lead counts); `/api/admin/member` returns one profile (GET) and appends a dated note (POST). Helpers in `lib/server/admin.ts`.
- **Members** = `fw_crm_members` with `membership_status='active'`, joined to paid `fw_memberships` by lower-cased email. Member number = order of first payment; numbers 1–50 are Cohort 1. Expiry = latest payment + 6 months (starter) or 12 months (annual).
- **Health score:** `healthOf()` in `app/admin/_components/shared.tsx`, 0–100 computed in the browser from the overview data (sessions in the last 45 days 40, last WhatsApp message 35, replies to outreach 15, recent contact or new member 10; 60+ healthy, 30–59 watch, <30 at risk). The same definition is in `~/founders-wing-ops/CLAUDE.md` for Claude's `/nudge`; change both together.
- **Wins:** `fw_wins` (kind, title, detail, amount_inr, happened_on, source whatsapp/session/manual, `source_ref` unique for idempotent imports, status suggested/confirmed/hidden, `testimonial_ok`, `spotlighted_at`). Claude adds wins only as `suggested`; the founder confirms on the Wins board (`wins.tsx`) via `POST`/`PATCH /api/admin/wins`. Migration: `supabase/migrations/20261213_wins.sql`.
- **Help matching:** `fw_crm_members.needs` / `offers` (tag arrays from `lib/help-tags.ts`, with `NEED_MATCHES` saying which offers cover a need) plus `needs_note` / `offers_note`, and `fw_intros` (need_email, helper_email, topic, status suggested/asked_helper/connected/declined/dropped). Help section in `help.tsx`; tags edited on the member profile (`PATCH /api/admin/member`), intros via `POST`/`PATCH /api/admin/intros`. The tag list is mirrored in `~/founders-wing-ops/CLAUDE.md`. Migration: `supabase/migrations/20261213_help_matching.sql`.
- **Group pulse:** `fw_group_daily` (per group per IST day: messages, founder/member counts, `sender_emails`) and `fw_group_questions` (member questions, status open/answered/dismissed), filled by Claude's nightly `/sync` from Periskope (no server-side WhatsApp access). Section in `pulse.tsx` (single-series bar chart with hover tooltip); questions changed via `PATCH /api/admin/questions`. Migration: `supabase/migrations/20261213_group_pulse.sql`.
- **Growth:** `GET /api/admin/growth?days=30|90|all` computes the funnel from `waitlist_applications` (contacted = call_status set or a `lead_call_events` row; reached/interested from call_status), matched to paid `fw_memberships` by email (or call_status `converted`), plus sources, AI tiers, last 12 months of leads/new members/revenue, and speed to first call. Loaded only when the Growth section opens (`growth.tsx`). No tables of its own.
- **Priority members:** serious builders the founder focuses on first. `fw_crm_members.priority` (bool), `priority_reason`, `priority_focus` (what we're helping with now), `priority_since`. Set from the Priority section, the star on a member profile, or by Claude after the founder agrees (`PATCH /api/admin/member` with `priority`). Today flags priority members not contacted for 7+ days. "Send to priority members" in `~/founders-wing-ops` selects `priority = true`. Migration: `supabase/migrations/20261214_priority_members.sql`.
- **Onboarding:** 5-step checklist per member (`onboardingOf()` in `shared.tsx`): welcome DM (an `fw_outreach` with `meta.welcome` or a "welcome" title), `fw_crm_members.in_group` (kept current by the nightly sync), posted in a group (`fw_group_daily`), profile (building or help tags), first session (`fw_attendance`). Manual ticks in `fw_onboarding_marks` via `PATCH /api/admin/onboarding`. Section in `onboarding.tsx`. Migration: `supabase/migrations/20261213_onboarding.sql`.
- **Renewals:** `fw_renewals`, one row per member per cycle (`email` lower-case + `cycle_expires`), status `not_contacted | reminded | interested | said_no`. Shown in the Renewals section, changed via `PATCH /api/admin/renewal`. "Renewed" isn't stored: a member renewed when a newer paid `fw_memberships` row moves their expiry past `cycle_expires`. Migration: `supabase/migrations/20261213_renewals.sql`.
- **Outreach log:** `fw_outreach` (one row per DM campaign, broadcast or group post) and `fw_outreach_recipients` (one row per person, with sent/delivered/read/replied). Written by Claude when it sends through Periskope (see the private `~/founders-wing-ops` folder); `fw_crm_members.last_whatsapp_at` / `whatsapp_msgs_30d` are filled by the same sync. Migration: `supabase/migrations/20261213_outreach_log.sql`.

### Founder events directory (`/events`, `/api/cron/events`)
SEO directory of founder and startup events in India. Table `fw_events` (migration in Supabase, RLS on, service role only). Listings are facts plus our own AI summary; never display a source's description.
- **Weekly refresh** runs from `vercel.json` crons on Sunday night UTC, one step per source so a slow one can't starve the rest: `eventbrite`, `meetup`, `luma`, `allevents` (crawl), `enrich` three times (read event pages, mark duplicates, AI relevance check, publish), `verify` (re-check booking links, hide dead ones). Code is in `lib/events/` (`sources.ts`, `classify.ts`, `refresh.ts`). Status is in `fw_settings` key `events_refresh`.
- **Auth**: with `CRON_SECRET` set the route needs the Bearer token. Without it, it accepts only the `vercel-cron/` user agent and limits each step to one run per 20 minutes.
- **Sources rate-limit quickly**, Eventbrite above all, so pacing lives in `pace()` and a 429 stops that source for the rest of the run. Event statuses: `pending`, `published`, `rejected`, `duplicate`, `cancelled`, `hidden`.
- **Flagship events** (`source='curated'`) come from research, not a crawl, and were each checked on an official page. The weekly job re-checks their links but doesn't find new ones.
- **Pages** cache for an hour (`revalidate`, tag `events`). Landing pages are built from `lib/events/hubs.ts`; under `INDEX_MIN_EVENTS` a page is noindexed and left out of the sitemap, so new landing pages must go through `indexableHubPaths`. Filters run client-side in `components/events/event-browser.tsx`, with the first page of cards in the server HTML. Dates always display in IST (`lib/events/format.ts`).

### Business ideas directory (`/ideas`)
Free SEO pages, one per idea, in `lib/ideas/data.json` (static, built at deploy). They are short summaries in our own words of the plans sold as the ₹499 "100 Business Ideas PDF", so never add a full plan, revenue projections or the plans' unverified market stats. This repo is public. Costs and prices come from the plans and are labelled as estimates. Landing pages come from `lib/ideas/index.ts`; under `INDEX_MIN_IDEAS` a page is noindexed and left out of the sitemap.

### Grants directory (`/grants`)
Hand-researched list of grants, schemes, loans and credits in `lib/grants/data.json`. Every entry was read on an official page on its `checkedOn` date; don't add an entry from a blog or aggregator. Nothing refreshes this automatically, so it needs re-checking by hand. Closed schemes keep their page and appear in a "Closed" block on `/grants`, because people still search for them. Status badges compare `deadline` to today, so pages revalidate daily.
- **Scheme guides** (`lib/grants/guides.json`, types in `lib/grants/guides.ts`): long-form sections and FAQs for the schemes people search for most (Mudra, PMEGP, CGTMSE, Stand-Up India, Seed Fund). A guide adds to the existing `/grants/[slug]` page: it sets the `<title>`/H1 in search wording, adds a table of contents, sections and FAQPage schema, and its `eligibility`/`apply` sections replace the short default lists. Same rule as `data.json`: official pages only, listed in the guide's `sources`, with its own `checkedOn`. Re-check guides when the scheme changes.
- The loans hub (`/grants/type/loan`) also lists credit guarantees and PMEGP (`BANK_LINKED_SUBSIDIES`), because that is what people searching "MSME loan" want.

### Environment variables
- `NEXT_PUBLIC_SUPABASE_URL` — Supabase project URL
- `SUPABASE_SERVICE_ROLE_KEY` — Supabase admin key (server-side only)
- `LEADS_AUTH_SECRET` — JWT signing secret for leads dashboard
- `LEADS_PASSWORD` — Dashboard login password
- `CRON_SECRET` — Optional but recommended. Locks the weekly events refresh to Vercel Cron
- `OPENAI_API_KEY` or `ANTHROPIC_API_KEY` — Needed by the events relevance check and the lead qualifier

### Build config
`next.config.mjs` ignores TypeScript build errors and uses unoptimized images. Production runs on the Hostinger VPS; secrets live only in `/var/www/fw-site/.env.production` there. `netlify.toml` is unused.
