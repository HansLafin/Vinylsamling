import type { Metadata, Viewport } from 'next';
import './globals.css';

const base = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

export const metadata: Metadata = {
  title: 'MyVinylWorld',
  description: 'Din vinylsamling och önskelista.',
  manifest: `${base}/manifest.webmanifest`,
  icons: { apple: `${base}/apple-touch-icon.png`, icon: `${base}/icon-192.png` },
  appleWebApp: { capable: true, title: 'MyVinylWorld', statusBarStyle: 'black-translucent' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#070807',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="sv">
      <body>{children}</body>
    </html>
  );
}
