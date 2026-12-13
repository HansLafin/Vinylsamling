'use client';
// Reservkällor för Sök när MusicBrainz är upptaget eller inte hittar något,
// och Discogs vinylutgåvor med pris (med din egen Discogs-nyckel).
import { jsonp } from './jsonp';
import { cleanTitle } from './albumLookup';
import { normalize } from './match';
import type { SearchAlbum } from './mbSearch';
import { DiscogsError } from './discogs';

/** Deezer: öppen sökning utan nyckel, tål felstavningar ganska bra. */
export async function deezerAlbums(q: string): Promise<SearchAlbum[]> {
  const d = (await jsonp(`https://api.deezer.com/search/album?q=${encodeURIComponent(q)}&limit=30&output=jsonp`)) as {
    data?: { id: number; title: string; artist?: { name?: string }; record_type?: string; nb_tracks?: number }[];
  };
  const seen = new Set<string>();
  const out: SearchAlbum[] = [];
  for (const x of d?.data ?? []) {
    if (x.record_type && x.record_type !== 'album') continue;
    if (/karaoke|tribute|originally performed|made famous/i.test(x.title)) continue;
    const title = cleanTitle(x.title);
    const artist = x.artist?.name ?? 'Okänd artist';
    const k = normalize(artist) + '|' + normalize(title);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ mbid: `deezer-${x.id}`, artist, title, artistId: null, year: null, type: 'Album' });
  }
  // Bara album där alla sökord finns i artist eller titel, om det lämnar några (annars tål vi felstavning).
  const words = normalize(q).split(' ').filter(Boolean);
  const exact = out.filter((a) => {
    const hay = ' ' + normalize(a.artist + ' ' + a.title) + ' ';
    return words.every((w) => hay.includes(' ' + w));
  });
  return (exact.length >= 3 ? exact : out).slice(0, 15);
}

/** Deezer: artister som liknar det du skrev ("Kizz" ger KISS). */
export async function deezerArtists(q: string): Promise<string[]> {
  const d = (await jsonp(`https://api.deezer.com/search/artist?q=${encodeURIComponent(q)}&limit=5&output=jsonp`)) as { data?: { name: string; nb_fan?: number }[] };
  return (d?.data ?? []).sort((a, b) => (b.nb_fan ?? 0) - (a.nb_fan ?? 0)).map((x) => x.name).slice(0, 3);
}

export interface VinylRelease {
  id: number;
  title: string; // "Artist - Titel"
  year: string | null;
  country: string | null;
  catno: string | null;
  label: string | null;
  format: string | null;
  thumb: string | null;
  url: string;
  lowest: { value: number; currency: string } | null;
  forSale: number | null;
  priced: boolean;
}

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;
const API = 'https://api.discogs.com';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function dget<T>(f: Fetch, path: string, token: string): Promise<T> {
  const sep = path.includes('?') ? '&' : '?';
  const r = await f(`${API}${path}${sep}token=${encodeURIComponent(token)}`);
  if (r.status === 401 || r.status === 403) throw new DiscogsError('Discogs-nyckeln fungerar inte. Kontrollera den under Min profil.', 'auth');
  if (r.status === 429) throw new DiscogsError('Discogs vill att vi väntar en stund.', 'busy');
  if (!r.ok) throw new DiscogsError(`Discogs svarade ${r.status}.`, 'other');
  return (await r.json()) as T;
}

/** Vinylutgåvor i Discogs för en fritextsökning. */
export async function discogsVinyl(f: Fetch, token: string, q: string): Promise<VinylRelease[]> {
  const d = await dget<{ results?: { id: number; title: string; year?: string; country?: string; catno?: string; label?: string[]; format?: string[]; thumb?: string; uri?: string }[] }>(
    f,
    `/database/search?q=${encodeURIComponent(q)}&type=release&format=Vinyl&per_page=12`,
    token,
  );
  return (d.results ?? []).map((x) => ({
    id: x.id,
    title: x.title,
    year: x.year || null,
    country: x.country || null,
    catno: x.catno && x.catno !== 'none' ? x.catno : null,
    label: x.label?.[0] ?? null,
    format: x.format?.filter((v, i, a) => a.indexOf(v) === i).join(', ') || null,
    thumb: x.thumb && !x.thumb.includes('spacer') ? x.thumb : null,
    url: `https://www.discogs.com/release/${x.id}`,
    lowest: null,
    forSale: null,
    priced: false,
  }));
}

/** Lägsta pris och antal till salu, en utgåva i taget med paus (Discogs tillåter 60 frågor i minuten).
 *  Priset hämtas färskt varje gång och sparas aldrig. Vid 429 slutar vi. */
export async function discogsPrices(f: Fetch, token: string, list: VinylRelease[], onEach: (r: VinylRelease) => void, max = 6): Promise<void> {
  for (const r of list.slice(0, max)) {
    try {
      const s = await dget<{ lowest_price?: { value: number; currency: string } | null; num_for_sale?: number | null }>(f, `/marketplace/stats/${r.id}?curr_abbr=SEK`, token);
      onEach({ ...r, lowest: s.lowest_price ?? null, forSale: s.num_for_sale ?? 0, priced: true });
    } catch (e) {
      if (e instanceof DiscogsError && (e.kind === 'busy' || e.kind === 'auth')) return;
    }
    await sleep(1100);
  }
}

/** Reserv när MusicBrainz är upptaget: artistens album på Deezer, mest sparade först. */
export async function deezerBest(q: string): Promise<{ artist: string; albums: SearchAlbum[] } | null> {
  const s = (await jsonp(`https://api.deezer.com/search/artist?q=${encodeURIComponent(q)}&limit=5&output=jsonp`)) as { data?: { id: number; name: string; nb_fan?: number }[] };
  const words = normalize(q).split(' ').filter(Boolean);
  const list = s?.data ?? [];
  const a = list.find((x) => words.every((w) => normalize(x.name).includes(w))) ?? list[0];
  if (!a) return null;
  const d = (await jsonp(`https://api.deezer.com/artist/${a.id}/albums?limit=100&output=jsonp`)) as {
    data?: { id: number; title: string; record_type?: string; fans?: number; release_date?: string }[];
  };
  const seen = new Set<string>();
  const albums = (d?.data ?? [])
    .filter((x) => x.record_type === 'album' && !/live|greatest|best of|essential|hits|singles|collection|anniversary|deluxe/i.test(x.title))
    .sort((x, y) => (y.fans ?? 0) - (x.fans ?? 0))
    .filter((x) => {
      const k = normalize(cleanTitle(x.title));
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, 12)
    .map((x) => {
      const y = Number((x.release_date ?? '').slice(0, 4));
      return { mbid: `deezer-${x.id}`, artist: a.name, title: cleanTitle(x.title), artistId: null, year: y > 1800 ? y : null, type: 'Album' };
    });
  return { artist: a.name, albums };
}

export interface AlbumPrice {
  lowest: { value: number; currency: string } | null;
  forSale: number;
  checked: number; // hur många utgåvor vi tittat på
  url: string;
  at: number;
}
const priceMem = new Map<string, AlbumPrice>();

/** Lägsta pris på Discogs för ett album på vinyl, över de vanligaste utgåvorna. Bara i minnet, högst 30 minuter. */
export async function albumPrice(f: Fetch, token: string, artist: string, title: string): Promise<AlbumPrice> {
  const k = normalize(artist) + '|' + normalize(title);
  const hit = priceMem.get(k);
  if (hit && Date.now() - hit.at < 30 * 60e3) return hit;
  const d = await dget<{ results?: { id: number }[] }>(
    f,
    `/database/search?type=release&format=Vinyl&per_page=8&artist=${encodeURIComponent(artist)}&release_title=${encodeURIComponent(cleanTitle(title))}`,
    token,
  );
  const ids = (d.results ?? []).map((x) => x.id).slice(0, 5);
  let lowest: AlbumPrice['lowest'] = null;
  let forSale = 0;
  let checked = 0;
  for (const id of ids) {
    await sleep(1100);
    try {
      const s = await dget<{ lowest_price?: { value: number; currency: string } | null; num_for_sale?: number | null }>(f, `/marketplace/stats/${id}?curr_abbr=SEK`, token);
      checked++;
      forSale += s.num_for_sale ?? 0;
      if (s.lowest_price && (!lowest || s.lowest_price.value < lowest.value)) lowest = s.lowest_price;
    } catch (e) {
      if (e instanceof DiscogsError && (e.kind === 'busy' || e.kind === 'auth')) break;
    }
  }
  const out = { lowest, forSale, checked, url: `https://www.discogs.com/search/?q=${encodeURIComponent(`${artist} ${cleanTitle(title)}`)}&type=release&format_exact=Vinyl`, at: Date.now() };
  priceMem.set(k, out);
  return out;
}
