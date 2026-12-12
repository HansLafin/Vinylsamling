// delete-account: "Radera mitt konto". Tar bort den inloggades filer och konto.
// Kontot raderas i auth.users, och databasen tar då bort profil, skivor, fotorader,
// mässpåminnelser, besök och inbjudningar automatiskt (on delete cascade).
// Gemensam katalog (releases) och värderingar ligger kvar, de är inte personliga.
// Administratören kan inte radera sig själv här (då blir appen utan ägare).
import { adminClient, callerId, cors, json, removeUserFiles } from '../_delat/admin.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Fel metod' }, 405);

  const admin = adminClient();
  const uid = await callerId(req, admin);
  if (!uid) return json({ error: 'Du är inte inloggad' }, 401);

  const b = await req.json().catch(() => ({}));
  if (b?.confirm !== 'RADERA') return json({ error: 'Bekräftelse saknas' }, 400);

  const { data: p } = await admin.from('profiles').select('role').eq('id', uid).maybeSingle();
  if (p?.role === 'admin') {
    return json({ error: 'Administratörens konto kan inte raderas här' }, 403);
  }

  await removeUserFiles(admin, uid);
  const { error } = await admin.auth.admin.deleteUser(uid);
  if (error) return json({ error: 'Kunde inte radera kontot. Försök igen.' }, 500);
  return json({ ok: true });
});
