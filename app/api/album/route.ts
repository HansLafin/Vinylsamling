import { NextResponse } from 'next/server';
import { lookupAlbum } from '@/lib/albumLookup';

// GET /api/album?artist=...&title=...  →  { coverUrl, spotifyAlbumId, source }
// Svaret cachas länge i Netlifys CDN, så varje album slås upp sällan.
export async function GET(req: Request) {
  const u = new URL(req.url);
  const artist = (u.searchParams.get('artist') ?? '').slice(0, 200).trim();
  const title = (u.searchParams.get('title') ?? '').slice(0, 200).trim();
  if (!artist || !title) return NextResponse.json({ error: 'artist och title krävs' }, { status: 400 });
  const info = await lookupAlbum(fetch, artist, title);
  const found = info.coverUrl || info.spotifyAlbumId;
  return NextResponse.json(info, {
    headers: { 'Cache-Control': found ? 'public, s-maxage=2592000, max-age=86400' : 'public, s-maxage=86400, max-age=3600' },
  });
}
