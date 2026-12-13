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

export interface PreparedShare {
  text: string;
  file: File | null;
}

/** Steg 1: gör bilden av omslagen och länken till en sida med hela listan. Kan ta några sekunder. */
export async function prepareListShare(name: string, list: RecordView[], status: 'owned' | 'wanted'): Promise<PreparedShare> {
  const { encodeList } = await import('./shareList');
  const { makeCollage } = await import('./collage');
  const rows = list.filter((v) => v.record.status === status && !v.record.hiddenFromFriends);
  const n = name.trim();
  const word = status === 'wanted' ? 'önskelista' : 'vinylsamling';
  const who = n ? `${/[sxz]$/i.test(n) ? n : n + 's'} ${word}` : status === 'wanted' ? 'Min önskelista' : 'Min vinylsamling';
  const shared = {
    who,
    kind: status,
    items: rows
      .map((v) => ({ a: v.release.artist, t: v.release.title, y: v.release.year ?? null }))
      .sort((a, b) => `${a.a} ${a.t}`.localeCompare(`${b.a} ${b.t}`, 'sv')),
  };
  const base = (process.env.NEXT_PUBLIC_BASE_PATH ?? '') + '/dela/';
  const link = `${location.origin}${base}#${await encodeList(shared)}`;
  const text = `${who} (${shared.items.length} ${shared.items.length === 1 ? 'skiva' : 'skivor'}). Se alla omslag här:\n${link}`;
  let file: File | null = null;
  try {
    const blob = await makeCollage(shared);
    if (blob) file = new File([blob], `${word}.jpg`, { type: 'image/jpeg' });
  } catch {}
  return { text, file };
}

/** Steg 2: skicka. Anropas direkt i ett tryck, som iPhone kräver. */
export async function sendPreparedShare(p: PreparedShare): Promise<ShareResult> {
  const nav = navigator;
  if (nav.share) {
    try {
      if (p.file && nav.canShare?.({ files: [p.file], text: p.text })) await nav.share({ files: [p.file], text: p.text });
      else await nav.share({ text: p.text });
      return 'shared';
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') return 'cancelled';
    }
  }
  window.location.href = smsHref(p.text, /iPhone|iPad|iPod/.test(nav.userAgent));
  return 'sms';
}
