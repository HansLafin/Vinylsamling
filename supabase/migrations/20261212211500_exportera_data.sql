-- "Exportera min data": all egen data som JSON. Körs med den inloggades rättigheter
-- (security invoker), så RLS avgör vad som kommer med – bara egna rader.
create function public.export_my_data()
returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'exporterad', now(),
    'profil', (select to_jsonb(p) - 'disabled_at' from public.profiles p where p.id = (select auth.uid())),
    'skivor', coalesce((
      select jsonb_agg(jsonb_build_object(
        'status', r.status, 'skick', r.condition, 'skickkommentar', r.condition_note,
        'artist', coalesce(r.overrides ->> 'artist', rel.artist),
        'titel', coalesce(r.overrides ->> 'title', rel.title),
        'katalognummer', coalesce(r.overrides ->> 'catalogNo', rel.catalog_no),
        'matris_a', coalesce(r.overrides ->> 'matrixA', rel.matrix_a),
        'matris_b', coalesce(r.overrides ->> 'matrixB', rel.matrix_b),
        'land', coalesce(r.overrides ->> 'country', rel.country),
        'år', coalesce(r.overrides ->> 'year', rel.year::text),
        'skivbolag', coalesce(r.overrides ->> 'label', rel.label),
        'etikett', coalesce(r.overrides ->> 'labelDesign', rel.label_design),
        'streckkod', coalesce(r.overrides ->> 'barcode', rel.barcode),
        'discogs_release_id', rel.discogs_release_id,
        'köppris_sek', r.purchase_price_sek, 'köpdatum', r.purchase_date, 'köpställe', r.purchase_place,
        'dold_för_vänner', r.hidden_from_friends, 'tillagd', r.created_at,
        'värde_sek', coalesce(v.market_sek, v.preliminary_sek)
      ) order by r.created_at)
      from public.records r
      join public.releases rel on rel.id = r.release_id
      left join public.valuations v on v.release_id = r.release_id
      where r.owner_id = (select auth.uid())
    ), '[]'::jsonb),
    'foton', coalesce((
      select jsonb_agg(jsonb_build_object('skiva', ph.record_id, 'typ', ph.kind, 'fil', ph.storage_path))
      from public.photos ph where ph.owner_id = (select auth.uid())
    ), '[]'::jsonb),
    'mässpåminnelser', coalesce((
      select jsonb_agg(f.name) from public.fair_alerts fa join public.fairs f on f.id = fa.fair_id
      where fa.user_id = (select auth.uid())
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;
