import Link from 'next/link'
import { notFound } from 'next/navigation'
import { courseCatalog, getCourse, getCourseReadingTime } from '../utils'
import { baseUrl } from 'app/sitemap'

const SHELL = 'mx-auto w-full max-w-[740px] px-6'
const LABEL = 'text-[13px] font-medium text-neutral-900'

type PageParams = {
  params: Promise<{
    course: string
  }>
}

export async function generateStaticParams() {
  return courseCatalog.map((course) => ({
    course: course.slug,
  }))
}

export async function generateMetadata({ params }: PageParams) {
  const { course: courseSlug } = await params
  const course = await getCourse(courseSlug)

  if (!course) {
    return {}
  }

  const url = `${baseUrl}/learn/${course.metadata.slug}`
  const { title, description, image } = course.metadata
  const ogImages = image
    ? [
        {
          url: image,
          alt: `${title} course illustration`,
        },
      ]
    : undefined

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      type: 'article',
      url,
      ...(ogImages && { images: ogImages }),
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      creator: '@tonykipkemboi',
      ...(image && { images: [image] }),
    },
  }
}

export default async function CoursePage({ params }: PageParams) {
  const { course: courseSlug } = await params
  const course = await getCourse(courseSlug)

  if (!course) {
    notFound()
  }

  const firstLesson = course.lessons[0]
  const readingTime = getCourseReadingTime(course)

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Course',
    name: course.metadata.title,
    description: course.metadata.description,
    url: `${baseUrl}/learn/${course.metadata.slug}`,
    datePublished: course.metadata.publishedAt,
    dateModified: course.metadata.updatedAt,
    provider: {
      '@type': 'Person',
      name: 'Tony Kipkemboi',
      url: baseUrl,
    },
    hasCourseInstance: {
      '@type': 'CourseInstance',
      courseMode: 'online',
      courseWorkload: `PT${readingTime}M`,
    },
  }

  return (
    <section className={`${SHELL} pt-10 pb-24`}>
      <script
        type="application/ld+json"
        suppressHydrationWarning
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <Link
        href="/learn"
        className="tap text-sm text-neutral-400 transition-colors hover:text-neutral-900"
      >
        ← All guides
      </Link>

      <div className="mt-10 grid gap-12 ">
        <div>
          <span className={LABEL}>Learning guide</span>
          <h1 className="mt-5 text-[1.6rem] font-medium leading-tight tracking-[-0.02em] text-neutral-900">
            {course.metadata.title}
          </h1>
          <p className="mt-5 leading-relaxed text-neutral-500">
            {course.metadata.description}
          </p>

          {firstLesson && (
            <Link
              href={`/learn/${course.metadata.slug}/${firstLesson.slug}`}
              className="tap mt-8 inline-flex border-b border-neutral-900 pb-0.5 text-sm text-neutral-900 transition-opacity hover:opacity-60"
            >
              Start guide →
            </Link>
          )}
        </div>

        <aside className="border-t border-neutral-100 pt-6 ">
          <dl className="grid grid-cols-2 gap-y-5 text-sm lg:grid-cols-1">
            <div>
              <dt className="text-neutral-400">Level</dt>
              <dd className="mt-1 text-neutral-900">{course.metadata.level}</dd>
            </div>
            <div>
              <dt className="text-neutral-400">Length</dt>
              <dd className="mt-1 text-neutral-900">
                {course.lessons.length} lessons · {readingTime} min
              </dd>
            </div>
            <div>
              <dt className="text-neutral-400">Updated</dt>
              <dd className="mt-1 text-neutral-900">
                {course.metadata.updatedAt}
              </dd>
            </div>
            <div>
              <dt className="text-neutral-400">Rights</dt>
              <dd className="mt-1 text-neutral-900">© 2026 Tony Kipkemboi</dd>
            </div>
          </dl>
        </aside>
      </div>

      <div className="mt-16">
        <div className="mb-5 flex items-end justify-between">
          <span className={LABEL}>Lessons</span>
          <span className="text-sm text-neutral-400">
            Add future lessons as MDX files
          </span>
        </div>

        <div>
          {course.lessons.map((lesson) => {
            const row = (
              <>
                <span className="w-12 shrink-0 text-sm tabular-nums text-neutral-400">
                  {String(lesson.metadata.order).padStart(2, '0')}
                </span>
                <div className="flex-1">
                  <h2
                    className={
                      lesson.metadata.comingSoon
                        ? 'font-medium text-neutral-400'
                        : 'font-medium text-neutral-900 transition-opacity group-hover:opacity-60'
                    }
                  >
                    {lesson.metadata.title}
                  </h2>
                  <p
                    className={`mt-2 text-sm leading-relaxed ${
                      lesson.metadata.comingSoon
                        ? 'text-neutral-400'
                        : 'text-neutral-500'
                    }`}
                  >
                    {lesson.metadata.summary}
                  </p>
                </div>
                <span className="shrink-0 text-sm text-neutral-400">
                  {lesson.metadata.comingSoon
                    ? 'Coming soon'
                    : `${lesson.readingTime} min`}
                </span>
              </>
            )

            if (lesson.metadata.comingSoon) {
              return (
                <div
                  key={lesson.slug}
                  aria-disabled="true"
                  className="flex cursor-default flex-col gap-3 border-t border-neutral-100 py-4 opacity-60 sm:flex-row sm:items-start sm:gap-8"
                >
                  {row}
                </div>
              )
            }

            return (
              <Link
                key={lesson.slug}
                href={`/learn/${course.metadata.slug}/${lesson.slug}`}
                className="group flex flex-col gap-3 border-t border-neutral-100 py-4 sm:flex-row sm:items-start sm:gap-8"
              >
                {row}
              </Link>
            )
          })}
        </div>
      </div>

      <div className="mt-16 border-t border-neutral-100 pt-6">
        <span className={LABEL}>Feedback</span>
        <p className="mt-3 text-base leading-relaxed text-neutral-500">
          Each lesson has a quick usefulness check. I only show the public
          useful count; written notes stay private and help shape future
          revisions.
        </p>
      </div>

      {course.metadata.sources && course.metadata.sources.length > 0 && (
        <div className="mt-16">
          <span className={LABEL}>Sources</span>
          <div className="mt-5">
            {course.metadata.sources.map((source) => (
              <a
                key={source.href}
                href={source.href}
                target="_blank"
                rel="noopener noreferrer"
                className="group block border-t border-neutral-100 py-3"
              >
                <h2 className="text-base font-medium tracking-tight text-neutral-900 transition-opacity group-hover:opacity-60">
                  {source.title} ↗
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-neutral-500">
                  {source.description}
                </p>
              </a>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
