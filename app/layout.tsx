import type { Metadata, Viewport } from 'next';
import './globals.css';
import { THEME_BOOT } from '@/lib/theme';

const base = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

export const metadata: Metadata = {
  title: 'MyVinylWorld',
  description: 'Din vinylsamling och önskelista.',
  manifest: `${base}/manifest.webmanifest`,
  metadataBase: new URL('https://hanslafin.github.io'),
  openGraph: { title: 'MyVinylWorld', description: 'Din vinylsamling och önskelista.', images: [{ url: `${base}/og.png`, width: 1200, height: 630 }] },
  icons: { apple: `${base}/apple-touch-icon.png`, icon: `${base}/icon-192.png` },
  appleWebApp: { capable: true, title: 'MyVinylWorld', statusBarStyle: 'black-translucent' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // Ingen zoom av hela sidan: på iPhone kunde menyn hamna utanför skärmen. Kartan zoomar själv.
  maximumScale: 1,
  viewportFit: 'cover',
  themeColor: '#070807',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="sv" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
