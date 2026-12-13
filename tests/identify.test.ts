import { describe, expect, it } from 'vitest';
import { catnoGuesses, commonRun, dedupe, scoreCandidate, type Candidate } from '../src/lib/identify';

const c = (country: string, matrix: string): Candidate => ({ artist: 'Mink DeVille', title: "Sportin' Life", year: 1985, country, label: 'Polydor', catalogNo: '825 776-1', barcode: null, format: 'LP', mbReleaseId: country, matrix: [matrix] }) as Candidate;

describe('identify', () => {
  it('väljer utgåvan vars hela matrisnummer stämmer', () => {
    const lines = ['825776-1 Al DMM'];
    const es = scoreCandidate(c('Spanien', '825776-1 E1'), lines).score;
    const de = scoreCandidate(c('Tyskland', '825776-1 A1 DMM'), lines).score;
    expect(de).toBeGreaterThan(es);
  });
  it('känner igen land och katalognummer på etiketten', () => {
    const r = scoreCandidate(c('Tyskland', ''), ['POLYDOR', '825 776-1', 'Made in Germany']);
    expect(r.why.join(' ')).toMatch(/katalognummer/);
    expect(r.why.join(' ')).toMatch(/Tyskland/);
  });
  it('hittar katalognummer i text', () => {
    expect(catnoGuesses(['POLYDOR', 'SHVL 804', '1985'])).toContain('SHVL 804');
  });
  it('räknar gemensam bit och tar bort dubbletter', () => {
    expect(commonRun('8257761A1DMM', 'XX8257761A1DMMYY')).toBe(12);
    expect(dedupe([c('Tyskland', 'a'), { ...c('Tyskland', 'b'), mbReleaseId: 'x' }])).toHaveLength(1);
  });
});
