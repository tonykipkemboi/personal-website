import Link from 'next/link'
import { notFound } from 'next/navigation'
import { CustomMDX } from 'app/components/mdx'
import { LessonFeedback } from 'app/learn/components/lesson-feedback'
import { baseUrl } from 'app/sitemap'
import { courseCatalog, getCourseLessons, getLesson } from '../../utils'

type PageParams = {
  params: Promise<{
    course: string
    lesson: string
  }>
}

export async function generateStaticParams() {
  const params = await Promise.all(
    courseCatalog.map(async (course) => {
      const lessons = await getCourseLessons(course.slug)

      return lessons
        .filter((lesson) => !lesson.metadata.comingSoon)
        .map((lesson) => ({
          course: course.slug,
          lesson: lesson.slug,
        }))
    })
  )

  return params.flat()
}

export async function generateMetadata({ params }: PageParams) {
  const { course: courseSlug, lesson: lessonSlug } = await params
  const result = await getLesson(courseSlug, lessonSlug)

  if (!result) {
    return {}
  }

  const { course, lesson } = result
  const description = lesson.metadata.description || lesson.metadata.summary
  const url = `${baseUrl}/learn/${course.metadata.slug}/${lesson.slug}`

  return {
    title: `${lesson.metadata.title} - ${course.metadata.title}`,
    description,
    alternates: { canonical: url },
    openGraph: {
      title: lesson.metadata.title,
      description,
      type: 'article',
      url,
      images: lesson.metadata.image
        ? [
            {
              url: lesson.metadata.image,
              width: 1536,
              height: 864,
              alt: `${lesson.metadata.title} illustration`,
            },
          ]
        : undefined,
    },
    twitter: {
      card: 'summary_large_image',
      title: lesson.metadata.title,
      description,
      creator: '@tonykipkemboi',
      images: lesson.metadata.image ? [lesson.metadata.image] : undefined,
    },
  }
}

export default async function LessonPage({ params }: PageParams) {
  const { course: courseSlug, lesson: lessonSlug } = await params
  const result = await getLesson(courseSlug, lessonSlug)

  if (!result || result.lesson.metadata.comingSoon) {
    notFound()
  }

  const { course, lesson } = result
  const index = course.lessons.findIndex((item) => item.slug === lesson.slug)
  const previousLesson = index > 0 ? course.lessons[index - 1] : null
  const nextLesson =
    index < course.lessons.length - 1 ? course.lessons[index + 1] : null

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'LearningResource',
    name: lesson.metadata.title,
    description: lesson.metadata.description || lesson.metadata.summary,
    url: `${baseUrl}/learn/${course.metadata.slug}/${lesson.slug}`,
    dateModified: lesson.metadata.updatedAt,
    isPartOf: {
      '@type': 'Course',
      name: course.metadata.title,
      url: `${baseUrl}/learn/${course.metadata.slug}`,
    },
    author: {
      '@type': 'Person',
      name: 'Tony Kipkemboi',
      url: baseUrl,
    },
  }

  return (
    <section className="mx-auto w-full max-w-[740px] px-6 pt-16 pb-16">
      <script
        type="application/ld+json"
        suppressHydrationWarning
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <Link
        href={`/learn/${course.metadata.slug}`}
        className="tap text-sm text-neutral-400 transition-colors hover:text-neutral-900"
      >
        ← {course.metadata.title}
      </Link>

      {/* Below xl the lesson list collapses into a disclosure above the lesson. */}
      <details className="group mt-8 border-y border-neutral-100 xl:hidden">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-sm text-neutral-900 [&::-webkit-details-marker]:hidden">
          <span>
            Lessons{' '}
            <span className="text-neutral-400">
              · {lesson.metadata.order} of {course.lessons.length}
            </span>
          </span>
          <span
            aria-hidden="true"
            className="text-neutral-400 transition-transform group-open:rotate-180"
          >
            ↓
          </span>
        </summary>
        <nav className="pb-3" aria-label="Course lessons">
          {course.lessons.map((item) => {
            const active = item.slug === lesson.slug
            return (
              <Link
                key={item.slug}
                href={`/learn/${course.metadata.slug}/${item.slug}`}
                aria-current={active ? 'page' : undefined}
                className={`block py-2 text-sm leading-snug transition-colors ${
                  active
                    ? 'text-neutral-900'
                    : 'text-neutral-400 hover:text-neutral-900'
                }`}
              >
                {String(item.metadata.order).padStart(2, '0')}.{' '}
                {item.metadata.title}
              </Link>
            )
          })}
        </nav>
      </details>

      <div className="relative mt-10">
        {/* On wide screens the list sits in the left margin, outside the column. */}
        <aside className="absolute top-0 right-full bottom-0 mr-14 hidden w-48 xl:block">
          <div className="sticky top-8">
            <span className="text-[13px] text-neutral-400">Lessons</span>
            <nav className="mt-3" aria-label="Course lessons">
              {course.lessons.map((item) => {
                const active = item.slug === lesson.slug
                return (
                  <Link
                    key={item.slug}
                    href={`/learn/${course.metadata.slug}/${item.slug}`}
                    aria-current={active ? 'page' : undefined}
                    className={`block py-2 text-sm leading-snug transition-colors ${
                      active
                        ? 'text-neutral-900'
                        : 'text-neutral-400 hover:text-neutral-900'
                    }`}
                  >
                    {String(item.metadata.order).padStart(2, '0')}.{' '}
                    {item.metadata.title}
                  </Link>
                )
              })}
            </nav>
          </div>
        </aside>

        <div className="min-w-0">
          <div className="text-[13px] text-neutral-400">
            Lesson {lesson.metadata.order} · {lesson.readingTime} min
          </div>

          <h1 className="mt-4 text-[1.6rem] font-medium leading-tight tracking-[-0.02em] text-neutral-900">
            {lesson.metadata.title}
          </h1>

          <p className="mt-5 leading-relaxed text-neutral-500">
            {lesson.metadata.summary}
          </p>

          <article className="prose mt-12">
            <CustomMDX source={lesson.content} />
          </article>

          <div className="mt-12 border-t border-neutral-100 pt-8">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
              {previousLesson ? (
                <Link
                  href={`/learn/${course.metadata.slug}/${previousLesson.slug}`}
                  className="tap py-1.5 text-sm text-neutral-900 transition-opacity hover:opacity-60"
                >
                  ← {previousLesson.metadata.title}
                </Link>
              ) : (
                <span />
              )}

              {nextLesson ? (
                <Link
                  href={`/learn/${course.metadata.slug}/${nextLesson.slug}`}
                  className="tap py-1.5 text-sm text-neutral-900 transition-opacity hover:opacity-60"
                >
                  {nextLesson.metadata.title} →
                </Link>
              ) : (
                <Link
                  href={`/learn/${course.metadata.slug}`}
                  className="tap py-1.5 text-sm text-neutral-900 transition-opacity hover:opacity-60"
                >
                  Course overview →
                </Link>
              )}
            </div>

            <LessonFeedback
              courseSlug={course.metadata.slug}
              lessonSlug={lesson.slug}
            />

            <p className="mt-8 text-sm text-neutral-400">
              © 2026 Tony Kipkemboi. All rights reserved.
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}
