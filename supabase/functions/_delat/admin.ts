// Gemensamt för serverfunktionerna. Körs bara på Supabase, aldrig i webbläsaren.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

export const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

function adminKey(): string {
  const keys = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (keys) {
    try {
      const k = JSON.parse(keys)['default'];
      if (k) return k;
    } catch { /* använd reserven nedan */ }
  }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
}

export function adminClient(): SupabaseClient {
  return createClient(Deno.env.get('SUPABASE_URL')!, adminKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Den inloggade användarens id utifrån Authorization-huvudet, eller null. */
export async function callerId(req: Request, admin: SupabaseClient): Promise<string | null> {
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const { data, error } = await admin.auth.getUser(token);
  return error || !data?.user ? null : data.user.id;
}

/** Tar bort personens filer i photos/ och avatars/ (mapp = användarens id). */
export async function removeUserFiles(admin: SupabaseClient, userId: string): Promise<void> {
  for (const bucket of ['photos', 'avatars']) {
    for (;;) {
      const { data } = await admin.storage.from(bucket).list(userId, { limit: 100 });
      if (!data || data.length === 0) break;
      await admin.storage.from(bucket).remove(data.map((f) => `${userId}/${f.name}`));
      if (data.length < 100) break;
    }
  }
}
