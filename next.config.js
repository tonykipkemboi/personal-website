/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    agentUpgrade: 'security',
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'img.youtube.com',
        pathname: '/vi/**',
      },
    ],
  },
  allowedDevOrigins: ['10.0.0.249'],
  async redirects() {
    return [
      {
        source: '/blog/building-ai-agents',
        destination: '/blog/crewai-quickstart',
        statusCode: 301,
      },
      // The old /projects page was removed; experiments now live on the homepage.
      { source: '/projects', destination: '/', statusCode: 301 },
      { source: '/projects/:path*', destination: '/', statusCode: 301 },
    ]
  },
  turbopack: {
    root: __dirname,
  },
}

module.exports = nextConfig
