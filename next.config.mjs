/** @type {import('next').NextConfig} */
const nextConfig = {
  // static export so the site can be hosted anywhere (Vercel works out of the box too)
  output: process.env.STATIC === '1' ? 'export' : undefined,
  assetPrefix: process.env.STATIC === '1' ? '.' : undefined,
  images: { unoptimized: true },
  reactStrictMode: false,
  turbopack: {
    rules: {
      // see scripts/strip-sourcemap-loader.cjs
      '*.woff.mjs': { condition: { path: /r3f-perf/ }, loaders: ['./scripts/strip-sourcemap-loader.cjs'], as: '*.mjs' },
    },
  },
};
export default nextConfig;
