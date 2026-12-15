'use client';
import type { AppData } from './types';
import { parseData } from './store';

// Automatisk säkerhetskopia i en egen databas. Varje konto har en enda rad som skrivs
// över varje gång, så kopian växer inte. Bara den publika nyckeln finns i appen; vad
// var och en får läsa och skriva styrs i databasen (bara sin egen rad).

export const CLOUD_URL = 'https://hcknbiqjnguffnfmsbcn.supabase.co';
export const PUBLIC_KEY = 'sb_publishable_b_Ffq-UOjYp1DQe5iNRC-A__JP1iVV1';
const SESSION_KEY = 'myvinylworld.cloud.v1';
/** Hur ofta den automatiska kopian görs. */
export const AUTO_EVERY_MS = 24 * 60 * 60 * 1000;
/** Har molnkopian så här många fler skivor än telefonen skrivs den inte över automatiskt. */
export const SHRINK_LIMIT = 5;

export interface CloudSession {
  email: string;
  userId: string;
  accessToken: string;
  refreshToken: string;
  /** Millisekunder, när accessToken slutar gälla. */
  expiresAt: number;
  /** Senaste lyckade säkerhetskopia (ISO). */
  lastAt?: string;
  /** Antal skivor i senaste kopian. */
  lastRecords?: number;
  /** Senaste automatiska försök (ISO), så att ett fel inte provas om och om igen. */
  lastTryAt?: string;
  /** Satt när automatisk kopia hoppats över för att molnet har fler skivor. */
  held?: { cloud: number; local: number };
}

export interface CloudBackup {
  data: AppData;
  records: number;
  updatedAt: string;
}

export class CloudError extends Error {
  constructor(message: string, readonly signedOut = false) {
    super(message);
  }
}

type Fetch = typeof fetch;

export function loadSession(): CloudSession | null {
  try {
    const s = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
    return s && s.userId && s.refreshToken ? (s as CloudSession) : null;
  } catch {
    return null;
  }
}

export function saveSession(s: CloudSession | null) {
  if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
  else localStorage.removeItem(SESSION_KEY);
  window.dispatchEvent(new Event('mvw-cloud'));
}

function patchSession(p: Partial<CloudSession>) {
  const s = loadSession();
  if (s) saveSession({ ...s, ...p });
}

const NET = 'Kunde inte nå säkerhetskopian just nu. Kontrollera att du har internet och försök igen.';

async function authCall(f: Fetch, grant: 'password' | 'refresh_token', body: object) {
  let r: Response;
  try {
    r = await f(`${CLOUD_URL}/auth/v1/token?grant_type=${grant}`, {
      method: 'POST',
      headers: { apikey: PUBLIC_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new CloudError(NET);
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (grant === 'password' && (r.status === 400 || r.status === 401)) {
      const code = String(j.error_code || j.code || '');
      if (code === 'email_not_confirmed') throw new CloudError('E-posten är inte bekräftad. Öppna mejlet du fick och tryck på länken först.');
      throw new CloudError('Fel e-post eller lösenord. Försök igen.');
    }
    if (r.status === 429) throw new CloudError('För många försök. Vänta en stund och försök igen.');
    if (grant === 'refresh_token' && (r.status === 400 || r.status === 401)) {
      throw new CloudError('Du är utloggad från säkerhetskopian. Logga in igen.', true);
    }
    throw new CloudError(NET);
  }
  if (!j.access_token || !j.refresh_token || !j.user?.id) throw new CloudError(NET);
  return j as { access_token: string; refresh_token: string; expires_in: number; user: { id: string; email: string } };
}

export async function signIn(email: string, password: string, f: Fetch = fetch): Promise<CloudSession> {
  const j = await authCall(f, 'password', { email: email.trim(), password });
  const s: CloudSession = {
    email: j.user.email || email.trim(),
    userId: j.user.id,
    accessToken: j.access_token,
    refreshToken: j.refresh_token,
    expiresAt: Date.now() + (j.expires_in || 3600) * 1000,
  };
  saveSession(s);
  return s;
}

export function signOut() {
  saveSession(null);
}

/** Giltig nyckel för anropet, förnyas automatiskt. */
async function token(f: Fetch): Promise<CloudSession> {
  const s = loadSession();
  if (!s) throw new CloudError('Du är inte inloggad.', true);
  if (s.expiresAt - Date.now() > 60_000) return s;
  try {
    const j = await authCall(f, 'refresh_token', { refresh_token: s.refreshToken });
    const n: CloudSession = { ...s, accessToken: j.access_token, refreshToken: j.refresh_token, expiresAt: Date.now() + (j.expires_in || 3600) * 1000 };
    saveSession(n);
    return n;
  } catch (e) {
    if (e instanceof CloudError && e.signedOut) saveSession(null);
    throw e;
  }
}

export async function rest(f: Fetch, path: string, init: RequestInit = {}): Promise<Response> {
  const s = await token(f);
  let r: Response;
  try {
    r = await f(`${CLOUD_URL}/rest/v1/${path}`, {
      ...init,
      headers: { apikey: PUBLIC_KEY, Authorization: `Bearer ${s.accessToken}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
    });
  } catch {
    throw new CloudError(NET);
  }
  if (r.status === 401) {
    saveSession(null);
    throw new CloudError('Du är utloggad från säkerhetskopian. Logga in igen.', true);
  }
  if (!r.ok) throw new CloudError(NET);
  return r;
}

/** Det som sparas: allt utom Discogs-nyckeln, som bara finns i telefonen. */
export function cloudPayload(data: AppData): AppData {
  const settings = { ...(data.settings ?? {}) };
  delete settings.discogsToken;
  return { ...data, settings };
}

/** Vid återställning behålls telefonens egen Discogs-nyckel. */
export function mergeRestored(cloud: AppData, local: AppData): AppData {
  const token = local.settings?.discogsToken;
  const settings = { ...(cloud.settings ?? {}) };
  if (token) settings.discogsToken = token;
  else delete settings.discogsToken;
  return { ...cloud, settings };
}

export async function fetchBackup(f: Fetch = fetch): Promise<CloudBackup | null> {
  const s = await token(f);
  const r = await rest(f, `backups?select=data,records,updated_at&user_id=eq.${encodeURIComponent(s.userId)}`);
  const rows = (await r.json().catch(() => null)) as { data: unknown; records: number; updated_at: string }[] | null;
  if (!Array.isArray(rows)) throw new CloudError(NET);
  if (!rows.length) return null;
  const data = parseData(rows[0].data);
  if (!data) throw new CloudError('Säkerhetskopian gick inte att läsa.');
  return { data, records: rows[0].records, updatedAt: rows[0].updated_at };
}

export async function uploadBackup(data: AppData, f: Fetch = fetch): Promise<string> {
  const s = await token(f);
  const at = new Date().toISOString();
  await rest(f, 'backups?on_conflict=user_id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ user_id: s.userId, data: cloudPayload(data), records: data.records.length, updated_at: at }),
  });
  patchSession({ lastAt: at, lastRecords: data.records.length, held: undefined, lastTryAt: undefined });
  return at;
}

/**
 * Automatisk kopia: högst en gång per dygn. Skriver aldrig över en molnkopia som har
 * klart fler skivor än telefonen (till exempel en ny, tom telefon).
 */
export async function autoBackup(data: AppData, f: Fetch = fetch, now = Date.now()): Promise<'done' | 'skipped' | 'held'> {
  const s = loadSession();
  if (!s) return 'skipped';
  const last = Math.max(s.lastAt ? Date.parse(s.lastAt) : 0, s.lastTryAt ? Date.parse(s.lastTryAt) - AUTO_EVERY_MS + 60 * 60 * 1000 : 0);
  if (now - last < AUTO_EVERY_MS) return 'skipped';
  if (!data.records.length) return 'skipped';
  patchSession({ lastTryAt: new Date(now).toISOString() });
  const cloud = await fetchBackup(f);
  if (cloud && cloud.records > data.records.length + SHRINK_LIMIT) {
    patchSession({ held: { cloud: cloud.records, local: data.records.length } });
    return 'held';
  }
  await uploadBackup(data, f);
  return 'done';
}

/** Adressen som länken i mejlet ska öppna. */
export const APP_URL = 'https://hanslafin.github.io/Vinylsamling/';

/** Glömt lösenordet: skickar ett mejl med en länk där du väljer ett nytt lösenord. */
export async function requestReset(email: string, f: Fetch = fetch): Promise<void> {
  let r: Response;
  try {
    r = await f(`${CLOUD_URL}/auth/v1/recover?redirect_to=${encodeURIComponent(APP_URL)}`, {
      method: 'POST',
      headers: { apikey: PUBLIC_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.trim() }),
    });
  } catch {
    throw new CloudError(NET);
  }
  if (r.status === 429) throw new CloudError('Det har skickats för många mejl. Vänta en timme och försök igen.');
  if (!r.ok) {
    const j = await r.json().catch(() => ({}));
    if (String(j.error_code || j.code || '') === 'email_address_not_authorized')
      throw new CloudError('Appen kan tyvärr inte skicka mejl till den adressen än. Be den som bjöd in dig om hjälp med ett nytt lösenord.');
    throw new CloudError(NET);
  }
}

export interface RecoveryLink {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

/** Läser länken från mejlet (det som står efter # i adressen). */
export function readRecoveryHash(hash: string): RecoveryLink | { error: string } | null {
  const p = new URLSearchParams(hash.replace(/^#/, ''));
  if (p.get('error') || p.get('error_code')) {
    const code = p.get('error_code') ?? '';
    return {
      error:
        code === 'otp_expired'
          ? 'Länken i mejlet är för gammal eller redan använd. Tryck Glömt lösenordet? igen, så får du en ny.'
          : 'Länken i mejlet fungerade inte. Tryck Glömt lösenordet? igen, så får du en ny.',
    };
  }
  if (p.get('type') !== 'recovery' || !p.get('access_token')) return null;
  return { accessToken: p.get('access_token')!, refreshToken: p.get('refresh_token') ?? '', expiresIn: Number(p.get('expires_in')) || 3600 };
}

/** Sparar det nya lösenordet och loggar in i den här webbläsaren. */
export async function setNewPassword(link: RecoveryLink, password: string, f: Fetch = fetch): Promise<CloudSession> {
  let r: Response;
  try {
    r = await f(`${CLOUD_URL}/auth/v1/user`, {
      method: 'PUT',
      headers: { apikey: PUBLIC_KEY, Authorization: `Bearer ${link.accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
  } catch {
    throw new CloudError(NET);
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const code = String(j.error_code || j.code || '');
    if (code === 'weak_password' || r.status === 422) {
      if (code === 'same_password') throw new CloudError('Det är samma lösenord som förut. Välj ett nytt.');
      throw new CloudError('Lösenordet är för kort eller för enkelt. Välj minst 8 tecken.');
    }
    if (r.status === 401 || r.status === 403) throw new CloudError('Länken i mejlet är för gammal. Tryck Glömt lösenordet? igen, så får du en ny.');
    throw new CloudError(NET);
  }
  const s: CloudSession = {
    email: j.email ?? '',
    userId: j.id,
    accessToken: link.accessToken,
    refreshToken: link.refreshToken,
    expiresAt: Date.now() + link.expiresIn * 1000,
  };
  if (s.userId && s.refreshToken) saveSession({ ...(loadSession() ?? {}), ...s });
  return s;
}

// ---- Vänner: Hans skapar en vänkod, vännen skapar sitt konto med koden. Inga mejl behövs.

/** Hur många vänkoder som finns kvar (max 5 vänner). null = du är inte den som bjuder in. */
export async function inviteSlotsLeft(f: Fetch = fetch): Promise<number | null> {
  const r = await rest(f, 'rpc/invite_slots_left', { method: 'POST', body: '{}' });
  const j = await r.json().catch(() => null);
  return typeof j === 'number' ? j : null;
}

/** Skapar en ny vänkod som gäller i 7 dagar och kan användas en gång. */
export async function createInvite(f: Fetch = fetch): Promise<{ code: string; validUntil: string }> {
  const s = await token(f);
  let r: Response;
  try {
    r = await f(`${CLOUD_URL}/rest/v1/rpc/create_invite`, {
      method: 'POST',
      headers: { apikey: PUBLIC_KEY, Authorization: `Bearer ${s.accessToken}`, 'Content-Type': 'application/json' },
      body: '{}',
    });
  } catch {
    throw new CloudError(NET);
  }
  const j = await r.json().catch(() => null);
  if (r.status === 401) {
    saveSession(null);
    throw new CloudError('Du är utloggad från säkerhetskopian. Logga in igen.', true);
  }
  if (!r.ok) {
    const m = String(j?.message ?? '');
    if (/Max 5/.test(m)) throw new CloudError('Du har redan 5 vänner eller vänkoder som inte är använda. Fler går inte att bjuda in.');
    if (/administratören/.test(m)) throw new CloudError('Bara den som äger appen kan skapa vänkoder.');
    throw new CloudError(NET);
  }
  const row = Array.isArray(j) ? j[0] : j;
  if (!row?.code) throw new CloudError(NET);
  return { code: String(row.code), validUntil: String(row.valid_until ?? '') };
}

/** Vännen skapar sitt konto med vänkoden och loggar sedan in direkt. */
export async function acceptInvite(code: string, name: string, email: string, password: string, f: Fetch = fetch): Promise<CloudSession> {
  let r: Response;
  try {
    r = await f(`${CLOUD_URL}/functions/v1/accept-invite`, {
      method: 'POST',
      headers: { apikey: PUBLIC_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: code.trim(), name: name.trim(), email: email.trim(), password }),
    });
  } catch {
    throw new CloudError(NET);
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (r.status === 400 || r.status === 409) throw new CloudError(typeof j.error === 'string' ? `${j.error}.` : 'Vänkoden fungerade inte.');
    if (r.status === 429) throw new CloudError('För många försök. Vänta en stund och försök igen.');
    throw new CloudError(NET);
  }
  return signIn(email, password, f);
}

/** Texten som skickas till vännen tillsammans med koden. */
export function inviteText(code: string): string {
  return `Hej! Här är din vänkod till MyVinylWorld: ${code}

1. Öppna ${APP_URL} i Safari och lägg till appen på hemskärmen (Dela, Lägg till på hemskärmen).
2. Öppna appen från hemskärmen och gå till Min profil.
3. Under Automatisk säkerhetskopia trycker du Skapa konto med vänkod och skriver in koden, ditt namn, din e-post och ett lösenord.

Koden gäller i 7 dagar och kan bara användas en gång.`;
}
