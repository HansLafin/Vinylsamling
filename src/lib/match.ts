import type { Release } from './types';

const EDITION_WORDS = [
  'remaster', 'remastered', 'deluxe', 'super deluxe', 'expanded', 'edition',
  'anniversary', 'reissue', 'lp', 'vinyl', 'skiva',
];

/** Normalisering som den smarta sökningen använder: ac/dc = acdc, inga utgåveord. */
export function normalize(s: string | null | undefined): string {
  if (!s) return '';
  let t = s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
  t = t.replace(/\(.*?\)|\[.*?\]/g, ' ');
  t = t.replace(/&/g, ' and ');
  t = t.replace(/[^a-z0-9 ]+/g, '');
  for (const w of EDITION_WORDS) t = t.replace(new RegExp(`\\b${w}\\b`, 'g'), ' ');
  t = t.replace(/^the /, '').replace(/\s+/g, '');
  return t;
}

const COUNTRY_ALIASES: Record<string, string> = {
  holland: 'nederlanderna', netherlands: 'nederlanderna', nederlanderna: 'nederlanderna',
  usa: 'usa', us: 'usa', 'united states': 'usa',
  uk: 'storbritannien', 'united kingdom': 'storbritannien', england: 'storbritannien', storbritannien: 'storbritannien',
  europa: 'europa', europe: 'europa', eec: 'europa',
  sverige: 'sverige', sweden: 'sverige',
};

export function normalizeCountry(c: string | null | undefined): string {
  if (!c) return '';
  const k = c.toLowerCase().trim();
  return COUNTRY_ALIASES[k] ?? normalize(k);
}

export function normalizeCatalog(c: string | null | undefined): string {
  return (c ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

export type MatchLevel = 'same_pressing' | 'other_pressing' | null;

/**
 * Matchning på två nivåer (bygg-prompt 4.3). Gissar aldrig:
 * "Samma pressning" kräver samma Discogs-release-id, eller katalog + land + år när id saknas.
 */
export function matchReleases(a: Release, b: Release): MatchLevel {
  if (a.discogsReleaseId && b.discogsReleaseId) {
    if (a.discogsReleaseId === b.discogsReleaseId) return 'same_pressing';
  } else {
    const ca = normalizeCatalog(a.catalogNo);
    const cb = normalizeCatalog(b.catalogNo);
    const la = normalizeCountry(a.country);
    const lb = normalizeCountry(b.country);
    if (ca && ca === cb && la && la === lb && a.year && a.year === b.year) return 'same_pressing';
  }
  if (a.discogsMasterId && b.discogsMasterId && a.discogsMasterId === b.discogsMasterId) return 'other_pressing';
  if (a.mbReleaseGroupId && b.mbReleaseGroupId && a.mbReleaseGroupId === b.mbReleaseGroupId) return 'other_pressing';
  const na = normalize(a.artist) + '|' + normalize(a.title);
  const nb = normalize(b.artist) + '|' + normalize(b.title);
  if (normalize(a.artist) && normalize(a.title) && na === nb) return 'other_pressing';
  return null;
}

/** Kort rad som visar skillnaden, t.ex. "Holland 1982". */
export function pressingLabel(r: Release): string {
  const parts = [r.country, r.year].filter(Boolean);
  return parts.length ? parts.join(' ') : 'Okänd pressning';
}
