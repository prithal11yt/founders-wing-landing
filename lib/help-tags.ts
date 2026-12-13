// Shared vocabulary for help matching: what members need help with and what
// they can offer. Used by the dashboard and the API, and mirrored in
// ~/founders-wing-ops/CLAUDE.md for Claude's /match skill. Change both together.
export const HELP_TAGS = {
  users: "Finding users / first customers",
  marketing: "Marketing & sales",
  tech: "Tech / dev",
  ai: "AI & automation",
  product: "Product & idea clarity",
  testing: "Beta testing & feedback",
  design: "Design / UI",
  content: "Content & audience",
  funding: "Finance & funding",
  cloud: "Hosting & cloud",
  accountability: "Accountability",
} as const

export type HelpTag = keyof typeof HELP_TAGS
export const HELP_TAG_KEYS = Object.keys(HELP_TAGS) as HelpTag[]

/** Which offers can cover a need. "Finding users" has no direct offer tag, so
    marketing and content people are the helpers for it. */
export const NEED_MATCHES: Record<HelpTag, HelpTag[]> = {
  users: ["marketing", "content"],
  marketing: ["marketing", "content"],
  tech: ["tech", "cloud", "ai"],
  ai: ["ai", "tech"],
  product: ["product"],
  testing: ["testing", "tech", "product"],
  design: ["design"],
  content: ["content", "marketing"],
  funding: ["funding"],
  cloud: ["cloud", "tech"],
  accountability: ["accountability", "product"],
}
