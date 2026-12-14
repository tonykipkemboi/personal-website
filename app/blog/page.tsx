import type { Metadata } from 'next'
import { Suspense } from 'react'
import { getBlogPosts } from './utils'
import { BlogSearch } from 'app/components/blog-search'
import { baseUrl } from 'app/sitemap'

const title = 'Field Notes on AI Agents & Fine-Tuning'
const description =
  'Field notes from Tony Kipkemboi on AI agents, fine-tuning, and developer tools — experiments, tutorials, and lessons from building in public.'
const canonical = `${baseUrl}/blog`

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical },
  openGraph: {
    title,
    description,
    url: canonical,
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title,
    description,
    creator: '@tonykipkemboi',
  },
}

async function BlogList() {
  const posts = await getBlogPosts()
  const data = posts.map((post) => ({
    slug: post.slug,
    metadata: post.metadata,
  }))
  return <BlogSearch posts={data} />
}

export default function Page() {
  return (
    <section className="mx-auto w-full max-w-[640px] px-6 pt-16 pb-16">
      <h1 className="font-medium text-neutral-900">Writing</h1>
      <p className="mt-3 leading-relaxed text-neutral-500">
        <span className="accent">Field notes from the workbench.</span> What I
        am building, what broke, what surprised me, and the mental models I want
        to keep. Some tutorials, some opinions, occasionally both.
      </p>

      <div className="mt-10">
        <Suspense fallback={null}>
          <BlogList />
        </Suspense>
      </div>
    </section>
  )
}
