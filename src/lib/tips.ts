'use client';
// Tips för dig: skivor att köpa utifrån ditt eget betyg. Fler album av artister du gillar
// (kritikernas bästa först) och liknande artister (Deezer, öppen, ingen nyckel).
import { jsonp } from './jsonp';
import { normalize } from './match';
import { criticsBest } from './critics';
import { artistCandidates, deezerBest } from './webSearch';
import { cleanTitle } from './albumLookup';

export interface Tip {
  artist: string;
  title: string;
  year: number | null;
  why: string;
}

const CACHE = 'myvinylworld.tips.v2';
/** Fler tips än som visas, så att ett nytt kan ta platsen när du tar bort ett. */
const POOL = 36;
export const tipKey = (a: string, t: string) => normalize(a) + '|' + normalize(t);

/** Artistens bästa album: kritikerna först, annars de mest spelade på Deezer. */
async function bestOf(artist: string): Promise<{ artist: string; albums: { title: string; year: number | null }[] } | null> {
  const c = await criticsBest(artist).catch(() => null);
  if (c && c.albums.length >= 2) return c;
  return deezerBest(artist).catch(() => null);
}

async function relatedById(id: number, limit = 10): Promise<string[]> {
  const r = (await jsonp(`https://api.deezer.com/artist/${id}/related?limit=${limit}&output=jsonp`)) as { data?: { name: string }[] };
  return (r?.data ?? []).map((x) => x.name);
}

async function related(artist: string): Promise<string[]> {
  const s = (await jsonp(`https://api.deezer.com/search/artist?q=${encodeURIComponent(artist)}&limit=3&output=jsonp`)) as { data?: { id: number; name: string }[] };
  const a = (s?.data ?? []).find((x) => normalize(x.name) === normalize(artist)) ?? s?.data?.[0];
  if (!a) return [];
  return relatedById(a.id);
}

type DzArtist = { id: number; name: string; nb_fan?: number };

/** Orden i ett namn, små bokstäver utan accenter. */
const wordsOf = (s: string) =>
  s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean);

/** Nästan samma ord: högst två bokstäver fel. */
function near(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 2) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length] <= 2;
}
const dzArtists = async (q: string) =>
  (((await jsonp(`https://api.deezer.com/search/artist?q=${encodeURIComponent(q)}&limit=6&output=jsonp`)) as { data?: DzArtist[] })?.data ?? []);

/**
 * Vem menar du? Ett artistnamn blir artisten, ett albumnamn (eller artist och album)
 * blir albumets artist. Tål felstavning ("Kizz" ger KISS). Ger troligaste först.
 */
export async function resolveArtists(q: string): Promise<DzArtist[]> {
  const nq = normalize(q);
  const qw = wordsOf(q);
  const [arts, albums, names] = await Promise.all([
    dzArtists(q).catch(() => [] as DzArtist[]),
    (jsonp(`https://api.deezer.com/search/album?q=${encodeURIComponent(q)}&limit=10&output=jsonp`) as Promise<{ data?: { title: string; artist: DzArtist }[] }>)
      .then((r) => r?.data ?? [])
      .catch(() => []),
    artistCandidates(q).catch(() => [] as string[]),
  ]);
  const out: DzArtist[] = [];
  const add = (a: DzArtist | null | undefined) => {
    if (a && !out.some((x) => x.id === a.id)) out.push(a);
  };
  const exactArt = arts.find((x) => normalize(x.name) === nq);
  const known = (a: DzArtist | undefined) => (a?.nb_fan ?? 0) >= 20000;
  // Albumet du skrev: samma titel, eller artist och titel tillsammans ("Abba Arrival").
  const albMatch =
    albums.find((x) => {
      const t = normalize(cleanTitle(x.title));
      const n = normalize(x.artist.name);
      return t && n && nq.includes(t) && nq.includes(n);
    }) ?? albums.find((x) => normalize(cleanTitle(x.title)) === nq);
  if (known(exactArt)) add(exactArt);
  add(albMatch?.artist);
  // Felstavat eller del av namnet: de mest lyssnade artisterna som passar. Albumens
  // artister räknas också om namnet nästan stämmer ("Springstien" ger Bruce Springsteen).
  const fuzzy: DzArtist[] = [];
  for (const n of names.slice(0, 2)) {
    const hit = arts.find((x) => normalize(x.name) === normalize(n)) ?? (await dzArtists(n).catch(() => [] as DzArtist[])).find((x) => normalize(x.name) === normalize(n));
    if (hit) fuzzy.push(hit);
  }
  for (const a of [...arts, ...albums.map((x) => x.artist)]) {
    const nw = wordsOf(a.name);
    if (qw.length && qw.every((w) => w.length >= 5 && nw.some((x) => near(w, x)))) fuzzy.push(a);
  }
  const fans = async (a: DzArtist) => a.nb_fan ?? (((await jsonp(`https://api.deezer.com/artist/${a.id}?output=jsonp`).catch(() => null)) as DzArtist | null)?.nb_fan ?? 0);
  const uniq = fuzzy.filter((a, i) => fuzzy.findIndex((x) => x.id === a.id) === i).slice(0, 4);
  const withFans = await Promise.all(uniq.map(async (a) => ({ a, f: await fans(a) })));
  withFans.sort((x, y) => y.f - x.f);
  // Samma namn som du skrev går före, utom när det är en nästan okänd artist och en mycket
  // större passar ("Kizz" ger KISS, men "Kent" ger Kent).
  const ef = exactArt?.nb_fan ?? 0;
  if (exactArt && !(ef < 5000 && withFans.some((x) => x.a.id !== exactArt.id && x.f > ef * 20))) add(exactArt);
  withFans.forEach((x) => add(x.a));
  add(exactArt);
  add(arts[0]);
  return out;
}

/** Hitta liknande: bästa albumet från artister som liknar den du sökte på. */
export async function similarTips(
  q: string,
  owned: Set<string>,
  bad: Set<string>,
  onUpdate: (t: Tip[]) => void,
  live: () => boolean = () => true,
): Promise<{ artist: string; tips: Tip[] } | null> {
  const cands = await resolveArtists(q);
  if (!cands.length) return null;
  // Den första artisten som har liknande artister (en okänd artist med samma namn har inga).
  let name = cands[0].name;
  let rel: string[] = [];
  for (const c of cands.slice(0, 3)) {
    if (!live()) return null;
    const r = await relatedById(c.id, 20).catch(() => [] as string[]);
    if (r.length) {
      name = c.name;
      rel = r;
      break;
    }
  }
  rel = rel.filter((x) => normalize(x) !== normalize(name) && !bad.has(normalize(x)));
  const tips: Tip[] = [];
  const seen = new Set<string>();
  for (const a of rel) {
    if (!live() || tips.length >= 12) break;
    const b = await bestOf(a).catch(() => null);
    const top = b?.albums.find((al) => !owned.has(tipKey(b.artist, al.title)) && !seen.has(tipKey(b.artist, al.title)));
    if (!top) continue;
    seen.add(tipKey(b!.artist, top.title));
    tips.push({ artist: b!.artist, title: top.title, year: top.year ?? null, why: `Liknar ${name}` });
    onUpdate([...tips]);
  }
  return { artist: name, tips };
}

/**
 * liked: artister du gett Mycket bra (vikt 2) eller Bra (vikt 1), störst först.
 * owned: album du redan har, har på önskelistan eller inte är intresserad av. bad: artister du bara gett Dålig.
 */
export async function makeTips(liked: { artist: string; weight: number }[], owned: Set<string>, bad: Set<string>, onUpdate: (t: Tip[]) => void): Promise<Tip[]> {
  const sig = liked.map((l) => `${normalize(l.artist)}:${l.weight}`).join(',');
  try {
    const c = JSON.parse(localStorage.getItem(CACHE) ?? 'null');
    if (c && c.sig === sig && Date.now() - c.at < 864e5) {
      const t = (c.tips as Tip[]).filter((x) => !owned.has(tipKey(x.artist, x.title)));
      onUpdate(t);
      return t;
    }
  } catch {}
  const tips: Tip[] = [];
  const seen = new Set<string>();
  const likedNames = new Set(liked.map((l) => normalize(l.artist)));
  const push = (artist: string, title: string, year: number | null, why: string) => {
    const key = tipKey(artist, title);
    if (owned.has(key) || seen.has(key) || bad.has(normalize(artist))) return false;
    seen.add(key);
    tips.push({ artist, title, year, why });
    onUpdate([...tips]);
    return true;
  };
  for (const l of liked.slice(0, 8)) {
    // Mer av samma artist.
    const b = await bestOf(l.artist);
    let n = 0;
    for (const al of b?.albums ?? []) {
      if (n >= (liked.length < 3 ? 5 : 3)) break;
      if (push(b!.artist, al.title, al.year ?? null, `Mer av ${l.artist}, som du gillar`)) n++;
    }
    // Liknande artister.
    const rel = (await related(l.artist).catch(() => [] as string[])).filter((r) => !likedNames.has(normalize(r)) && !bad.has(normalize(r)));
    let m = 0;
    for (const r of rel) {
      if (m >= (liked.length < 3 ? 8 : 3)) break;
      const rb = await bestOf(r);
      const top = rb?.albums.find((al) => !owned.has(tipKey(rb.artist, al.title)));
      if (top && push(rb!.artist, top.title, top.year ?? null, `Liknar ${l.artist}, som du gillar`)) m++;
    }
    if (tips.length >= POOL) break;
  }
  try {
    localStorage.setItem(CACHE, JSON.stringify({ sig, at: Date.now(), tips }));
  } catch {}
  return tips;
}
