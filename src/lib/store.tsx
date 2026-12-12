'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useState, type ReactNode } from 'react';
import type { AppData, Condition, EditableField, Privacy, Profile, Release } from './types';
import { createTestData } from '@/data/testdata';
import { normalize } from './match';
import * as db from './db';

// Två lägen: förhandsvisning (testdata i webbläsaren) och databas (Supabase).
// I databasläget visas ändringen direkt och sparas sedan i databasen; därefter
// läses allt om från databasen så att appen alltid visar det som faktiskt sparats.
const KEY = 'vinylsamling.preview.v1';

type Action =
  | { type: 'reset' }
  | { type: 'load'; data: AppData }
  | { type: 'updateRecord'; id: string; fields: Partial<Record<EditableField, string | number | null>>; condition?: Condition; conditionNote?: string; hiddenFromFriends?: boolean }
  | { type: 'deleteRecord'; id: string }
  | { type: 'addRecord'; id: string; release: Omit<Release, 'id'>; status: 'owned' | 'wanted'; condition: Condition }
  | { type: 'addWantedFrom'; id: string; releaseId: string }
  | { type: 'importMany'; rows: { id: string; release: Omit<Release, 'id'>; status: 'owned' | 'wanted'; condition: Condition; conditionNote: string }[] }
  | { type: 'updateProfile'; patch: Partial<Pick<Profile, 'name' | 'bio' | 'hometown' | 'favoriteRecordId'>> }
  | { type: 'updatePrivacy'; patch: Partial<Privacy> }
  | { type: 'markSeen'; friendId: string }
  | { type: 'createInvite'; id: string; code: string; validUntil?: string }
  | { type: 'revokeInvite'; id: string }
  | { type: 'removeFriend'; friendId: string };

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

function reducer(s: AppData, a: Action): AppData {
  const now = new Date().toISOString();
  switch (a.type) {
    case 'reset':
      return createTestData();
    case 'load':
      return a.data;
    case 'updateRecord':
      return {
        ...s,
        records: s.records.map((r) =>
          r.id !== a.id || r.ownerId !== s.meId
            ? r
            : {
                ...r,
                overrides: { ...r.overrides, ...a.fields } as typeof r.overrides,
                condition: a.condition ?? r.condition,
                conditionNote: a.conditionNote ?? r.conditionNote,
                hiddenFromFriends: a.hiddenFromFriends ?? r.hiddenFromFriends,
              },
        ),
      };
    case 'deleteRecord':
      return { ...s, records: s.records.filter((r) => !(r.id === a.id && r.ownerId === s.meId)) };
    case 'addRecord':
      return addOne(s, a.id, a.release, a.status, a.condition, '', now);
    case 'importMany':
      return a.rows.reduce((acc, r) => addOne(acc, r.id, r.release, r.status, r.condition, r.conditionNote, now), s);
    case 'addWantedFrom':
      if (s.records.some((r) => r.ownerId === s.meId && r.releaseId === a.releaseId)) return s;
      return { ...s, records: [...s.records, { id: a.id, ownerId: s.meId, releaseId: a.releaseId, status: 'wanted', condition: 'inte_bedomt', conditionNote: '', overrides: {}, hiddenFromFriends: false, createdAt: now }] };
    case 'updateProfile':
      return { ...s, profiles: s.profiles.map((p) => (p.id === s.meId ? { ...p, ...a.patch } : p)) };
    case 'updatePrivacy':
      return { ...s, profiles: s.profiles.map((p) => (p.id === s.meId ? { ...p, privacy: { ...p.privacy, ...a.patch } } : p)) };
    case 'markSeen':
      return { ...s, profiles: s.profiles.map((p) => (p.id === a.friendId ? { ...p, lastSeenByMe: now } : p)) };
    case 'createInvite':
      return { ...s, invites: [...s.invites, { id: a.id, code: a.code, createdAt: now, validUntil: a.validUntil ?? new Date(Date.now() + 7 * 864e5).toISOString(), usedBy: null, revoked: false }] };
    case 'revokeInvite':
      return { ...s, invites: s.invites.map((i) => (i.id === a.id ? { ...i, revoked: true } : i)) };
    case 'removeFriend':
      if (a.friendId === s.meId) return s;
      return { ...s, profiles: s.profiles.filter((p) => p.id !== a.friendId), records: s.records.filter((r) => r.ownerId !== a.friendId) };
  }
}

function loadLocal(): AppData {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const d = JSON.parse(raw) as AppData;
      if (d && d.version === 1) return d;
    }
  } catch {}
  return createTestData();
}

export type Mode = 'preview' | 'database';

interface Ctx {
  data: AppData;
  me: Profile;
  mode: Mode;
  dispatch: (a: Action) => void;
  /** Skapar en inbjudan och ger tillbaka koden (visas bara en gång). */
  createInvite: () => Promise<{ id: string; code: string }>;
  error: string | null;
  clearError: () => void;
  reload: () => Promise<void>;
}
const StoreCtx = createContext<Ctx | null>(null);

/** Förhandsvisning: testdata som sparas i webbläsaren. */
export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, dispatch] = useReducer(reducer, undefined, loadLocal);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch {}
  }, [data]);
  const me = data.profiles.find((p) => p.id === data.meId)!;
  const value = useMemo<Ctx>(
    () => ({
      data,
      me,
      mode: 'preview',
      dispatch,
      createInvite: async () => {
        const code = uid().replace(/-/g, '').slice(0, 24);
        const id = uid();
        dispatch({ type: 'createInvite', id, code });
        return { id, code };
      },
      error: null,
      clearError: () => {},
      reload: async () => {},
    }),
    [data, me],
  );
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

async function remote(s: AppData, a: Action): Promise<void> {
  switch (a.type) {
    case 'updateRecord': {
      const cur = s.records.find((r) => r.id === a.id && r.ownerId === s.meId);
      if (cur) await db.updateRecord(a.id, cur, a.fields, a);
      return;
    }
    case 'deleteRecord': return db.deleteRecord(a.id);
    case 'addRecord': return db.addRecord(a.id, a.release, a.status, a.condition);
    case 'importMany':
      for (const r of a.rows) await db.addRecord(r.id, r.release, r.status, r.condition, r.conditionNote);
      return;
    case 'addWantedFrom': return db.addWanted(a.id, a.releaseId);
    case 'updateProfile': return db.updateProfile(s.meId, a.patch);
    case 'updatePrivacy': return db.updatePrivacy(s.meId, a.patch);
    case 'markSeen': return db.markSeen(a.friendId);
    case 'revokeInvite': return db.revokeInvite(a.id);
    case 'removeFriend': return db.removeFriend(a.friendId);
    default: return;
  }
}

/** Databasläget: samma åtgärder, sparade i Supabase. */
export function DbStoreProvider({ userId, initial, children }: { userId: string; initial: AppData; children: ReactNode }) {
  const [data, local] = useReducer(reducer, initial);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    try {
      local({ type: 'load', data: await db.loadAll(userId) });
    } catch (e) {
      setError(db.friendlyError(e));
    }
  }, [userId]);

  // Textfält i profilen sparas när man slutat skriva en stund.
  const [pending, setPending] = useState<Action | null>(null);
  useEffect(() => {
    if (!pending) return;
    const snapshot = data;
    const t = setTimeout(() => {
      remote(snapshot, pending).catch((e) => {
        setError(db.friendlyError(e));
        reload();
      });
      setPending(null);
    }, 700);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending]);

  const dispatch = useCallback(
    (a: Action) => {
      if (a.type === 'reset' || a.type === 'load') return;
      local(a);
      if (a.type === 'updateProfile') {
        setPending((p) => (p && p.type === 'updateProfile' ? { ...a, patch: { ...p.patch, ...a.patch } } : a));
        return;
      }
      remote(data, a)
        .then(() => (a.type === 'markSeen' ? undefined : reload()))
        .catch((e) => {
          setError(db.friendlyError(e));
          reload();
        });
    },
    [data, reload],
  );

  const me = data.profiles.find((p) => p.id === userId)!;
  const value = useMemo<Ctx>(
    () => ({
      data,
      me,
      mode: 'database',
      dispatch,
      createInvite: async () => {
        const inv = await db.createInvite();
        local({ type: 'createInvite', id: inv.id, code: inv.code, validUntil: inv.validUntil });
        return { id: inv.id, code: inv.code };
      },
      error,
      clearError: () => setError(null),
      reload,
    }),
    [data, me, dispatch, error, reload],
  );
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export function useStore(): Ctx {
  const c = useContext(StoreCtx);
  if (!c) throw new Error('StoreProvider saknas');
  return c;
}

export const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36);
