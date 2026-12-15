import { describe, expect, it } from 'vitest';
// @ts-expect-error skriptet är vanlig JavaScript
import { closedIds, fromSkivkartan, hours, merge, UNCONFIRMED } from '../scripts/update-shops.mjs';

const sk = (o: object) => ({ id: 1, name: 'Skivan', address: 'Storgatan 1, 123 45 Ort', city: 'Ort', latitude: '59.3', longitude: '18.0', website: '', facebookUrl: '', instagramUrl: '', isActive: true, openingHours: null, ...o });

describe('månadsuppdatering av butikslistan', () => {
  it('gör om öppettider till samma form som appen visar', () => {
    const d = (open: string | null, close: string | null) => ({ open, close, isClosed: !open });
    expect(hours({ monday: d('10:00', '18:00'), tuesday: d('10:00', '18:00'), wednesday: d(null, null), thursday: d('10:00', '18:00'), friday: d('10:00', '18:00'), saturday: d('11:00', '15:00'), sunday: d(null, null) })).toBe('Mo-Tu 10:00-18:00; Th-Fr 10:00-18:00; Sa 11:00-15:00');
    expect(hours(null)).toBeNull();
  });
  it('hoppar över inaktiva, utan plats och namn som bara är en adress', () => {
    expect(fromSkivkartan(sk({ isActive: false }))).toBeNull();
    expect(fromSkivkartan(sk({ latitude: '', longitude: '' }))).toBeNull();
    expect(fromSkivkartan(sk({ name: 'Östra Storgatan 55' }))).toBeNull();
    expect(fromSkivkartan(sk({}))).toMatchObject({ id: 'web/sk-1', address: 'Storgatan 1', city: 'Ort', srcName: 'skivkartan.se' });
  });
  it('behåller rättade uppgifter och butiker från andra källor', () => {
    const cur = [
      { id: 'web/sk-1', name: 'Skivan', lat: 59.3, lon: 18.0, address: 'Storgatan 1A', city: 'Solna', hours: null, website: 'https://skivan.se', phone: '08-1' },
      { id: 'web/web-9', name: 'Annan', lat: 58, lon: 15, address: null, city: 'X', hours: null, website: null, phone: null },
    ];
    const fresh = [{ ...fromSkivkartan(sk({ facebookUrl: 'https://facebook.com/skivan', openingHours: { saturday: { open: '10:00', close: '14:00', isClosed: false } } })) }];
    const out = merge(cur, fresh);
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ address: 'Storgatan 1A', city: 'Solna', website: 'https://skivan.se', phone: '08-1', hours: 'Sa 10:00-14:00' });
    expect(out[1].id).toBe('web/web-9');
  });

  it('tar bara bort butiker som skivkartan visar som stängda, övriga som saknas märks ej bekräftade', () => {
    const b = (id: number) => ({ id: `web/sk-${id}`, name: `B${id}`, lat: 59, lon: 18, address: null, city: 'X', hours: null, website: null, phone: null });
    const cur = [b(1), b(2), b(3), b(4)];
    const list = [sk({ id: 1 }), sk({ id: 2, isActive: false }), sk({ id: 4, latitude: null })];
    const fresh = list.map(fromSkivkartan).filter(Boolean);
    const out = merge(cur, fresh, closedIds(list), new Set(list.map((x) => `web/sk-${x.id}`)));
    const byId = Object.fromEntries(out.map((s: { id: string }) => [s.id, s]));
    expect(byId['web/sk-2']).toBeUndefined();
    expect(byId['web/sk-3'].note).toBe(UNCONFIRMED);
    expect(byId['web/sk-4'].note).toBeUndefined();
    expect(byId['web/sk-1'].note).toBeUndefined();
    // Dyker den upp igen försvinner anteckningen.
    const again = merge(out, [fromSkivkartan(sk({ id: 3 }))], new Set(), null);
    expect(again.find((s: { id: string }) => s.id === 'web/sk-3').note).toBeUndefined();
  });
});
