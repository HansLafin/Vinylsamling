import { describe, expect, it } from 'vitest';
import { listText, smsHref, wishlistText } from '../src/lib/share';
import type { RecordView } from '../src/lib/types';

const v = (artist: string, title: string, year: number | null, extra: Partial<RecordView['record']> = {}) =>
  ({ record: { status: 'wanted', hiddenFromFriends: false, conditionNote: 'hemlig anteckning', ...extra }, release: { artist, title, year }, valuation: { value: 999 }, history: [] }) as unknown as RecordView;

describe('önskelista via SMS', () => {
  it('bara artist, titel och år, sorterat', () => {
    const t = wishlistText('Kalle', [v('Wilmer X', 'Teknikens under', 1981), v('ABBA', 'Arrival', 1976)]);
    expect(t).toBe('Kalles önskelista – vinyl:\n• ABBA – Arrival (1976)\n• Wilmer X – Teknikens under (1981)');
    expect(t).not.toContain('999');
    expect(t).not.toContain('hemlig');
  });
  it('namn på s får inget extra s', () => expect(wishlistText('Hans', [v('ABBA', 'Arrival', null)])).toMatch(/^Hans önskelista/));
  it('dolda och ägda skivor skickas aldrig', () => {
    expect(wishlistText('', [v('A', 'Dold', 1990, { hiddenFromFriends: true }), v('B', 'Ägd', 1990, { status: 'owned' })])).toBe('');
  });
  it('samlingen kan delas', () => {
    const owned = [v('ABBA', 'Arrival', 1976, { status: 'owned' }), v('B', 'Önskad', 1990)];
    expect(listText('Hans', owned, 'owned')).toBe('Hans vinylsamling (1 skiva):\n• ABBA – Arrival (1976)');
  });
  it('iPhone-länk', () => expect(smsHref('a b', true)).toBe('sms:&body=a%20b'));
});
