import { NextResponse } from 'next/server';
import { OVERPASS_QUERY, parseShops } from '@/lib/shops';

// GET /api/butiker → skivbutiker i Sverige från OpenStreetMap.
// Hämtas högst en gång per dygn tack vare Netlifys CDN-cache.
export async function GET() {
  try {
    const r = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'Vinylsamling/0.1 ( https://vinylsamling.netlify.app )' },
      body: 'data=' + encodeURIComponent(OVERPASS_QUERY),
    });
    if (!r.ok) throw new Error(`Overpass ${r.status}`);
    const d = (await r.json()) as { elements?: [] };
    const shops = parseShops(d.elements ?? []);
    return NextResponse.json(
      { shops, fetchedAt: new Date().toISOString() },
      { headers: { 'Cache-Control': 'public, max-age=3600', 'Netlify-CDN-Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800, durable' } },
    );
  } catch {
    return NextResponse.json({ error: 'Butikslistan kunde inte hämtas just nu. Försök igen senare.' }, { status: 502, headers: { 'Cache-Control': 'no-store' } });
  }
}
