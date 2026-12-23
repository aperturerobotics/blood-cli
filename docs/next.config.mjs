import { createMDX } from 'fumadocs-mdx/next'

const withMDX = createMDX()

/** @type {import('next').NextConfig} */
const config = {
  output: 'export',
  // lib/site.ts repeats this for the URLs that Next.js does not rewrite.
  basePath: '/blood-cli',
  reactStrictMode: true,
  turbopack: { root: import.meta.dirname },
}

export default withMDX(config)
