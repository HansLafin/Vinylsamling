import type { AppData, Condition, Profile, RecordItem, RecordView } from './types';
import { matchReleases, type MatchLevel } from './match';

export const CONDITION_LABEL: Record<Condition, string> = {
  mycket_bra: 'Mycket bra',
  bra: 'Bra',
  daligt: 'Dåligt',
  inte_bedomt: 'Inte bedömt',
};
export const CONDITION_ORDER: Condition[] = ['mycket_bra', 'bra', 'daligt', 'inte_bedomt'];

export function toView(data: AppData, record: RecordItem): RecordView {
  const base = data.releases.find((r) => r.id === record.releaseId)!;
  const release = { ...base, ...stripEmpty(record.overrides) };
  return {
    record,
    release,
    valuation: data.valuations.find((v) => v.releaseId === record.releaseId) ?? null,
    history: data.priceHistory
      .filter((p) => p.releaseId === record.releaseId)
      .sort((a, b) => a.date.localeCompare(b.date)),
  };
}

function stripEmpty<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
}

export function profileById(data: AppData, id: string): Profile | undefined {
  return data.profiles.find((p) => p.id === id);
}

/**
 * Vad en betraktare får se av en ägares skivor. Samma regler ska senare
 * ligga i databasens Row Level Security, inte bara här i gränssnittet.
 */
export function visibleRecords(data: AppData, viewerId: string, ownerId: string, status?: 'owned' | 'wanted'): RecordView[] {
  const owner = profileById(data, ownerId);
  if (!owner) return [];
  const isMe = viewerId === ownerId;
  return data.records
    .filter((r) => r.ownerId === ownerId)
    .filter((r) => !status || r.status === status)
    .filter((r) => {
      if (isMe) return true;
      if (r.hiddenFromFriends) return false;
      return r.status === 'owned' ? owner.privacy.shareOwned : owner.privacy.shareWanted;
    })
    .map((r) => {
      const v = toView(data, r);
      if (!isMe) {
        if (!owner.privacy.shareValues) v.valuation = null, (v.history = []);
        if (!owner.privacy.shareCondition) v.record = { ...v.record, condition: 'inte_bedomt', conditionNote: '' };
      }
      return v;
    });
}

export interface Matched {
  view: RecordView;
  level: Exclude<MatchLevel, null>;
  other?: RecordView;
}

function bestMatch(target: RecordView, pool: RecordView[]): { level: MatchLevel; other?: RecordView } {
  let found: { level: MatchLevel; other?: RecordView } = { level: null };
  for (const p of pool) {
    const m = matchReleases(target.release, p.release);
    if (m === 'same_pressing') return { level: m, other: p };
    if (m === 'other_pressing' && !found.level) found = { level: m, other: p };
  }
  return found;
}

export type CompareKey = 'both' | 'onlyMe' | 'onlyFriend' | 'friendHasMyWant' | 'iHaveFriendsWant';

export function compare(data: AppData, meId: string, friendId: string): Record<CompareKey, Matched[]> {
  const myOwned = visibleRecords(data, meId, meId, 'owned');
  const myWanted = visibleRecords(data, meId, meId, 'wanted');
  const fOwned = visibleRecords(data, meId, friendId, 'owned');
  const fWanted = visibleRecords(data, meId, friendId, 'wanted');

  const both: Matched[] = [];
  const onlyMe: Matched[] = [];
  for (const v of myOwned) {
    const m = bestMatch(v, fOwned);
    if (m.level) both.push({ view: v, level: m.level, other: m.other });
    else onlyMe.push({ view: v, level: 'other_pressing' });
  }
  const onlyFriend = fOwned
    .filter((v) => !bestMatch(v, myOwned).level)
    .map((v) => ({ view: v, level: 'other_pressing' as const }));

  const pick = (wants: RecordView[], owners: RecordView[]): Matched[] =>
    wants.flatMap((w) => {
      const m = bestMatch(w, owners);
      return m.level && m.other ? [{ view: m.other, level: m.level, other: w }] : [];
    });

  return {
    both,
    onlyMe,
    onlyFriend,
    friendHasMyWant: pick(myWanted, fOwned),
    iHaveFriendsWant: pick(fWanted, myOwned),
  };
}

/** Vänner som har samma album som en viss skiva ("Hos vänner"). */
export function friendsWith(data: AppData, meId: string, view: RecordView): Matched[] {
  const out: Matched[] = [];
  for (const p of data.profiles) {
    if (p.id === meId) continue;
    const m = bestMatch(view, visibleRecords(data, meId, p.id, 'owned'));
    if (m.level && m.other) out.push({ view: m.other, level: m.level });
  }
  return out;
}

export function isNewForMe(profile: Profile, record: RecordItem): boolean {
  return !!profile.lastSeenByMe && record.createdAt > profile.lastSeenByMe;
}

export function formatSek(n: number): string {
  return new Intl.NumberFormat('sv-SE').format(Math.round(n)) + ' kr';
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('sv-SE', { day: 'numeric', month: 'short', year: 'numeric' });
}
