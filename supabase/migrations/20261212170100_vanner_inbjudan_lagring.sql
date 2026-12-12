-- Vinylsamling – vänners data, inbjudningar, registrering och fotolagring

-- ---------- Vänners skivor enligt deras integritetsval (avsnitt 4.5) ----------
-- Returnerar aldrig: egna skivor, skivor markerade "Dölj för vänner", Äger/Önskelista
-- som vännen inte delar, skick om vännen inte delar skick, värde om vännen inte
-- delar värden, köpinfo eller foton.
create function public.friend_records(p_friend uuid default null)
returns table (
  id uuid,
  owner_id uuid,
  release_id uuid,
  status public.record_status,
  condition public.record_condition,
  condition_note text,
  overrides jsonb,
  created_at timestamptz,
  value_sek numeric
)
language sql stable security definer set search_path = '' as $$
  select
    r.id, r.owner_id, r.release_id, r.status,
    case when p.share_condition then r.condition end,
    case when p.share_condition then r.condition_note end,
    r.overrides, r.created_at,
    case when p.share_values then coalesce(v.market_sek, v.preliminary_sek) end
  from public.records r
  join public.profiles p on p.id = r.owner_id
  left join public.valuations v on v.release_id = r.release_id
  where private.is_member()
    and r.owner_id <> (select auth.uid())
    and p.disabled_at is null
    and not r.hidden_from_friends
    and ((r.status = 'owned' and p.share_owned) or (r.status = 'wanted' and p.share_wanted))
    and (p_friend is null or r.owner_id = p_friend);
$$;

-- ---------- Inbjudningar (avsnitt 3) ----------
-- Koden visas bara en gång, när den skapas. I databasen sparas bara en hash.
create function public.create_invite()
returns table (invite_id uuid, code text, valid_until timestamptz)
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_code text;
  v_used int;
begin
  if not private.is_admin() then
    raise exception 'Bara administratören kan bjuda in';
  end if;
  -- Lås så att två samtidiga anrop inte kan passera gränsen.
  perform pg_advisory_xact_lock(hashtext('vinylsamling.invites'));
  select
    (select count(*) from public.profiles where role = 'member' and disabled_at is null)
    + (select count(*) from public.invites i
        where i.for_role = 'member' and i.used_at is null and i.revoked_at is null and i.valid_until > now())
  into v_used;
  if v_used >= 5 then
    raise exception 'Max 5 vänner (räknat med obesvarade inbjudningar)';
  end if;
  v_code := translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/', '-_');
  return query
    insert into public.invites (code_hash, created_by, for_role)
    values (encode(extensions.digest(v_code, 'sha256'), 'hex'), (select auth.uid()), 'member')
    returning invites.id, v_code, invites.valid_until;
end;
$$;

create function public.revoke_invite(p_invite uuid)
returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'Bara administratören kan återkalla inbjudningar';
  end if;
  update public.invites set revoked_at = now()
  where id = p_invite and used_at is null and revoked_at is null;
end;
$$;

-- Ta bort vän: tillgången försvinner direkt (alla policyer kräver aktiv medlem).
-- Själva raderingen av konto och data görs efter bekräftelse av en serverfunktion.
create function public.remove_friend(p_friend uuid)
returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'Bara administratören kan ta bort vänner';
  end if;
  update public.profiles set disabled_at = now()
  where id = p_friend and role = 'member' and disabled_at is null;
end;
$$;

-- Hur många vänplatser som är kvar (för gråa "Bjud in vän"-knappen).
create function public.invite_slots_left()
returns integer
language sql stable security definer set search_path = '' as $$
  select case when private.is_admin() then greatest(0, 5
    - (select count(*) from public.profiles where role = 'member' and disabled_at is null)
    - (select count(*) from public.invites i
        where i.for_role = 'member' and i.used_at is null and i.revoked_at is null and i.valid_until > now())
  )::int end;
$$;

revoke all on function public.friend_records(uuid), public.create_invite(), public.revoke_invite(uuid),
  public.remove_friend(uuid), public.invite_slots_left() from public, anon;
grant execute on function public.friend_records(uuid), public.create_invite(), public.revoke_invite(uuid),
  public.remove_friend(uuid), public.invite_slots_left() to authenticated;

-- ---------- Registrering: bara med giltig inbjudan ----------
-- Appen skickar koden i signInWithOtp({ options: { data: { invite_code, name } } }).
-- Utan giltig kod stoppas kontot redan i databasen, så det finns inget öppet
-- registreringsformulär även om någon anropar API:et direkt.
create function private.handle_new_user()
returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_code text := new.raw_user_meta_data ->> 'invite_code';
  v_invite public.invites%rowtype;
  v_name text;
begin
  if v_code is null or char_length(v_code) < 16 then
    raise exception 'Du behöver en inbjudningslänk';
  end if;

  perform pg_advisory_xact_lock(hashtext('vinylsamling.invites'));
  select * into v_invite from public.invites
  where code_hash = encode(extensions.digest(v_code, 'sha256'), 'hex')
  for update;

  if not found or v_invite.used_at is not null or v_invite.revoked_at is not null
     or v_invite.valid_until < now() then
    raise exception 'Inbjudan är ogiltig, redan använd eller har gått ut';
  end if;

  if v_invite.for_role = 'member'
     and (select count(*) from public.profiles where role = 'member' and disabled_at is null) >= 5 then
    raise exception 'Max 5 vänner';
  end if;

  update public.invites set used_by = new.id, used_at = now() where id = v_invite.id;

  v_name := coalesce(nullif(btrim(new.raw_user_meta_data ->> 'name'), ''), split_part(new.email, '@', 1), 'Ny vän');
  insert into public.profiles (id, name, role)
  values (new.id, left(v_name, 40), v_invite.for_role);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------- Lagring ----------
-- photos: privat, bara ägaren (mapp = användarens id). Visas med kortlivade signerade länkar.
-- avatars: privat bucket, men alla aktiva medlemmar får läsa profilbilder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('photos', 'photos', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']),
  ('avatars', 'avatars', false, 2097152, array['image/jpeg', 'image/png', 'image/webp']);

create policy "Foton: ägaren läser" on storage.objects
  for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text and private.is_member());
create policy "Foton: ägaren laddar upp" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text and private.is_member());
create policy "Foton: ägaren ersätter" on storage.objects
  for update to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text and private.is_member())
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Foton: ägaren tar bort" on storage.objects
  for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text and private.is_member());

create policy "Profilbilder: medlemmar läser" on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars' and private.is_member());
create policy "Profilbilder: egen uppladdning" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text and private.is_member());
create policy "Profilbilder: egen ändring" on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text and private.is_member())
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Profilbilder: egen borttagning" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text and private.is_member());
