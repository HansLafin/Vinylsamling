'use client';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { AppData, Condition, EditableField, Privacy, Profile, Release, RecordItem, Valuation, PricePoint } from './types';
import { normalize } from './match';

// Databasen (Supabase). Utan miljövariablerna körs appen som förhandsvisning med testdata.
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';

export const dbEnabled = !!(URL && KEY);

let client: SupabaseClient | null = null;
export function sb(): SupabaseClient {
  if (!client) {
    client = createClient(URL, KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'vinylsamling.auth' },
    });
  }
  return client;
}

/* ---------- Från databasens rader till appens datamodell ---------- */

const COLORS = ['#1db954', '#e0a526', '#d9576f', '#4f8cff', '#b06bdc', '#2bb3a3'];
function colorFor(id: string) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) | 0;
  return COLORS[Math.abs(h) % COLORS.length];
}

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const toRelease = (r: Row): Release => ({
  id: r.id,
  discogsReleaseId: r.discogs_release_id,
  discogsMasterId: r.discogs_master_id,
  mbReleaseGroupId: r.mb_release_group_id,
  spotifyAlbumId: r.spotify_album_id,
  artist: r.artist,
  title: r.title,
  catalogNo: r.catalog_no,
  matrixA: r.matrix_a,
  matrixB: r.matrix_b,
  country: r.country,
  year: r.year,
  label: r.label,
  labelDesign: r.label_design,
  barcode: r.barcode,
  coverUrl: r.cover_url,
  history: r.history,
});

const releaseToRow = (r: Omit<Release, 'id'>) => ({
  artist: r.artist,
  title: r.title,
  catalog_no: r.catalogNo ?? null,
  matrix_a: r.matrixA ?? null,
  matrix_b: r.matrixB ?? null,
  country: r.country ?? null,
  year: r.year ?? null,
  label: r.label ?? null,
  label_design: r.labelDesign ?? null,
  barcode: r.barcode ?? null,
  cover_url: r.coverUrl ?? null,
  mb_release_group_id: r.mbReleaseGroupId ?? null,
});

export async function loadAll(userId: string): Promise<AppData> {
  const db = sb();
  const [profiles, mine, friends, views, invites] = await Promise.all([
    db.from('profiles').select('id,name,bio,hometown,favorite_record_id,role,share_owned,share_wanted,share_values,share_condition,disabled_at'),
    db.from('records').select('*'),
    db.rpc('friend_records'),
    db.from('friend_views').select('friend_id,last_seen_at'),
    db.from('invites').select('id,created_at,valid_until,used_by,revoked_at,for_role'),
  ]);
  for (const r of [profiles, mine, friends, views]) if (r.error) throw r.error;

  const seen = new Map<string, string>((views.data ?? []).map((v: Row) => [v.friend_id, v.last_seen_at]));
  const profs: Profile[] = (profiles.data ?? [])
    .filter((p: Row) => !p.disabled_at)
    .map((p: Row) => ({
      id: p.id,
      name: p.name,
      bio: p.bio ?? '',
      hometown: p.hometown ?? '',
      favoriteRecordId: p.favorite_record_id,
      role: p.role,
      color: colorFor(p.id),
      privacy: { shareOwned: p.share_owned, shareWanted: p.share_wanted, shareValues: p.share_values, shareCondition: p.share_condition },
      lastSeenByMe: p.id === userId ? null : (seen.get(p.id) ?? '1970-01-01T00:00:00Z'),
    }));
  // Admin först, sedan i bokstavsordning.
  profs.sort((a, b) => (a.id === userId ? -1 : b.id === userId ? 1 : a.name.localeCompare(b.name, 'sv')));

  const records: RecordItem[] = [
    ...(mine.data ?? []).map((r: Row) => ({
      id: r.id, ownerId: r.owner_id, releaseId: r.release_id, status: r.status, condition: r.condition as Condition,
      conditionNote: r.condition_note ?? '', overrides: r.overrides ?? {}, hiddenFromFriends: r.hidden_from_friends, createdAt: r.created_at,
    })),
    ...(friends.data ?? []).map((r: Row) => ({
      id: r.id, ownerId: r.owner_id, releaseId: r.release_id, status: r.status, condition: (r.condition ?? 'inte_bedomt') as Condition,
      conditionNote: r.condition_note ?? '', overrides: r.overrides ?? {}, hiddenFromFriends: false, createdAt: r.created_at,
    })),
  ];

  const releaseIds = [...new Set(records.map((r) => r.releaseId))];
  let releases: Release[] = [];
  let valuations: Valuation[] = [];
  let priceHistory: PricePoint[] = [];
  if (releaseIds.length) {
    const [rel, val, hist] = await Promise.all([
      db.from('releases').select('*').in('id', releaseIds),
      db.from('valuations').select('*').in('release_id', releaseIds),
      db.from('price_history').select('*').in('release_id', releaseIds).order('date'),
    ]);
    for (const r of [rel, val, hist]) if (r.error) throw r.error;
    releases = (rel.data ?? []).map(toRelease);
    valuations = (val.data ?? [])
      .filter((v: Row) => v.market_sek != null || v.preliminary_sek != null)
      .map((v: Row) => ({
        releaseId: v.release_id,
        preliminary: v.market_sek == null,
        valueSek: Number(v.market_sek ?? v.preliminary_sek),
        period: v.period ?? '',
        basis: v.basis ?? '',
        checkedAt: v.checked_at,
      }));
    // Vänners delade värden för pressningar jag själv inte har.
    for (const r of friends.data ?? []) {
      if (r.value_sek != null && !valuations.some((v) => v.releaseId === r.release_id)) {
        valuations.push({ releaseId: r.release_id, preliminary: false, valueSek: Number(r.value_sek), period: '', basis: 'Delat av vännen.', checkedAt: '' });
      }
    }
    priceHistory = (hist.data ?? []).map((p: Row) => ({ releaseId: p.release_id, date: p.date, valueSek: Number(p.value_sek), source: p.source }));
  }

  return {
    version: 1,
    meId: userId,
    profiles: profs,
    releases,
    records,
    valuations,
    priceHistory,
    invites: (invites.data ?? [])
      .filter((i: Row) => i.for_role === 'member')
      .map((i: Row) => ({ id: i.id, code: '', createdAt: i.created_at, validUntil: i.valid_until, usedBy: i.used_by, revoked: !!i.revoked_at })),
  };
}

/* ---------- Ändringar ---------- */

function check<T extends { error: unknown }>(r: T): T {
  if (r.error) throw r.error;
  return r;
}

export async function updateRecord(id: string, current: RecordItem, fields: Partial<Record<EditableField, string | number | null>>, extra: { condition?: Condition; conditionNote?: string; hiddenFromFriends?: boolean }) {
  const overrides = { ...current.overrides, ...fields };
  check(
    await sb()
      .from('records')
      .update({
        overrides,
        condition: extra.condition ?? current.condition,
        condition_note: extra.conditionNote ?? current.conditionNote,
        hidden_from_friends: extra.hiddenFromFriends ?? current.hiddenFromFriends,
      })
      .eq('id', id),
  );
}

export async function deleteRecord(id: string) {
  check(await sb().from('records').delete().eq('id', id));
}

/** Återanvänd en befintlig pressning i katalogen, annars lägg till den. */
async function findOrCreateRelease(release: Omit<Release, 'id'>): Promise<string> {
  const db = sb();
  const { data } = check(await db.from('releases').select('*').ilike('title', release.title).limit(50));
  const same = (data ?? []).find(
    (r: Row) =>
      normalize(r.artist) === normalize(release.artist) && normalize(r.title) === normalize(release.title) &&
      (r.catalog_no ?? '') === (release.catalogNo ?? '') && (r.country ?? '') === (release.country ?? '') && (r.year ?? null) === (release.year ?? null),
  );
  if (same) return same.id;
  const id = crypto.randomUUID();
  check(await db.from('releases').insert({ id, ...releaseToRow(release) }));
  return id;
}

export async function addRecord(recordId: string, release: Omit<Release, 'id'>, status: 'owned' | 'wanted', condition: Condition, conditionNote = '') {
  const releaseId = await findOrCreateRelease(release);
  check(await sb().from('records').insert({ id: recordId, release_id: releaseId, status, condition, condition_note: conditionNote.slice(0, 300) }));
}

export async function addWanted(recordId: string, releaseId: string) {
  check(await sb().from('records').insert({ id: recordId, release_id: releaseId, status: 'wanted' }));
}

export async function updateProfile(userId: string, patch: Partial<Pick<Profile, 'name' | 'bio' | 'hometown' | 'favoriteRecordId'>>) {
  const row: Row = {};
  if (patch.name !== undefined) row.name = patch.name.trim() || 'Namnlös';
  if (patch.bio !== undefined) row.bio = patch.bio.replace(/\n/g, ' ');
  if (patch.hometown !== undefined) row.hometown = patch.hometown;
  if (patch.favoriteRecordId !== undefined) row.favorite_record_id = patch.favoriteRecordId;
  check(await sb().from('profiles').update(row).eq('id', userId));
}

export async function updatePrivacy(userId: string, p: Partial<Privacy>) {
  const row: Row = {};
  if (p.shareOwned !== undefined) row.share_owned = p.shareOwned;
  if (p.shareWanted !== undefined) row.share_wanted = p.shareWanted;
  if (p.shareValues !== undefined) row.share_values = p.shareValues;
  if (p.shareCondition !== undefined) row.share_condition = p.shareCondition;
  check(await sb().from('profiles').update(row).eq('id', userId));
}

export async function markSeen(friendId: string) {
  check(await sb().from('friend_views').upsert({ friend_id: friendId, last_seen_at: new Date().toISOString() }));
}

export async function createInvite(): Promise<{ id: string; code: string; validUntil: string }> {
  const { data } = check(await sb().rpc('create_invite'));
  const row = (Array.isArray(data) ? data[0] : data) as Row;
  return { id: row.invite_id, code: row.code, validUntil: row.valid_until };
}

export async function revokeInvite(id: string) {
  check(await sb().rpc('revoke_invite', { p_invite: id }));
}

export async function removeFriend(id: string) {
  check(await sb().rpc('remove_friend', { p_friend: id }));
}

/** Gör databasens felmeddelanden begripliga. */
export function friendlyError(e: unknown): string {
  const m = (e as { message?: string })?.message ?? String(e);
  if (/duplicate key|unique/i.test(m)) return 'Skivan finns redan i din samling eller önskelista.';
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Ingen kontakt med servern. Kontrollera internet och försök igen.';
  return m;
}
