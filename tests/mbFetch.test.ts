import { describe, expect, it, vi } from 'vitest';

describe('gemensam MusicBrainz-kö', () => {
  it('högst ett anrop per sekund, egna sökningar före bakgrund, en ny fråga efter 503', async () => {
    const calls: { url: string; at: number }[] = [];
    let first503 = true;
    vi.stubGlobal('fetch', async (url: string) => {
      calls.push({ url, at: Date.now() });
      if (url === 'b2' && first503) {
        first503 = false;
        return new Response('', { status: 503 });
      }
      return new Response('{}', { status: 200 });
    });
    const { mbFetch, mbFetchBackground } = await import('../src/lib/mbFetch');
    const t0 = Date.now();
    const all = Promise.all([mbFetchBackground('b1'), mbFetchBackground('b2'), mbFetch('sök')]);
    const res = await all;
    expect(res.every((r) => r.status === 200)).toBe(true);
    expect(calls.map((c) => c.url)).toEqual(['b1', 'sök', 'b2', 'b2']);
    for (let i = 1; i < calls.length; i++) expect(calls[i].at - calls[i - 1].at).toBeGreaterThanOrEqual(1090);
    expect(Date.now() - t0).toBeGreaterThan(3000);
    vi.unstubAllGlobals();
  }, 15000);
});
