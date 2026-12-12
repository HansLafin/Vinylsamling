import { describe, expect, it } from 'vitest';
import { km, parseShops, townPos } from '../src/lib/shops';

describe('butiker från OpenStreetMap', () => {
  it('läser noder och byggnader, hoppar över namnlösa och nedlagda', () => {
    const s = parseShops([
      { type: 'node', id: 1, lat: 57.78, lon: 14.16, tags: { name: 'Skivhugget', shop: 'music', 'addr:street': 'Storgatan', 'addr:housenumber': '5', 'addr:city': 'Jönköping', opening_hours: 'Mo-Fr 11:00-18:00', website: 'skivhugget.se' } },
      { type: 'way', id: 2, center: { lat: 59.3, lon: 18.0 }, tags: { name: 'Andra skivor', shop: 'second_hand', 'second_hand:music': 'yes' } },
      { type: 'node', id: 3, lat: 1, lon: 1, tags: { shop: 'music' } },
      { type: 'node', id: 4, lat: 1, lon: 1, tags: { name: 'Stängd', shop: 'music', disused: 'yes' } },
      { type: 'node', id: 5, lat: 1, lon: 1, tags: { name: 'Farlig', shop: 'music', website: 'javascript:alert(1)' } },
    ]);
    expect(s.map((x) => x.name)).toEqual(['Andra skivor', 'Farlig', 'Skivhugget']);
    const sk = s.find((x) => x.name === 'Skivhugget')!;
    expect(sk).toMatchObject({ id: 'node/1', address: 'Storgatan 5, Jönköping', hours: 'Mo-Fr 11:00-18:00', website: 'https://skivhugget.se/', vinyl: true });
    expect(s.find((x) => x.name === 'Andra skivor')).toMatchObject({ lat: 59.3, vinyl: true });
    expect(s.find((x) => x.name === 'Farlig')!.website?.startsWith('https://')).toBe(true);
  });
  it('avstånd Jönköping–Stockholm ungefär 280 km', () => {
    const d = km({ lat: 57.7826, lon: 14.1618 }, { lat: 59.3293, lon: 18.0686 });
    expect(d).toBeGreaterThan(260);
    expect(d).toBeLessThan(300);
  });
  it('hemort med å, ä, ö', () => expect(townPos('Jönköping')).toEqual([57.7826, 14.1618]));
});
