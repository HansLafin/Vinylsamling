'use client';
import { useEffect, useState } from 'react';
import { normalize } from './match';
import { mbFetchBackground as mbFetch } from './mbFetch';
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
const odesliPace = pacer(6500); // Odesli ungefär 10 i minuten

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

let odesliStopped = false;
async function spotifyFromOdesli(appleUrl: string): Promise<string | null> {
  if (odesliStopped) return null;
  const r = await odesliPace(() => fetch(`https://api.song.link/v1-alpha.1/links?url=${encodeURIComponent(appleUrl)}&userCountry=SE`));
  if (r.status === 429) {
    odesliStopped = true; // 429 betyder stopp, inte nya försök
    throw new Error('odesli 429');
  }
  if (!r.ok) throw new Error('odesli ' + r.status);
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
  const search = (await wd(`action=query&list=search&srlimit=10&srsearch=${encodeURIComponent(`${t} ${artist} haswbstatement:P2205`)}`)) as { query?: { search?: { title: string }[] } };
  const ids = (search.query?.search ?? []).map((x) => x.title).filter((x) => /^Q\d+$/.test(x));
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

/** Spotify: Odesli med Apple-länken, sedan Wikidata, sedan MusicBrainz-länkar.
 *  Varje källa prövas för sig, så att en som inte svarar inte stoppar de andra. */
/** Vad varje källa svarade senast, per album. Visas när albumet inte hittas, för felsökning. */
export const spotifyTrace = new Map<string, string>();

async function findSpotify(artist: string, title: string, appleUrl: string | null | undefined): Promise<string | null> {
  const tries: [string, () => Promise<string | null>][] = [
    ['Odesli', async () => (appleUrl ? spotifyFromOdesli(appleUrl) : null)],
    ['Wikidata', () => wikidataSpotify(artist, title)],
    [
      'MusicBrainz',
      async () => {
        const group = await mbReleaseGroup(mbFetch, artist, title);
        return group ? musicbrainzSpotify(mbFetch, group) : null;
      },
    ],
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
  if (!appleUrl) notes.unshift('Apple: ingen träff');
  spotifyTrace.set(keyFor(artist, title), notes.join(' · '));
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
