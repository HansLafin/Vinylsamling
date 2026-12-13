// Slå upp en streckkod (EAN/UPC) i MusicBrainz. Öppen data, ingen nyckel.
import type { Release } from './types';

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;
const UA = 'MyVinylWorld/0.2 ( https://github.com/HansLafin/Vinylsamling )';
// I telefonen skickar webbläsaren sin egen User-Agent (en egen header skulle ge ett extra
// CORS-anrop). På servern skickar vi appens namn, som MusicBrainz begär.
const onServer = typeof window === 'undefined';

export type BarcodeHit = Omit<Release, 'id'> & { format: string | null; mbReleaseId: string; source?: string };

/** Samma kod skrivs ibland som UPC (12 siffror) och ibland som EAN-13 med en nolla först. */
export function barcodeVariants(code: string): string[] {
  const c = code.replace(/\D/g, '');
  const core = c.replace(/^0+/, '');
  return [...new Set([c, core.padStart(12, '0'), core.padStart(13, '0')])].filter((x) => x.length >= 8);
}
const sameCode = (a: string, b: string) => a.replace(/\D/g, '').replace(/^0+/, '') === b.replace(/\D/g, '').replace(/^0+/, '');

export const COUNTRY: Record<string, string> = {
  SE: 'Sverige', GB: 'Storbritannien', US: 'USA', DE: 'Tyskland', NL: 'Nederländerna', XE: 'Europa', FR: 'Frankrike',
  JP: 'Japan', IT: 'Italien', DK: 'Danmark', NO: 'Norge', FI: 'Finland', CA: 'Kanada', AU: 'Australien', XW: 'Hela världen',
  ES: 'Spanien', BE: 'Belgien', AT: 'Österrike', CH: 'Schweiz', IE: 'Irland', NZ: 'Nya Zeeland', BR: 'Brasilien',
};

/** Bara siffror, 8–14 tecken (EAN-8, UPC-A, EAN-13, ITF-14). */
export function cleanBarcode(s: string): string | null {
  const d = s.replace(/\D/g, '');
  return d.length >= 8 && d.length <= 14 ? d : null;
}

interface MbRelease {
  id: string;
  title: string;
  date?: string;
  country?: string;
  barcode?: string;
  'artist-credit'?: { name: string; joinphrase?: string }[];
  'label-info'?: { 'catalog-number'?: string; label?: { name: string } }[];
  'release-group'?: { id: string };
  media?: { format?: string }[];
}

export async function lookupBarcode(f: Fetch, code: string): Promise<BarcodeHit[]> {
  const c = cleanBarcode(code);
  if (!c) return [];
  const q = barcodeVariants(c).map((v) => `barcode:${v}`).join(' OR ');
  const r = await f(`https://musicbrainz.org/ws/2/release/?query=${encodeURIComponent(q)}&fmt=json&limit=15`, { headers: onServer ? { 'User-Agent': UA, Accept: 'application/json' } : {} });
  if (r.status === 503 || r.status === 429) throw new Error('upptaget');
  if (!r.ok) throw new Error(`MusicBrainz ${r.status}`);
  const d = (await r.json()) as { releases?: MbRelease[] };
  const hits = (d.releases ?? [])
    .filter((x) => sameCode(x.barcode ?? '', c))
    .map((x): BarcodeHit => {
      const li = x['label-info']?.[0];
      const year = Number((x.date ?? '').slice(0, 4));
      const format = x.media?.map((m) => m.format).filter(Boolean).join(' + ') || null;
      return {
        artist: (x['artist-credit'] ?? []).map((a) => a.name + (a.joinphrase ?? '')).join('').trim() || 'Okänd artist',
        title: x.title,
        year: year > 1800 ? year : null,
        country: x.country ? (COUNTRY[x.country] ?? x.country) : null,
        label: li?.label?.name ?? null,
        catalogNo: li?.['catalog-number'] ?? null,
        barcode: c,
        mbReleaseGroupId: x['release-group']?.id ?? null,
        format,
        mbReleaseId: x.id,
        source: 'MusicBrainz',
      };
    });
  // Vinyl först.
  return hits.sort((a, b) => Number(/vinyl/i.test(b.format ?? '')) - Number(/vinyl/i.test(a.format ?? '')));
}
