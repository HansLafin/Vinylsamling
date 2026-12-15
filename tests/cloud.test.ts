import { beforeEach, describe, expect, it } from 'vitest';

const store = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => store.set(k, v),
  removeItem: (k: string) => store.delete(k),
};
(globalThis as any).window = { dispatchEvent: () => true };
(globalThis as any).Event = class { constructor(public type: string) {} };

import { autoBackup, cloudPayload, loadSession, mergeRestored, signIn, AUTO_EVERY_MS } from '../src/lib/cloud';
import { emptyData } from '../src/lib/store';

function data(n: number, token?: string) {
  const d = emptyData();
  d.records = Array.from({ length: n }, (_, i) => ({ id: 'r' + i }) as any);
  d.settings = { discogsToken: token };
  return d;
}

function server(cloudRecords: number | null) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const f = (async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    if (url.includes('/auth/v1/token?grant_type=password')) {
      const b = JSON.parse(String(init!.body));
      if (b.password !== 'rätt') return new Response(JSON.stringify({ error_code: 'invalid_credentials' }), { status: 400 });
      return new Response(JSON.stringify({ access_token: 'a', refresh_token: 'r', expires_in: 3600, user: { id: 'u1', email: b.email } }));
    }
    if (url.includes('/rest/v1/backups?select')) {
      return new Response(JSON.stringify(cloudRecords === null ? [] : [{ data: data(cloudRecords), records: cloudRecords, updated_at: '2026-12-01T10:00:00Z' }]));
    }
    if (url.includes('/rest/v1/backups?on_conflict')) return new Response(null, { status: 201 });
    return new Response('{}', { status: 404 });
  }) as typeof fetch;
  return { f, calls };
}

describe('automatisk säkerhetskopia', () => {
  beforeEach(() => store.clear());

  it('fel lösenord ger ett tydligt svenskt fel och ingen inloggning', async () => {
    const { f } = server(null);
    await expect(signIn('a@b.se', 'fel', f)).rejects.toThrow('Fel e-post eller lösenord');
    expect(loadSession()).toBeNull();
  });

  it('gör kopia första gången och sedan högst en gång per dygn', async () => {
    const { f, calls } = server(null);
    await signIn('a@b.se', 'rätt', f);
    const now = Date.now();
    expect(await autoBackup(data(10), f, now)).toBe('done');
    const up = calls.find((c) => c.url.includes('on_conflict'))!;
    expect((up.init!.headers as any).Prefer).toContain('merge-duplicates');
    expect(await autoBackup(data(10), f, now + 60_000)).toBe('skipped');
    expect(loadSession()!.lastRecords).toBe(10);
  });

  it('skriver inte över en kopia med klart fler skivor', async () => {
    const { f, calls } = server(200);
    await signIn('a@b.se', 'rätt', f);
    expect(await autoBackup(data(3), f)).toBe('held');
    expect(calls.some((c) => c.url.includes('on_conflict'))).toBe(false);
    expect(loadSession()!.held).toEqual({ cloud: 200, local: 3 });
  });

  it('gör ingen kopia av en tom samling', async () => {
    const { f } = server(null);
    await signIn('a@b.se', 'rätt', f);
    expect(await autoBackup(data(0), f)).toBe('skipped');
  });

  it('försöker igen en timme efter ett fel', async () => {
    const { f } = server(null);
    await signIn('a@b.se', 'rätt', f);
    const now = Date.now();
    const bad = (async () => { throw new Error('nät'); }) as unknown as typeof fetch;
    await expect(autoBackup(data(5), bad, now)).rejects.toThrow();
    expect(await autoBackup(data(5), f, now + 10 * 60_000)).toBe('skipped');
    expect(await autoBackup(data(5), f, now + 61 * 60_000)).toBe('done');
    expect(AUTO_EVERY_MS).toBe(86_400_000);
  });

  it('Discogs-nyckeln skickas aldrig och behålls vid återställning', () => {
    expect(cloudPayload(data(1, 'hemlig')).settings?.discogsToken).toBeUndefined();
    const restored = mergeRestored(data(4), data(1, 'min'));
    expect(restored.records.length).toBe(4);
    expect(restored.settings?.discogsToken).toBe('min');
  });
});

import { readRecoveryHash, requestReset } from '../src/lib/cloud';

describe('glömt lösenordet', () => {
  it('läser länken från mejlet', () => {
    const r = readRecoveryHash('#access_token=a1&expires_at=1&expires_in=3600&refresh_token=r1&token_type=bearer&type=recovery');
    expect(r).toEqual({ accessToken: 'a1', refreshToken: 'r1', expiresIn: 3600 });
  });
  it('gammal länk ger ett tydligt fel', () => {
    const r = readRecoveryHash('#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid');
    expect(r && 'error' in r && r.error).toContain('för gammal');
  });
  it('vanlig adress utan länk påverkas inte', () => {
    expect(readRecoveryHash('')).toBeNull();
    expect(readRecoveryHash('#abc')).toBeNull();
  });
  it('skickar mejlet med appens adress', async () => {
    let url = '';
    await requestReset(' a@b.se ', (async (u: string, i: RequestInit) => {
      url = u;
      expect(JSON.parse(String(i.body)).email).toBe('a@b.se');
      return new Response('{}');
    }) as unknown as typeof fetch);
    expect(decodeURIComponent(url)).toContain('redirect_to=https://hanslafin.github.io/Vinylsamling/');
  });
});

describe('vänkod', () => {
  it('skapar konto med vänkod och loggar in', async () => {
    const { acceptInvite, loadSession } = await import('@/lib/cloud');
    const calls: string[] = [];
    const f = (async (u: string, i: RequestInit) => {
      calls.push(u);
      if (u.includes('/functions/v1/accept-invite')) {
        expect(JSON.parse(String(i.body))).toEqual({ code: 'abcdefghijklmnopqrstuvwx', name: 'Kalle', email: 'k@ex.se', password: 'hemligt123' });
        return new Response('{"ok":true}', { status: 200 });
      }
      return new Response(JSON.stringify({ access_token: 'a', refresh_token: 'r', expires_in: 3600, user: { id: 'u2', email: 'k@ex.se' } }), { status: 200 });
    }) as unknown as typeof fetch;
    const s = await acceptInvite(' abcdefghijklmnopqrstuvwx ', 'Kalle', 'k@ex.se', 'hemligt123', f);
    expect(s.userId).toBe('u2');
    expect(loadSession()?.email).toBe('k@ex.se');
    expect(calls[1]).toContain('grant_type=password');
  });
  it('ogiltig kod ger serverns svenska fel och ingen inloggning', async () => {
    const { acceptInvite, CloudError, signOut, loadSession } = await import('@/lib/cloud');
    signOut();
    const f = (async () => new Response('{"error":"Inbjudan är ogiltig, redan använd eller har gått ut"}', { status: 400 })) as unknown as typeof fetch;
    await expect(acceptInvite('abcdefghijklmnopqrstuvwx', 'K', 'k@ex.se', 'hemligt123', f)).rejects.toThrow(CloudError);
    await expect(acceptInvite('abcdefghijklmnopqrstuvwx', 'K', 'k@ex.se', 'hemligt123', f)).rejects.toThrow('Inbjudan är ogiltig, redan använd eller har gått ut.');
    expect(loadSession()).toBeNull();
  });
  it('max 5 vänner ger tydligt fel', async () => {
    const { createInvite, saveSession } = await import('@/lib/cloud');
    saveSession({ email: 'h@ex.se', userId: 'u1', accessToken: 't', refreshToken: 'r', expiresAt: Date.now() + 3600_000 });
    const f = (async () => new Response('{"message":"Max 5 vänner (räknat med obesvarade inbjudningar)"}', { status: 400 })) as unknown as typeof fetch;
    await expect(createInvite(f)).rejects.toThrow('Du har redan 5 vänner');
  });
  it('texten till vännen innehåller koden och appens adress', async () => {
    const { inviteText, APP_URL } = await import('@/lib/cloud');
    const t = inviteText('KOD123');
    expect(t).toContain('KOD123');
    expect(t).toContain(APP_URL);
  });
});
