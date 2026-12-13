import { describe, expect, it } from 'vitest';
import { bestAlbums, Busy, cleanQuery, searchAll } from '../src/lib/mbSearch';

const ART = 'd87e52c5-bb8d-4da8-b941-9f4928627dc8';
const rg = (id: string, title: string, extra: Record<string, unknown> = {}) => ({
  id, title, score: 100, 'first-release-date': '1976-10-11', 'primary-type': 'Album', 'artist-credit': [{ name: 'ABBA', artist: { id: ART, name: 'ABBA' } }], ...extra,
});

describe('MusicBrainz-sökning', () => {
  it('rensar specialtecken', () => expect(cleanQuery('AC/DC: "Back in Black"')).toBe('AC DC Back in Black'));
  it('album före singlar, inga dubbletter', async () => {
    const f = async (url: string) =>
      url.includes('/artist/')
        ? new Response(JSON.stringify({ artists: [{ id: ART, name: 'ABBA', score: 100, country: 'SE' }] }))
        : new Response(JSON.stringify({ 'release-groups': [
            rg('1', 'Dancing Queen', { 'primary-type': 'Single' }),
            rg('2', 'Arrival'),
            rg('3', 'Arrival'),
            rg('4', 'Gold', { 'secondary-types': ['Compilation'] }),
          ] }));
    const r = await searchAll(f, 'abba');
    expect(r.artists[0]).toMatchObject({ name: 'ABBA', info: 'SE' });
    expect(r.albums.map((a) => [a.title, a.type])).toEqual([['Arrival', 'Album'], ['Gold', 'Samling'], ['Dancing Queen', 'Singel']]);
    expect(r.albums[0].year).toBe(1976);
  }, 5000);
  it('upptaget ger Busy', async () => {
    await expect(searchAll(async () => new Response('', { status: 503 }), 'abba')).rejects.toBeInstanceOf(Busy);
  });
  it('bästa album: många röster slår en enda femma, samlingar bort', async () => {
    const f = async () => new Response(JSON.stringify({ 'release-groups': [
      rg('a', 'Ett obskyrt', { rating: { value: 5, 'votes-count': 1 } }),
      rg('b', 'Arrival', { rating: { value: 4.4, 'votes-count': 40 } }),
      rg('c', 'Gold', { 'secondary-types': ['Compilation'], rating: { value: 5, 'votes-count': 99 } }),
      rg('d', 'Inget betyg'),
    ] }));
    const r = await bestAlbums(f, ART);
    expect(r.artist).toBe('ABBA');
    expect(r.albums.map((a) => a.title)).toEqual(['Arrival', 'Ett obskyrt', 'Inget betyg']);
  });
  it('fel artist-id stoppas', async () => {
    await expect(bestAlbums(async () => new Response('{}'), 'x; drop')).rejects.toThrow();
  });
});

import { findArtists } from '../src/lib/mbSearch';
describe('hitta artist för bästa album', () => {
  it('efternamn räcker och sökorden "bästa album" ignoreras', async () => {
    let asked = '';
    const f = async (u: string) => {
      asked = decodeURIComponent(u);
      return new Response(JSON.stringify({ artists: [
        { id: 'a', name: 'Springsteen Tribute Band', score: 70 },
        { id: 'b', name: 'Bruce Springsteen', score: 100, country: 'US' },
        { id: 'c', name: 'Annan', score: 40 },
      ] }), { status: 200 });
    };
    const list = await findArtists(f, 'Springsteen bästa album');
    expect(asked).toContain('query=Springsteen&');
    expect(list.map((x) => x.name)).toEqual(['Bruce Springsteen', 'Springsteen Tribute Band']);
  });
});
