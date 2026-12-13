'use client';
// Tips för dig: skivor att köpa utifrån ditt eget betyg. Fler album av artister du gillar
// (kritikernas bästa först) och liknande artister (Deezer, öppen, ingen nyckel).
import { jsonp } from './jsonp';
import { normalize } from './match';
import { criticsBest } from './critics';
import { deezerBest } from './webSearch';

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

async function related(artist: string): Promise<string[]> {
  const s = (await jsonp(`https://api.deezer.com/search/artist?q=${encodeURIComponent(artist)}&limit=3&output=jsonp`)) as { data?: { id: number; name: string }[] };
  const a = (s?.data ?? []).find((x) => normalize(x.name) === normalize(artist)) ?? s?.data?.[0];
  if (!a) return [];
  const r = (await jsonp(`https://api.deezer.com/artist/${a.id}/related?limit=10&output=jsonp`)) as { data?: { name: string }[] };
  return (r?.data ?? []).map((x) => x.name);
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
