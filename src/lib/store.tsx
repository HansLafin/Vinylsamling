'use client';
import { createContext, useContext, useEffect, useMemo, useReducer, type ReactNode } from 'react';
import type { AppData, Condition, EditableField, Privacy, Profile, Release } from './types';
import { createTestData } from '@/data/testdata';
import { normalize } from './match';

// I förhandsvisningen sparas allt i webbläsaren. I steg 1 med konton byts detta
// mot Supabase, med samma åtgärder (addRecord, updateRecord, deleteRecord ...).
const KEY = 'vinylsamling.preview.v1';

type Action =
  | { type: 'reset' }
  | { type: 'updateRecord'; id: string; fields: Partial<Record<EditableField, string | number | null>>; condition?: Condition; conditionNote?: string; hiddenFromFriends?: boolean }
  | { type: 'deleteRecord'; id: string }
  | { type: 'addRecord'; id: string; release: Omit<Release, 'id'>; status: 'owned' | 'wanted'; condition: Condition }
  | { type: 'addWantedFrom'; id: string; releaseId: string }
  | { type: 'updateProfile'; patch: Partial<Pick<Profile, 'name' | 'bio' | 'hometown' | 'favoriteRecordId'>> }
  | { type: 'updatePrivacy'; patch: Partial<Privacy> }
  | { type: 'markSeen'; friendId: string }
  | { type: 'createInvite'; id: string; code: string }
  | { type: 'revokeInvite'; id: string }
  | { type: 'removeFriend'; friendId: string };

function reducer(s: AppData, a: Action): AppData {
  const now = new Date().toISOString();
  switch (a.type) {
    case 'reset':
      return createTestData();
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
    case 'addRecord': {
      // Återanvänd en befintlig pressning om den redan finns i katalogen.
      const existing = s.releases.find(
        (r) => normalize(r.artist) === normalize(a.release.artist) && normalize(r.title) === normalize(a.release.title) &&
          (r.catalogNo ?? '') === (a.release.catalogNo ?? '') && (r.country ?? '') === (a.release.country ?? '') && (r.year ?? null) === (a.release.year ?? null),
      );
      const releaseId = existing?.id ?? 'rel-' + a.id;
      return {
        ...s,
        releases: existing ? s.releases : [...s.releases, { ...a.release, id: releaseId }],
        records: [...s.records, { id: a.id, ownerId: s.meId, releaseId, status: a.status, condition: a.condition, conditionNote: '', overrides: {}, hiddenFromFriends: false, createdAt: now }],
      };
    }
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
      return { ...s, invites: [...s.invites, { id: a.id, code: a.code, createdAt: now, validUntil: new Date(Date.now() + 7 * 864e5).toISOString(), usedBy: null, revoked: false }] };
    case 'revokeInvite':
      return { ...s, invites: s.invites.map((i) => (i.id === a.id ? { ...i, revoked: true } : i)) };
    case 'removeFriend':
      if (a.friendId === s.meId) return s;
      return { ...s, profiles: s.profiles.filter((p) => p.id !== a.friendId), records: s.records.filter((r) => r.ownerId !== a.friendId) };
  }
}

function load(): AppData {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const d = JSON.parse(raw) as AppData;
      if (d && d.version === 1) return d;
    }
  } catch {}
  return createTestData();
}

interface Ctx {
  data: AppData;
  me: Profile;
  dispatch: (a: Action) => void;
}
const StoreCtx = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, dispatch] = useReducer(reducer, undefined, load);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch {}
  }, [data]);
  const me = data.profiles.find((p) => p.id === data.meId)!;
  const value = useMemo(() => ({ data, me, dispatch }), [data, me]);
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export function useStore(): Ctx {
  const c = useContext(StoreCtx);
  if (!c) throw new Error('StoreProvider saknas');
  return c;
}

export const uid = () => Math.random().toString(36).slice(2, 10);
