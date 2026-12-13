import { describe, expect, it } from 'vitest';
import { pickParts } from '../src/lib/albumStory';

const extract = `Introspective är det tredje studioalbumet av Pet Shop Boys, utgivet 1988.

== Bakgrund ==
Albumet spelades in i London och Los Angeles. Låtarna är längre än på tidigare skivor.

=== Produktion ===
Trevor Horn producerade flera av låtarna.

== Låtlista ==
1. Left to My Own Devices

== Mottagande ==
Albumet nådde andra plats i Storbritannien och fick goda recensioner.`;

describe('pickParts', () => {
  it('tar inledningen och avsnitten om bakgrund och mottagande, inte låtlistan', () => {
    const p = pickParts(extract);
    expect(p.map((x) => x.heading)).toEqual([null, 'Bakgrund', 'Mottagande']);
    expect(p[1].text).toContain('Trevor Horn');
    expect(p[1].text).not.toContain('===');
    expect(p.some((x) => x.text.includes('Left to My Own Devices'))).toBe(false);
  });
  it('kortar långa avsnitt vid hel mening', () => {
    const long = 'Intro.\n\n== Mottagande ==\n' + 'En mening om skivan. '.repeat(200);
    const p = pickParts(long);
    expect(p[1].text.length).toBeLessThan(1500);
    expect(p[1].text.endsWith('…')).toBe(true);
  });
});
