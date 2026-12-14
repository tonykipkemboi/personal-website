'use client'

import { useState } from 'react'
import Link from 'next/link'

export function TagFilter({ tags }: { tags: string[] }) {
  const [showAll, setShowAll] = useState(false)
  const visibleTags = showAll ? tags : tags.slice(0, 3)
  const hiddenCount = tags.length - 3

  return (
    <div className="flex flex-wrap items-center gap-2">
      {visibleTags.map((tag) => (
        <Link
          key={tag}
          href={`/blog/tags/${tag.toLowerCase().replace(/\s+/g, '-')}`}
          className="tap px-3 py-1 text-sm rounded-full border border-neutral-200 text-neutral-600 hover:border-neutral-400 hover:text-neutral-900 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500 focus-visible:ring-offset-2"
        >
          {tag}
        </Link>
      ))}
      {tags.length > 3 && (
        <button
          onClick={() => setShowAll(!showAll)}
          className="tap px-3 py-1 text-sm text-neutral-500 hover:text-neutral-900 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500 focus-visible:ring-offset-2 rounded-full"
        >
          {showAll ? 'Show less' : `+${hiddenCount} more`}
        </button>
      )}
    </div>
  )
}
