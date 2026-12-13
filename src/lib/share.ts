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
  files: File[];
}

/** Steg 1: gör bilden av omslagen och länken till en sida med hela listan. Kan ta några sekunder. */
export async function prepareListShare(name: string, list: RecordView[], status: 'owned' | 'wanted'): Promise<PreparedShare> {
  const { encodeList } = await import('./shareList');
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
  const appUrl = `${location.origin}${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/`;
  const count = `${shared.items.length} ${shared.items.length === 1 ? 'skiva' : 'skivor'}`;
  // Bara en länk: listan ligger komprimerad i länken (cirka 7 tecken per skiva), så den räcker
  // för tusentals skivor. Mottagaren ser förhandsbilden i Meddelanden och trycker på den.
  const code = await encodeList(shared);
  const files: File[] = [];
  let text = `${who} (${count}):\n${appUrl}dela/#${code}`;
  if (code.length > 60000) {
    // Väldigt stora samlingar (runt 8 000 skivor och fler): skicka listan som en fil i stället.
    const { makeShareHtml } = await import('./shareHtml');
    const { knownCover } = await import('./albumInfo');
    const html = makeShareHtml(
      who,
      rows.map((v) => ({ a: v.release.artist, t: v.release.title, y: v.release.year ?? null, c: v.release.coverUrl?.startsWith('https://') ? v.release.coverUrl : knownCover(v.release.artist, v.release.title) })),
      appUrl,
    );
    files.push(new File([html], `${word}.html`, { type: 'text/html' }));
    text = `${who} (${count}). Öppna filen ${word}.html för att se alla med omslag.`;
  }
  return { text, files };
}

/** Steg 2: skicka. Anropas direkt i ett tryck, som iPhone kräver. */
export async function sendPreparedShare(p: PreparedShare): Promise<ShareResult> {
  const nav = navigator;
  if (nav.share) {
    try {
      // Först bild + fil + text. Godtar telefonen inte HTML-filen: bara bilden. Annars bara texten.
      const tries = [p.files, p.files.filter((f) => f.type.startsWith('image/'))].filter((f) => f.length);
      const ok = tries.find((files) => nav.canShare?.({ files, text: p.text }));
      if (ok) await nav.share({ files: ok, text: p.text });
      else await nav.share({ text: p.text });
      return 'shared';
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') return 'cancelled';
    }
  }
  window.location.href = smsHref(p.text, /iPhone|iPad|iPod/.test(nav.userAgent));
  return 'sms';
}
