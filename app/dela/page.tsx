'use client';
import dynamic from 'next/dynamic';

// Sidan som öppnas från en delad länk. Listan finns i länkens #-del, inget sparas.
const SharedView = dynamic(() => import('@/components/SharedView'), { ssr: false });

export default function Page() {
  return <SharedView />;
}
