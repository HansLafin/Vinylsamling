import type { Metadata } from 'next';

const site = 'https://hanslafin.github.io';
const base = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

export const metadata: Metadata = {
  title: 'En vinylsamling på MyVinylWorld',
  description: 'Se skivorna med omslag, artist och album.',
  metadataBase: new URL(site),
  openGraph: {
    title: 'En vinylsamling på MyVinylWorld',
    description: 'Tryck för att se skivorna med omslag.',
    images: [{ url: `${base}/og.png`, width: 1200, height: 630 }],
    type: 'website',
  },
};

export default function DelaLayout({ children }: { children: React.ReactNode }) {
  return children;
}
