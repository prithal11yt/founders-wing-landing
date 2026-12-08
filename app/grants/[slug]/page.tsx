import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ArrowUpRight, Check } from 'lucide-react'
import { CommunityBand, Crumbs, FaqSection } from '@/components/events/hub-page'
import { GrantCard, StatusBadge } from '@/components/grants/hub-page'
import { SITE_NAME, SITE_URL } from '@/lib/site'
import { GRANTS, KIND_LABELS, fmtDate, grantBySlug, grantJsonLd, placeLabel, relatedGrants, repayLabel, type Grant } from '@/lib/grants'
import { guideBySlug, type GuideBlock } from '@/lib/grants/guides'

type Props = { params: Promise<{ slug: string }> }

// Status badges depend on today's date, so rebuild daily.
export const revalidate = 86400
export const dynamicParams = false
export const generateStaticParams = () => GRANTS.map(g => ({ slug: g.slug }))

// A guide, where there is one, titles the page the way people search for the scheme.
const pageTitle = (g: Grant) => guideBySlug(g.slug)?.title ?? `${g.name}: Status, Amount and Eligibility`
const pageDescription = (g: Grant) => guideBySlug(g.slug)?.description ?? `${g.amount ? `${g.amount}. ` : ''}${g.summary}`.slice(0, 300)

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const g = grantBySlug(slug)
  if (!g) return { robots: { index: false, follow: true } }
  const url = `${SITE_URL}/grants/${g.slug}`
  const title = pageTitle(g)
  const description = pageDescription(g)
  return {
    title, description, alternates: { canonical: url },
    openGraph: { title, description, url, siteName: SITE_NAME, type: 'article', locale: 'en_IN' },
    twitter: { card: 'summary_large_image', title, description },
  }
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-[18px] bg-neutral-50 p-4">
      <p className="text-[12px] text-neutral-500">{label}</p>
      <p className="mt-1 text-[15px] font-medium leading-snug text-neutral-950">{children}</p>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="text-2xl font-medium tracking-[-0.03em]">{title}</h2>
      <div className="mt-3 text-[16px] leading-relaxed text-neutral-700">{children}</div>
    </section>
  )
}

function Blocks({ blocks }: { blocks: GuideBlock[] }) {
  return (
    <div className="space-y-4">
      {blocks.map((b, i) => {
        if (b.type === 'p') return <p key={i}>{b.text}</p>
        if (b.type === 'note') return <p key={i} className="rounded-[14px] bg-amber-50 px-4 py-3 text-[15px] text-amber-950">{b.text}</p>
        if (b.type === 'ul') return (
          <ul key={i} className="space-y-2.5">
            {b.items.map(item => <li key={item} className="flex items-start gap-3"><Check className="mt-1 h-4 w-4 shrink-0 text-neutral-400" strokeWidth={2.5} /><span>{item}</span></li>)}
          </ul>
        )
        if (b.type === 'ol') return (
          <ol key={i} className="space-y-3">
            {b.items.map((step, n) => (
              <li key={step} className="flex items-start gap-3">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-neutral-900 text-[12px] font-medium text-white">{n + 1}</span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        )
        return (
          <div key={i} className="overflow-x-auto rounded-[18px] border border-neutral-200">
            <table className="w-full min-w-[480px] border-collapse text-left text-[15px]">
              {b.caption ? <caption className="px-4 pt-3 text-left text-[13px] text-neutral-500">{b.caption}</caption> : null}
              <thead><tr>{b.head.map(h => <th key={h} className="border-b border-neutral-200 bg-neutral-50 px-4 py-2.5 text-[13px] font-medium text-neutral-500">{h}</th>)}</tr></thead>
              <tbody>{b.rows.map((r, n) => <tr key={n} className="border-b border-neutral-100 last:border-0">{r.map((c, k) => <td key={k} className="px-4 py-2.5 align-top">{c}</td>)}</tr>)}</tbody>
            </table>
          </div>
        )
      })}
    </div>
  )
}

export default async function GrantPage({ params }: Props) {
  const { slug } = await params
  const g = grantBySlug(slug)
  if (!g) notFound()
  const guide = guideBySlug(g.slug)
  const jsonLd = grantJsonLd(g, pageTitle(g), pageDescription(g), guide)
  const has = (id: string) => !!guide?.sections.some(s => s.id === id)
  const label = g.shortName ?? g.name
  const closed = g.status === 'closed'

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />

      <article className="pt-32 md:pt-40">
        <div className="mx-auto max-w-3xl px-5">
          <Crumbs items={[{ name: 'Grants', href: '/grants' }, { name: label, href: `/grants/${g.slug}` }]} />
          <div className="mt-5"><StatusBadge grant={g} /></div>
          <h1 className="mt-3 text-4xl font-medium leading-[1.06] tracking-[-0.04em] md:text-[48px]">{guide?.h1 ?? g.name}</h1>
          <p className="mt-2 text-[15px] text-neutral-500">{guide ? `${g.name} · ${g.provider}` : g.provider}</p>
          <p className="mt-4 text-[17px] leading-relaxed text-neutral-700">{guide?.intro ?? g.summary}</p>

          <div className="mt-8 grid gap-3 sm:grid-cols-2">
            <Fact label="What you can get">{g.amount ?? 'See the official page'}</Fact>
            <Fact label="Do you repay it?">{repayLabel(g)}</Fact>
            <Fact label="Type">{KIND_LABELS[g.kind]}</Fact>
            <Fact label="Where">{placeLabel(g)}</Fact>
          </div>

          <a href={g.applyUrl ?? g.officialUrl} target="_blank" rel="noopener noreferrer" className="mt-6 inline-flex h-12 items-center gap-2 rounded-full bg-neutral-900 px-6 text-[15px] font-medium text-white transition-colors hover:bg-neutral-700">
            {g.applyUrl ? 'Apply on the official site' : 'Go to the official page'} <ArrowUpRight className="h-4 w-4" />
          </a>

          {guide ? (
            <nav aria-label="On this page" className="mt-10 rounded-[18px] border border-neutral-200 p-5">
              <p className="text-[12px] text-neutral-500">On this page</p>
              <ul className="mt-2 grid gap-1.5 text-[15px] sm:grid-cols-2">
                {guide.sections.map(s => <li key={s.id}><a href={`#${s.id}`} className="text-neutral-800 underline-offset-4 hover:underline">{s.heading}</a></li>)}
                {guide.faqs.length ? <li><a href="#faqs" className="text-neutral-800 underline-offset-4 hover:underline">Questions people ask</a></li> : null}
              </ul>
            </nav>
          ) : null}

          <div className="mt-12 space-y-10">
            <Section title="Current status"><p>{g.statusNote}{g.deadline ? ` Published deadline: ${fmtDate(g.deadline)}.` : ''}</p></Section>
            {has('eligibility') ? null : <Section title={closed ? 'Who it was for' : 'Who can apply'}>
              <ul className="space-y-2.5">
                {g.eligibility.map(item => (
                  <li key={item} className="flex items-start gap-3"><Check className="mt-1 h-4 w-4 shrink-0 text-neutral-400" strokeWidth={2.5} /><span>{item}</span></li>
                ))}
              </ul>
            </Section>}
            {has('apply') ? null : <Section title={closed ? 'How it worked' : 'How to apply'}>
              <ol className="space-y-3">
                {g.howToApply.map((step, n) => (
                  <li key={step} className="flex items-start gap-3">
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-neutral-900 text-[12px] font-medium text-white">{n + 1}</span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </Section>}
            {guide?.sections.map(s => (
              <section key={s.id} id={s.id} className="scroll-mt-28">
                <h2 className="text-2xl font-medium tracking-[-0.03em]">{s.heading}</h2>
                <div className="mt-3 text-[16px] leading-relaxed text-neutral-700"><Blocks blocks={s.blocks} /></div>
              </section>
            ))}
            <Section title="The catch"><p>{g.watchOut}</p></Section>
          </div>

          <p className="mt-10 text-[13px] leading-relaxed text-neutral-500">
            We read this on the <a href={g.officialUrl} target="_blank" rel="noopener noreferrer" className="underline hover:text-neutral-800">official page</a> on {fmtDate(guide && guide.checkedOn > g.checkedOn ? guide.checkedOn : g.checkedOn)}. Rules and dates change, so confirm there before you apply. Founders Wing is not connected to this scheme, does not help with applications and never charges for access to it.
          </p>
        </div>
      </article>

      {guide?.sources.length ? (
        <div className="mx-auto mt-6 max-w-3xl px-5">
          <p className="text-[13px] text-neutral-500">Official pages used for this guide:</p>
          <ul className="mt-1.5 space-y-1 text-[13px]">
            {guide.sources.map(s => <li key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer" className="text-neutral-600 underline hover:text-neutral-900">{s.label}</a></li>)}
          </ul>
        </div>
      ) : null}

      {guide?.faqs.length ? <div id="faqs" className="mt-14 scroll-mt-28"><FaqSection faqs={guide.faqs} /></div> : null}

      <section className="mt-14 pb-16">
        <div className="mx-auto max-w-7xl px-5">
          <h2 className="text-2xl font-medium tracking-[-0.03em] md:text-3xl">Similar schemes</h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {relatedGrants(g).map(o => <GrantCard key={o.slug} grant={o} />)}
          </div>
        </div>
      </section>

      <section className="pb-16"><div className="mx-auto max-w-7xl px-5"><CommunityBand title="A grant can help. Paying customers keep you going." /></div></section>
    </>
  )
}
