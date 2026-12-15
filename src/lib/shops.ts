// Skivbutiker i Sverige från OpenStreetMap (öppen data, ingen nyckel), via Overpass API.
// Data © OpenStreetMap-bidragsgivare, ODbL. Vi hittar aldrig på öppettider: vi visar
// bara det som står i OpenStreetMap, med uppmaningen att kontrollera före besök.

export interface Shop {
  id: string; // t.ex. node/123
  name: string;
  lat: number;
  lon: number;
  address: string | null;
  city: string | null;
  hours: string | null; // OpenStreetMaps opening_hours, som det står
  website: string | null;
  phone: string | null;
  vinyl: boolean; // taggad med vinyl eller second hand
  source?: 'osm' | 'web' | 'user';
  /** Rättad av en användare: id på raden i databasen */
  editId?: string;
  /** Den ursprungliga butikens id när den är rättad */
  baseId?: string;
  editedAt?: string;
  /** Varifrån en butik i webblistan kommer, t.ex. skivkartan.se */
  srcName?: string;
  /** Webblistan fyllde i uppgifter som saknades i OpenStreetMap */
  alsoFrom?: string;
  /** Varning, t.ex. att uppgiften är gammal */
  note?: string;
}

export const OVERPASS_QUERY =
  '[out:json][timeout:60];area["ISO3166-1"="SE"][admin_level=2]->.se;(nwr["shop"="music"](area.se);nwr["shop"="second_hand"]["second_hand:music"~"yes|only"](area.se););out center tags;';

interface OsmEl {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

const safeUrl = (u: string | undefined) => {
  if (!u) return null;
  const v = /^https?:\/\//i.test(u) ? u : `https://${u}`;
  try {
    const p = new URL(v);
    return p.protocol === 'https:' || p.protocol === 'http:' ? p.toString() : null;
  } catch {
    return null;
  }
};

export function parseShops(elements: OsmEl[]): Shop[] {
  const out: Shop[] = [];
  for (const e of elements) {
    const t = e.tags ?? {};
    const lat = e.lat ?? e.center?.lat;
    const lon = e.lon ?? e.center?.lon;
    if (!t.name || lat === undefined || lon === undefined) continue;
    if (t.disused === 'yes' || t['disused:shop'] || t.abandoned === 'yes') continue;
    const street = [t['addr:street'], t['addr:housenumber']].filter(Boolean).join(' ');
    const city = t['addr:city'] ?? t['addr:postcode'] ? [t['addr:postcode'], t['addr:city']].filter(Boolean).join(' ') : null;
    const text = `${t.name} ${t.description ?? ''} ${t.music ?? ''} ${t['music:format'] ?? ''}`.toLowerCase();
    out.push({
      id: `${e.type}/${e.id}`,
      name: t.name,
      lat,
      lon,
      address: [street, city].filter(Boolean).join(', ') || null,
      city: t['addr:city'] ?? null,
      hours: t.opening_hours ?? null,
      website: safeUrl(t.website ?? t['contact:website']),
      phone: t.phone ?? t['contact:phone'] ?? null,
      vinyl: /vinyl|skiv|record|lp\b|second/.test(text) || t.shop === 'second_hand' || t.second_hand === 'yes',
    });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, 'sv'));
}

/** Avstånd i km (haversine). */
export function km(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLon = ((b.lon - a.lon) * Math.PI) / 180;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/** Ungefärligt läge för vanliga hemorter, så att kartan kan starta där utan uppslag. */
export const TOWNS: Record<string, [number, number]> = {
  stockholm: [59.3293, 18.0686], goteborg: [57.7089, 11.9746], malmo: [55.605, 13.0038], uppsala: [59.8586, 17.6389],
  jonkoping: [57.7826, 14.1618], linkoping: [58.4108, 15.6214], orebro: [59.2753, 15.2134], vasteras: [59.6099, 16.5448],
  norrkoping: [58.5877, 16.1924], helsingborg: [56.0465, 12.6945], lund: [55.7047, 13.191], umea: [63.8258, 20.263],
  gavle: [60.6749, 17.1413], boras: [57.721, 12.9401], sundsvall: [62.3908, 17.3069], vaxjo: [56.8777, 14.8091],
  karlstad: [59.3793, 13.5036], halmstad: [56.6745, 12.8578], lulea: [65.5848, 22.1547], kalmar: [56.6634, 16.3568],
  huskvarna: [57.7859, 14.3028], nassjo: [57.6531, 14.6968], vetlanda: [57.4278, 15.0858], skovde: [58.3903, 13.8461],
  visby: [57.6348, 18.2948], ostersund: [63.1792, 14.6357], falun: [60.6065, 15.6355], eskilstuna: [59.3666, 16.5077],
};
export const SWEDEN: [number, number] = [62.0, 15.0];

export function townPos(hometown: string | null | undefined): [number, number] | null {
  const k = (hometown ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/g, '');
  return TOWNS[k] ?? null;
}

// Overpass har flera officiella servrar. Svarar den första inte provas nästa.
// 429 betyder stopp: då provas ingen annan server.
export const OVERPASS_SERVERS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

/** Hämta alla butiker från Overpass, direkt från telefonen. Tomt svar räknas som fel. */
export async function fetchShops(f: (u: string, i?: RequestInit) => Promise<Response>): Promise<Shop[]> {
  let last = 'Butikerna kunde inte hämtas just nu. Försök igen om en stund.';
  for (const url of OVERPASS_SERVERS) {
    let r: Response;
    try {
      r = await f(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'data=' + encodeURIComponent(OVERPASS_QUERY),
      });
    } catch {
      continue; // servern svarade inte alls
    }
    if (r.status === 429) throw new Error('Kartdatabasen ber oss vänta. Försök igen om en stund.');
    if (!r.ok) {
      if (r.status === 504) last = 'Kartdatabasen är upptagen just nu. Försök igen om en stund.';
      continue;
    }
    try {
      const d = (await r.json()) as { elements?: OsmEl[] };
      const shops = parseShops(d.elements ?? []);
      if (shops.length) return shops;
    } catch {}
  }
  throw new Error(last);
}
