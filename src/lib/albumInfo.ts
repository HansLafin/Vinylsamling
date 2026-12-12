'use client';
import { useEffect, useState } from 'react';
import { normalize } from './match';
import { dbEnabled } from './db';
import { spotifyIdFromUrl } from './albumLookup';

// Omslag och Spotify-album per album (artist + titel), hämtat från /api/album.
// Sparas i webbläsaren så att varje album bara slås upp en gång per telefon.
export interface AlbumInfo {
  coverUrl: string | null;
  spotifyAlbumId: string | null;
}

// v2: v1 kunde innehålla fel omslag (samma bild för alla album) och tas bort.
const KEY = 'vinylsamling.album.v2';
const mem = new Map<string, AlbumInfo>();
const waiting = new Map<string, Promise<AlbumInfo>>();
let loaded = false;

function loadCache() {
  if (loaded) return;
  loaded = true;
  try {
    localStorage.removeItem('vinylsamling.album.v1');
    const raw = localStorage.getItem(KEY);
    if (raw)
      for (const [k, v] of Object.entries(JSON.parse(raw) as Record<string, AlbumInfo>))
        if (v && v.coverUrl && v.spotifyAlbumId) mem.set(k, v);
  } catch {}
}
function saveCache() {
  try {
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(mem)));
  } catch {}
}

// Högst två uppslag åt gången, så att källorna inte överbelastas.
let active = 0;
const queue: (() => void)[] = [];
function slot<T>(fn: () => Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const run = () => {
      active++;
      fn().then(resolve, reject).finally(() => {
        active--;
        queue.shift()?.();
      });
    };
    if (active < 2) run();
    else queue.push(run);
  });
}

const keyFor = (artist: string, title: string) => normalize(artist) + '|' + normalize(title);

// Svar utan Spotify sparas bara under den här sessionen, så att de prövas igen nästa gång.
const session = new Map<string, AlbumInfo & { appleUrl: string | null }>();
const asking = new Map<string, Promise<AlbumInfo>>();

function remember(k: string, info: AlbumInfo) {
  if (info.coverUrl && info.spotifyAlbumId) {
    mem.set(k, info);
    saveCache();
  }
}

function fromServer(k: string, artist: string, title: string) {
  let p = waiting.get(k);
  if (!p) {
    p = slot(async () => {
      const r = await fetch(`/api/album?artist=${encodeURIComponent(artist)}&title=${encodeURIComponent(title)}`);
      if (!r.ok) throw new Error('uppslag misslyckades');
      const d = (await r.json()) as Partial<AlbumInfo> & { appleUrl?: string | null };
      const info = { coverUrl: d.coverUrl ?? null, spotifyAlbumId: d.spotifyAlbumId ?? null, appleUrl: d.appleUrl ?? null };
      session.set(k, info);
      remember(k, info);
      return info;
    });
    waiting.set(k, p);
    p.catch(() => waiting.delete(k));
  }
  return p as Promise<AlbumInfo & { appleUrl: string | null }>;
}

// Odesli (song.link) svarar inte alltid servern, men gärna telefonen. Därför frågar
// telefonen själv, bara när en skiva öppnas och bara en gång per album och session.
let lastOdesli = 0;
let odesliStopped = false;
async function spotifyFromPhone(appleUrl: string): Promise<string | null> {
  if (odesliStopped) return null;
  const wait = lastOdesli + 6500 - Date.now(); // högst ungefär 10 frågor i minuten
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastOdesli = Date.now();
  const r = await fetch(`https://api.song.link/v1-alpha.1/links?url=${encodeURIComponent(appleUrl)}&userCountry=SE`);
  if (r.status === 429) {
    odesliStopped = true; // 429 betyder stopp, inte nya försök
    return null;
  }
  if (!r.ok) return null;
  const d = (await r.json()) as { linksByPlatform?: { spotify?: { url?: string } } };
  return spotifyIdFromUrl(d.linksByPlatform?.spotify?.url);
}

export function getAlbumInfo(artist: string, title: string, wantSpotify = false): Promise<AlbumInfo> {
  loadCache();
  const k = keyFor(artist, title);
  const hit = mem.get(k);
  if (hit) return Promise.resolve(hit);
  if (!dbEnabled) return Promise.resolve({ coverUrl: null, spotifyAlbumId: null });
  const base = session.has(k) ? Promise.resolve(session.get(k)!) : fromServer(k, artist, title);
  if (!wantSpotify) return base;
  let p = asking.get(k);
  if (!p) {
    p = base.then(async (info) => {
      if (info.spotifyAlbumId || !info.appleUrl) return info;
      let id: string | null = null;
      try {
        id = await spotifyFromPhone(info.appleUrl);
      } catch {}
      const next = { ...info, spotifyAlbumId: id };
      session.set(k, next);
      remember(k, next);
      return next;
    });
    asking.set(k, p);
  }
  return p;
}

export function useAlbumInfo(
  artist: string,
  title: string,
  known?: { coverUrl?: string | null; spotifyAlbumId?: string | null },
  wantSpotify = false,
) {
  const [info, setInfo] = useState<AlbumInfo | null>(() => {
    loadCache();
    return mem.get(keyFor(artist, title)) ?? null;
  });
  useEffect(() => {
    if (known?.coverUrl && known?.spotifyAlbumId) return;
    let live = true;
    getAlbumInfo(artist, title, wantSpotify).then((i) => live && setInfo(i), () => {});
    return () => {
      live = false;
    };
  }, [artist, title, known?.coverUrl, known?.spotifyAlbumId, wantSpotify]);
  return {
    coverUrl: known?.coverUrl || info?.coverUrl || null,
    spotifyAlbumId: known?.spotifyAlbumId || info?.spotifyAlbumId || null,
    done: !!info || !!(known?.coverUrl && known?.spotifyAlbumId),
  };
}
