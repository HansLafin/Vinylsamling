// delete-friend: administratören raderar en vän helt, efter att vännen tagits bort
// med rpc('remove_friend') (tillgången stängs då direkt) och administratören bekräftat.
// POST { friend_id, confirm: "RADERA" }
import { adminClient, callerId, cors, json, removeUserFiles } from '../_delat/admin.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Fel metod' }, 405);

  const admin = adminClient();
  const uid = await callerId(req, admin);
  if (!uid) return json({ error: 'Du är inte inloggad' }, 401);

  const { data: me } = await admin.from('profiles').select('role, disabled_at').eq('id', uid).maybeSingle();
  if (me?.role !== 'admin' || me?.disabled_at) return json({ error: 'Bara administratören kan radera vänner' }, 403);

  const b = await req.json().catch(() => ({}));
  const friendId = typeof b?.friend_id === 'string' ? b.friend_id : '';
  if (b?.confirm !== 'RADERA' || !friendId) return json({ error: 'Bekräftelse saknas' }, 400);

  const { data: f } = await admin.from('profiles').select('role, disabled_at').eq('id', friendId).maybeSingle();
  if (!f || f.role !== 'member') return json({ error: 'Hittade ingen sådan vän' }, 404);
  if (!f.disabled_at) return json({ error: 'Ta bort vännen först, sedan kan datan raderas' }, 409);

  await removeUserFiles(admin, friendId);
  const { error } = await admin.auth.admin.deleteUser(friendId);
  if (error) return json({ error: 'Kunde inte radera vännen. Försök igen.' }, 500);
  return json({ ok: true });
});
