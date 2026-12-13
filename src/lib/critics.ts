'use client';
// Artistens bästa album enligt kritiker och hur hyllade de är, från Wikidata (öppen, ingen nyckel).
// Ordning: hur mycket albumet skrivs om (antal Wikipedia-språk) plus kritikernas betyg när de finns.
import { normalize } from './match';
import type { BestAlbum } from './mbSearch';

export interface CriticAlbum extends BestAlbum {
  critic: number | null; // 0–5, snitt av kritikernas betyg
  critics: number; // antal betyg
  fame: number; // antal Wikipedia-språk
}

const SPARQL = 'https://query.wikidata.org/sparql?format=json&query=';
const CACHE = 'myvinylworld.critics.v1';

/** Ett betyg som text ("4.5", "72", "8/10", "A-") till skalan 0–5. Okänt format ger null. */
export function toFive(raw: string): number | null {
  const s = raw.trim().replace(',', '.');
  const letters: Record<string, number> = { 'A+': 5, A: 4.75, 'A-': 4.5, 'B+': 4, B: 3.75, 'B-': 3.5, 'C+': 3, C: 2.75, 'C-': 2.5, 'D+': 2, D: 1.75, 'D-': 1.5, E: 1, F: 0.5 };
  if (letters[s.toUpperCase()] !== undefined) return letters[s.toUpperCase()];
  const frac = s.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
  if (frac) {
    const v = (Number(frac[1]) / Number(frac[2])) * 5;
    return v >= 0 && v <= 5 ? v : null;
  }
  const n = Number(s.replace(/%$/, ''));
  if (!Number.isFinite(n) || n < 0) return null;
  if (n <= 5) return n;
  if (n <= 10) return n / 2;
  if (n <= 100) return n / 20;
  return null;
}

/** Sorteringsvärde: hur omskrivet albumet är, med kritikernas betyg som plus eller minus. */
export function criticRank(a: { fame: number; critic: number | null }): number {
  return a.fame + (a.critic === null ? 0 : (a.critic - 3.5) * 3);
}

async function sparql<T>(q: string): Promise<T[]> {
  const r = await fetch(SPARQL + encodeURIComponent(q), { headers: { Accept: 'application/sparql-results+json' } });
  if (!r.ok) throw new Error('wikidata ' + r.status);
  return ((await r.json()) as { results: { bindings: T[] } }).results.bindings;
}
type V = { value: string } | undefined;

/** Hittar artisten och dess studioalbum. Ger null om Wikidata inte vet tillräckligt (då används andra källor). */
export async function criticsBest(q: string, mbArtistId?: string | null): Promise<{ artist: string; albums: CriticAlbum[] } | null> {
  const ck = normalize(q) + '|' + (mbArtistId ?? '');
  try {
    const c = JSON.parse(localStorage.getItem(CACHE) ?? '{}')[ck];
    if (c && Date.now() - c.at < 7 * 864e5) return c.data;
  } catch {}

  let artistFilter: string;
  if (mbArtistId && /^[0-9a-f-]{36}$/.test(mbArtistId)) {
    artistFilter = `?artist wdt:P434 "${mbArtistId}" .`;
  } else {
    // Sök artisten direkt i frågan. Bara träffar med MusicBrainz-id (musiker och band), inte låtar eller filmer.
    const term = q.replace(/["\\]/g, ' ').trim();
    artistFilter = `SERVICE wikibase:mwapi { bd:serviceParam wikibase:endpoint "www.wikidata.org"; wikibase:api "EntitySearch"; mwapi:search "${term}"; mwapi:language "en"; mwapi:limit "7". ?artist wikibase:apiOutputItem mwapi:item. } ?artist wdt:P434 ?mb .`;
  }
  const rows = await sparql<{ artist: V; artistLabel: V; album: V; albumLabel: V; links: V; date: V; rg: V; scores: V }>(`
SELECT ?artist ?artistLabel ?album ?albumLabel ?links (SAMPLE(?d) AS ?date) (SAMPLE(?r) AS ?rg) (GROUP_CONCAT(DISTINCT ?sc; separator="|") AS ?scores) WHERE {
  ${artistFilter}
  ?album wdt:P175 ?artist ; wikibase:sitelinks ?links .
  { ?album wdt:P7937 wd:Q208569 } UNION { ?album wdt:P31 wd:Q208569 }
  OPTIONAL { ?album wdt:P577 ?d }
  OPTIONAL { ?album wdt:P436 ?r }
  OPTIONAL { ?album wdt:P444 ?sc }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "sv,en,mul". }
} GROUP BY ?artist ?artistLabel ?album ?albumLabel ?links LIMIT 400`);

  // Flera artister kan heta likadant: välj den vars album är mest omskrivna.
  const byArtist = new Map<string, typeof rows>();
  // En artist utan namn (bara ett Wikidata-id som Q190155) är osäker och hoppas över.
  for (const x of rows) if (x.artist && x.artistLabel?.value && !/^Q\d+$/.test(x.artistLabel.value)) byArtist.set(x.artist.value, [...(byArtist.get(x.artist.value) ?? []), x]);
  let chosen: typeof rows = [];
  let top = -1;
  for (const list of byArtist.values()) {
    const sum = list.reduce((n, x) => n + Number(x.links?.value ?? 0), 0);
    if (sum > top) {
      top = sum;
      chosen = list;
    }
  }
  if (chosen.length < 2) return null;
  const artist = chosen[0].artistLabel?.value ?? q;
  const seen = new Set<string>();
  const albums: CriticAlbum[] = [];
  for (const x of chosen) {
    const title = x.albumLabel?.value ?? '';
    if (!title || /^Q\d+$/.test(title) || seen.has(normalize(title))) continue;
    seen.add(normalize(title));
    const sc = (x.scores?.value ?? '').split('|').filter(Boolean).map(toFive).filter((v): v is number => v !== null);
    const critic = sc.length ? sc.reduce((a, b) => a + b, 0) / sc.length : null;
    const year = x.date?.value ? Number(x.date.value.slice(0, 4)) || null : null;
    albums.push({
      mbid: x.rg?.value ?? 'wd-' + (x.album?.value.split('/').pop() ?? title),
      artist,
      title,
      artistId: null,
      year,
      type: 'Album',
      rating: critic,
      votes: sc.length,
      critic,
      critics: sc.length,
      fame: Number(x.links?.value ?? 0),
    });
  }
  albums.sort((a, b) => criticRank(b) - criticRank(a));
  const data = { artist, albums };
  try {
    const all = JSON.parse(localStorage.getItem(CACHE) ?? '{}');
    all[ck] = { at: Date.now(), data };
    localStorage.setItem(CACHE, JSON.stringify(all));
  } catch {}
  return data;
}
