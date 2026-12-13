// Appen byggs som vanliga filer (ingen server) och läggs på GitHub Pages.
// Adressen blir https://hanslafin.github.io/Vinylsamling/, därför basePath.
const basePath = process.env.NEXT_BASE_PATH ?? '';
// Visas under Min profil, så att man ser vilken version telefonen kör.
const stamp = new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Stockholm', dateStyle: 'short', timeStyle: 'short' });
const version = `${stamp} (${(process.env.GITHUB_SHA ?? 'lokal').slice(0, 7)})`;

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  output: 'export',
  basePath,
  trailingSlash: true,
  images: { unoptimized: true },
  env: { NEXT_PUBLIC_BASE_PATH: basePath, NEXT_PUBLIC_VERSION: version },
};
export default nextConfig;
