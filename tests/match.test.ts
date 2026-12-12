import { describe, expect, it } from 'vitest';
import { matchReleases, normalize } from '../src/lib/match';
import type { Release } from '../src/lib/types';

const r = (p: Partial<Release>): Release => ({ id: 'x', artist: '', title: '', ...p });

describe('normalize', () => {
  it('ac/dc = acdc', () => expect(normalize('AC/DC')).toBe(normalize('acdc')));
  it('ignorerar remaster och deluxe', () =>
    expect(normalize('Behaviour (2018 Remaster)')).toBe(normalize('Behaviour')));
  it('ignorerar skiljetecken och versaler', () =>
    expect(normalize('Goodbye Yellow Brick Road!')).toBe(normalize('goodbye yellow brick road')));
});

describe('matchReleases', () => {
  it('samma Discogs-id är samma pressning', () =>
    expect(matchReleases(r({ discogsReleaseId: 1 }), r({ discogsReleaseId: 1 }))).toBe('same_pressing'));

  it('olika Discogs-id men samma master är annan pressning', () =>
    expect(
      matchReleases(r({ discogsReleaseId: 1, discogsMasterId: 9 }), r({ discogsReleaseId: 2, discogsMasterId: 9 })),
    ).toBe('other_pressing'));

  it('katalog + land + år utan id är samma pressning', () =>
    expect(
      matchReleases(
        r({ artist: 'Bruce Springsteen', title: 'Nebraska', catalogNo: 'CBS 25100', country: 'Holland', year: 1982 }),
        r({ artist: 'Springsteen', title: 'Nebraska', catalogNo: 'cbs25100', country: 'Netherlands', year: 1982 }),
      ),
    ).toBe('same_pressing'));

  it('osäkert (saknat år) blir aldrig samma pressning', () =>
    expect(
      matchReleases(
        r({ artist: 'Bruce Springsteen', title: 'Nebraska', catalogNo: 'CBS 25100', country: 'Holland' }),
        r({ artist: 'Bruce Springsteen', title: 'Nebraska', catalogNo: 'CBS 25100', country: 'Holland' }),
      ),
    ).toBe('other_pressing'));

  it('annat land ger annan pressning', () =>
    expect(
      matchReleases(
        r({ artist: 'Pet Shop Boys', title: 'Behaviour', catalogNo: 'X', country: 'Europa', year: 1990 }),
        r({ artist: 'Pet Shop Boys', title: 'Behaviour (Remastered)', catalogNo: 'X', country: 'USA', year: 1990 }),
      ),
    ).toBe('other_pressing'));

  it('olika album matchar inte', () =>
    expect(matchReleases(r({ artist: 'KISS', title: 'Alive' }), r({ artist: 'KISS', title: 'Destroyer' }))).toBe(null));
});
