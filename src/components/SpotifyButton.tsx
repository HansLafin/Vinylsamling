'use client';
// Öppnar exakt rätt album i Spotify-appen. Känner appen inte till albumet letas det upp först
// (några sekunder). Bara om det inte går öppnas en sökning på artist och album.
import { useState, type ReactNode } from 'react';
import { getAlbumInfo, knownSpotify, mbSpotifyNow, quickSpotify } from '@/lib/albumInfo';

const searchUrl = (artist: string, title: string) => `spotify:search:${encodeURIComponent(`${artist} ${title}`)}`;

/** Letar upp Spotify-albumen i förväg, ett i taget, så att ▶ oftast kan öppna albumet direkt. */
export async function prefetchSpotify(list: { artist: string; title: string }[], alive: () => boolean) {
  for (const a of list) {
    if (!alive()) return;
    if (knownSpotify(a.artist, a.title)) continue;
    const id = await quickSpotify(a.artist, a.title).catch(() => null);
    if (!id && alive()) await getAlbumInfo(a.artist, a.title, true).catch(() => null);
  }
}

export async function resolveSpotifyUrl(artist: string, title: string): Promise<string> {
  const known = knownSpotify(artist, title);
  if (known) return `spotify:album:${known}`;
  // Två vägar samtidigt: Wikidata (snabb) och MusicBrainz, före allt annat som väntar i kön. Den som hittar först vinner.
  const first = (ps: Promise<string | null>[]) =>
    new Promise<string | null>((resolve) => {
      let left = ps.length;
      ps.forEach((p) =>
        p.then(
          (v) => (v ? resolve(v) : --left === 0 && resolve(null)),
          () => --left === 0 && resolve(null),
        ),
      );
      setTimeout(() => resolve(null), 10000);
    });
  const id = await first([quickSpotify(artist, title), mbSpotifyNow(artist, title)]);
  return id ? `spotify:album:${id}` : searchUrl(artist, title);
}

function go(url: string) {
  const w = window as unknown as { __mvwOpen?: (u: string) => void };
  if (w.__mvwOpen) w.__mvwOpen(url);
  else window.location.href = url;
}

export function SpotifyButton({ artist, title, className, children, busyLabel = null }: { artist: string; title: string; className: string; children: ReactNode; busyLabel?: ReactNode }) {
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
          // Skivan snurrar en kort stund som bekräftelse, medan Spotify öppnas.
          setBusy(true);
          setTimeout(() => setBusy(false), 900);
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
      {busy ? (
        <>
          <span className="spin-disc" aria-hidden />
          {busyLabel}
        </>
      ) : (
        children
      )}
    </a>
  );
}
