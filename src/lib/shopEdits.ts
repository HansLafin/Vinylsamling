'use client';
// Butiker som användarna själva lagt till eller rättat. Sparas i den gemensamma databasen,
// så alla som använder appen ser dem. Vem som helst får läsa; bara inloggade får skriva.
import { CLOUD_URL, PUBLIC_KEY, loadSession, rest } from './cloud';
import { km, type Shop } from './shops';

export interface ShopEdit {
  id: string;
  osm_id: string | null; // butiken som rättas (OpenStreetMap eller webblistan); tomt = ny butik
  name: string;
  lat: number;
  lon: number;
  address: string | null;
  city: string | null;
  hours: string | null;
  website: string | null;
  phone: string | null;
  vinyl: boolean;
  closed: boolean;
  updated_at: string;
}

export type ShopFields = Pick<ShopEdit, 'name' | 'lat' | 'lon' | 'address' | 'city' | 'hours' | 'website' | 'phone' | 'vinyl' | 'closed'>;

type Fetch = typeof fetch;

export async function fetchShopEdits(f: Fetch = fetch): Promise<ShopEdit[]> {
  const r = await f(`${CLOUD_URL}/rest/v1/shop_edits?select=*&order=updated_at.desc&limit=5000`, { headers: { apikey: PUBLIC_KEY } });
  if (!r.ok) throw new Error('Rättelserna kunde inte hämtas.');
  return (await r.json()) as ShopEdit[];
}

export const canEditShops = () => !!loadSession();

const clean = (v: string | null | undefined) => {
  const t = (v ?? '').trim();
  return t ? t : null;
};

function body(x: ShopFields) {
  return {
    name: x.name.trim().slice(0, 120),
    lat: x.lat,
    lon: x.lon,
    address: clean(x.address),
    city: clean(x.city),
    hours: clean(x.hours),
    website: clean(x.website),
    phone: clean(x.phone),
    vinyl: x.vinyl,
    closed: x.closed,
  };
}

/** Spara en rättelse av en befintlig butik, eller en ny butik. */
export async function saveShopEdit(shop: Shop | null, x: ShopFields, f: Fetch = fetch): Promise<ShopEdit> {
  // En butik som någon användare redan lagt till uppdateras på sin egen rad.
  if (shop?.editId && !shop.baseId) {
    const r = await rest(f, `shop_edits?id=eq.${encodeURIComponent(shop.editId)}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(body(x)) });
    return ((await r.json()) as ShopEdit[])[0];
  }
  // Rättelse av en butik från kartan: en rad per butik. Finns raden redan skrivs den över.
  const key = shop?.baseId ?? shop?.id ?? null;
  if (key) {
    const found = await f(`${CLOUD_URL}/rest/v1/shop_edits?select=id&osm_id=eq.${encodeURIComponent(key)}`, { headers: { apikey: PUBLIC_KEY } })
      .then((r) => (r.ok ? (r.json() as Promise<{ id: string }[]>) : []))
      .catch(() => [] as { id: string }[]);
    if (found[0]) {
      const r = await rest(f, `shop_edits?id=eq.${encodeURIComponent(found[0].id)}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(body(x)) });
      return ((await r.json()) as ShopEdit[])[0];
    }
  }
  const r = await rest(f, 'shop_edits', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ ...body(x), osm_id: key }) });
  return ((await r.json()) as ShopEdit[])[0];
}

const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');

/** Samma butik? Samma namn och nära varandra, eller nästan exakt samma plats och liknande namn. */
export function sameShop(a: { name: string; lat: number; lon: number }, b: { name: string; lat: number; lon: number }): boolean {
  const d = km(a, b);
  const na = norm(a.name), nb = norm(b.name);
  if (!na || !nb) return false;
  if (na === nb) return d < 1.5;
  if (na.includes(nb) || nb.includes(na)) return d < 0.3;
  return false;
}

const FILL = ['address', 'city', 'hours', 'website', 'phone'] as const;
const fill = (base: Shop, extra: Partial<Shop>): Shop => {
  const out: Shop = { ...base };
  let used = false;
  for (const k of FILL) {
    if (!base[k] && extra[k]) {
      out[k] = extra[k] as string;
      if (k !== 'city') used = true;
    }
  }
  if (used && extra.srcName) out.alsoFrom = extra.srcName;
  return out;
};

/** Slå ihop OpenStreetMap, webblistan och användarnas rättelser. Dubbletter blir en butik. */
export function mergeShops(osm: Shop[], web: Shop[], edits: ShopEdit[]): Shop[] {
  const list: Shop[] = osm.map((s) => ({ ...s }));
  for (const w of web) {
    const i = list.findIndex((s) => sameShop(s, w));
    if (i >= 0) list[i] = fill(list[i], w);
    else list.push(w);
  }
  const out: Shop[] = [];
  const byKey = new Map(edits.filter((e) => e.osm_id).map((e) => [e.osm_id as string, e]));
  for (const s of list) {
    const e = byKey.get(s.id);
    if (!e) {
      out.push(s);
      continue;
    }
    if (e.closed) continue;
    out.push({ ...s, name: e.name, lat: e.lat, lon: e.lon, address: e.address, city: e.city, hours: e.hours, website: e.website, phone: e.phone, vinyl: e.vinyl, baseId: s.id, editId: e.id, editedAt: e.updated_at });
  }
  for (const e of edits) {
    if (e.osm_id || e.closed) continue;
    out.push({ id: `user/${e.id}`, name: e.name, lat: e.lat, lon: e.lon, address: e.address, city: e.city, hours: e.hours, website: e.website, phone: e.phone, vinyl: e.vinyl, editId: e.id, editedAt: e.updated_at, source: 'user' });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, 'sv'));
}

const DAYS: Record<string, string> = { Mo: 'mån', Tu: 'tis', We: 'ons', Th: 'tors', Fr: 'fre', Sa: 'lör', Su: 'sön', PH: 'helgdagar' };

/** OpenStreetMaps öppettider ("Mo-Fr 10:00-18:00; Sa 10:00-14:00") på enkel svenska. Egen text lämnas som den är. */
export function humanHours(h: string | null): string | null {
  if (!h) return null;
  if (h.trim() === '24/7') return 'Dygnet runt';
  if (!/\b(Mo|Tu|We|Th|Fr|Sa|Su|PH)\b/.test(h)) return h;
  return h
    .split(';')
    .map((part) =>
      part
        .trim()
        .replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su|PH)\b/g, (d) => DAYS[d])
        .replace(/-/g, '–')
        .replace(/\boff\b|\bclosed\b/gi, 'stängt')
        .replace(/^(\p{L})/u, (c) => c.toUpperCase()),
    )
    .filter(Boolean)
    .join('\n');
}
