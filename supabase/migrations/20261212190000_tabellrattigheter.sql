-- Detta Supabase-projekt ger inte längre automatiskt rättigheter till nya tabeller
-- (anon/authenticated får bara REFERENCES/TRIGGER/TRUNCATE). Ge därför uttryckligen
-- de rättigheter som appen behöver. RLS-policyerna bestämmer sedan vilka rader som syns.

grant select on public.profiles to authenticated;              -- update(kolumner) finns redan
grant select on public.invites to authenticated;               -- policy: bara admin
grant select, insert on public.releases to authenticated;
grant select, insert, update, delete on public.records to authenticated;
grant select, insert, delete on public.photos to authenticated;
grant select on public.valuations, public.price_history to authenticated;
grant select on public.stores, public.fairs to authenticated;
grant select, insert, update, delete on public.fair_alerts, public.friend_views to authenticated;
grant select on public.api_usage to authenticated;             -- policy: bara admin

-- Serverfunktioner (värdering, butiker, mässor, anropsräknare, radering) kör som service_role.
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
