import { describe, expect, it } from 'vitest';
import { markDuplicates, parseImport, toCondition } from '../src/lib/importer';
import { createTestData } from '../src/data/testdata';
import { visibleRecords } from '../src/lib/selectors';

describe('import', () => {
  it('läser CSV med semikolon och svenska rubriker', () => {
    const rows = parseImport('Artist;Titel;Katalognummer;Pressningsland;Pressningsår;Skick;Status\nPink Floyd;Animals;7C 064-98434;Sverige;1977;Bra;Äger\nKISS;Destroyer;;;;;Önskelista');
    expect(rows).toHaveLength(2);
    expect(rows[0].release).toMatchObject({ artist: 'Pink Floyd', title: 'Animals', catalogNo: '7C 064-98434', country: 'Sverige', year: 1977 });
    expect(rows[0].condition).toBe('bra');
    expect(rows[1].status).toBe('wanted');
  });
  it('läser JSON med samling och önskelista', () => {
    const rows = parseImport(JSON.stringify({ samling: [{ artist: 'ABBA', album: 'Arrival', year: '1976' }], onskelista: [{ artist: 'KISS', title: 'Alive!' }] }));
    expect(rows.map((r) => [r.release.title, r.status])).toEqual([['Arrival', 'owned'], ['Alive!', 'wanted']]);
  });
  it('citattecken och komma i CSV', () => {
    const rows = parseImport('artist,title\n"Crosby, Stills & Nash","Crosby, Stills & Nash"');
    expect(rows[0].release.artist).toBe('Crosby, Stills & Nash');
  });
  it('Made in EEC blir Europa', () => {
    expect(parseImport('artist,title,country\nX,Y,EEC')[0].release.country).toBe('Europa');
  });
  it('skickord', () => {
    expect(toCondition('Mycket bra')).toBe('mycket_bra');
    expect(toCondition('VG')).toBe('bra');
    expect(toCondition('Dåligt')).toBe('daligt');
    expect(toCondition('')).toBe('inte_bedomt');
  });
  it('inga dubbletter: samma pressning hoppas över, annan pressning importeras', () => {
    const d = createTestData();
    const mine = visibleRecords(d, 'hans', 'hans');
    const rows = markDuplicates(
      parseImport('artist;titel;katalognummer;land;år\nBruce Springsteen;Nebraska;CBS 25100;Holland;1982\nBruce Springsteen;Nebraska;TC 38358;USA;1982\nBruce Springsteen;Nebraska;TC 38358;USA;1982\n;Utan artist;;;'),
      mine,
    );
    expect(rows.map((r) => r.skip ?? 'ok')).toEqual(['duplicate', 'ok', 'duplicate_in_file', 'missing_artist_title']);
  });
});
