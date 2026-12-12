-- Vinylsamling – grundschema (bygg-prompt avsnitt 3, 4.5, 5 och 8)
-- Varje tabell har Row Level Security. Vänners data läses bara via
-- funktionen friend_records(), som följer varje persons integritetsval.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- ---------- Typer ----------
create type public.record_status as enum ('owned', 'wanted');
create type public.record_condition as enum ('mycket_bra', 'bra', 'daligt', 'inte_bedomt');
create type public.photo_kind as enum ('framsida', 'etikett', 'baksida', 'streckkod', 'deadwax_a', 'deadwax_b');

-- ---------- Tabeller ----------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  avatar_path text,
  bio text not null default '' check (char_length(bio) <= 80 and position(E'\n' in bio) = 0),
  hometown text not null default '' check (char_length(hometown) <= 60),
  favorite_record_id uuid,
  role text not null default 'member' check (role in ('admin', 'member')),
  share_owned boolean not null default true,
  share_wanted boolean not null default true,
  share_values boolean not null default false,
  share_condition boolean not null default true,
  disabled_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index profiles_one_admin on public.profiles (role) where role = 'admin';

create table public.invites (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null unique,
  created_by uuid references public.profiles (id) on delete cascade,
  for_role text not null default 'member' check (for_role in ('admin', 'member')),
  created_at timestamptz not null default now(),
  valid_until timestamptz not null default now() + interval '7 days',
  used_by uuid references auth.users (id) on delete set null,
  used_at timestamptz,
  revoked_at timestamptz
);

-- Gemensam katalog: en rad per pressning, delas av alla.
create table public.releases (
  id uuid primary key default gen_random_uuid(),
  discogs_release_id bigint unique,
  discogs_master_id bigint,
  mb_release_id uuid,
  mb_release_group_id uuid,
  spotify_album_id text,
  artist text not null check (char_length(artist) between 1 and 200),
  title text not null check (char_length(title) between 1 and 200),
  catalog_no text,
  matrix_a text,
  matrix_b text,
  country text,
  year smallint check (year between 1900 and 2100),
  label text,
  label_design text,
  barcode text,
  cover_url text,
  history text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Personens exemplar.
create table public.records (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  release_id uuid not null references public.releases (id) on delete restrict,
  status public.record_status not null,
  condition public.record_condition not null default 'inte_bedomt',
  condition_note text not null default '' check (char_length(condition_note) <= 300),
  -- Egna rättelser av pressningsfält, samma nycklar som EditableField i appen.
  overrides jsonb not null default '{}'::jsonb check (
    jsonb_typeof(overrides) = 'object'
    and (overrides - array['artist','title','catalogNo','matrixA','matrixB','country','year','label','labelDesign','barcode']) = '{}'::jsonb
  ),
  purchase_price_sek numeric(10, 2) check (purchase_price_sek >= 0),
  purchase_date date,
  purchase_place text check (char_length(purchase_place) <= 120),
  hidden_from_friends boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, release_id)
);

alter table public.profiles
  add constraint profiles_favorite_record_fk
  foreign key (favorite_record_id) references public.records (id) on delete set null;

-- Foton: alltid privata, bara ägaren.
create table public.photos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  record_id uuid not null references public.records (id) on delete cascade,
  kind public.photo_kind not null,
  storage_path text not null unique,
  created_at timestamptz not null default now(),
  check (storage_path like owner_id::text || '/%')
);

-- Värdering per pressning (delas av alla som har samma pressning).
create table public.valuations (
  release_id uuid primary key references public.releases (id) on delete cascade,
  preliminary_sek numeric(10, 0),
  market_sek numeric(10, 0),
  source text,
  basis text,
  period text,
  ecb_date date,
  checked_at timestamptz not null default now()
);

create table public.price_history (
  id bigint generated always as identity primary key,
  release_id uuid not null references public.releases (id) on delete cascade,
  date date not null,
  value_sek numeric(10, 0) not null,
  source text not null,
  kind text not null default 'sald',
  unique (release_id, date, source, kind)
);

create table public.stores (
  id uuid primary key default gen_random_uuid(),
  google_place_id text unique,
  name text not null,
  city text,
  address text,
  lat double precision,
  lng double precision,
  opening_hours jsonb,
  website text,
  phone text,
  updated_at timestamptz not null default now()
);

create table public.fairs (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  city text,
  venue text,
  lat double precision,
  lng double precision,
  starts_at timestamptz,
  ends_at timestamptz,
  url text,
  updated_at timestamptz not null default now()
);

create table public.fair_alerts (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  fair_id uuid not null references public.fairs (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, fair_id)
);

-- När jag senast tittade på en väns sida (grön prick "Nytt hos vänner").
create table public.friend_views (
  viewer_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  friend_id uuid not null references public.profiles (id) on delete cascade,
  last_seen_at timestamptz not null default now(),
  primary key (viewer_id, friend_id)
);

create table public.api_usage (
  service text not null,
  day date not null default current_date,
  calls integer not null default 0,
  primary key (service, day)
);

-- ---------- Index (främmande nycklar) ----------
create index on public.profiles (favorite_record_id);
create index on public.invites (created_by);
create index on public.invites (used_by);
create index on public.releases (discogs_master_id);
create index on public.releases (mb_release_group_id);
create index on public.records (release_id);
create index on public.photos (owner_id);
create index on public.photos (record_id);
create index on public.price_history (release_id, date);
create index on public.fair_alerts (fair_id);
create index on public.friend_views (friend_id);

-- ---------- Hjälpfunktioner ----------
create function private.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and disabled_at is null
  );
$$;

create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin' and disabled_at is null
  );
$$;

revoke all on function private.is_member(), private.is_admin() from public, anon;
grant execute on function private.is_member(), private.is_admin() to authenticated;

create function private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger releases_touch before update on public.releases
  for each row execute function private.touch_updated_at();
create trigger records_touch before update on public.records
  for each row execute function private.touch_updated_at();

-- Favoritskivan måste vara en egen skiva som man äger.
create function private.check_favorite() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.favorite_record_id is not null and not exists (
    select 1 from public.records
    where id = new.favorite_record_id and owner_id = new.id and status = 'owned'
  ) then
    raise exception 'Favoritskivan måste vara en skiva du äger';
  end if;
  return new;
end;
$$;

create trigger profiles_check_favorite before insert or update of favorite_record_id on public.profiles
  for each row execute function private.check_favorite();

-- ---------- Row Level Security ----------
alter table public.profiles enable row level security;
alter table public.invites enable row level security;
alter table public.releases enable row level security;
alter table public.records enable row level security;
alter table public.photos enable row level security;
alter table public.valuations enable row level security;
alter table public.price_history enable row level security;
alter table public.stores enable row level security;
alter table public.fairs enable row level security;
alter table public.fair_alerts enable row level security;
alter table public.friend_views enable row level security;
alter table public.api_usage enable row level security;

-- Utloggade (anon) får ingenting alls.
revoke all on all tables in schema public from anon;

-- profiles: alla aktiva medlemmar ser varandras profiler. Bara egen rad kan ändras,
-- och bara de kolumner som personen själv får ändra (inte roll eller avstängning).
create policy "Medlemmar ser aktiva profiler" on public.profiles
  for select to authenticated
  using (private.is_member() and disabled_at is null);
create policy "Ändra egen profil" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()) and private.is_member())
  with check (id = (select auth.uid()));
revoke insert, update, delete on public.profiles from authenticated;
grant update (name, avatar_path, bio, hometown, favorite_record_id,
              share_owned, share_wanted, share_values, share_condition)
  on public.profiles to authenticated;

-- invites: bara administratören ser dem. Skapas och återkallas via funktioner.
create policy "Admin ser inbjudningar" on public.invites
  for select to authenticated
  using (private.is_admin());
revoke insert, update, delete on public.invites from authenticated;

-- releases: gemensam katalog. Medlemmar läser och lägger till; ändras bara av servern.
create policy "Medlemmar läser katalogen" on public.releases
  for select to authenticated
  using (private.is_member());
create policy "Medlemmar lägger till pressning" on public.releases
  for insert to authenticated
  with check (private.is_member());
revoke update, delete on public.releases from authenticated;

-- records: bara ägaren läser och ändrar direkt. Vänner läser via friend_records().
create policy "Ägaren läser sina skivor" on public.records
  for select to authenticated
  using (owner_id = (select auth.uid()) and private.is_member());
create policy "Ägaren lägger till skivor" on public.records
  for insert to authenticated
  with check (owner_id = (select auth.uid()) and private.is_member());
create policy "Ägaren ändrar sina skivor" on public.records
  for update to authenticated
  using (owner_id = (select auth.uid()) and private.is_member())
  with check (owner_id = (select auth.uid()));
create policy "Ägaren tar bort sina skivor" on public.records
  for delete to authenticated
  using (owner_id = (select auth.uid()) and private.is_member());

-- photos: alltid privata.
create policy "Ägaren läser sina foton" on public.photos
  for select to authenticated
  using (owner_id = (select auth.uid()) and private.is_member());
create policy "Ägaren lägger till foton" on public.photos
  for insert to authenticated
  with check (
    owner_id = (select auth.uid()) and private.is_member()
    and exists (select 1 from public.records r where r.id = record_id and r.owner_id = (select auth.uid()))
  );
create policy "Ägaren tar bort foton" on public.photos
  for delete to authenticated
  using (owner_id = (select auth.uid()) and private.is_member());
revoke update on public.photos from authenticated;

-- valuations och price_history: bara för pressningar man själv har.
-- Vänners värden syns via friend_records() om vännen delar värden.
create policy "Värde för egna pressningar" on public.valuations
  for select to authenticated
  using (private.is_member() and exists (
    select 1 from public.records r
    where r.release_id = valuations.release_id and r.owner_id = (select auth.uid())
  ));
create policy "Prishistorik för egna pressningar" on public.price_history
  for select to authenticated
  using (private.is_member() and exists (
    select 1 from public.records r
    where r.release_id = price_history.release_id and r.owner_id = (select auth.uid())
  ));
revoke insert, update, delete on public.valuations, public.price_history from authenticated;

-- stores och fairs: gemensamma, bara läsning för medlemmar.
create policy "Medlemmar läser butiker" on public.stores
  for select to authenticated using (private.is_member());
create policy "Medlemmar läser mässor" on public.fairs
  for select to authenticated using (private.is_member());
revoke insert, update, delete on public.stores, public.fairs from authenticated;

-- fair_alerts och friend_views: bara egna rader.
create policy "Egna mässpåminnelser" on public.fair_alerts
  for all to authenticated
  using (user_id = (select auth.uid()) and private.is_member())
  with check (user_id = (select auth.uid()) and private.is_member());
create policy "Egna besök hos vänner" on public.friend_views
  for all to authenticated
  using (viewer_id = (select auth.uid()) and private.is_member())
  with check (viewer_id = (select auth.uid()) and private.is_member());

-- api_usage: bara administratören läser; servern skriver.
create policy "Admin läser anropsräknare" on public.api_usage
  for select to authenticated using (private.is_admin());
revoke insert, update, delete on public.api_usage from authenticated;
