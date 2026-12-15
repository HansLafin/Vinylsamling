// Uppdaterar butikslistan (public/shops-extra.json) från skivkartan.se en gång i månaden.
// Körs gratis av GitHub Actions (.github/workflows/update-shops.yml). Ingen nyckel behövs.
// Butiker från andra källor (id som inte börjar med web/sk-) lämnas orörda.
// En butik tas bara bort när skivkartan själv visar att den är stängd (isActive false).
// Saknas den bara i listan behålls den, med en anteckning om att den inte är bekräftad.
// Om hämtningen misslyckas, blockeras eller ger misstänkt få butiker ändras ingenting.
import { readFileSync, writeFileSync } from 'node:fs';

const FILE = new URL('../public/shops-extra.json', import.meta.url);
const API = 'https://skivkartan.se/api/shops';
// Butiker som togs bort för hand när listan byggdes (inte skivbutiker eller stängda).
const EXCLUDE = new Set([118, 159]);
const DAYS = [['monday', 'Mo'], ['tuesday', 'Tu'], ['wednesday', 'We'], ['thursday', 'Th'], ['friday', 'Fr'], ['saturday', 'Sa'], ['sunday', 'Su']];

export function hours(oh) {
  if (!oh || typeof oh !== 'object') return null;
  const t = DAYS.map(([k]) => {
    const d = oh[k];
    return d && !d.isClosed && d.open && d.close ? `${d.open}-${d.close}` : null;
  });
  const parts = [];
  for (let i = 0; i < 7; ) {
    let j = i;
    while (j + 1 < 7 && t[j + 1] === t[i]) j++;
    if (t[i]) parts.push(`${i === j ? DAYS[i][1] : `${DAYS[i][1]}-${DAYS[j][1]}`} ${t[i]}`);
    i = j + 1;
  }
  return parts.join('; ') || null;
}

const url = (u) => {
  if (!u || typeof u !== 'string' || !u.trim()) return null;
  const v = /^https?:\/\//i.test(u.trim()) ? u.trim() : `https://${u.trim()}`;
  try {
    return new URL(v).protocol.startsWith('http') ? v : null;
  } catch {
    return null;
  }
};

export function fromSkivkartan(x) {
  const lat = Number(x.latitude), lon = Number(x.longitude);
  if (EXCLUDE.has(Number(x.id)) || x.isActive === false || !Number.isFinite(lat) || !Number.isFinite(lon) || lat < 54 || lat > 70 || lon < 10 || lon > 25) return null;
  const addr = String(x.address || '').trim();
  let street = addr.split(',')[0].trim();
  if (/^sweden$/i.test(street)) street = (addr.split(',')[1] || '').trim();
  street = street.replace(/\s+\d{3} ?\d{2}.*$/, '').trim();
  const name = String(x.name || '').normalize('NFKC').trim();
  // Hoppa över tomma namn och poster där namnet bara är en adress.
  if (!name || /^[\p{L} .:-]+(gatan|vägen|gränd|torget|plan|allén)\s*\d+\s*\w?$/iu.test(name)) return null;
  return {
    id: `web/sk-${x.id}`,
    name,
    lat: Math.round(lat * 1e6) / 1e6,
    lon: Math.round(lon * 1e6) / 1e6,
    address: street || null,
    city: String(x.city || '').trim() || null,
    hours: hours(x.openingHours),
    website: url(x.website) || url(x.facebookUrl) || url(x.instagramUrl),
    phone: null,
    srcName: 'skivkartan.se',
  };
}

const social = (u) => !!u && /facebook\.com|instagram\.com/i.test(u);
const km = (a, b) => {
  const r = Math.PI / 180;
  const x = (b.lon - a.lon) * r * Math.cos(((a.lat + b.lat) / 2) * r), y = (b.lat - a.lat) * r;
  return Math.sqrt(x * x + y * y) * 6371;
};

export const UNCONFIRMED = 'Uppgiften är äldre och har inte bekräftats på länge. Butiken kan ha stängt.';

/** id (web/sk-N) för butiker som skivkartan själv visar som stängda, eller som togs bort för hand. */
export function closedIds(list) {
  return new Set(list.filter((x) => x && (x.isActive === false || EXCLUDE.has(Number(x.id)))).map((x) => `web/sk-${x.id}`));
}

export function merge(current, fresh, closed = new Set(), listed = null) {
  const old = new Map(current.map((s) => [s.id, s]));
  const freshIds = new Set(fresh.map((s) => s.id));
  const keep = current.filter((s) => !String(s.id).startsWith('web/sk-'));
  // Finns inte längre hos skivkartan men är inte markerad som stängd: behåll och märk som ej bekräftad.
  const missing = current
    .filter((s) => String(s.id).startsWith('web/sk-') && !freshIds.has(s.id) && !closed.has(s.id))
    // Står den kvar i skivkartans lista (men med t.ex. trasig plats) behålls den som den var.
    .map((s) => (listed && listed.has(s.id) ? s : { ...s, note: s.note || UNCONFIRMED }));
  const sk = fresh.map((s) => {
    const o = old.get(s.id);
    if (!o) return s;
    // Behåll uppgifter som andra källor fyllt i eller rättat. Öppettiderna tas alltid från skivkartan om de finns.
    const moved = km(o, s) > 0.3;
    return {
      ...s,
      address: !moved && o.address ? o.address : s.address ?? o.address ?? null,
      city: !moved && o.city ? o.city : s.city ?? o.city ?? null,
      website: o.website && (!s.website || (social(s.website) && !social(o.website))) ? o.website : s.website,
      phone: s.phone ?? o.phone ?? null,
      hours: s.hours ?? o.hours ?? null,
      ...(o.note && o.note !== UNCONFIRMED ? { note: o.note } : {}),
    };
  });
  return [...sk, ...missing, ...keep];
}

async function main() {
  const current = JSON.parse(readFileSync(FILE, 'utf8'));
  let list;
  if (process.env.SK_FILE) list = JSON.parse(readFileSync(process.env.SK_FILE, 'utf8')); // bara för test
  else {
    const r = await fetch(API, { headers: { 'User-Agent': 'MyVinylWorld-butikslista (manadsvis uppdatering)' } });
    if (!r.ok) {
      console.log(`Skivkartan svarade ${r.status}. Ingen ändring.`);
      return;
    }
    list = await r.json();
  }
  if (!Array.isArray(list)) throw new Error('Oväntat svar från skivkartan.');
  const fresh = list.map(fromSkivkartan).filter(Boolean);
  const before = current.filter((s) => String(s.id).startsWith('web/sk-')).length;
  if (fresh.length < 100 || fresh.length < before * 0.7) {
    console.log(`Bara ${fresh.length} butiker (förut ${before}). Ser fel ut, ingen ändring.`);
    return;
  }
  const next = merge(current, fresh, closedIds(list), new Set(list.filter((x) => x && x.id != null).map((x) => `web/sk-${x.id}`)));
  writeFileSync(FILE, JSON.stringify(next));
  const kept = next.filter((s) => String(s.id).startsWith('web/sk-') && !fresh.some((f) => f.id === s.id)).length;
  console.log(`Klar: ${fresh.length} från skivkartan, ${kept} saknas där men behålls som ej bekräftade, ${next.length} totalt (förut ${current.length}).`);
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) main().catch((e) => {
  console.error(e);
  process.exit(1);
});
