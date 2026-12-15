import { notFound } from 'next/navigation'
import Link from 'next/link'
import {
  getAllTags,
  getTagBySlug,
  formatMonthYear,
  tagToSlug,
} from '../../utils'
import { baseUrl } from 'app/sitemap'

export async function generateStaticParams() {
  const tags = await getAllTags()
  return tags.map((tag) => ({ tag: tagToSlug(tag) }))
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ tag: string }>
}) {
  const { tag: tagParam } = await params
  const { name, posts } = await getTagBySlug(tagParam)

  if (!name || posts.length === 0) {
    return {
      title: 'Tag Not Found',
    }
  }

  return {
    title: `Posts tagged with "${name}" | Tony Kipkemboi`,
    description: `Browse all blog posts tagged with ${name}. ${posts.length} ${posts.length === 1 ? 'post' : 'posts'} about ${name}.`,
    alternates: { canonical: `${baseUrl}/blog/tags/${tagToSlug(name)}` },
  }
}

export default async function TagPage({
  params,
}: {
  params: Promise<{ tag: string }>
}) {
  const { tag: tagParam } = await params
  const { name, posts } = await getTagBySlug(tagParam)

  if (!name || posts.length === 0) {
    notFound()
  }

  return (
    <section className="mx-auto w-full max-w-[900px] px-6 pt-16 pb-24">
      <Link
        href="/blog"
        className="tap text-neutral-400 transition-colors hover:text-neutral-900"
      >
        ← Writing
      </Link>
      <h1 className="mt-10 font-medium text-neutral-900">
        Tagged <span className="accent">{name}</span>
      </h1>
      <p className="mt-1 text-neutral-500">
        {posts.length} {posts.length === 1 ? 'post' : 'posts'}
      </p>

      <ul className="mt-10">
        {posts.map((post) => (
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
    </section>
  )
}
