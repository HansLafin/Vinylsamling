'use client';
import { createContext, useContext, useEffect, useMemo, useReducer, useState, type ReactNode } from 'react';
import type { AppData, Condition, EditableField, MyRating, Profile, Release, Settings, ShopVisit } from './types';
import { createTestData } from '@/data/testdata';
import { normalize } from './match';

// Allt sparas i telefonen (localStorage). Frivillig automatisk säkerhetskopia finns i cloud.ts.
// Varje telefon har sin egen samling. Säkerhetskopia görs med en fil (se backup.ts).
export const DATA_KEY = 'myvinylworld.data.v1';
export const PREVIEW = process.env.NEXT_PUBLIC_PREVIEW === '1';

export type Action =
  | { type: 'reset' }
  | { type: 'restore'; data: AppData }
  | { type: 'setMyRating'; id: string; rating: MyRating | null }
  | { type: 'setCover'; id: string; coverUrl: string }
  | { type: 'updateRecord'; id: string; fields: Partial<Record<EditableField, string | number | null>>; condition?: Condition; conditionNote?: string }
  | { type: 'deleteRecord'; id: string }
  | { type: 'moveRecord'; id: string; status: 'owned' | 'wanted' }
  | { type: 'addRecord'; id: string; release: Omit<Release, 'id'>; status: 'owned' | 'wanted'; condition: Condition; conditionNote?: string }
  | { type: 'importMany'; rows: { id: string; release: Omit<Release, 'id'>; status: 'owned' | 'wanted'; condition: Condition; conditionNote: string }[] }
  | { type: 'updateProfile'; patch: Partial<Pick<Profile, 'name' | 'bio' | 'hometown' | 'favoriteRecordId' | 'photo'>> }
  | { type: 'updateSettings'; patch: Partial<Settings> }
  | { type: 'setValue'; releaseId: string; valueSek: number; basis: string; source: string }
  | { type: 'clearValue'; releaseId: string }
  | { type: 'setShopVisit'; id: string; patch: { visitedAt?: string | null; rating?: number | null; note?: string | null } }
  | { type: 'setReleaseInfo'; releaseId: string; patch: Partial<Pick<Release, 'discogsReleaseId' | 'spotifyAlbumId' | 'coverUrl' | 'mbReleaseGroupId' | 'genre'>> };

const ME = 'me';

export function emptyData(): AppData {
  return {
    version: 2,
    meId: ME,
    profiles: [
      {
        id: ME,
        name: '',
        bio: '',
        hometown: '',
        favoriteRecordId: null,
        role: 'admin',
        color: '#1db954',
        privacy: { shareOwned: true, shareWanted: true, shareValues: false, shareCondition: true },
      },
    ],
    releases: [],
    records: [],
    valuations: [],
    priceHistory: [],
    invites: [],
    settings: {},
  };
}

function addOne(s: AppData, id: string, release: Omit<Release, 'id'>, status: 'owned' | 'wanted', condition: Condition, conditionNote: string, now: string): AppData {
  // Återanvänd en befintlig pressning om den redan finns i katalogen.
  const existing = s.releases.find(
    (r) => normalize(r.artist) === normalize(release.artist) && normalize(r.title) === normalize(release.title) &&
      (r.catalogNo ?? '') === (release.catalogNo ?? '') && (r.country ?? '') === (release.country ?? '') && (r.year ?? null) === (release.year ?? null),
  );
  const releaseId = existing?.id ?? 'rel-' + id;
  if (s.records.some((r) => r.ownerId === s.meId && r.releaseId === releaseId)) return s;
  return {
    ...s,
    releases: existing ? s.releases : [...s.releases, { ...release, id: releaseId }],
    records: [...s.records, { id, ownerId: s.meId, releaseId, status, condition, conditionNote, overrides: {}, hiddenFromFriends: false, createdAt: now }],
  };
}

export function reducer(s: AppData, a: Action): AppData {
  const now = new Date().toISOString();
  switch (a.type) {
    case 'reset':
      return PREVIEW ? createTestData() : emptyData();
    case 'restore':
      return a.data;
    case 'setMyRating':
      return { ...s, records: s.records.map((r) => (r.id === a.id ? { ...r, myRating: a.rating } : r)) };
    case 'setCover': {
      const rec = s.records.find((r) => r.id === a.id);
      if (!rec) return s;
      return { ...s, releases: s.releases.map((r) => (r.id === rec.releaseId ? { ...r, coverUrl: a.coverUrl } : r)) };
    }
    case 'updateRecord':
      return {
        ...s,
        records: s.records.map((r) =>
          r.id !== a.id
            ? r
            : {
                ...r,
                overrides: { ...r.overrides, ...a.fields } as typeof r.overrides,
                condition: a.condition ?? r.condition,
                conditionNote: a.conditionNote ?? r.conditionNote,
              },
        ),
      };
    case 'deleteRecord':
      return { ...s, records: s.records.filter((r) => r.id !== a.id) };
    case 'moveRecord':
      return { ...s, records: s.records.map((r) => (r.id === a.id ? { ...r, status: a.status } : r)) };
    case 'addRecord':
      return addOne(s, a.id, a.release, a.status, a.condition, a.conditionNote ?? '', now);
    case 'importMany':
      return a.rows.reduce((acc, r) => addOne(acc, r.id, r.release, r.status, r.condition, r.conditionNote, now), s);
    case 'updateProfile':
      return { ...s, profiles: s.profiles.map((p) => (p.id === s.meId ? { ...p, ...a.patch } : p)) };
    case 'updateSettings':
      return { ...s, settings: { ...s.settings, ...a.patch } };
    case 'setValue': {
      const day = now.slice(0, 10);
      const v = { releaseId: a.releaseId, preliminary: false, valueSek: Math.round(a.valueSek), period: day, basis: a.basis, checkedAt: now };
      const last = s.priceHistory.filter((p) => p.releaseId === a.releaseId).sort((x, y) => x.date.localeCompare(y.date)).at(-1);
      // Prishistorik: en punkt när värdet ändras (högst en per dag).
      const history =
        last && last.valueSek === v.valueSek
          ? s.priceHistory
          : [...s.priceHistory.filter((p) => !(p.releaseId === a.releaseId && p.date === day)), { releaseId: a.releaseId, date: day, valueSek: v.valueSek, source: a.source }];
      return { ...s, valuations: [...s.valuations.filter((x) => x.releaseId !== a.releaseId), v], priceHistory: history };
    }
    case 'clearValue':
      return { ...s, valuations: s.valuations.filter((x) => x.releaseId !== a.releaseId) };
    case 'setShopVisit': {
      const all = { ...(s.shopVisits ?? {}) };
      const v: ShopVisit = { ...(all[a.id] ?? {}) };
      if (a.patch.visitedAt !== undefined) {
        if (a.patch.visitedAt) v.visitedAt = a.patch.visitedAt;
        else delete v.visitedAt;
      }
      if (a.patch.rating !== undefined) {
        if (a.patch.rating) v.rating = a.patch.rating;
        else delete v.rating;
      }
      if (a.patch.note !== undefined) {
        const t = (a.patch.note ?? '').trim().slice(0, 500);
        if (t) v.note = t;
        else delete v.note;
      }
      if (v.visitedAt || v.rating || v.note) all[a.id] = v;
      else delete all[a.id];
      return { ...s, shopVisits: all };
    }
    case 'setReleaseInfo':
      return { ...s, releases: s.releases.map((r) => (r.id === a.releaseId ? { ...r, ...a.patch } : r)) };
  }
}

function parseVisits(raw: unknown): Record<string, ShopVisit> {
  const out: Record<string, ShopVisit> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, x] of Object.entries(raw as Record<string, unknown>)) {
    if (!x || typeof x !== 'object') continue;
    const o = x as ShopVisit;
    const v: ShopVisit = {};
    if (typeof o.visitedAt === 'string' && !Number.isNaN(Date.parse(o.visitedAt))) v.visitedAt = o.visitedAt;
    if (Number.isInteger(o.rating) && (o.rating as number) >= 1 && (o.rating as number) <= 5) v.rating = o.rating;
    if (typeof o.note === 'string' && o.note.trim()) v.note = o.note.trim().slice(0, 500);
    if (v.visitedAt || v.rating || v.note) out[k] = v;
  }
  return out;
}

/** Läser samlingen från telefonen. Äldre format (version 1) tas med. */
export function parseData(raw: unknown): AppData | null {
  const d = raw as AppData | null;
  if (!d || typeof d !== 'object' || !Array.isArray(d.records) || !Array.isArray(d.releases) || !Array.isArray(d.profiles)) return null;
  const base = emptyData();
  const meId = typeof d.meId === 'string' && d.profiles.some((p) => p.id === d.meId) ? d.meId : null;
  const me = (meId && d.profiles.find((p) => p.id === meId)) || base.profiles[0];
  const id = meId ?? ME;
  return {
    ...base,
    meId: id,
    profiles: [{ ...base.profiles[0], ...me, id }],
    releases: d.releases,
    // Bara egna skivor; vännernas skivor från den gamla versionen tas inte med.
    records: d.records.filter((r) => r.ownerId === id).map((r) => ({ ...r, hiddenFromFriends: false })),
    valuations: Array.isArray(d.valuations) ? d.valuations : [],
    priceHistory: Array.isArray(d.priceHistory) ? d.priceHistory : [],
    invites: [],
    settings: d.settings && typeof d.settings === 'object' ? d.settings : {},
    shopVisits: parseVisits(d.shopVisits),
  };
}

function loadLocal(): AppData {
  try {
    const raw = localStorage.getItem(DATA_KEY);
    if (raw) {
      const d = parseData(JSON.parse(raw));
      if (d) return d;
    }
  } catch {}
  return PREVIEW ? createTestData() : emptyData();
}

interface Ctx {
  data: AppData;
  me: Profile;
  dispatch: (a: Action) => void;
  error: string | null;
  clearError: () => void;
}
const StoreCtx = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, dispatch] = useReducer(reducer, undefined, loadLocal);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    try {
      localStorage.setItem(DATA_KEY, JSON.stringify(data));
    } catch {
      setError('Telefonen kunde inte spara. Gör en säkerhetskopia under Min profil.');
    }
  }, [data]);
  // Be webbläsaren att inte rensa samlingen när telefonen får ont om plats.
  useEffect(() => {
    navigator.storage?.persist?.().catch(() => {});
  }, []);
  const me = data.profiles.find((p) => p.id === data.meId)!;
  const value = useMemo<Ctx>(() => ({ data, me, dispatch, error, clearError: () => setError(null) }), [data, me, error]);
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

/** Som useStore, men utan krav på att samlingen finns (t.ex. på en delad sida). */
export function useOptionalStore(): Ctx | null {
  return useContext(StoreCtx);
}

export function useStore(): Ctx {
  const c = useContext(StoreCtx);
  if (!c) throw new Error('StoreProvider saknas');
  return c;
}

export const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36);
