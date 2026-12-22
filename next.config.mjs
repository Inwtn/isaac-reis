/** @type {import('next').NextConfig} */
const nextConfig = {
  // static export so the site can be hosted anywhere (Vercel works out of the box too)
  output: process.env.STATIC === '1' ? 'export' : undefined,
  assetPrefix: process.env.STATIC === '1' ? '.' : undefined,
  images: { unoptimized: true },
  // the hero files carry a version in their address (lib/heroFiles.ts): a second visit takes them straight from the browser
  headers: process.env.STATIC === '1' ? undefined : async () => [
    { source: '/hero/:file*', has: [{ type: 'query', key: 'v' }], headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
    { source: '/fonts.css', headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=2592000' }] },
  ],
  reactStrictMode: false,
  turbopack: {
    rules: {
      // see scripts/strip-sourcemap-loader.cjs
      '*.woff.mjs': { condition: { path: /r3f-perf/ }, loaders: ['./scripts/strip-sourcemap-loader.cjs'], as: '*.mjs' },
    },
  },
};
export default nextConfig;
