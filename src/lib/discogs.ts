// Discogs direkt från telefonen, med personens egen gratis nyckel (Personal access token).
// Nyckeln skickas som ?token=, så att webbläsaren inte behöver ett extra CORS-anrop.
// Discogs villkor: prisdata visas bara färskt hämtad (vi sparar den aldrig, bara
// i minnet en kort stund), och "Data provided by Discogs" med länk visas bredvid.
import type { Condition, Release } from './types';
import { barcodeVariants } from './mbBarcode';

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;
const API = 'https://api.discogs.com';

export class DiscogsError extends Error {
  constructor(message: string, public kind: 'auth' | 'busy' | 'other') {
    super(message);
  }
}

async function get<T>(f: Fetch, path: string, token: string): Promise<T> {
  const sep = path.includes('?') ? '&' : '?';
  const r = await f(`${API}${path}${sep}token=${encodeURIComponent(token)}`);
  if (r.status === 401 || r.status === 403) throw new DiscogsError('Discogs-nyckeln fungerar inte. Kontrollera den under Min profil.', 'auth');
  if (r.status === 429) throw new DiscogsError('Discogs vill att vi väntar en stund. Försök igen om en minut.', 'busy');
  if (!r.ok) throw new DiscogsError(`Discogs svarade ${r.status}.`, 'other');
  return (await r.json()) as T;
}

export interface DiscogsCandidate {
  id: number;
  title: string; // "Artist - Titel"
  year: string | null;
  country: string | null;
  catno: string | null;
  label: string | null;
  format: string | null;
  thumb: string | null;
}

interface SearchResult {
  id: number;
  title: string;
  year?: string;
  country?: string;
  catno?: string;
  label?: string[];
  format?: string[];
  thumb?: string;
}

/** Hitta pressningen: först streckkod, sedan katalognummer, sist artist + titel. Bara vinyl. */
export async function findRelease(f: Fetch, token: string, r: Pick<Release, 'artist' | 'title' | 'barcode' | 'catalogNo'>): Promise<DiscogsCandidate[]> {
  const tries: string[] = [];
  const base = 'type=release&format=Vinyl&per_page=15';
  if (r.barcode) for (const v of barcodeVariants(r.barcode)) tries.push(`${base}&barcode=${encodeURIComponent(v)}`);
  if (r.catalogNo) tries.push(`${base}&catno=${encodeURIComponent(r.catalogNo)}&artist=${encodeURIComponent(r.artist)}`);
  tries.push(`${base}&artist=${encodeURIComponent(r.artist)}&release_title=${encodeURIComponent(r.title)}`);
  for (const q of tries) {
    const d = await get<{ results?: SearchResult[] }>(f, `/database/search?${q}`, token);
    const list = (d.results ?? []).map((x) => ({
      id: x.id,
      title: x.title,
      year: x.year || null,
      country: x.country || null,
      catno: x.catno || null,
      label: x.label?.[0] ?? null,
      format: x.format?.join(', ') || null,
      thumb: x.thumb || null,
    }));
    if (list.length) return list;
  }
  return [];
}

export interface DiscogsPrices {
  releaseId: number;
  url: string;
  fetchedAt: string;
  lowest: { value: number; currency: string } | null;
  forSale: number | null;
  /** Discogs prisförslag för skicket (kräver att man fyllt i säljarinställningar på Discogs). */
  suggestion: { condition: string; value: number; currency: string } | null;
}

const COND: Record<Condition, string | null> = {
  mycket_bra: 'Near Mint (NM or M-)',
  bra: 'Very Good Plus (VG+)',
  daligt: 'Good (G)',
  inte_bedomt: 'Very Good Plus (VG+)',
};

const mem = new Map<string, DiscogsPrices>();

export async function getPrices(f: Fetch, token: string, releaseId: number, condition: Condition): Promise<DiscogsPrices> {
  const k = `${releaseId}|${condition}`;
  const hit = mem.get(k);
  if (hit && Date.now() - Date.parse(hit.fetchedAt) < 30 * 60 * 1000) return hit;
  const stats = await get<{ lowest_price?: { value: number; currency: string } | null; num_for_sale?: number | null }>(f, `/marketplace/stats/${releaseId}?curr_abbr=SEK`, token);
  let suggestion: DiscogsPrices['suggestion'] = null;
  try {
    const s = await get<Record<string, { value: number; currency: string }>>(f, `/marketplace/price_suggestions/${releaseId}`, token);
    const c = COND[condition];
    if (c && s[c]) suggestion = { condition: c, value: s[c].value, currency: s[c].currency };
  } catch (e) {
    if (e instanceof DiscogsError && e.kind === 'busy') throw e;
    // Prisförslag saknas om säljarinställningarna inte är ifyllda. Då visar vi bara det andra.
  }
  const out: DiscogsPrices = {
    releaseId,
    url: `https://www.discogs.com/release/${releaseId}`,
    fetchedAt: new Date().toISOString(),
    lowest: stats.lowest_price ?? null,
    forSale: stats.num_for_sale ?? null,
    suggestion,
  };
  mem.set(k, out);
  return out;
}

/** Omräkning till SEK med ECB:s referenskurs (frankfurter.app, öppen och gratis). */
const rateCache = new Map<string, { rate: number; date: string; at: number }>();
export async function toSek(f: Fetch, value: number, currency: string): Promise<{ sek: number; rateDate: string | null }> {
  if (currency === 'SEK') return { sek: value, rateDate: null };
  let c = rateCache.get(currency);
  if (!c || Date.now() - c.at > 6 * 3600e3) {
    const r = await f(`https://api.frankfurter.app/latest?from=${encodeURIComponent(currency)}&to=SEK`);
    if (!r.ok) throw new Error('växelkurs saknas');
    const j = (await r.json()) as { date: string; rates: { SEK: number } };
    c = { rate: j.rates.SEK, date: j.date, at: Date.now() };
    rateCache.set(currency, c);
  }
  return { sek: value * c.rate, rateDate: c.date };
}

/** Kontrollera nyckeln: Discogs svarar med användarnamnet om den fungerar. */
export async function checkToken(f: Fetch, token: string): Promise<string> {
  const d = await get<{ username?: string }>(f, '/oauth/identity', token);
  return d.username ?? 'okänd';
}

/** Fritt sök i Discogs (streckkod eller katalognummer), alla format, vinyl först. */
export async function searchDiscogs(f: Fetch, token: string, by: { barcode?: string; catno?: string }): Promise<DiscogsCandidate[]> {
  const q = by.barcode ? `barcode=${encodeURIComponent(by.barcode)}` : `catno=${encodeURIComponent(by.catno ?? '')}`;
  const d = await get<{ results?: SearchResult[] }>(f, `/database/search?type=release&per_page=25&${q}`, token);
  return (d.results ?? [])
    .map((x) => ({
      id: x.id,
      title: x.title,
      year: x.year || null,
      country: x.country || null,
      catno: x.catno || null,
      label: x.label?.[0] ?? null,
      format: x.format?.join(', ') || null,
      thumb: x.thumb || null,
    }))
    .sort((a, b) => Number(/vinyl/i.test(b.format ?? '')) - Number(/vinyl/i.test(a.format ?? '')));
}

/** Matrisnummer (runout) för en utgåva, från Discogs utgåvesida. */
export async function releaseMatrix(f: Fetch, token: string, id: number): Promise<string[]> {
  const d = await get<{ identifiers?: { type: string; value: string }[] }>(f, `/releases/${id}`, token);
  return (d.identifiers ?? []).filter((x) => /matrix|runout/i.test(x.type)).map((x) => x.value);
}
