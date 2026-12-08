import raw from './guides.json'

/* Long-form guides for the schemes people search for most (Mudra loan, PMEGP, CGTMSE...).
   A guide adds search-friendly sections and FAQs to an existing /grants/[slug] page; it never
   creates a page of its own. Same rule as data.json: every fact was read on an official page
   on the guide's checkedOn date, and each guide lists the pages it relied on. */

export type GuideBlock =
  | { type: 'p'; text: string }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: string[] }
  | { type: 'table'; head: string[]; rows: string[][]; caption?: string }
  | { type: 'note'; text: string }

export type GuideSection = {
  /** Anchor id. 'eligibility' and 'apply' replace the page's short default lists. */
  id: string
  heading: string
  blocks: GuideBlock[]
}

export type GrantGuide = {
  slug: string
  /** <title>, written the way people search, e.g. "Mudra Loan 2026: Eligibility, Interest Rate…" */
  title: string
  description: string
  h1: string
  intro: string
  sections: GuideSection[]
  faqs: { q: string; a: string }[]
  sources: { label: string; url: string }[]
  checkedOn: string
}

export const GUIDES = raw as GrantGuide[]
export const guideBySlug = (slug: string) => GUIDES.find(g => g.slug === slug)
