'use client';
import { useEffect, useState } from 'react';
import { normalize } from './match';
import { PREVIEW } from './store';
import { cleanTitle, coverArtArchive, itunes, mbReleaseGroup, musicbrainzSpotify, spotifyIdFromUrl } from './albumLookup';

// Omslag och Spotify-album per album (artist + titel). Telefonen frågar själv
// iTunes, Odesli och MusicBrainz, eftersom appen inte har någon egen server.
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
        if (v && (v.coverUrl || v.spotifyAlbumId)) mem.set(k, { ...v, looked: true });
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

const keyFor = (artist: string, title: string) => normalize(artist) + '|' + normalize(title);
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
const odesliPace = pacer(6500); // Odesli ungefär 10 i minuten
const mbPace = pacer(1100); // MusicBrainz högst en i sekunden

// iTunes svarar webbläsare via JSONP (en skript-tagg med en callback).
let jsonpN = 0;
function jsonp(url: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const name = `__mvwItunes${++jsonpN}`;
    const s = document.createElement('script');
    const w = window as unknown as Record<string, unknown>;
    const done = () => {
      clearTimeout(timer);
      delete w[name];
      s.remove();
    };
    const timer = setTimeout(() => {
      done();
      reject(new Error('iTunes svarade inte'));
    }, 15000);
    w[name] = (d: unknown) => {
      done();
      resolve(d);
    };
    s.onerror = () => {
      done();
      reject(new Error('iTunes svarade inte'));
    };
    s.src = `${url}&callback=${name}`;
    document.head.appendChild(s);
  });
}
const itunesFetch = (url: string) =>
  itunesPace(async () => new Response(JSON.stringify(await jsonp(url)), { headers: { 'Content-Type': 'application/json' } }));
const mbFetch = (url: string, init?: RequestInit) => mbPace(() => fetch(url, init));

let odesliStopped = false;
async function spotifyFromOdesli(appleUrl: string): Promise<string | null> {
  if (odesliStopped) return null;
  const r = await odesliPace(() => fetch(`https://api.song.link/v1-alpha.1/links?url=${encodeURIComponent(appleUrl)}&userCountry=SE`));
  if (r.status === 429) {
    odesliStopped = true; // 429 betyder stopp, inte nya försök
    return null;
  }
  if (!r.ok) return null;
  const d = (await r.json()) as { linksByPlatform?: { spotify?: { url?: string } } };
  return spotifyIdFromUrl(d.linksByPlatform?.spotify?.url);
}

/** Omslag: iTunes (Sverige, sedan USA), annars MusicBrainz + Cover Art Archive. */
async function findCover(artist: string, title: string): Promise<Entry> {
  const out: Entry = { coverUrl: null, spotifyAlbumId: null, appleUrl: null, looked: true };
  try {
    const hit = (await itunes(itunesFetch, artist, title, 'SE')) ?? (await itunes(itunesFetch, artist, title, 'US'));
    if (hit?.artworkUrl100) out.coverUrl = hit.artworkUrl100.replace(/\/\d+x\d+bb\./, '/600x600bb.');
    out.appleUrl = hit?.collectionViewUrl ?? null;
  } catch {}
  if (!out.coverUrl) {
    try {
      const group = await mbReleaseGroup(mbFetch, artist, title);
      if (group) out.coverUrl = await coverArtArchive(mbFetch, group);
    } catch {}
  }
  return out;
}

// Wikidata har Spotify-id för många album (egenskap P2205). Öppen, ingen nyckel.
const wdPace = pacer(1000);
async function wikidataSpotify(artist: string, title: string): Promise<string | null> {
  const esc = (t: string) => t.replace(/\\/g, '').replace(/"/g, '\\"');
  const q = `SELECT ?sp ?l ?pl WHERE {
    SERVICE wikibase:mwapi { bd:serviceParam wikibase:endpoint "www.wikidata.org"; wikibase:api "EntitySearch";
      mwapi:search "${esc(cleanTitle(title))}"; mwapi:language "en". ?a wikibase:apiOutputItem mwapi:item. }
    ?a wdt:P2205 ?sp; wdt:P175 ?p. ?a rdfs:label ?l. ?p rdfs:label ?pl.
  } LIMIT 200`;
  const r = await wdPace(() => fetch(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(q)}`));
  if (!r.ok) return null;
  const d = (await r.json()) as { results?: { bindings?: Record<string, { value: string }>[] } };
  const na = normalize(artist);
  const nt = normalize(cleanTitle(title));
  for (const b of d.results?.bindings ?? []) {
    const pl = normalize(b.pl?.value ?? '');
    const l = normalize(cleanTitle(b.l?.value ?? ''));
    const artistOk = pl === na || pl.includes(na) || na.includes(pl);
    if (artistOk && l === nt && /^[A-Za-z0-9]{22}$/.test(b.sp?.value ?? '')) return b.sp.value;
  }
  return null;
}

/** Spotify: Odesli med Apple-länken, sedan Wikidata, sedan MusicBrainz-länkar.
 *  Varje källa prövas för sig, så att en som inte svarar inte stoppar de andra. */
async function findSpotify(artist: string, title: string, appleUrl: string | null | undefined): Promise<string | null> {
  const tries: (() => Promise<string | null>)[] = [
    async () => (appleUrl ? spotifyFromOdesli(appleUrl) : null),
    () => wikidataSpotify(artist, title),
    async () => {
      const group = await mbReleaseGroup(mbFetch, artist, title);
      return group ? musicbrainzSpotify(mbFetch, group) : null;
    },
  ];
  for (const t of tries) {
    try {
      const id = await t();
      if (id) return id;
    } catch {}
  }
  return null;
}

const coverJobs = new Map<string, Promise<Entry>>();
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
