import { normalize } from './match';

// Sök i MusicBrainz (öppen databas, ingen nyckel). Anropas direkt från telefonen,
// eftersom appen inte har någon egen server.
// MusicBrainz tillåter ungefär ett anrop per sekund och kräver en egen User-Agent.
// Svarar de 503 (upptaget) stoppar vi och säger det, vi försöker inte runt det.

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

const UA = 'MyVinylWorld/0.2 ( https://github.com/HansLafin/Vinylsamling )';
// I telefonen skickar webbläsaren sin egen User-Agent (en egen header skulle ge ett extra
// CORS-anrop). På servern skickar vi appens namn, som MusicBrainz begär.
const onServer = typeof window === 'undefined';
const MB = 'https://musicbrainz.org/ws/2';
const HEADERS: Record<string, string> = onServer ? { 'User-Agent': UA, Accept: 'application/json' } : {};

export interface SearchAlbum {
  mbid: string;
  artist: string;
  artistId: string | null;
  title: string;
  year: number | null;
  type: string; // Album, EP, Single, Live, Samling …
}
export interface SearchArtist {
  mbid: string;
  name: string;
  info: string | null; // land eller kort beskrivning
}
export interface BestAlbum extends SearchAlbum {
  rating: number | null; // 0–5
  votes: number;
}
export class Busy extends Error {}

interface MbGroup {
  id: string;
  title: string;
  'first-release-date'?: string;
  'primary-type'?: string;
  'secondary-types'?: string[];
  'artist-credit'?: { name: string; artist?: { id: string; name: string } }[];
  rating?: { value: number | null; 'votes-count': number };
  score?: number;
}

const TYPE_SV: Record<string, string> = { Album: 'Album', EP: 'EP', Single: 'Singel', Compilation: 'Samling', Live: 'Live', Soundtrack: 'Soundtrack', Remix: 'Remix' };

function typeOf(g: MbGroup): string {
  const sec = g['secondary-types'] ?? [];
  const t = sec[0] ?? g['primary-type'] ?? 'Album';
  return TYPE_SV[t] ?? t;
}

function toAlbum(g: MbGroup): SearchAlbum {
  const credit = g['artist-credit'] ?? [];
  const year = Number((g['first-release-date'] ?? '').slice(0, 4));
  return {
    mbid: g.id,
    artist: credit.map((c) => c.name).join(' & ') || 'Okänd artist',
    artistId: credit[0]?.artist?.id ?? null,
    title: g.title,
    year: Number.isFinite(year) && year > 1800 ? year : null,
    type: typeOf(g),
  };
}

async function get<T>(f: Fetch, url: string): Promise<T> {
  const r = await f(url, { headers: HEADERS });
  if (r.status === 503 || r.status === 429) throw new Busy('MusicBrainz är upptaget');
  if (!r.ok) throw new Error(`MusicBrainz svarade ${r.status}`);
  return (await r.json()) as T;
}

/** Lucene-tecken som annars ger fel eller konstiga träffar. */
export function cleanQuery(q: string): string {
  return q.replace(/[+\-!(){}[\]^"~*?:\\/]|&&|\|\|/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100);
}

/** "kizz" -> "kizz~": MusicBrainz tillåter då en eller två felaktiga bokstäver. */
export function fuzzyQuery(q: string): string {
  return cleanQuery(q)
    .split(' ')
    .filter(Boolean)
    .map((w) => (w.length >= 3 ? `${w}~` : w))
    .join(' ');
}

/** Fritextsökning: artister och album. Album (LP) först, singlar sist. */
export async function searchAll(f: Fetch, q: string, fuzzy = false): Promise<{ artists: SearchArtist[]; albums: SearchAlbum[] }> {
  const query = cleanQuery(q);
  if (query.length < 2) return { artists: [], albums: [] };
  const enc = encodeURIComponent(fuzzy ? fuzzyQuery(query) : query);
  const a = await get<{ artists?: { id: string; name: string; score?: number; country?: string; disambiguation?: string }[] }>(
    f,
    `${MB}/artist/?query=${enc}&fmt=json&limit=5`,
  );
  // Vänta lite så att vi håller oss under ett anrop per sekund.
  await new Promise((r) => setTimeout(r, 1000));
  const g = await get<{ 'release-groups'?: MbGroup[] }>(f, `${MB}/release-group/?query=${enc}&dismax=true&fmt=json&limit=25`);

  const nq = normalize(query);
  const artists = (a.artists ?? [])
    .filter((x) => (x.score ?? 0) >= (fuzzy ? 80 : 90) || nq.includes(normalize(x.name)))
    .slice(0, 3)
    .map((x) => ({ mbid: x.id, name: x.name, info: x.disambiguation || x.country || null }));

  const rank = (al: SearchAlbum) => (al.type === 'Album' ? 0 : al.type === 'EP' || al.type === 'Live' || al.type === 'Samling' ? 1 : 2);
  const seen = new Set<string>();
  const albums = (g['release-groups'] ?? [])
    .filter((x) => (x.score ?? 0) >= 50)
    .map(toAlbum)
    .filter((al) => {
      const k = normalize(al.artist) + '|' + normalize(al.title);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .map((al, i) => ({ al, i }))
    .sort((x, y) => rank(x.al) - rank(y.al) || x.i - y.i)
    .map((x) => x.al)
    .slice(0, 15);
  return { artists, albums };
}

/** Hitta artisten för "Artistens bästa album". Efternamn räcker ("Springsteen"). */
export async function findArtists(f: Fetch, q: string, fuzzy = false): Promise<SearchArtist[]> {
  const query = cleanQuery(q.replace(/\b(bästa|basta|album|skivor|lp)\b/gi, ' '));
  if (query.length < 2) return [];
  const d = await get<{ artists?: { id: string; name: string; score?: number; country?: string; disambiguation?: string }[] }>(
    f,
    `${MB}/artist/?query=${encodeURIComponent(fuzzy ? fuzzyQuery(query) : query)}&fmt=json&limit=8`,
  );
  const words = normalize(query).split(' ').filter(Boolean);
  const list = (d.artists ?? [])
    .filter((x) => (x.score ?? 0) >= 60 || words.every((w) => normalize(x.name).includes(w)))
    .map((x) => ({ mbid: x.id, name: x.name, info: x.disambiguation || x.country || null, score: x.score ?? 0, all: words.every((w) => normalize(x.name).includes(w)) }));
  // MusicBrainz egen poäng först ("Kizz" ger både Kizz och KISS högt). Vid lika: namn med alla sökord.
  list.sort((a, b) => b.score - a.score || Number(b.all) - Number(a.all));
  return list.slice(0, 5).map(({ mbid, name, info }) => ({ mbid, name, info }));
}

/**
 * Artistens bästa album enligt MusicBrainz-användarnas betyg. Bara studioalbum
 * (inga samlingar, liveskivor eller singlar). Album med få röster hamnar längre ner.
 */
export async function bestAlbums(f: Fetch, artistId: string): Promise<{ artist: string; albums: BestAlbum[] }> {
  if (!/^[0-9a-f-]{36}$/.test(artistId)) throw new Error('ogiltigt artist-id');
  const d = await get<{ 'release-groups'?: MbGroup[] }>(
    f,
    `${MB}/release-group?artist=${artistId}&type=album&inc=ratings+artist-credits&fmt=json&limit=100`,
  );
  const groups = (d['release-groups'] ?? []).filter((g) => (g['secondary-types'] ?? []).length === 0);
  const albums: BestAlbum[] = groups.map((g) => ({ ...toAlbum(g), rating: g.rating?.value ?? null, votes: g.rating?.['votes-count'] ?? 0 }));
  // Bayesiskt medel: ett album med 1 röst på 5 ska inte slå ett med 40 röster på 4,5.
  // Varje album börjar med fem låtsasröster på 3,5 som riktiga röster sedan tar över.
  const score = (x: BestAlbum) => (x.rating === null ? -1 : (x.votes * x.rating + 5 * 3.5) / (x.votes + 5));
  albums.sort((x, y) => score(y) - score(x) || (x.year ?? 9999) - (y.year ?? 9999));
  const name = groups[0]?.['artist-credit']?.find((c) => c.artist?.id === artistId)?.artist?.name ?? albums[0]?.artist ?? '';
  return { artist: name, albums: albums.slice(0, 12) };
}
