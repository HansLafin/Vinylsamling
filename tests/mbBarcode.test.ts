import { describe, expect, it } from 'vitest';
import { cleanBarcode, lookupBarcode } from '../src/lib/mbBarcode';

describe('streckkod', () => {
  it('rensar mellanslag och avvisar för korta', () => {
    expect(cleanBarcode('7 391234 567890')).toBe('7391234567890');
    expect(cleanBarcode('12345')).toBeNull();
  });
  it('vinyl först, bara exakt samma kod, svenska landsnamn', async () => {
    const f = async () => new Response(JSON.stringify({ releases: [
      { id: 'cd', title: 'Arrival', barcode: '7391234567890', country: 'SE', date: '1976', media: [{ format: 'CD' }] },
      { id: 'lp', title: 'Arrival', barcode: '7391234567890', country: 'XE', date: '1976-10', 'artist-credit': [{ name: 'ABBA' }], 'label-info': [{ 'catalog-number': 'POLS 272', label: { name: 'Polar' } }], media: [{ format: '12" Vinyl' }] },
      { id: 'annan', title: 'Fel', barcode: '0000000000000' },
    ] }));
    const r = await lookupBarcode(f, '7391234567890');
    expect(r.map((x) => x.mbReleaseId)).toEqual(['lp', 'cd']);
    expect(r[0]).toMatchObject({ artist: 'ABBA', country: 'Europa', year: 1976, label: 'Polar', catalogNo: 'POLS 272' });
    expect(r[1].country).toBe('Sverige');
  });
  it('upptaget kastar', async () => {
    await expect(lookupBarcode(async () => new Response('', { status: 503 }), '7391234567890')).rejects.toThrow('upptaget');
  });
});

import { barcodeVariants } from '../src/lib/mbBarcode';
describe('streckkodsvarianter', () => {
  it('UPC och EAN-13 med nolla först är samma kod', () => {
    expect(barcodeVariants('0042282577610')).toEqual(['0042282577610', '042282577610']);
    expect(barcodeVariants('042282577610')).toEqual(['042282577610', '0042282577610']);
    expect(barcodeVariants('7391234567890')).toEqual(['7391234567890']);
  });
});
