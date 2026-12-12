// accept-invite: en vän skapar sitt konto från inbjudningslänken, utan mejl.
// POST { code, name, email, password } -> { ok: true }. Appen loggar sedan in med
// supabase.auth.signInWithPassword({ email, password }).
// Själva kontrollen av koden (en gång, 7 dagar, återkallad, max 5 vänner) görs av
// databastriggern på auth.users, så ingen kan gå runt den.
import { adminClient, cors, json } from '../_delat/admin.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Fel metod' }, 405);

  const b = await req.json().catch(() => ({}));
  const code = typeof b?.code === 'string' ? b.code.trim() : '';
  const name = typeof b?.name === 'string' ? b.name.trim().slice(0, 40) : '';
  const email = typeof b?.email === 'string' ? b.email.trim().toLowerCase() : '';
  const password = typeof b?.password === 'string' ? b.password : '';

  if (code.length < 16) return json({ error: 'Inbjudningslänken saknas eller är trasig' }, 400);
  if (!name) return json({ error: 'Skriv ditt namn' }, 400);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: 'Skriv en riktig e-postadress' }, 400);
  if (password.length < 8) return json({ error: 'Lösenordet behöver minst 8 tecken' }, 400);

  const admin = adminClient();
  const { error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { invite_code: code, name },
  });

  if (error) {
    const msg = (error.message ?? '').toLowerCase();
    if (msg.includes('already') || msg.includes('registered') || msg.includes('exists')) {
      return json({ error: 'Det finns redan ett konto med den e-posten. Logga in i stället.' }, 409);
    }
    return json({ error: 'Inbjudan är ogiltig, redan använd eller har gått ut' }, 400);
  }
  return json({ ok: true });
});
