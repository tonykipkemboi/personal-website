import { notFound } from 'next/navigation'
import Link from 'next/link'
import { CustomMDX } from 'app/components/mdx'
import { Comments } from 'app/components/comments'
import {
  formatDate,
  getBlogPosts,
  calculateReadingTime,
  getPostOgImage,
  getPostOgCard,
  getPostDateModified,
  getRelatedPosts,
  formatMonthYear,
} from 'app/blog/utils'
import { baseUrl } from 'app/sitemap'
import { skillsPluginsFaqs } from '../posts/agent-skills-and-plugins-explained.faq'

const faqsBySlug: Record<string, { question: string; answer: string }[]> = {
  'agent-skills-and-plugins-explained': skillsPluginsFaqs,
}

export async function generateStaticParams() {
  const posts = await getBlogPosts()
  return posts.map((post) => ({
    slug: post.slug,
  }))
}

interface PageParams {
  params: Promise<{
    slug: string
  }>
}

export async function generateMetadata({ params }: PageParams) {
  const { slug } = await params
  const posts = await getBlogPosts()
  const post = posts.find((post) => post.slug === slug)

  if (!post) {
    return {}
  }

  const {
    title,
    publishedAt: publishedTime,
    summary,
    description,
    keywords,
  } = post.metadata

  // Composite the post's hero into a pixel-perfect 1200x630 social card.
  const ogCard = getPostOgCard(post, baseUrl)

  return {
    title,
    alternates: { canonical: `${baseUrl}/blog/${post.slug}` },
    ...(post.metadata.draft === 'true' && {
      robots: { index: false, follow: false },
    }),
    description: description || summary,
    keywords,
    openGraph: {
      title,
      description: description || summary,
      type: 'article',
      publishedTime,
      url: `${baseUrl}/blog/${post.slug}`,
      images: [
        {
          url: ogCard,
          width: 1200,
          height: 630,
          alt: `${title} - Tony Kipkemboi`,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description: description || summary,
      creator: '@tonykipkemboi',
      images: [ogCard],
    },
  }
}

export default async function BlogPost({ params }: PageParams) {
  const { slug } = await params
  const posts = await getBlogPosts()
  const post = posts.find((post) => post.slug === slug)

  if (!post) {
    notFound()
  }

  const readingTime = calculateReadingTime(post.content)
  const category = post.metadata.category
  const faqs = faqsBySlug[post.slug]
  const related = await getRelatedPosts(post.slug, 3)
  const index = posts.findIndex((p) => p.slug === post.slug)
  const newer = index > 0 ? posts[index - 1] : null
  const older = index < posts.length - 1 ? posts[index + 1] : null

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.metadata.title,
    datePublished: post.metadata.publishedAt,
    dateModified: getPostDateModified(post),
    description: post.metadata.description || post.metadata.summary,
    image: getPostOgImage(post, baseUrl),
    url: `${baseUrl}/blog/${post.slug}`,
    author: {
      '@type': 'Person',
      name: post.metadata.author || 'Tony Kipkemboi',
      url: baseUrl,
    },
    publisher: { '@type': 'Person', name: 'Tony Kipkemboi', url: baseUrl },
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': `${baseUrl}/blog/${post.slug}`,
    },
    ...(post.metadata.videoId && {
      video: {
        '@type': 'VideoObject',
        name: post.metadata.videoTitle || post.metadata.title,
        description:
          post.metadata.videoDescription ||
          post.metadata.description ||
          post.metadata.summary,
        thumbnailUrl: `https://i.ytimg.com/vi/${post.metadata.videoId}/maxresdefault.jpg`,
        uploadDate: post.metadata.videoUploadDate || post.metadata.publishedAt,
        embedUrl: `https://www.youtube.com/embed/${post.metadata.videoId}`,
        contentUrl: `https://www.youtube.com/watch?v=${post.metadata.videoId}`,
      },
    }),
    ...(post.metadata.keywords && { keywords: post.metadata.keywords }),
    ...(category && { articleSection: category }),
    wordCount: post.content.trim().split(/\s+/).length,
    timeRequired: `PT${readingTime}M`,
  }

  const faqJsonLd = faqs && {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer,
      },
    })),
  }

  return (
    <section className="mx-auto w-full max-w-[740px] px-6 pt-16 pb-16">
      <script
        type="application/ld+json"
        suppressHydrationWarning
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      {faqJsonLd && (
        <script
          type="application/ld+json"
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
        />
      )}

      {post.metadata.draft === 'true' && (
        <p className="mb-8 rounded border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Draft preview · Visible only in local development
        </p>
      )}

      <header>
        <h1 className="title text-[1.6rem] font-medium leading-tight tracking-[-0.02em] text-neutral-900">
          {post.metadata.title}
        </h1>
        <p className="mt-3 flex flex-wrap items-baseline gap-x-2 text-[13px] text-neutral-400">
          <time dateTime={post.metadata.publishedAt}>
            {formatDate(post.metadata.publishedAt)}
          </time>
          <span aria-hidden="true">·</span>
          <span>{readingTime} min read</span>
          {category && (
            <>
              <span aria-hidden="true">·</span>
              <Link
                href={`/blog/category/${category.toLowerCase().replace(/\s+/g, '-')}`}
                className="tap transition-colors hover:text-neutral-900"
              >
                {category}
              </Link>
            </>
          )}
        </p>
      </header>

      <article className="prose mt-10">
        <CustomMDX source={post.content} />
      </article>

      {faqs && (
        <section className="prose mt-12">
          <h2>FAQ</h2>
          {faqs.map((item) => (
            <div key={item.question}>
              <h3>{item.question}</h3>
              <p>{item.answer}</p>
            </div>
          ))}
        </section>
      )}

      {related.length > 0 && (
        <nav aria-label="Related writing" className="mt-16">
          <h2 className="mb-4 font-medium text-neutral-900">
            Keep <span className="accent">reading</span>
          </h2>
          <ul>
            {related.map((p) => (
              <li key={p.slug}>
                <Link
                  href={`/blog/${p.slug}`}
                  className="group flex items-baseline justify-between gap-6 border-t border-neutral-100 py-3"
                >
                  <span className="text-neutral-900 transition-colors group-hover:text-neutral-500">
                    {p.metadata.title}
                  </span>
                  <time
                    dateTime={p.metadata.publishedAt}
                    className="shrink-0 text-[13px] tabular-nums text-neutral-400"
                  >
                    {formatMonthYear(p.metadata.publishedAt)}
                  </time>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}

      <nav
        aria-label="Older and newer posts"
        className="mt-10 flex flex-col gap-3 border-t border-neutral-100 pt-6 text-neutral-400 sm:flex-row sm:justify-between"
      >
        {older ? (
          <Link
            href={`/blog/${older.slug}`}
            className="tap transition-colors hover:text-neutral-900"
          >
            ← {older.metadata.title}
          </Link>
        ) : (
          <span />
        )}
        {newer ? (
          <Link
            href={`/blog/${newer.slug}`}
            className="tap transition-colors hover:text-neutral-900 sm:text-right"
          >
            {newer.metadata.title} →
          </Link>
        ) : (
          <Link
            href="/blog"
            className="tap transition-colors hover:text-neutral-900 sm:text-right"
          >
            All writing →
          </Link>
        )}
      </nav>

      <div className="mt-16">
        <h2 className="mb-6 font-medium text-neutral-900">
          Discussion{' '}
          <span className="font-normal text-neutral-400">
            via GitHub Discussions
          </span>
        </h2>
        <Comments />
      </div>
    </section>
  )
}
