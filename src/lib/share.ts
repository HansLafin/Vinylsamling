import type { RecordView } from './types';

// Önskelistan eller samlingen som SMS-text. Innehåller bara artist, titel och år, aldrig
// värden, anteckningar, foton eller skivor som är dolda.
export function listText(name: string, list: RecordView[], status: 'owned' | 'wanted'): string {
  const rows = list
    .filter((v) => v.record.status === status && !v.record.hiddenFromFriends)
    .map((v) => `• ${v.release.artist} – ${v.release.title}${v.release.year ? ` (${v.release.year})` : ''}`)
    .sort((a, b) => a.localeCompare(b, 'sv'));
  if (!rows.length) return '';
  const n = name.trim();
  const word = status === 'wanted' ? 'önskelista' : 'vinylsamling';
  const who = n ? `${/[sxz]$/i.test(n) ? n : n + 's'} ${word}` : status === 'wanted' ? 'Min önskelista' : 'Min vinylsamling';
  const head = status === 'wanted' ? `${who} – vinyl` : `${who} (${rows.length} ${rows.length === 1 ? 'skiva' : 'skivor'})`;
  return `${head}:\n${rows.join('\n')}`;
}

export const wishlistText = (name: string, list: RecordView[]) => listText(name, list, 'wanted');

/** sms:-länk som fungerar på iPhone (";" före body) och Android ("?"). */
export function smsHref(text: string, ios: boolean): string {
  return `sms:${ios ? '&' : '?'}body=${encodeURIComponent(text)}`;
}

export type ShareResult = 'shared' | 'sms' | 'cancelled';

export async function shareWishlist(text: string): Promise<ShareResult> {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  if (nav?.share) {
    try {
      await nav.share({ text });
      return 'shared';
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') return 'cancelled';
    }
  }
  const ios = !!nav && /iPhone|iPad|iPod/.test(nav.userAgent);
  window.location.href = smsHref(text, ios);
  return 'sms';
}
