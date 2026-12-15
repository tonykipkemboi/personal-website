import type { Metadata } from 'next'
import Link from 'next/link'
import { formatMonthYear, getBlogPosts } from './blog/utils'
import { baseUrl } from './sitemap'
import { getCourseReadingTime, getCourses } from './learn/utils'

const personJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'Person',
  name: 'Tony Kipkemboi',
  url: baseUrl,
  image: `${baseUrl}/headshot.jpg`,
  jobTitle: 'AI Engineer',
  description:
    'AI engineer who builds practical agent systems, model fine-tuning experiments, and developer tools, then turns the lessons into writing, courses, and talks.',
  sameAs: [
    'https://github.com/tonykipkemboi',
    'https://linkedin.com/in/tonykipkemboi',
    'https://x.com/tonykipkemboi',
    'https://www.youtube.com/@tonykipkemboi',
  ],
}

const websiteJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  name: 'Tony Kipkemboi',
  url: baseUrl,
  description:
    'Field notes, courses, and experiments from Tony Kipkemboi on AI agents, model fine-tuning, and developer tools.',
  author: { '@type': 'Person', name: 'Tony Kipkemboi', url: baseUrl },
}

const socialLinks = [
  { href: 'https://github.com/tonykipkemboi', text: 'GitHub' },
  { href: 'https://x.com/tonykipkemboi', text: 'X' },
  { href: 'https://www.youtube.com/@tonykipkemboi', text: 'YouTube' },
  { href: 'https://linkedin.com/in/tonykipkemboi', text: 'LinkedIn' },
]

const experiments = [
  {
    title: 'Whisper × Kalenjin',
    href: '/blog/fine-tuning-whisper-kalenjin',
    description:
      "A $25 LoRA that taught OpenAI's Whisper to hear Kalenjin. Open weights, real numbers, full write-up.",
    links: [
      { text: 'Site', href: 'https://chamgei.com' },
      {
        text: 'Weights',
        href: 'https://huggingface.co/Tonykip/whisper-kalenjin-v3-turbo',
      },
    ],
  },
  {
    title: 'Rekody',
    href: 'https://rekody.com',
    description:
      'Fast dictation for the terminal, in Rust and Tauri. Lives where I actually write and build.',
    links: [{ text: 'GitHub', href: 'https://github.com/rekody/rekody' }],
  },
  {
    title: 'Kalenjin text LoRA',
    href: 'https://huggingface.co/Tonykip/swahili-kalenjin-mt-lora',
    description:
      'A small adapter for Kalenjin, English, and Swahili translation. Early, useful, still learning.',
    links: [{ text: 'Site', href: 'https://chamgei.com' }],
  },
]

const recognition = [
  'PyCon US',
  'Harvard Kennedy School',
  'IBM TechXchange',
  "O'Reilly",
  'MLOps World',
  'ODSC',
  'the AWS ML Blog',
  'DataCamp',
]
  .join(', ')
  .replace(/, ([^,]+)$/, ', and $1')

const homeTitle = 'Tony Kipkemboi | AI Agents, Fine-Tuning & Building in Public'
const homeDescription =
  'AI engineer building practical agent systems, fine-tuning experiments, and developer tools, then sharing the lessons through field notes, courses, and talks.'

export const metadata: Metadata = {
  title: { absolute: homeTitle },
  description: homeDescription,
  alternates: { canonical: baseUrl },
  openGraph: {
    title: homeTitle,
    description: homeDescription,
    url: baseUrl,
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: homeTitle,
    description: homeDescription,
    creator: '@tonykipkemboi',
  },
}

function isExternal(href: string) {
  return href.startsWith('http')
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-4 font-medium text-neutral-900">{children}</h2>
}

function MoreLink({ href, children }: { href: string; children: string }) {
  return (
    <Link
      href={href}
      className="tap mt-4 inline-block text-neutral-400 transition-colors hover:text-neutral-900"
    >
      {children} →
    </Link>
  )
}

export default async function Page() {
  const [courses, posts] = await Promise.all([getCourses(), getBlogPosts()])
  const recentPosts = posts.slice(0, 8)

  return (
    <div className="mx-auto w-full max-w-[740px] px-6 pt-16 pb-12">
      <script
        type="application/ld+json"
        suppressHydrationWarning
        dangerouslySetInnerHTML={{ __html: JSON.stringify(personJsonLd) }}
      />
      <script
        type="application/ld+json"
        suppressHydrationWarning
        dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteJsonLd) }}
      />

      {/* Intro */}
      <section>
        <h1 className="text-[1.2rem] font-medium leading-snug tracking-[-0.012em] text-neutral-900">
          I make things, <em className="accent">learn in public</em>, and mostly
          use AI to do it.
        </h1>
        <div className="mt-6 space-y-4 leading-relaxed text-neutral-500">
          <p>
            This is where I keep what I&apos;m building, learning, and thinking
            through: agents, fine-tuning, small tools, field notes, talks, and
            the experiments I want to remember.
          </p>
          <p>
            Previously at CrewAI, Snowflake, and Bloomberg. US Army veteran.
            Taught, spoken, or featured at {recognition}.
          </p>
        </div>
        <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2">
          {socialLinks.map((l) => (
            <a
              key={l.text}
              href={l.href}
              target="_blank"
              rel="noopener noreferrer"
              className="link tap"
            >
              {l.text}
            </a>
          ))}
        </div>
      </section>

      {/* Writing */}
      <section className="mt-16">
        <SectionTitle>Writing</SectionTitle>
        <ul>
          {recentPosts.map((post) => (
            <li key={post.slug}>
              <Link
                href={`/blog/${post.slug}`}
                className="group flex items-baseline justify-between gap-6 border-t border-neutral-100 py-3"
              >
                <span className="text-neutral-900 transition-colors group-hover:text-neutral-500">
                  {post.metadata.title}
                </span>
                <time
                  dateTime={post.metadata.publishedAt}
                  className="shrink-0 text-[13px] tabular-nums text-neutral-400"
                >
                  {formatMonthYear(post.metadata.publishedAt)}
                </time>
              </Link>
            </li>
          ))}
        </ul>
        <MoreLink href="/blog">All writing</MoreLink>
      </section>

      {/* Courses */}
      <section className="mt-16">
        <SectionTitle>Courses</SectionTitle>
        <ul>
          {courses.map((course) => (
            <li key={course.metadata.slug}>
              <Link
                href={`/learn/${course.metadata.slug}`}
                className="group flex items-baseline justify-between gap-6 border-t border-neutral-100 py-3"
              >
                <span className="text-neutral-900 transition-colors group-hover:text-neutral-500">
                  {course.metadata.title}
                </span>
                <span className="shrink-0 text-[13px] tabular-nums text-neutral-400">
                  {course.lessons.length} lessons ·{' '}
                  {getCourseReadingTime(course)} min
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <MoreLink href="/learn">All courses</MoreLink>
      </section>

      {/* Experiments */}
      <section className="mt-16">
        <SectionTitle>Experiments</SectionTitle>
        <ul className="space-y-5">
          {experiments.map((exp) => (
            <li key={exp.title} className="leading-relaxed">
              {isExternal(exp.href) ? (
                <a
                  href={exp.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="link tap"
                >
                  {exp.title}
                </a>
              ) : (
                <Link href={exp.href} className="link tap">
                  {exp.title}
                </Link>
              )}
              <p className="text-neutral-500">
                {exp.description}{' '}
                {exp.links.map((link, i) => (
                  <span key={link.text}>
                    {i > 0 && ' · '}
                    <a
                      href={link.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="tap text-neutral-400 transition-colors hover:text-neutral-900"
                    >
                      {link.text} ↗
                    </a>
                  </span>
                ))}
              </p>
            </li>
          ))}
        </ul>
        <a
          href="https://github.com/tonykipkemboi"
          target="_blank"
          rel="noopener noreferrer"
          className="tap mt-4 inline-block text-neutral-400 transition-colors hover:text-neutral-900"
        >
          More on GitHub ↗
        </a>
      </section>
    </div>
  )
}
