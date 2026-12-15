'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import { NameStickman } from './name-stickman'
import { ThemeToggle } from './theme-toggle'

const links = [
  { href: '/blog', text: 'Writing' },
  { href: '/learn', text: 'Learn' },
  { href: '/press', text: 'Press' },
]

export function Navbar() {
  const pathname = usePathname()
  const [replayToken, setReplayToken] = useState(0)

  return (
    <header className="w-full">
      <nav
        aria-label="Main"
        className="mx-auto flex w-full max-w-[900px] items-center justify-between px-6 pt-8 pb-2 sm:pt-14"
      >
        <Link
          href="/"
          onClick={(e) => {
            if (
              e.metaKey ||
              e.ctrlKey ||
              e.shiftKey ||
              e.altKey ||
              e.button !== 0
            ) {
              return
            }
            setReplayToken((n) => n + 1)
          }}
          className={`-my-2 py-2 font-medium transition-colors ${
            pathname === '/'
              ? 'text-neutral-900'
              : 'text-neutral-900 hover:text-neutral-500'
          }`}
        >
          <NameStickman replayToken={replayToken} />
        </Link>

        <div className="flex items-center gap-4 sm:gap-5">
          {links.map((link) => {
            const isActive = pathname.startsWith(link.href)
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={isActive ? 'page' : undefined}
                className={`-my-2 py-2 transition-colors ${
                  isActive
                    ? 'text-neutral-900'
                    : 'text-neutral-400 hover:text-neutral-900'
                }`}
              >
                {link.text}
              </Link>
            )
          })}
          <ThemeToggle />
        </div>
      </nav>
    </header>
  )
}
