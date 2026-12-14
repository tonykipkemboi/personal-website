'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'

type BlogPost = {
  slug: string
  metadata: {
    title: string
    publishedAt: string
    summary?: string
    category?: string
    tags?: string[]
  }
}

function formatDate(date: string) {
  const d = new Date(date.includes('T') ? date : `${date}T00:00:00`)
  return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
}

export function BlogSearch({ posts }: { posts: BlogPost[] }) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<string | null>(null)

  const categories = useMemo(() => {
    const set = new Set<string>()
    posts.forEach((p) => p.metadata.category && set.add(p.metadata.category))
    return Array.from(set).sort()
  }, [posts])

  const filtered = posts.filter((post) => {
    const matchesCategory = !category || post.metadata.category === category
    const haystack =
      `${post.metadata.title} ${post.metadata.summary || ''} ${post.metadata.tags?.join(' ') || ''}`.toLowerCase()
    const matchesQuery = haystack.includes(query.toLowerCase())
    return matchesCategory && matchesQuery
  })

  return (
    <div>
      <label htmlFor="blog-search" className="sr-only">
        Search writing
      </label>
      <input
        id="blog-search"
        type="text"
        name="search"
        placeholder="Search…"
        autoComplete="off"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className="w-full border-b border-neutral-200 bg-transparent py-2 text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:outline-none"
      />

      <div className="mt-4 flex flex-wrap items-baseline gap-x-4 gap-y-2 text-[13px]">
        <button
          type="button"
          onClick={() => setCategory(null)}
          aria-pressed={category === null}
          className={`tap transition-colors ${
            category === null
              ? 'text-neutral-900'
              : 'text-neutral-400 hover:text-neutral-900'
          }`}
        >
          All
        </button>
        {categories.map((c) => (
          <button
            type="button"
            key={c}
            onClick={() => setCategory(c === category ? null : c)}
            aria-pressed={category === c}
            className={`tap transition-colors ${
              category === c
                ? 'text-neutral-900'
                : 'text-neutral-400 hover:text-neutral-900'
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      <ul className="mt-8">
        {filtered.map((post) => (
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
                {formatDate(post.metadata.publishedAt)}
              </time>
            </Link>
          </li>
        ))}
      </ul>

      {filtered.length === 0 && (
        <p className="border-t border-neutral-100 py-8 text-neutral-400">
          Nothing matches that yet.
        </p>
      )}
    </div>
  )
}
