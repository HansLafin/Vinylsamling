-- RLS- och inbjudningstester för Vinylsamling.
-- Körs som ett enda block som alltid avslutas med ett avsiktligt fel, så att
-- ALLT rullas tillbaka och inget testdata blir kvar. Felmeddelandet är rapporten.
-- Rapporten ska sluta med "FEL: 0".
do $test$
declare
  rep text[] := '{}';
  fails int := 0;
  a uuid := gen_random_uuid();   -- Hans (admin)
  b uuid := gen_random_uuid();   -- vän
  c uuid := gen_random_uuid();
  r1 uuid; r2 uuid; r3 uuid; rec1 uuid; rec2 uuid; rec3 uuid;
  code1 text; code2 text; code3 text; inv2 uuid; inv3 uuid;
  n int; v numeric; cond text; ok boolean; i int;
begin
  -- Hjälp: lägg till en användare i auth.users (som Supabase Auth gör vid registrering)
  -- och växla roll med set_config('role'/'request.jwt.claims').

  -- T1: registrering utan inbjudan stoppas
  begin
    insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, raw_app_meta_data, created_at, updated_at)
    values (c, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'x@test.invalid', '{}', '{}', now(), now());
    rep := rep || 'FEL T1 registrering utan inbjudan gick igenom'; fails := fails + 1;
  exception when others then rep := rep || ('OK T1 utan inbjudan stoppas: ' || sqlerrm); end;

  -- T2: admin-inbjudan (engångskod) ger administratör
  insert into public.invites (code_hash, for_role) values (encode(extensions.digest('TEST-ADMIN-KOD-1234567890', 'sha256'), 'hex'), 'admin');
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, raw_app_meta_data, created_at, updated_at)
  values (a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'hans@test.invalid',
          '{"invite_code":"TEST-ADMIN-KOD-1234567890","name":"Hans"}', '{}', now(), now());
  select count(*) into n from public.profiles where id = a and role = 'admin';
  if n = 1 then rep := rep || 'OK T2 admin skapad via engångskod'::text; else rep := rep || 'FEL T2'::text; fails := fails + 1; end if;

  -- T3: samma kod en gång till stoppas
  begin
    insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, raw_app_meta_data, created_at, updated_at)
    values (c, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'x@test.invalid',
            '{"invite_code":"TEST-ADMIN-KOD-1234567890"}', '{}', now(), now());
    rep := rep || 'FEL T3 kod kunde återanvändas'::text; fails := fails + 1;
  exception when others then rep := rep || ('OK T3 återanvänd kod stoppas: ' || sqlerrm); end;

  -- Som Hans: skapa inbjudningar
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  select code into code1 from public.create_invite();
  select invite_id, code into inv2, code2 from public.create_invite();
  select invite_id, code into inv3, code3 from public.create_invite();
  perform public.revoke_invite(inv3);
  perform set_config('role', 'postgres', true);
  update public.invites set valid_until = now() - interval '1 minute' where id = inv2;  -- simulera 7 dagar senare

  -- T4: vän registrerar sig med giltig länk
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, raw_app_meta_data, created_at, updated_at)
  values (b, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'kalle@test.invalid',
          json_build_object('invite_code', code1, 'name', 'Kalle')::jsonb, '{}', now(), now());
  select count(*) into n from public.profiles where id = b and role = 'member';
  if n = 1 then rep := rep || 'OK T4 vän registrerad via inbjudan'::text; else rep := rep || 'FEL T4'::text; fails := fails + 1; end if;

  -- T5–T7: återanvänd, utgången och återkallad länk stoppas
  begin
    insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, raw_app_meta_data, created_at, updated_at)
    values (c, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'x@test.invalid', json_build_object('invite_code', code1)::jsonb, '{}', now(), now());
    rep := rep || 'FEL T5'::text; fails := fails + 1;
  exception when others then rep := rep || 'OK T5 använd länk stoppas'::text; end;
  begin
    insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, raw_app_meta_data, created_at, updated_at)
    values (c, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'x@test.invalid', json_build_object('invite_code', code2)::jsonb, '{}', now(), now());
    rep := rep || 'FEL T6'::text; fails := fails + 1;
  exception when others then rep := rep || 'OK T6 utgången länk (7 dagar) stoppas'::text; end;
  begin
    insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, raw_app_meta_data, created_at, updated_at)
    values (c, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'x@test.invalid', json_build_object('invite_code', code3)::jsonb, '{}', now(), now());
    rep := rep || 'FEL T7'::text; fails := fails + 1;
  exception when others then rep := rep || 'OK T7 återkallad länk stoppas'::text; end;

  -- Testdata som Hans
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  insert into public.releases (artist, title, country, year) values ('Kent', 'Isola', 'Sverige', 1997) returning id into r1;
  insert into public.releases (artist, title) values ('Dold Artist', 'Hemlig') returning id into r2;
  insert into public.releases (artist, title) values ('Önskad', 'Skiva') returning id into r3;
  insert into public.records (release_id, status, condition, purchase_price_sek) values (r1, 'owned', 'bra', 150) returning id into rec1;
  insert into public.records (release_id, status, hidden_from_friends) values (r2, 'owned', true) returning id into rec2;
  insert into public.records (release_id, status) values (r3, 'wanted') returning id into rec3;
  insert into public.photos (record_id, kind, storage_path) values (rec1, 'etikett', a::text || '/etikett.jpg');
  perform set_config('role', 'postgres', true);
  insert into public.valuations (release_id, market_sek) values (r1, 500);
  insert into storage.objects (bucket_id, name, owner_id) values ('photos', a::text || '/etikett.jpg', a::text);

  -- Som vännen Kalle
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);

  select count(*) into n from public.records;
  if n = 0 then rep := rep || 'OK T8 vän läser inga av Hans skivor direkt'::text; else rep := rep || ('FEL T8 ' || n); fails := fails + 1; end if;

  update public.records set condition = 'daligt' where owner_id = a; get diagnostics n = row_count;
  if n = 0 then rep := rep || 'OK T9 vän kan inte ändra Hans skivor'::text; else rep := rep || 'FEL T9'::text; fails := fails + 1; end if;

  delete from public.records where owner_id = a; get diagnostics n = row_count;
  if n = 0 then rep := rep || 'OK T10 vän kan inte ta bort Hans skivor'::text; else rep := rep || 'FEL T10'::text; fails := fails + 1; end if;

  begin
    insert into public.records (owner_id, release_id, status) values (a, r1, 'wanted');
    rep := rep || 'FEL T11 vän kunde lägga skiva i Hans samling'::text; fails := fails + 1;
  exception when others then rep := rep || 'OK T11 vän kan inte lägga till i Hans samling'::text; end;

  select count(*), max(value_sek), max(condition::text) filter (where id = rec1) into n, v, cond from public.friend_records(a);
  if n = 2 and v is null and cond = 'bra' then rep := rep || 'OK T12 standard: Äger+Önskelista syns, dold skiva och värde syns inte, skick syns'::text;
  else rep := rep || format('FEL T12 n=%s v=%s cond=%s', n, v, cond); fails := fails + 1; end if;

  select count(*) into n from public.friend_records(a) where id = rec2;
  if n = 0 then rep := rep || 'OK T13 "Dölj för vänner" respekteras'::text; else rep := rep || 'FEL T13'::text; fails := fails + 1; end if;

  select count(*) into n from public.photos;
  select count(*) + n into n from storage.objects where bucket_id = 'photos';
  if n = 0 then rep := rep || 'OK T14 vän ser inga foton (tabell eller fil)'::text; else rep := rep || 'FEL T14'::text; fails := fails + 1; end if;

  select count(*) into n from public.valuations;
  if n = 0 then rep := rep || 'OK T15 vän läser inte Hans värden direkt'::text; else rep := rep || 'FEL T15'::text; fails := fails + 1; end if;

  update public.profiles set name = 'Hackad' where id = a; get diagnostics n = row_count;
  if n = 0 then rep := rep || 'OK T16 vän kan inte ändra Hans profil'::text; else rep := rep || 'FEL T16'::text; fails := fails + 1; end if;

  begin
    update public.profiles set role = 'admin' where id = b;
    rep := rep || 'FEL T17 vän kunde göra sig till admin'::text; fails := fails + 1;
  exception when others then rep := rep || 'OK T17 vän kan inte ändra sin roll'::text; end;

  begin
    update public.profiles set favorite_record_id = rec1 where id = b;
    rep := rep || 'FEL T18'::text; fails := fails + 1;
  exception when others then rep := rep || 'OK T18 favoritskiva måste vara egen'::text; end;

  begin
    insert into public.photos (record_id, kind, storage_path) values (rec1, 'etikett', b::text || '/x.jpg');
    rep := rep || 'FEL T19'::text; fails := fails + 1;
  exception when others then rep := rep || 'OK T19 vän kan inte koppla foto till Hans skiva'::text; end;

  select count(*) into n from public.invites;
  begin
    perform public.create_invite();
    rep := rep || 'FEL T20 vän kunde bjuda in'::text; fails := fails + 1;
  exception when others then
    if n = 0 then rep := rep || 'OK T20 vän ser inte och kan inte skapa inbjudningar'::text; else rep := rep || 'FEL T20 ser inbjudningar'::text; fails := fails + 1; end if;
  end;

  -- Utloggad (anon)
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  ok := false;
  begin perform count(*) from public.records; exception when others then ok := true; end;
  begin perform count(*) from public.profiles; ok := false; exception when others then null; end;
  begin perform public.friend_records(null); ok := false; exception when others then null; end;
  if ok then rep := rep || 'OK T21 utloggad kommer inte åt skivor, profiler eller vänfunktion'::text; else rep := rep || 'FEL T21'::text; fails := fails + 1; end if;

  -- Hans ändrar integritetsval
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  update public.profiles set share_values = true, share_condition = false, share_wanted = false where id = a;
  select count(*) into n from public.records;
  if n = 3 then rep := rep || 'OK T22 Hans ser alla sina egna skivor'::text; else rep := rep || 'FEL T22'::text; fails := fails + 1; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  select count(*), max(value_sek), max(condition::text) into n, v, cond from public.friend_records(a);
  if n = 1 and v = 500 and cond is null then rep := rep || 'OK T23 dela värden på, skick av, önskelista av: följs'::text;
  else rep := rep || format('FEL T23 n=%s v=%s cond=%s', n, v, cond); fails := fails + 1; end if;

  -- Max 5 vänner: Kalle + 4 nya inbjudningar = 5, den sjätte stoppas
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  for i in 1..4 loop perform public.create_invite(); end loop;
  select public.invite_slots_left() into n;
  begin
    perform public.create_invite();
    rep := rep || 'FEL T24 sjätte vän kunde bjudas in'::text; fails := fails + 1;
  exception when others then
    if n = 0 then rep := rep || 'OK T24 max 5 vänner, knappen grå (0 platser kvar)'::text; else rep := rep || 'FEL T24 platser=' || n; fails := fails + 1; end if;
  end;

  -- Ta bort vän: tillgången försvinner direkt
  perform public.remove_friend(b);
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  select count(*) into n from public.profiles;
  select count(*) + n into n from public.friend_records(null);
  select count(*) + n into n from public.releases;
  if n = 0 then rep := rep || 'OK T25 borttagen vän ser ingenting direkt'::text; else rep := rep || 'FEL T25 ' || n; fails := fails + 1; end if;

  perform set_config('role', 'postgres', true);
  raise exception E'TESTRAPPORT (allt rullas tillbaka)\n%\nFEL: %', array_to_string(rep, E'\n'), fails;
end
$test$;
