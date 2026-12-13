'use client';
// Öppnar exakt rätt album i Spotify-appen. Känner appen inte till albumet letas det upp först
// (några sekunder). Bara om det inte går öppnas en sökning på artist och album.
import { useState, type ReactNode } from 'react';
import { getAlbumInfo, knownSpotify, quickSpotify } from '@/lib/albumInfo';

const searchUrl = (artist: string, title: string) => `spotify:search:${encodeURIComponent(`${artist} ${title}`)}`;

export async function resolveSpotifyUrl(artist: string, title: string): Promise<string> {
  const known = knownSpotify(artist, title);
  if (known) return `spotify:album:${known}`;
  // Två vägar samtidigt: Wikidata direkt (snabb) och den vanliga uppslagningen. Den som hittar först vinner.
  const first = (ps: Promise<string | null>[]) =>
    new Promise<string | null>((resolve) => {
      let left = ps.length;
      ps.forEach((p) =>
        p.then(
          (v) => (v ? resolve(v) : --left === 0 && resolve(null)),
          () => --left === 0 && resolve(null),
        ),
      );
      setTimeout(() => resolve(null), 8000);
    });
  const id = await first([quickSpotify(artist, title), getAlbumInfo(artist, title, true).then((i) => i.spotifyAlbumId)]);
  return id ? `spotify:album:${id}` : searchUrl(artist, title);
}

function go(url: string) {
  const w = window as unknown as { __mvwOpen?: (u: string) => void };
  if (w.__mvwOpen) w.__mvwOpen(url);
  else window.location.href = url;
}

export function SpotifyButton({ artist, title, className, children, busyLabel = '…' }: { artist: string; title: string; className: string; children: ReactNode; busyLabel?: ReactNode }) {
  const [busy, setBusy] = useState(false);
  const [resolved, setResolved] = useState<string | null>(null);
  const known = knownSpotify(artist, title);
  const ready = resolved ?? (known ? `spotify:album:${known}` : null);
  return (
    <a
      className={className + (busy ? ' busy' : '')}
      href={ready ?? searchUrl(artist, title)}
      aria-label={`Öppna ${title} i Spotify`}
      aria-busy={busy}
      onClick={async (e) => {
        // Känt album: vanlig länk, öppnas direkt i trycket.
        if (ready) {
          const w = window as unknown as { __mvwOpen?: (u: string) => void };
          if (w.__mvwOpen) {
            e.preventDefault();
            w.__mvwOpen(ready);
          }
          return;
        }
        e.preventDefault();
        if (busy) return;
        setBusy(true);
        const url = await resolveSpotifyUrl(artist, title);
        setBusy(false);
        // Länken sparas på knappen. Om telefonen inte öppnar Spotify av sig själv räcker ett tryck till.
        setResolved(url);
        go(url);
      }}
    >
      {busy ? busyLabel : children}
    </a>
  );
}
