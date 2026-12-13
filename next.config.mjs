// Appen byggs som vanliga filer (ingen server) och läggs på GitHub Pages.
// Adressen blir https://hanslafin.github.io/Vinylsamling/, därför basePath.
const basePath = process.env.NEXT_BASE_PATH ?? '';

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  output: 'export',
  basePath,
  trailingSlash: true,
  images: { unoptimized: true },
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
};
export default nextConfig;
