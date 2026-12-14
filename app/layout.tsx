import './global.css'
import type { Metadata, Viewport } from 'next'
import { Inter, Geist_Mono, Newsreader } from 'next/font/google'
import { Navbar } from './components/nav'
import { Analytics } from '@vercel/analytics/react'
import { SpeedInsights } from '@vercel/speed-insights/next'
import Footer from './components/footer'
import { KonamiCode } from './components/konami'
import { baseUrl } from './sitemap'
import Script from 'next/script'

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
})

// Serif italic, used sparingly for accents (Paco-style).
const newsreader = Newsreader({
  subsets: ['latin'],
  style: ['italic'],
  weight: ['400'],
  variable: '--font-newsreader',
  display: 'swap',
})

const geistMono = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-geist-mono',
  display: 'swap',
})

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#000000' },
  ],
}

export const metadata: Metadata = {
  metadataBase: new URL(baseUrl),
  manifest: '/manifest.json',
  other: {
    'google-adsense-account': 'ca-pub-5929640898604287',
  },
  title: {
    default: 'Tony Kipkemboi | AI Agents, Fine-Tuning & Building in Public',
    template: '%s | Tony Kipkemboi',
  },
  description:
    'AI engineer building practical agent systems, fine-tuning experiments, and developer tools, then sharing the lessons through field notes, courses, and talks.',
  openGraph: {
    title: 'Tony Kipkemboi | AI Agents, Fine-Tuning & Building in Public',
    description:
      'AI engineer building practical agent systems, fine-tuning experiments, and developer tools, then sharing the lessons through field notes, courses, and talks.',
    url: baseUrl,
    siteName: 'Tony Kipkemboi',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'Tony Kipkemboi - AI Engineer and Content Creator',
      },
    ],
    locale: 'en_US',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Tony Kipkemboi | AI Agents, Fine-Tuning & Building in Public',
    description:
      'AI engineer building practical agent systems, fine-tuning experiments, and developer tools, then sharing the lessons through field notes, courses, and talks.',
    creator: '@tonykipkemboi',
    images: ['/og-image.png'],
  },
  icons: {
    icon: [
      { url: '/favicon.ico' },
      { url: '/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
      { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/favicon-96x96.png', sizes: '96x96', type: 'image/png' },
    ],
    shortcut: '/favicon.ico',
    apple: [{ url: '/apple-icon.png' }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Tony Kipkemboi',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
}

const cx = (...classes) => classes.filter(Boolean).join(' ')

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cx(
        'bg-white text-neutral-900',
        inter.variable,
        newsreader.variable,
        geistMono.variable
      )}
    >
      <head>
        {/* Set the theme before first paint to avoid a flash of the wrong one. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var d=document.documentElement,m=window.matchMedia('(prefers-color-scheme: dark)'),s=localStorage.getItem('theme');d.classList.toggle('dark',s?s==='dark':m.matches);m.addEventListener('change',function(e){if(!localStorage.getItem('theme'))d.classList.toggle('dark',e.matches)})}catch(e){}})()`,
          }}
        />
        <link
          rel="alternate"
          type="application/rss+xml"
          title="Tony Kipkemboi"
          href={`${baseUrl}/rss`}
        />
        {/* Google AdSense (loaded after the page is idle to keep first paint light) */}
        <Script
          async
          src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-5929640898604287"
          crossOrigin="anonymous"
          strategy="lazyOnload"
        />
        {/* Google Analytics Tag */}
        <Script
          async
          src="https://www.googletagmanager.com/gtag/js?id=G-67ZB0DXL8P"
          strategy="lazyOnload"
        />
        <Script id="google-analytics" strategy="lazyOnload">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());
            gtag('config', 'G-67ZB0DXL8P');
          `}
        </Script>
      </head>
      <body className="antialiased min-h-screen flex flex-col">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 focus:px-4 focus:py-2 focus:bg-neutral-900 focus:text-white focus:rounded-md"
        >
          Skip to main content
        </a>
        <Navbar />
        <main id="main-content" className="w-full flex-auto">
          {children}
        </main>
        <Footer />
        <KonamiCode />
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  )
}
