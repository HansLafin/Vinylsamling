import { NextResponse } from 'next/server';
import { bestAlbums, Busy, searchAll } from '@/lib/mbSearch';

// GET /api/sok?q=fritext            →  { artists, albums }
// GET /api/sok?artist=<mbid>        →  { artist, albums } (bästa album)
// Cachas i Netlifys CDN per fråga, så samma sökning inte belastar MusicBrainz igen.
export async function GET(req: Request) {
  const u = new URL(req.url);
  const q = (u.searchParams.get('q') ?? '').trim();
  const artist = (u.searchParams.get('artist') ?? '').trim();
  try {
    const body = artist ? await bestAlbums(fetch, artist) : await searchAll(fetch, q);
    return NextResponse.json(body, {
      headers: {
        'Cache-Control': 'public, max-age=3600',
        'Netlify-CDN-Cache-Control': `public, s-maxage=${artist ? 604800 : 86400}, durable`,
        'Netlify-Vary': 'query=q|artist',
      },
    });
  } catch (e) {
    const busy = e instanceof Busy;
    return NextResponse.json(
      { error: busy ? 'Musikdatabasen är upptagen just nu. Försök igen om en minut.' : 'Sökningen fungerade inte just nu. Försök igen senare.' },
      { status: busy ? 503 : 502, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
