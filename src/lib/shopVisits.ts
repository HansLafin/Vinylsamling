// Besök och betyg på butiker, delade mellan dig och de vänner du bjudit in med vänkod.
// Telefonen är huvudkällan för dina egna besök. Molnet speglar dem när du är inloggad.
import { loadSession, rest } from './cloud';
import type { ShopVisit } from './types';

export interface FriendVisit {
  userId: string;
  name: string;
  visitedAt: string | null;
  rating: number | null;
  note: string | null;
}

type Row = { user_id: string; shop_id: string; visited_at: string | null; rating: number | null; note?: string | null };
type Fetch = typeof fetch;

const row = (userId: string, shopId: string, v: ShopVisit) => ({ user_id: userId, shop_id: shopId, visited_at: v.visitedAt ?? null, rating: v.rating ?? null, note: v.note || null });

/** Sparar eller tar bort ett eget besök i molnet. Gör inget om du inte är inloggad. */
export async function pushVisit(shopId: string, v: ShopVisit | undefined, f: Fetch = fetch): Promise<void> {
  const s = loadSession();
  if (!s) return;
  if (v && (v.visitedAt || v.rating || v.note)) {
    await rest(f, 'shop_visits?on_conflict=user_id,shop_id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify([row(s.userId, shopId, v)]),
    });
  } else {
    await rest(f, `shop_visits?user_id=eq.${encodeURIComponent(s.userId)}&shop_id=eq.${encodeURIComponent(shopId)}`, { method: 'DELETE' });
  }
}

/**
 * Speglar alla egna besök till molnet (telefonen bestämmer) och hämtar vännernas.
 * Returnerar vännernas besök per butik, eller null om du inte är inloggad.
 */
export async function syncVisits(mine: Record<string, ShopVisit>, f: Fetch = fetch): Promise<Record<string, FriendVisit[]> | null> {
  const s = loadSession();
  if (!s) return null;
  const r = await rest(f, 'shop_visits?select=user_id,shop_id,visited_at,rating,note');
  const rows = ((await r.json().catch(() => [])) as Row[]) ?? [];
  const cloudMine = rows.filter((x) => x.user_id === s.userId);
  const up = Object.entries(mine)
    .filter(([id, v]) => {
      const c = cloudMine.find((x) => x.shop_id === id);
      return !c || c.visited_at !== (v.visitedAt ?? null) || c.rating !== (v.rating ?? null) || (c.note ?? null) !== (v.note || null);
    })
    .map(([id, v]) => row(s.userId, id, v));
  if (up.length)
    await rest(f, 'shop_visits?on_conflict=user_id,shop_id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(up) });
  const gone = cloudMine.filter((x) => !mine[x.shop_id]).map((x) => x.shop_id);
  if (gone.length)
    await rest(f, `shop_visits?user_id=eq.${encodeURIComponent(s.userId)}&shop_id=in.(${gone.map((g) => `"${g.replace(/"/g, '')}"`).map(encodeURIComponent).join(',')})`, { method: 'DELETE' });
  const others = rows.filter((x) => x.user_id !== s.userId);
  if (!others.length) return {};
  const names: Record<string, string> = {};
  try {
    const pr = await rest(f, `profiles?select=id,name&id=in.(${[...new Set(others.map((x) => x.user_id))].join(',')})`);
    for (const p of ((await pr.json()) as { id: string; name: string }[]) ?? []) names[p.id] = p.name;
  } catch {
    // Namnen är inte nödvändiga, då står det "En vän".
  }
  const out: Record<string, FriendVisit[]> = {};
  for (const x of others) {
    (out[x.shop_id] ??= []).push({ userId: x.user_id, name: names[x.user_id] || 'En vän', visitedAt: x.visited_at, rating: x.rating, note: x.note ?? null });
  }
  return out;
}
