-- Seed folio deposits on Posada Champaqui lodging stays (cuenta de estadía).

do $$
declare
  c_org constant uuid := 'a1000000-0000-4000-8000-000000000001';
begin
  if not exists (select 1 from public.organizations where id = c_org) then
    raise notice 'lodging folio seed skipped: org missing';
    return;
  end if;

  update public.lodging_stays
  set metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object(
    'deposit', 60000,
    'folio', jsonb_build_object('charges', '[]'::jsonb, 'payments', '[]'::jsonb)
  )
  where organization_id = c_org
    and guest_name = 'Lucía Gómez';

  update public.lodging_stays
  set metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object(
    'deposit', 80000,
    'folio', jsonb_build_object('charges', '[]'::jsonb, 'payments', '[]'::jsonb)
  )
  where organization_id = c_org
    and guest_name = 'María López';

  update public.lodging_stays
  set metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object(
    'deposit', 95000,
    'folio', jsonb_build_object('charges', '[]'::jsonb, 'payments', '[]'::jsonb)
  )
  where organization_id = c_org
    and guest_name = 'Diego Fernández';

  -- Enrich existing demo stays that already have contact metadata.
  update public.lodging_stays
  set metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object(
    'deposit', coalesce((metadata->>'deposit')::numeric, 45000),
    'folio', coalesce(metadata->'folio', jsonb_build_object('charges', '[]'::jsonb, 'payments', '[]'::jsonb))
  )
  where organization_id = c_org
    and id in (
      'a1000000-0000-4000-8000-000000000301',
      'a1000000-0000-4000-8000-000000000302',
      'a1000000-0000-4000-8000-000000000303'
    );
end $$;
