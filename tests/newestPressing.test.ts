import { describe, expect, it } from 'vitest';
import { pickNewest } from '../src/lib/webSearch';

describe('pickNewest', () => {
  it('väljer senaste året och hoppar över provpress, promo och inofficiella', () => {
    const r = pickNewest([
      { id: 1, year: '1975', format: ['Vinyl', 'LP', 'Album'] },
      { id: 2, year: '2023', format: ['Vinyl', 'LP', 'Test Pressing'] },
      { id: 3, year: '2022', format: ['Vinyl', 'LP', 'Unofficial Release'] },
      { id: 4, year: '2015', format: ['Vinyl', 'LP', 'Album', 'Reissue'] },
      { id: 5, year: '', format: ['Vinyl'] },
    ]);
    expect(r).toEqual({ id: 4, year: 2015 });
  });
  it('ger null utan årtal', () => {
    expect(pickNewest([{ id: 1 }])).toBeNull();
  });
});
