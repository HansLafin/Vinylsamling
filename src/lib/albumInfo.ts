'use client';
import { useEffect, useState } from 'react';
import { normalize } from './match';
import { dbEnabled } from './db';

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

export function getAlbumInfo(artist: string, title: string): Promise<AlbumInfo> {
  loadCache();
  const k = keyFor(artist, title);
  const hit = mem.get(k);
  if (hit) return Promise.resolve(hit);
  if (!dbEnabled) return Promise.resolve({ coverUrl: null, spotifyAlbumId: null });
  let p = waiting.get(k);
  if (!p) {
    p = slot(async () => {
      const r = await fetch(`/api/album?artist=${encodeURIComponent(artist)}&title=${encodeURIComponent(title)}`);
      if (!r.ok) throw new Error('uppslag misslyckades');
      const d = (await r.json()) as AlbumInfo;
      const info = { coverUrl: d.coverUrl ?? null, spotifyAlbumId: d.spotifyAlbumId ?? null };
      if (info.coverUrl && info.spotifyAlbumId) {
        mem.set(k, info);
        saveCache();
      }
      return info;
    }).finally(() => waiting.delete(k));
    waiting.set(k, p);
  }
  return p;
}

export function useAlbumInfo(artist: string, title: string, known?: { coverUrl?: string | null; spotifyAlbumId?: string | null }) {
  const [info, setInfo] = useState<AlbumInfo | null>(() => {
    loadCache();
    return mem.get(keyFor(artist, title)) ?? null;
  });
  useEffect(() => {
    if (known?.coverUrl && known?.spotifyAlbumId) return;
    let live = true;
    getAlbumInfo(artist, title).then((i) => live && setInfo(i), () => {});
    return () => {
      live = false;
    };
  }, [artist, title, known?.coverUrl, known?.spotifyAlbumId]);
  return {
    coverUrl: known?.coverUrl || info?.coverUrl || null,
    spotifyAlbumId: known?.spotifyAlbumId || info?.spotifyAlbumId || null,
    done: !!info || !!(known?.coverUrl && known?.spotifyAlbumId),
  };
}
