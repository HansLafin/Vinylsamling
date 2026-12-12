'use client';
import dynamic from 'next/dynamic';

// Appen läser sparad data i webbläsaren, så den renderas bara i klienten.
const App = dynamic(() => import('@/components/App'), { ssr: false });

export default function Page() {
  return <App />;
}
