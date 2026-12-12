import { NextResponse } from 'next/server';
import { lookupAlbum } from '@/lib/albumLookup';

// GET /api/album?artist=...&title=...  →  { coverUrl, spotifyAlbumId, source }
// Svaret cachas länge i Netlifys CDN, så varje album slås upp sällan.
export async function GET(req: Request) {
  const u = new URL(req.url);
  const artist = (u.searchParams.get('artist') ?? '').slice(0, 200).trim();
  const title = (u.searchParams.get('title') ?? '').slice(0, 200).trim();
  if (!artist || !title) return NextResponse.json({ error: 'artist och title krävs' }, { status: 400 });
  const info = await lookupAlbum(fetch, artist, title, { spotifyId: process.env.SPOTIFY_CLIENT_ID, spotifySecret: process.env.SPOTIFY_CLIENT_SECRET });
  const complete = !!(info.coverUrl && info.spotifyAlbumId);
  const maxAge = complete ? 2592000 : 3600; // ofullständiga svar prövas igen om en timme
  return NextResponse.json(info, {
    headers: {
      'Cache-Control': `public, max-age=${complete ? 86400 : 600}`,
      // Netlifys CDN måste skilja på albumen, annars får alla samma omslag.
      'Netlify-CDN-Cache-Control': `public, s-maxage=${maxAge}, durable`,
      'Netlify-Vary': 'query=artist|title',
    },
  });
}
