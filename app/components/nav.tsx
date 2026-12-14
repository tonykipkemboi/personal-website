'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

const links = [
  { href: '/blog', text: 'Writing' },
  { href: '/learn', text: 'Learn' },
  { href: '/press', text: 'Press' },
]

export function Navbar() {
  const pathname = usePathname()

  return (
    <header className="w-full">
      <nav
        aria-label="Main"
        className="mx-auto flex w-full max-w-[640px] items-baseline justify-between px-6 pt-10 pb-2 sm:pt-14"
      >
        <Link
          href="/"
          className={`font-medium transition-colors ${
            pathname === '/'
              ? 'text-neutral-900'
              : 'text-neutral-900 hover:text-neutral-500'
          }`}
        >
          Tony Kipkemboi
        </Link>

        <div className="flex items-baseline gap-5">
          {links.map((link) => {
            const isActive = pathname.startsWith(link.href)
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={isActive ? 'page' : undefined}
                className={`transition-colors ${
                  isActive
                    ? 'text-neutral-900'
                    : 'text-neutral-400 hover:text-neutral-900'
                }`}
              >
                {link.text}
              </Link>
            )
          })}
        </div>
      </nav>
    </header>
  )
}
