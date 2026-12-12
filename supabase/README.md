# Supabase – databas för Vinylsamling

Projekt: **MyVinylWorld** (`hcknbiqjnguffnfmsbcn`, gratisplan, eu-west-1).
Migrationerna i `migrations/` är redan inlagda i projektet.

## Innehåll
- `20261212170000_grund_schema.sql` – tabeller enligt bygg-prompten avsnitt 5, RLS på varje tabell.
- `20261212170100_vanner_inbjudan_lagring.sql` – `friend_records()`, inbjudningar, registreringsspärr, lagring.
- `tests/rls_test.sql` – 25 tester av RLS och inbjudningar. Kör i SQL-editorn; slutar alltid
  med ett avsiktligt fel som är rapporten, så allt rullas tillbaka. Ska sluta med `FEL: 0`.
- `tests/lokal/supabase_stub.sql` – minimal Supabase-miljö (roller, auth.uid, storage) för att köra
  migrationer + test i en vanlig lokal Postgres 16. 12 dec 2026: 25 av 25 OK lokalt.
  Ej ännu kört i det riktiga Supabase-projektet (kräver godkännande i Supabase-anslutningen).

## Hur appen använder databasen
- **Egna skivor:** `from('records')` (RLS ger bara egna rader).
- **Vänners skivor:** `rpc('friend_records', { p_friend })`. Följer "Vad vänner ser":
  dolda skivor, Äger/Önskelista som inte delas, skick (null) och värde (null) filtreras i databasen.
  Matchar `visibleRecords` i `src/lib/selectors.ts` (null skick = visa som "inte bedömt").
- **Katalog:** `releases` läses av alla medlemmar; medlemmar kan lägga till, bara servern ändrar.
  Egna rättelser sparas i `records.overrides` med samma nycklar som `EditableField`.
- **Värden:** `valuations`/`price_history` syns bara för pressningar man själv har. Skrivs av servern.
- **Foton:** bucket `photos` (privat, mapp = användarens id), bara ägaren. Visa med signerade länkar.
- **Profilbilder:** bucket `avatars` (privat), alla aktiva medlemmar kan läsa.

## Konton och inbjudan
- Inget öppet registreringsformulär: en trigger på `auth.users` stoppar alla konton utan giltig kod.
- Appen skickar koden vid inloggning med e-postlänk:
  `signInWithOtp({ email, options: { data: { invite_code, name } } })`.
- `rpc('create_invite')` (bara admin) ger koden en gång; i databasen sparas bara en hash.
  En gång, 7 dagar, max 5 vänner inklusive obesvarade inbjudningar. `revoke_invite`, `invite_slots_left`.
- `rpc('remove_friend')` stänger av vännen direkt. Radering av konto/data görs senare av en serverfunktion.
- **Första kontot (Hans, admin)** skapas med en engångs-admin-kod som läggs in när inloggningssidan finns.

## Serverfunktioner (Edge Functions, verify_jwt av – de kontrollerar själva)
Anropas med `supabase.functions.invoke(namn, { body })`. Inloggad användares token skickas automatiskt.
- `accept-invite` – `{ code, name, email, password }`. Skapar vännens konto direkt (bekräftad e-post,
  inget mejl). Koden kontrolleras av triggern. Därefter `signInWithPassword`.
- `delete-account` – `{ confirm: "RADERA" }`. Raderar den inloggades filer och konto (cascade).
  Administratören kan inte radera sig själv här.
- `delete-friend` – `{ friend_id, confirm: "RADERA" }`. Bara admin, och bara efter `rpc('remove_friend')`.
- `rpc('export_my_data')` – all egen data som JSON (RLS, bara egna rader). CSV görs i appen.

## Inloggning
E-post + lösenord (`signInWithPassword`) i appen. Mejllänk finns kvar som reserv men begränsas av
Supabase inbyggda mejl (bara teammedlemmar, få mejl per timme).

## Kvar innan live
- Egen SMTP (Supabase standard-e-post skickar bara till teammedlemmar, max några mejl i timmen).
- Passkeys (Face ID): slås på under Authentication → Passkeys när appens domän finns. Experimentellt i supabase-js.
- Site URL och Redirect URLs för Vercel-domänen.
- Gratisplanen pausar efter 7 dagar utan aktivitet.
