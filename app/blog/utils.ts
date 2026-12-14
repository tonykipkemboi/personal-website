import fs from 'fs'
import path from 'path'

type Metadata = {
  title: string
  /** Drafts are visible only in the local development server. */
  draft?: string
  publishedAt: string
  summary: string
  description?: string
  author?: string
  category?: string
  tags?: string[]
  keywords?: string
  image?: string
  /** YouTube video id, e.g. `Mj7A5OdTXz0`. Enables VideoObject structured data. */
  videoId?: string
  /** Exact YouTube title, used for the VideoObject `name`. */
  videoTitle?: string
  /** ISO date the video was published, e.g. `2026-08-29`. */
  videoUploadDate?: string
  /** Optional VideoObject description; falls back to the post description. */
  videoDescription?: string
  /** ISO date the post was last updated, e.g. `2026-11-25`. Falls back to publishedAt. */
  updatedAt?: string
}

/** dateModified for JSON-LD and sitemaps: updatedAt when set, otherwise publishedAt. */
export function getPostDateModified(post: { metadata: Metadata }): string {
  return post.metadata.updatedAt || post.metadata.publishedAt
}

/**
 * The post's hero image as authored: an explicit `image:` in frontmatter, else
 * the first markdown image in the body, else null. Path is returned verbatim
 * (relative like `/blog/foo-hero.jpg`, or an absolute https URL).
 */
export function getPostHeroImage(post: {
  metadata: Metadata
  content: string
}): string | null {
  const firstBodyImage = post.content.match(/!\[[^\]]*\]\(\s*([^\s)]+)/)?.[1]
  return post.metadata.image || firstBodyImage || null
}

/**
 * The post's hero image as an absolute URL, falling back to the site default
 * og-image.png. Used for JSON-LD (Google wants the real content image).
 */
export function getPostOgImage(
  post: { metadata: Metadata; content: string },
  baseUrl: string
): string {
  const raw = getPostHeroImage(post)
  if (!raw) return `${baseUrl}/og-image.png`
  if (/^https?:\/\//.test(raw)) return raw
  return `${baseUrl}${raw.startsWith('/') ? '' : '/'}${raw}`
}

/**
 * The social-share card URL for a post: our dynamic /og route, which composites
 * the post's hero into a pixel-perfect 1200x630 frame with the title overlaid
 * (so feeds never letterbox or crop a mis-sized hero). Posts with no hero get a
 * branded title-only card. Used for og:image and twitter:image.
 */
export function getPostOgCard(
  post: { metadata: Metadata; content: string },
  baseUrl: string
): string {
  const params = new URLSearchParams({ title: post.metadata.title })
  const hero = getPostHeroImage(post)
  if (hero) params.set('image', hero)
  if (post.metadata.category) params.set('category', post.metadata.category)
  return `${baseUrl}/og?${params.toString()}`
}

function parseFrontmatter(fileContent: string) {
  let frontmatterRegex = /---\s*([\s\S]*?)\s*---/
  let match = frontmatterRegex.exec(fileContent)
  let frontMatterBlock = match![1]
  let content = fileContent.replace(frontmatterRegex, '').trim()
  let frontMatterLines = frontMatterBlock.trim().split('\n')
  let metadata: any = {}

  frontMatterLines.forEach((line) => {
    let [key, ...valueArr] = line.split(': ')
    let value = valueArr.join(': ').trim()
    value = value.replace(/^['"](.*)['"]$/, '$1') // Remove quotes
    const trimmedKey = key.trim()

    // Handle array values (e.g., tags: ['AI Agents', 'Security'])
    if (value.startsWith('[') && value.endsWith(']')) {
      const arrayValue = value
        .slice(1, -1)
        .split(',')
        .map((item) => item.trim().replace(/^['"]|['"]$/g, ''))
      metadata[trimmedKey] = arrayValue
    } else {
      metadata[trimmedKey] = value
    }
  })

  return { metadata: metadata as Metadata, content }
}

function getMDXFiles(dir: string) {
  return fs.readdirSync(dir).filter((file) => path.extname(file) === '.mdx')
}

async function readMDXFile(filePath: string) {
  const rawContent = await fs.promises.readFile(filePath, 'utf-8')
  return parseFrontmatter(rawContent)
}

async function getMDXData(dir: string) {
  const mdxFiles = getMDXFiles(dir)
  const postsPromises = mdxFiles.map(async (file) => {
    const slug = path.basename(file, '.mdx')
    const { metadata, content } = await readMDXFile(path.join(dir, file))
    return {
      metadata,
      slug,
      content,
    }
  })
  return Promise.all(postsPromises)
}

export async function getBlogPosts() {
  const posts = await getMDXData(
    path.join(process.cwd(), 'app', 'blog', 'posts')
  )
  const visiblePosts = posts.filter(
    (post) =>
      post.metadata.draft !== 'true' || process.env.NODE_ENV === 'development'
  )
  return visiblePosts.sort((a, b) => {
    if (a.metadata.publishedAt > b.metadata.publishedAt) return -1
    if (a.metadata.publishedAt < b.metadata.publishedAt) return 1
    return 0
  })
}

/** URL slug for a tag. Kept identical to the slugs already in the sitemap. */
export function tagToSlug(tag: string) {
  return tag.toLowerCase().replace(/\s+/g, '-')
}

/**
 * Resolve a tag page slug back to posts. Compares slugs (not names) so tags
 * that contain hyphens, like "Fine-tuning" or "Self-Hosting", still match.
 */
export async function getTagBySlug(slug: string) {
  const wanted = decodeURIComponent(slug).toLowerCase()
  const tags = await getAllTags()
  const name = tags.find((t) => tagToSlug(t) === wanted)
  if (!name)
    return { name: null, posts: [] as Awaited<ReturnType<typeof getBlogPosts>> }
  const posts = (await getBlogPosts()).filter((post) =>
    post.metadata.tags?.some((t) => tagToSlug(t) === wanted)
  )
  return { name, posts }
}

/** Up to `limit` other posts, ranked by shared tags, then same category, then recency. */
export async function getRelatedPosts(slug: string, limit = 3) {
  const posts = await getBlogPosts()
  const current = posts.find((p) => p.slug === slug)
  if (!current) return []
  const tags = new Set(
    (current.metadata.tags || []).map((t) => t.toLowerCase())
  )
  return posts
    .filter((p) => p.slug !== slug)
    .map((p) => {
      const shared = (p.metadata.tags || []).filter((t) =>
        tags.has(t.toLowerCase())
      ).length
      const sameCategory =
        current.metadata.category &&
        p.metadata.category === current.metadata.category
          ? 1
          : 0
      return { post: p, score: shared * 2 + sameCategory }
    })
    .sort(
      (a, b) =>
        b.score - a.score ||
        new Date(b.post.metadata.publishedAt).getTime() -
          new Date(a.post.metadata.publishedAt).getTime()
    )
    .slice(0, limit)
    .map((r) => r.post)
}

/** "Oct 2026" style date for compact lists. */
export function formatMonthYear(date: string) {
  const d = new Date(date.includes('T') ? date : `${date}T00:00:00`)
  return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
}

export async function getBlogPostsByTag(tag: string) {
  const posts = await getBlogPosts()
  return posts.filter((post) =>
    post.metadata.tags?.some((t) => t.toLowerCase() === tag.toLowerCase())
  )
}

export async function getBlogPostsByCategory(category: string) {
  const posts = await getBlogPosts()
  return posts.filter(
    (post) => post.metadata.category?.toLowerCase() === category.toLowerCase()
  )
}

export async function getAllTags() {
  const posts = await getBlogPosts()
  const tagsSet = new Set<string>()
  posts.forEach((post) => {
    post.metadata.tags?.forEach((tag) => tagsSet.add(tag))
  })
  return Array.from(tagsSet).sort()
}

export async function getAllCategories() {
  const posts = await getBlogPosts()
  const categoriesSet = new Set<string>()
  posts.forEach((post) => {
    if (post.metadata.category) {
      categoriesSet.add(post.metadata.category)
    }
  })
  return Array.from(categoriesSet).sort()
}

export function calculateReadingTime(content: string): number {
  const wordsPerMinute = 200
  const wordCount = content.trim().split(/\s+/).length
  const readingTime = Math.ceil(wordCount / wordsPerMinute)
  return readingTime
}

export function formatDate(date: string, includeRelative = false) {
  let currentDate = new Date()
  if (!date.includes('T')) {
    date = `${date}T00:00:00`
  }
  let targetDate = new Date(date)

  // Calculate time difference in milliseconds
  let timeDiff = currentDate.getTime() - targetDate.getTime()
  let daysDiff = Math.floor(timeDiff / (1000 * 60 * 60 * 24))

  let formattedDate = ''

  if (daysDiff < 0) {
    formattedDate = 'Future'
  } else if (daysDiff === 0) {
    formattedDate = 'Today'
  } else {
    formattedDate = `${daysDiff}d ago`
  }

  let fullDate = targetDate.toLocaleString('en-us', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })

  if (!includeRelative) {
    return fullDate
  }

  return `${fullDate} (${formattedDate})`
}
