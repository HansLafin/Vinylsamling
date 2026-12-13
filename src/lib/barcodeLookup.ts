'use client';
// Slå upp en skiva på streckkod eller katalognummer i flera källor, i tur och ordning:
// 1. Discogs (störst för vinyl, ger exakt utgåva; kräver din gratis nyckel)
// 2. MusicBrainz (öppen databas)
// 3. Deezer och 4. Apple (ger åtminstone artist, titel och år för nyare utgåvor)
// Svaren slås ihop. Discogs träffar visas först eftersom de beskriver just pressningen.
import { barcodeVariants, COUNTRY, lookupBarcode, type BarcodeHit } from './mbBarcode';
import { mbFetch } from './mbFetch';
import { searchDiscogs, type DiscogsCandidate } from './discogs';
import { jsonp } from './jsonp';

const COUNTRY_SV: Record<string, string> = {
  Sweden: 'Sverige', Europe: 'Europa', UK: 'Storbritannien', US: 'USA', Germany: 'Tyskland', Netherlands: 'Nederländerna',
  France: 'Frankrike', Japan: 'Japan', Italy: 'Italien', Denmark: 'Danmark', Norway: 'Norge', Finland: 'Finland',
  Canada: 'Kanada', Australia: 'Australien', Spain: 'Spanien', Belgium: 'Belgien', Austria: 'Österrike', Scandinavia: 'Skandinavien',
};

function fromDiscogs(c: DiscogsCandidate, barcode: string | null): BarcodeHit {
  const [artist, ...rest] = c.title.split(' - ');
  const year = Number(c.year);
  return {
    artist: artist.replace(/\s*\(\d+\)$/, '').replace(/\*$/, '').trim(),
    title: rest.join(' - ').trim() || c.title,
    year: year > 1800 ? year : null,
    country: c.country ? (COUNTRY_SV[c.country] ?? c.country) : null,
    label: c.label?.replace(/\s*\(\d+\)$/, '') ?? null,
    catalogNo: c.catno && c.catno !== 'none' ? c.catno : null,
    barcode,
    discogsReleaseId: c.id,
    format: c.format,
    mbReleaseId: `discogs-${c.id}`,
    source: 'Discogs',
  };
}

async function deezer(code: string): Promise<BarcodeHit[]> {
  for (const v of barcodeVariants(code)) {
    const d = (await jsonp(`https://api.deezer.com/album/upc:${v}?output=jsonp`)) as {
      id?: number; title?: string; artist?: { name?: string }; label?: string; release_date?: string; error?: unknown;
    };
    if (d && d.id && d.title) {
      const year = Number((d.release_date ?? '').slice(0, 4));
      return [{ artist: d.artist?.name ?? 'Okänd artist', title: d.title, year: year > 1800 ? year : null, country: null, label: d.label ?? null, catalogNo: null, barcode: code, format: null, mbReleaseId: `deezer-${d.id}`, source: 'Deezer' }];
    }
  }
  return [];
}

async function apple(code: string): Promise<BarcodeHit[]> {
  for (const v of barcodeVariants(code)) {
    const d = (await jsonp(`https://itunes.apple.com/lookup?upc=${v}&entity=album`)) as {
      results?: { collectionId?: number; collectionName?: string; artistName?: string; releaseDate?: string; copyright?: string }[];
    };
    const a = d?.results?.find((x) => x.collectionName);
    if (a) {
      const year = Number((a.releaseDate ?? '').slice(0, 4));
      return [{ artist: a.artistName ?? 'Okänd artist', title: a.collectionName!, year: year > 1800 ? year : null, country: null, label: null, catalogNo: null, barcode: code, format: null, mbReleaseId: `apple-${a.collectionId}`, source: 'Apple' }];
    }
  }
  return [];
}

export interface LookupResult {
  hits: BarcodeHit[];
  /** Vad varje källa svarade, t.ex. "Discogs: 3 träffar · MusicBrainz: ingen träff". */
  trace: string;
}

async function collect(sources: [string, () => Promise<BarcodeHit[]>][], stopWhenFound: boolean): Promise<LookupResult> {
  const hits: BarcodeHit[] = [];
  const notes: string[] = [];
  for (const [name, run] of sources) {
    if (stopWhenFound && hits.length) break;
    try {
      const h = await run();
      notes.push(`${name}: ${h.length ? `${h.length} träff${h.length === 1 ? '' : 'ar'}` : 'ingen träff'}`);
      hits.push(...h);
    } catch (e) {
      notes.push(`${name}: ${(e as Error).message === 'upptaget' ? 'upptagen' : 'svarade inte'}`);
    }
  }
  return { hits, trace: notes.join(' · ') };
}

/** Streckkod: Discogs och MusicBrainz alltid, Deezer och Apple bara om inget hittats. */
export async function lookupByBarcode(code: string, token?: string): Promise<LookupResult> {
  const f = (u: string, i?: RequestInit) => fetch(u, i);
  const main = await collect(
    [
      ...(token
        ? ([['Discogs', async () => {
            for (const v of barcodeVariants(code)) {
              const list = await searchDiscogs(f, token, { barcode: v });
              if (list.length) return list.slice(0, 12).map((c) => fromDiscogs(c, code));
            }
            return [];
          }]] as [string, () => Promise<BarcodeHit[]>][])
        : []),
      ['MusicBrainz', () => lookupBarcode(mbFetch, code)],
    ],
    false,
  );
  if (main.hits.length) return { ...main, trace: main.trace + (token ? '' : ' · Discogs: ingen nyckel') };
  const more = await collect(
    [
      ['Deezer', () => deezer(code)],
      ['Apple', () => apple(code)],
    ],
    true,
  );
  return { hits: more.hits, trace: [main.trace, more.trace, token ? '' : 'Discogs: ingen nyckel'].filter(Boolean).join(' · ') };
}

/** Katalognummer: Discogs (med nyckel) och MusicBrainz. */
export async function lookupByCatno(catno: string, token?: string): Promise<LookupResult> {
  const f = (u: string, i?: RequestInit) => fetch(u, i);
  const c = catno.trim();
  return collect(
    [
      ...(token ? ([['Discogs', async () => (await searchDiscogs(f, token, { catno: c })).slice(0, 15).map((x) => fromDiscogs(x, null))]] as [string, () => Promise<BarcodeHit[]>][]) : []),
      ['MusicBrainz', () => lookupCatnoMb(c)],
    ],
    false,
  );
}

async function lookupCatnoMb(catno: string): Promise<BarcodeHit[]> {
  const r = await mbFetch(`https://musicbrainz.org/ws/2/release/?query=${encodeURIComponent(`catno:"${catno.replace(/"/g, '')}"`)}&fmt=json&limit=15`);
  if (r.status === 503) throw new Error('upptaget');
  if (!r.ok) throw new Error('MusicBrainz ' + r.status);
  const d = (await r.json()) as { releases?: { id: string; title: string; date?: string; country?: string; barcode?: string; 'artist-credit'?: { name: string; joinphrase?: string }[]; 'label-info'?: { 'catalog-number'?: string; label?: { name: string } }[]; 'release-group'?: { id: string }; media?: { format?: string }[] }[] };
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  return (d.releases ?? [])
    .filter((x) => (x['label-info'] ?? []).some((l) => norm(l['catalog-number'] ?? '') === norm(catno)))
    .map((x) => {
      const li = x['label-info']?.find((l) => norm(l['catalog-number'] ?? '') === norm(catno));
      const year = Number((x.date ?? '').slice(0, 4));
      return {
        artist: (x['artist-credit'] ?? []).map((a) => a.name + (a.joinphrase ?? '')).join('').trim() || 'Okänd artist',
        title: x.title,
        year: year > 1800 ? year : null,
        country: x.country ? (COUNTRY[x.country] ?? x.country) : null,
        label: li?.label?.name ?? null,
        catalogNo: li?.['catalog-number'] ?? catno,
        barcode: x.barcode || null,
        mbReleaseGroupId: x['release-group']?.id ?? null,
        format: x.media?.map((m) => m.format).filter(Boolean).join(' + ') || null,
        mbReleaseId: x.id,
        source: 'MusicBrainz',
      } as BarcodeHit;
    });
}
