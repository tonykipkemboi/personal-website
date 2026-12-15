import Link from 'next/link'

const socials = [
  { href: 'https://github.com/tonykipkemboi', text: 'GitHub' },
  { href: 'https://x.com/tonykipkemboi', text: 'X' },
  { href: 'https://linkedin.com/in/tonykipkemboi', text: 'LinkedIn' },
  { href: 'https://www.youtube.com/@tonykipkemboi', text: 'YouTube' },
]

export default function Footer() {
  return (
    <footer className="w-full">
      <div className="mx-auto flex w-full max-w-[740px] flex-col gap-3 px-6 pt-10 pb-14 text-[13px] text-neutral-400 sm:flex-row sm:items-baseline sm:justify-between">
        <div className="flex items-baseline gap-4">
          <span>© {new Date().getFullYear()} Tony Kipkemboi</span>
          <Link
            href="/rss"
            className="tap transition-colors hover:text-neutral-900"
          >
            RSS
          </Link>
          <Link
            href="/privacy"
            className="tap transition-colors hover:text-neutral-900"
          >
            Privacy
          </Link>
        </div>
        <div className="flex flex-wrap items-baseline gap-4">
          {socials.map((s) => (
            <a
              key={s.text}
              href={s.href}
              target="_blank"
              rel="noopener noreferrer"
              className="tap transition-colors hover:text-neutral-900"
            >
              {s.text}
            </a>
          ))}
        </div>
      </div>
    </footer>
  )
}
