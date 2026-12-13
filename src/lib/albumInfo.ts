'use client';
import { useEffect, useState } from 'react';
import { normalize } from './match';
import { mbFetchBackground as mbFetch, mbFetch as mbFetchNow } from './mbFetch';
import { jsonp } from './jsonp';
import { PREVIEW } from './store';
import { cleanTitle, coverArtArchive, itunes, mbReleaseGroup, mbReleaseGroups, musicbrainzSpotify } from './albumLookup';

// Omslag och Spotify-album per album (artist + titel). Telefonen frågar själv
// iTunes, MusicBrainz och Wikidata, eftersom appen inte har någon egen server.
// Det som hittas sparas i telefonen, så att varje album bara slås upp en gång.
export interface AlbumInfo {
  coverUrl: string | null;
  spotifyAlbumId: string | null;
}
interface Entry extends AlbumInfo {
  appleUrl?: string | null;
  /** iTunes och MusicBrainz har redan frågats. */
  looked?: boolean;
}

const KEY = 'myvinylworld.album.v3';
const mem = new Map<string, Entry>();
let loaded = false;

function loadCache() {
  if (loaded) return;
  loaded = true;
  try {
    localStorage.removeItem('vinylsamling.album.v1');
    localStorage.removeItem('vinylsamling.album.v2');
    const raw = localStorage.getItem(KEY);
    if (raw)
      for (const [k, v] of Object.entries(JSON.parse(raw) as Record<string, Entry>))
        if (v && (v.coverUrl || v.spotifyAlbumId)) mem.set(k, { ...v, looked: !!v.coverUrl });
  } catch {}
}
function saveCache() {
  try {
    const keep: Record<string, Entry> = {};
    for (const [k, v] of mem)
      if (v.coverUrl || v.spotifyAlbumId) keep[k] = { coverUrl: v.coverUrl, spotifyAlbumId: v.spotifyAlbumId, appleUrl: v.appleUrl ?? null };
    localStorage.setItem(KEY, JSON.stringify(keep));
  } catch {}
}

export const keyFor = (artist: string, title: string) => normalize(artist) + '|' + normalize(title);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// En fråga åt gången per tjänst, med paus emellan, så att ingen tjänst överbelastas.
function pacer(gapMs: number) {
  let chain: Promise<unknown> = Promise.resolve();
  let last = 0;
  return <T>(fn: () => Promise<T>): Promise<T> => {
    const p = chain.then(async () => {
      const wait = last + gapMs - Date.now();
      if (wait > 0) await sleep(wait);
      last = Date.now();
      return fn();
    });
    chain = p.catch(() => {});
    return p;
  };
}
const itunesPace = pacer(3200); // iTunes tillåter ungefär 20 frågor i minuten

const itunesFetch = (url: string) =>
  itunesPace(async () => new Response(JSON.stringify(await jsonp(url)), { headers: { 'Content-Type': 'application/json' } }));

const deezerPace = pacer(400);
async function deezerCover(artist: string, title: string): Promise<string | null> {
  const t = cleanTitle(title);
  const na = normalize(artist);
  const nt = normalize(t);
  type Dz = { data?: { title: string; artist?: { name?: string }; cover_xl?: string; cover_big?: string }[] };
  const ask = async (q: string, limit: number) =>
    (await deezerPace(async () =>
      new Response(JSON.stringify(await jsonp(`https://api.deezer.com/search/album?q=${encodeURIComponent(q.replace(/['’`´]/g, ''))}&limit=${limit}&output=jsonp`))),
    ).then((r) => r.json())) as Dz;
  const pick = (d: Dz) =>
    (d.data ?? []).find((x) => {
      const a = normalize(x.artist?.name);
      const tt = normalize(cleanTitle(x.title));
      return (a === na || a.includes(na) || na.includes(a)) && (tt === nt || tt.startsWith(nt) || (tt.length >= 6 && nt.startsWith(tt)));
    });
  // Vanlig sökning (Deezers avancerade sökning med citattecken missar ofta), sedan artistens alla album.
  const hit = pick(await ask(`${artist} ${t}`, 10)) ?? pick(await ask(artist, 100));
  return hit?.cover_big ?? hit?.cover_xl ?? null;
}

/** Albumets genre, till exempel Pop eller Rock: iTunes (Sverige, sedan USA), annars Deezer. null om ingen vet. */
export async function findGenre(artist: string, title: string): Promise<string | null> {
  let answered = false;
  for (const c of ['SE', 'US']) {
    try {
      const hit = await itunes(itunesFetch, artist, title, c);
      answered = true;
      const g = hit?.primaryGenreName?.trim();
      if (g) return g;
    } catch {}
  }
  try {
    const t = cleanTitle(title);
    const na = normalize(artist);
    const nt = normalize(t);
    const d = (await deezerPace(async () => new Response(JSON.stringify(await jsonp(`https://api.deezer.com/search/album?q=${encodeURIComponent(`${artist} ${t}`.replace(/['’`´]/g, ''))}&limit=10&output=jsonp`)))).then((r) => r.json())) as { data?: { id: number; title: string; artist?: { name?: string } }[] };
    answered = true;
    const hit = (d.data ?? []).find((x) => {
      const a = normalize(x.artist?.name);
      const tt = normalize(cleanTitle(x.title));
      return (a === na || a.includes(na) || na.includes(a)) && (tt === nt || tt.startsWith(nt));
    });
    if (hit) {
      const al = (await deezerPace(async () => new Response(JSON.stringify(await jsonp(`https://api.deezer.com/album/${hit.id}?output=jsonp`)))).then((r) => r.json())) as { genres?: { data?: { name: string }[] } };
      const g = al.genres?.data?.[0]?.name?.trim();
      if (g) return g;
    }
  } catch {}
  if (!answered) throw new Error('ingen källa svarade');
  return null;
}

/** Omslag: iTunes (Sverige, sedan USA), sedan Deezer, sist MusicBrainz + Cover Art Archive. */
async function findCover(artist: string, title: string): Promise<Entry> {
  const out: Entry = { coverUrl: null, spotifyAlbumId: null, appleUrl: null, looked: true };
  try {
    const hit = (await itunes(itunesFetch, artist, title, 'SE')) ?? (await itunes(itunesFetch, artist, title, 'US'));
    if (hit?.artworkUrl100) out.coverUrl = hit.artworkUrl100.replace(/\/\d+x\d+bb\./, '/600x600bb.');
    out.appleUrl = hit?.collectionViewUrl ?? null;
  } catch {}
  // Deezer har många album som Apple saknar (t.ex. Mink DeVille – Sportin' Life).
  if (!out.coverUrl) {
    try {
      out.coverUrl = await deezerCover(artist, title);
    } catch {}
  }
  if (!out.coverUrl) {
    try {
      const group = await mbReleaseGroup(mbFetch, artist, title);
      if (group) out.coverUrl = await coverArtArchive(mbFetch, group);
    } catch {}
  }
  return out;
}

// Wikidata har Spotify-id för många album (egenskap P2205). Öppen, ingen nyckel.
// Wikidatas API svarar webbläsare när origin=* skickas med.
const wdPace = pacer(700);
const WD = 'https://www.wikidata.org/w/api.php?format=json&origin=*&';
type WdClaim = { mainsnak?: { datavalue?: { value?: unknown } } };
type WdEntity = { labels?: Record<string, { value: string }>; claims?: Record<string, WdClaim[]> };
const wd = async (q: string) => {
  const r = await wdPace(() => fetch(WD + q));
  if (!r.ok) throw new Error('wikidata ' + r.status);
  return r.json();
};
async function wikidataSpotify(artist: string, title: string): Promise<string | null> {
  const t = cleanTitle(title);
  // Först titel + artist, sedan bara titeln (artistens namn står sällan i albumets text).
  const ids: string[] = [];
  for (const q of [`${t} ${artist} haswbstatement:P2205`, `"${t}" haswbstatement:P2205`]) {
    const search = (await wd(`action=query&list=search&srlimit=20&srsearch=${encodeURIComponent(q)}`)) as { query?: { search?: { title: string }[] } };
    for (const x of search.query?.search ?? []) if (/^Q\d+$/.test(x.title) && !ids.includes(x.title)) ids.push(x.title);
  }
  ids.splice(45);
  if (!ids.length) return null;
  const ents = ((await wd(`action=wbgetentities&props=labels|claims&ids=${ids.join('|')}`)) as { entities?: Record<string, WdEntity> }).entities ?? {};
  const val = (e: WdEntity, p: string) => (e.claims?.[p] ?? []).map((c) => c.mainsnak?.datavalue?.value);
  const nt = normalize(t);
  const cands = ids
    .map((id) => ents[id])
    .filter((e): e is WdEntity => !!e)
    .filter((e) => Object.values(e.labels ?? {}).some((l) => normalize(cleanTitle(l.value)) === nt));
  const performers = [...new Set(cands.flatMap((e) => val(e, 'P175').map((v) => (v as { id?: string })?.id).filter(Boolean) as string[]))];
  if (!performers.length) return null;
  const people = ((await wd(`action=wbgetentities&props=labels&ids=${performers.slice(0, 20).join('|')}`)) as { entities?: Record<string, WdEntity> }).entities ?? {};
  const na = normalize(artist);
  for (const e of cands) {
    const okArtist = val(e, 'P175').some((v) => {
      const pid = (v as { id?: string })?.id;
      return Object.values(people[pid ?? '']?.labels ?? {}).some((l) => {
        const pl = normalize(l.value);
        return pl === na || pl.includes(na) || na.includes(pl);
      });
    });
    const sp = val(e, 'P2205').find((v) => typeof v === 'string' && /^[A-Za-z0-9]{22}$/.test(v)) as string | undefined;
    if (okArtist && sp) return sp;
  }
  return null;
}

/** Spotify: MusicBrainz-länkar, sedan Wikidata.
 *  Varje källa prövas för sig, så att en som inte svarar inte stoppar de andra. */
/** Vad varje källa svarade senast, per album. Visas när albumet inte hittas, för felsökning. */
export const spotifyTrace = new Map<string, string>();

async function findSpotify(artist: string, title: string, appleUrl: string | null | undefined): Promise<string | null> {
  const tries: [string, () => Promise<string | null>][] = [
    // Odesli stängde sin fria tjänst 2026 (svarar 401), så den används inte längre.
    [
      'MusicBrainz',
      async () => {
        for (const group of (await mbReleaseGroups(mbFetch, artist, title)).slice(0, 2)) {
          const id = await musicbrainzSpotify(mbFetch, group);
          if (id) return id;
        }
        return null;
      },
    ],
    ['Wikidata', () => wikidataSpotify(artist, title)],
  ];
  const notes: string[] = [];
  for (const [name, t] of tries) {
    try {
      const id = await t();
      if (id) return id;
      notes.push(`${name}: ingen träff`);
    } catch {
      notes.push(`${name}: svarade inte`);
    }
  }
  spotifyTrace.set(keyFor(artist, title), notes.join(' · '));
  return null;
}

/** En Spotify-länk som du klistrat in. Sparas i telefonen för just det albumet. */
/** Omslag som appen redan hittat för albumet, utan att fråga någon tjänst. */
export function knownCover(artist: string, title: string): string | null {
  loadCache();
  return mem.get(keyFor(artist, title))?.coverUrl ?? null;
}

/** Spotify-albumet om appen redan känner till det, annars null. */
export function knownSpotify(artist: string, title: string): string | null {
  loadCache();
  return mem.get(keyFor(artist, title))?.spotifyAlbumId ?? null;
}

/** Snabb väg till Spotify-albumet: en enda fråga till Wikidata (albumets titel, artistens namn och Spotify-id). */
export async function quickSpotify(artist: string, title: string): Promise<string | null> {
  const t = cleanTitle(title).replace(/["\\]/g, ' ');
  const na = normalize(artist);
  for (const lang of ['en', 'sv']) {
    const q = `SELECT ?sp ?l WHERE { SERVICE wikibase:mwapi { bd:serviceParam wikibase:endpoint "www.wikidata.org"; wikibase:api "EntitySearch"; mwapi:search "${t}"; mwapi:language "${lang}"; mwapi:limit "20". ?album wikibase:apiOutputItem mwapi:item. } ?album wdt:P2205 ?sp ; wdt:P175 ?a . ?a rdfs:label ?l . FILTER(LANG(?l) = "en" || LANG(?l) = "sv") } LIMIT 40`;
    const r = await fetch('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(q), { headers: { Accept: 'application/sparql-results+json' } });
    if (!r.ok) continue;
    const rows = ((await r.json()) as { results: { bindings: { sp: { value: string }; l: { value: string } }[] } }).results.bindings;
    const hit = rows.find((b) => {
      const a = normalize(b.l.value);
      return a === na || a.includes(na) || na.includes(a);
    });
    if (hit && /^[A-Za-z0-9]{22}$/.test(hit.sp.value)) {
      rememberSpotify(artist, title, hit.sp.value);
      return hit.sp.value;
    }
  }
  return null;
}

/** När du trycker ▶: MusicBrainz-utgåvornas Spotify-länkar, före omslag och annat som väntar i kön. */
export async function mbSpotifyNow(artist: string, title: string): Promise<string | null> {
  for (const group of (await mbReleaseGroups(mbFetchNow, artist, title)).slice(0, 2)) {
    const id = await musicbrainzSpotify(mbFetchNow, group);
    if (id) {
      rememberSpotify(artist, title, id);
      return id;
    }
  }
  return null;
}

export function rememberSpotify(artist: string, title: string, id: string) {
  loadCache();
  const k = keyFor(artist, title);
  const cur = mem.get(k);
  mem.set(k, { coverUrl: cur?.coverUrl ?? null, appleUrl: cur?.appleUrl ?? null, looked: cur?.looked ?? false, spotifyAlbumId: id });
  spotifyJobs.delete(k);
  saveCache();
}

const coverJobs = new Map<string, Promise<Entry>>();

/** Leta efter omslaget igen nu, utan att lita på tidigare svar. */
export async function refreshCover(artist: string, title: string): Promise<string | null> {
  loadCache();
  const k = keyFor(artist, title);
  coverJobs.delete(k);
  const e = await findCover(artist, title);
  const cur = mem.get(k);
  if (e.coverUrl) {
    mem.set(k, { ...(cur ?? {}), ...e, spotifyAlbumId: cur?.spotifyAlbumId ?? null });
    saveCache();
  }
  return e.coverUrl ?? null;
}
const spotifyJobs = new Map<string, Promise<Entry>>();

export function getAlbumInfo(artist: string, title: string, wantSpotify = false): Promise<AlbumInfo> {
  loadCache();
  const k = keyFor(artist, title);
  if (PREVIEW) return Promise.resolve({ coverUrl: null, spotifyAlbumId: null });
  const hit = mem.get(k);
  if (hit && (hit.looked || hit.coverUrl) && (!wantSpotify || hit.spotifyAlbumId)) return Promise.resolve(hit);

  let base = coverJobs.get(k);
  if (!base) {
    base = hit?.looked ? Promise.resolve(hit) : findCover(artist, title).then((e) => {
      const cur = mem.get(k);
      const next = { ...e, spotifyAlbumId: cur?.spotifyAlbumId ?? null, coverUrl: e.coverUrl ?? cur?.coverUrl ?? null };
      mem.set(k, next);
      saveCache();
      return next;
    });
    coverJobs.set(k, base);
  }
  if (!wantSpotify) return base;

  let sp = spotifyJobs.get(k);
  if (!sp) {
    sp = base.then(async (e) => {
      if (e.spotifyAlbumId) return e;
      const id = await findSpotify(artist, title, e.appleUrl);
      const next = { ...(mem.get(k) ?? e), spotifyAlbumId: id };
      mem.set(k, next);
      saveCache();
      return next;
    });
    spotifyJobs.set(k, sp);
  }
  return sp;
}

export function useAlbumInfo(
  artist: string,
  title: string,
  known?: { coverUrl?: string | null; spotifyAlbumId?: string | null },
  wantSpotify = false,
) {
  const [info, setInfo] = useState<AlbumInfo | null>(() => {
    loadCache();
    const e = mem.get(keyFor(artist, title));
    return e && (!wantSpotify || e.spotifyAlbumId) ? e : null;
  });
  const need = wantSpotify ? !known?.spotifyAlbumId : !known?.coverUrl;
  useEffect(() => {
    if (!need) return;
    let live = true;
    getAlbumInfo(artist, title, wantSpotify).then((i) => live && setInfo(i), () => live && setInfo({ coverUrl: null, spotifyAlbumId: null }));
    return () => {
      live = false;
    };
  }, [artist, title, need, wantSpotify]);
  return {
    coverUrl: known?.coverUrl || info?.coverUrl || null,
    spotifyAlbumId: known?.spotifyAlbumId || info?.spotifyAlbumId || null,
    done: !need || !!info,
  };
}
