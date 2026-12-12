import { describe, expect, it } from 'vitest';
import { cleanTitle, lookupAlbum, pickItunes, spotifyIdFromUrl } from '../src/lib/albumLookup';

const A = (artistName: string, collectionName: string) => ({ artistName, collectionName, artworkUrl100: `https://is1.mzstatic.com/x/${encodeURIComponent(collectionName)}/100x100bb.jpg`, collectionViewUrl: `https://music.apple.com/se/album/${encodeURIComponent(collectionName)}` });

describe('albumuppslag', () => {
  it('rensar utgåveord', () => expect(cleanTitle('Behaviour (2018 Remaster)')).toBe('Behaviour'));
  it('vanliga albumet före deluxe', () => {
    const r = pickItunes([A('Pet Shop Boys', 'Behaviour: Further Listening 1990-1991 (2018 Remaster)'), A('Pet Shop Boys', 'Behaviour (2018 Remaster)')], 'Pet Shop Boys', 'Behaviour');
    expect(r?.collectionName).toBe('Behaviour (2018 Remaster)');
  });
  it('fel artist ger ingen träff', () => expect(pickItunes([A('Tribute Band', 'Nebraska')], 'Bruce Springsteen', 'Nebraska')).toBeNull());
  it('spotify-id ur länk', () => expect(spotifyIdFromUrl('https://open.spotify.com/album/4mPUHMbLqLHLWxkfVBHTNX?si=x')).toBe('4mPUHMbLqLHLWxkfVBHTNX'));

  const mockFetch = (itunes: unknown[], spotifyUrl?: string) => async (url: string) => {
    if (url.startsWith('https://itunes.apple.com')) return new Response(JSON.stringify({ results: itunes }));
    if (url.startsWith('https://api.song.link')) return new Response(JSON.stringify({ linksByPlatform: spotifyUrl ? { spotify: { url: spotifyUrl } } : {} }));
    if (url.startsWith('https://musicbrainz.org')) return new Response(JSON.stringify({ 'release-groups': [] }));
    return new Response('', { status: 404 });
  };

  it('hittar omslag och spotify', async () => {
    const r = await lookupAlbum(mockFetch([A('ABBA', 'Arrival')], 'https://open.spotify.com/album/1M4anG49aEs4YimBdj96Oy'), 'ABBA', 'Arrival');
    expect(r.coverUrl).toContain('600x600bb');
    expect(r.spotifyAlbumId).toBe('1M4anG49aEs4YimBdj96Oy');
  });
  it('obefintligt album ger hittades inte, inte fel album', async () => {
    const r = await lookupAlbum(mockFetch([A('ABBA', 'Voulez-Vous')]), 'ABBA', 'Finns Inte');
    expect(r).toMatchObject({ coverUrl: null, spotifyAlbumId: null });
  });
});

describe('spotify-sökning med nycklar', () => {
  it('väljer albumet före deluxe och singel', async () => {
    const { pickSpotify } = await import('../src/lib/albumLookup');
    const items = [
      { id: 'a'.repeat(22), name: 'Behaviour: Further Listening 1990-1991 (2018 Remaster)', album_type: 'album', artists: [{ name: 'Pet Shop Boys' }] },
      { id: 'b'.repeat(22), name: 'Behaviour', album_type: 'single', artists: [{ name: 'Pet Shop Boys' }] },
      { id: 'c'.repeat(22), name: 'Behaviour (2018 Remaster)', album_type: 'album', artists: [{ name: 'Pet Shop Boys' }] },
    ];
    expect(pickSpotify(items, 'Pet Shop Boys', 'Behaviour')?.id).toBe('c'.repeat(22));
  });
  it('använder Spotify före Odesli när nycklar finns', async () => {
    const f = async (url: string) => {
      if (url.startsWith('https://accounts.spotify.com')) return new Response(JSON.stringify({ access_token: 't', expires_in: 3600 }));
      if (url.startsWith('https://api.spotify.com')) return new Response(JSON.stringify({ albums: { items: [{ id: 'd'.repeat(22), name: 'Arrival', album_type: 'album', artists: [{ name: 'ABBA' }] }] } }));
      if (url.startsWith('https://itunes.apple.com')) return new Response(JSON.stringify({ results: [] }));
      if (url.startsWith('https://musicbrainz.org')) return new Response(JSON.stringify({ 'release-groups': [] }));
      throw new Error('ska inte anropas: ' + url);
    };
    const r = await lookupAlbum(f, 'ABBA', 'Arrival', { spotifyId: 'x', spotifySecret: 'y' });
    expect(r.spotifyAlbumId).toBe('d'.repeat(22));
  });
});

describe('utan nycklar', () => {
  it('tar Spotify-länken från MusicBrainz när Odesli inte svarar', async () => {
    const f = async (url: string) => {
      if (url.startsWith('https://itunes.apple.com')) return new Response(JSON.stringify({ results: [A('ABBA', 'Arrival')] }));
      if (url.startsWith('https://api.song.link')) return new Response('', { status: 500 });
      if (url.startsWith('https://musicbrainz.org/ws/2/release-group'))
        return new Response(JSON.stringify({ 'release-groups': [{ id: 'rg1', title: 'Arrival', score: 100, 'artist-credit': [{ name: 'ABBA' }] }] }));
      if (url.startsWith('https://musicbrainz.org/ws/2/release?release-group=rg1'))
        return new Response(JSON.stringify({ releases: [{ relations: [{ url: { resource: 'https://www.discogs.com/x' } }] }, { relations: [{ url: { resource: 'https://open.spotify.com/album/1M4anG49aEs4YimBdj96Oy' } }] }] }));
      return new Response('', { status: 404 });
    };
    const r = await lookupAlbum(f, 'ABBA', 'Arrival');
    expect(r.spotifyAlbumId).toBe('1M4anG49aEs4YimBdj96Oy');
    expect(r.appleUrl).toContain('music.apple.com');
    expect(r.source).toContain('MusicBrainz');
  });
  it('fel artist hos MusicBrainz ger ingen Spotify-länk', async () => {
    const f = async (url: string) => {
      if (url.startsWith('https://itunes.apple.com')) return new Response(JSON.stringify({ results: [] }));
      if (url.startsWith('https://musicbrainz.org/ws/2/release-group'))
        return new Response(JSON.stringify({ 'release-groups': [{ id: 'rg2', title: 'Arrival', score: 100, 'artist-credit': [{ name: 'Annan Artist' }] }] }));
      throw new Error('ska inte anropas: ' + url);
    };
    const r = await lookupAlbum(f, 'ABBA', 'Arrival');
    expect(r).toMatchObject({ coverUrl: null, spotifyAlbumId: null, appleUrl: null });
  });
});
