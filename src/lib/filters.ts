import type { Condition, MyRating, RecordView } from './types';
import { MY_RATING_LABEL } from './types';
import { normalize } from './match';
import { fuzzyMatch } from './fuzzy';
import { CONDITION_LABEL, CONDITION_ORDER } from './selectors';

export type SortKey = 'artist' | 'year' | 'value' | 'condition' | 'country' | 'added' | 'mine';
export const SORT_LABEL: Record<SortKey, string> = {
  artist: 'Artist',
  year: 'År',
  value: 'Värde',
  condition: 'Skick',
  country: 'Pressningsland',
  added: 'Senast tillagd',
  mine: 'Mitt betyg',
};

export interface Filters {
  artist?: string;
  country?: string;
  decade?: number;
  condition?: Condition;
  value?: 'lt200' | '200to500' | 'gt500';
  added?: 7 | 30;
  pressing?: string;
  rating?: MyRating | 'none';
  genre?: string;
}
export type FilterKey = keyof Filters;

export const VALUE_LABEL = { lt200: 'Under 200 kr', '200to500': '200–500 kr', gt500: 'Över 500 kr' } as const;

export function filterLabel(k: FilterKey, f: Filters): string {
  switch (k) {
    case 'artist': return f.artist!;
    case 'country': return f.country!;
    case 'decade': return `${f.decade}-tal`;
    case 'condition': return CONDITION_LABEL[f.condition!];
    case 'value': return VALUE_LABEL[f.value!];
    case 'added': return `Senaste ${f.added} dagarna`;
    case 'pressing': return `Pressning: ${f.pressing}`;
    case 'rating': return f.rating === 'none' ? 'Inget betyg' : MY_RATING_LABEL[f.rating!];
    case 'genre': return f.genre!;
  }
}

function passOne(v: RecordView, k: FilterKey, f: Filters, now: number): boolean {
  const r = v.release;
  switch (k) {
    case 'artist': return r.artist === f.artist;
    case 'country': return (r.country ?? '') === f.country;
    case 'decade': return !!r.year && Math.floor(r.year / 10) * 10 === f.decade;
    case 'condition': return v.record.condition === f.condition;
    case 'value': {
      const n = v.valuation?.valueSek;
      if (n == null) return false;
      return f.value === 'lt200' ? n < 200 : f.value === '200to500' ? n >= 200 && n <= 500 : n > 500;
    }
    case 'added': return now - Date.parse(v.record.createdAt) <= f.added! * 864e5;
    case 'rating': return f.rating === 'none' ? !v.record.myRating : v.record.myRating === f.rating;
    case 'genre': return normalize(r.genre ?? '') === normalize(f.genre ?? '');
    case 'pressing': {
      const q = normalize(f.pressing);
      return [r.catalogNo, r.matrixA, r.matrixB, r.country, r.year, r.label, r.labelDesign, r.barcode]
        .some((x) => x != null && normalize(String(x)).includes(q));
    }
  }
}

export function activeKeys(f: Filters): FilterKey[] {
  return (Object.keys(f) as FilterKey[]).filter((k) => f[k] !== undefined && f[k] !== '');
}

export function applyFilters(list: RecordView[], f: Filters, now = Date.now()): RecordView[] {
  const keys = activeKeys(f);
  return list.filter((v) => keys.every((k) => passOne(v, k, f, now)));
}

export function countFor(list: RecordView[], k: FilterKey, f: Filters, now = Date.now()) {
  return list.filter((v) => passOne(v, k, f, now)).length;
}

export function searchList(list: RecordView[], q: string): RecordView[] {
  if (!normalize(q)) return list;
  return list.filter((v) => fuzzyMatch(q, v.release.artist, v.release.title));
}

const artistKey = (a: string) => normalize(a);

const myRank = (v: RecordView) => ({ mycket_bra: 0, bra: 1, dalig: 3 } as Record<string, number>)[v.record.myRating ?? ''] ?? 2;

export function sortList(list: RecordView[], key: SortKey): RecordView[] {
  const byArtist = (a: RecordView, b: RecordView) =>
    artistKey(a.release.artist).localeCompare(artistKey(b.release.artist), 'sv') ||
    (a.release.year ?? 9999) - (b.release.year ?? 9999) ||
    a.release.title.localeCompare(b.release.title, 'sv');
  const cmp: Record<SortKey, (a: RecordView, b: RecordView) => number> = {
    artist: byArtist,
    year: (a, b) => (a.release.year ?? 9999) - (b.release.year ?? 9999) || byArtist(a, b),
    value: (a, b) => (b.valuation?.valueSek ?? -1) - (a.valuation?.valueSek ?? -1) || byArtist(a, b),
    condition: (a, b) => CONDITION_ORDER.indexOf(a.record.condition) - CONDITION_ORDER.indexOf(b.record.condition) || byArtist(a, b),
    country: (a, b) => (a.release.country ?? 'ö').localeCompare(b.release.country ?? 'ö', 'sv') || byArtist(a, b),
    added: (a, b) => b.record.createdAt.localeCompare(a.record.createdAt),
    mine: (a, b) => myRank(a) - myRank(b) || byArtist(a, b),
  };
  return [...list].sort(cmp[key]);
}

/** Rubriker i listan: sorterat på artist, betyg eller skick delas skivorna in i grupper. */
export interface GroupOf {
  key: (v: RecordView) => string;
  label: (v: RecordView) => string;
  /** Bokstav för bokstavslisten (bara vid sortering på artist). */
  letter?: (v: RecordView) => string;
}

/** Första bokstaven i en sorteringsnyckel: A–Z, annars # (siffror, tecken, tomt). */
export function letterOf(key: string): string {
  const c = key.charAt(0);
  return c >= 'a' && c <= 'z' ? c.toUpperCase() : '#';
}

export function groupOf(sort: SortKey): GroupOf | undefined {
  switch (sort) {
    case 'artist':
      return { key: (v) => artistKey(v.release.artist), label: (v) => v.release.artist || 'Okänd artist', letter: (v) => letterOf(artistKey(v.release.artist)) };
    case 'mine':
      return { key: (v) => v.record.myRating ?? 'none', label: (v) => (v.record.myRating ? MY_RATING_LABEL[v.record.myRating] : 'Inget betyg') };
    case 'condition':
      return { key: (v) => v.record.condition, label: (v) => CONDITION_LABEL[v.record.condition as Condition] ?? 'Inte bedömt' };
    default:
      return undefined;
  }
}
