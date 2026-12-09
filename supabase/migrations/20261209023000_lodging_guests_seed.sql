-- Seed lodging guest directory contacts + stay contact metadata for Posada Champaqui.

do $$
declare
  c_org constant uuid := 'a1000000-0000-4000-8000-000000000001';
  c_center constant uuid := 'a1000000-0000-4000-8000-000000000002';
  c_unit_hab constant uuid := 'a1000000-0000-4000-8000-000000000201';
  c_unit_cab constant uuid := 'a1000000-0000-4000-8000-000000000202';

  c_contact_lucia constant uuid := 'a1000000-0000-4000-8000-000000000106';
  c_contact_maria_l constant uuid := 'a1000000-0000-4000-8000-000000000107';
  c_contact_diego_f constant uuid := 'a1000000-0000-4000-8000-000000000108';

  c_stay_lucia constant uuid := 'a1000000-0000-4000-8000-000000000306';
  c_stay_maria_l constant uuid := 'a1000000-0000-4000-8000-000000000307';
  c_stay_diego_f constant uuid := 'a1000000-0000-4000-8000-000000000308';
begin
  if not exists (select 1 from public.organizations where id = c_org) then
    raise notice 'lodging guests seed skipped: org missing';
    return;
  end if;
  if not exists (
    select 1 from public.lodging_units where id in (c_unit_hab, c_unit_cab) and organization_id = c_org
  ) then
    raise notice 'lodging guests seed skipped: units missing';
    return;
  end if;

  insert into public.contacts (
    id, organization_id, business_center_id, channel, external_contact_id,
    phone_number, display_name, lead_status, guest_profile, first_seen_at, last_seen_at
  )
  values
    (
      c_contact_lucia, c_org, c_center, 'manual', 'lodging:lucía gómez',
      '+54 351 555-0124', 'Lucía Gómez', 'active',
      '{"source":"lodging","document":"DNI 31.442.118","email":"lucia.gomez@gmail.com","preferencias":"Cama king · llegada tarde","prefs":"Cama king · llegada tarde","stays":1}'::jsonb,
      now(), now()
    ),
    (
      c_contact_maria_l, c_org, c_center, 'manual', 'lodging:maría lópez',
      '+54 351 555-0173', 'María López', 'active',
      '{"source":"lodging","document":"DNI 28.667.540","email":"marialopez@outlook.com","preferencias":"Habitación quieta · cuna","prefs":"Habitación quieta · cuna","stays":1}'::jsonb,
      now(), now()
    ),
    (
      c_contact_diego_f, c_org, c_center, 'manual', 'lodging:diego fernández',
      '+54 9 3546 442211', 'Diego Fernández', 'active',
      '{"source":"lodging","document":"DNI 30.118.225","email":"diegof@gmail.com","preferencias":"Parrilla · late checkout","prefs":"Parrilla · late checkout","stays":1}'::jsonb,
      now(), now()
    )
  on conflict (id) do update
  set
    phone_number = excluded.phone_number,
    display_name = excluded.display_name,
    guest_profile = excluded.guest_profile,
    last_seen_at = now();

  -- Enrich existing demo stays with contact metadata when present.
  update public.lodging_stays
  set metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object(
    'phone', '+5493515550103',
    'email', 'lucia.fernandez@example.com',
    'document', 'DNI 29.110.442'
  )
  where id = 'a1000000-0000-4000-8000-000000000302'
    and organization_id = c_org;

  update public.lodging_stays
  set metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object(
    'phone', '+5493515550101',
    'email', 'maria.gonzalez@example.com',
    'document', 'DNI 27.884.201'
  )
  where id = 'a1000000-0000-4000-8000-000000000301'
    and organization_id = c_org;

  update public.contacts
  set guest_profile = coalesce(guest_profile, '{}'::jsonb) || jsonb_build_object(
    'source', 'lodging',
    'preferencias', coalesce(guest_profile->>'preferencias', 'habitación quieta'),
    'prefs', coalesce(guest_profile->>'prefs', guest_profile->>'preferencias', 'habitación quieta'),
    'email', 'maria.gonzalez@example.com',
    'document', 'DNI 27.884.201'
  )
  where id = 'a1000000-0000-4000-8000-000000000102'
    and organization_id = c_org;

  -- Future non-overlapping stays for the directory fixtures.
  insert into public.lodging_stays (
    id, organization_id, business_center_id, unit_id, contact_id,
    guest_name, adults, kids, start_date, end_date,
    rate_cents_per_night, status, source, external_ref, notes, metadata
  )
  values
    (
      c_stay_lucia, c_org, c_center, c_unit_hab, c_contact_lucia,
      'Lucía Gómez', 2, 0,
      (current_date + 20), (current_date + 23),
      6400000, 'confirmed', 'manual', null, 'Directorio Huéspedes',
      '{"phone":"+54 351 555-0124","email":"lucia.gomez@gmail.com","document":"DNI 31.442.118"}'::jsonb
    ),
    (
      c_stay_maria_l, c_org, c_center, c_unit_cab, c_contact_maria_l,
      'María López', 2, 1,
      (current_date + 24), (current_date + 27),
      7600000, 'confirmed', 'airbnb', 'ABB-GUEST-01', 'Directorio Huéspedes',
      '{"phone":"+54 351 555-0173","email":"marialopez@outlook.com","document":"DNI 28.667.540"}'::jsonb
    ),
    (
      c_stay_diego_f, c_org, c_center, c_unit_hab, c_contact_diego_f,
      'Diego Fernández', 2, 2,
      (current_date + 28), (current_date + 31),
      9500000, 'confirmed', 'booking', 'BK-GUEST-01', 'Directorio Huéspedes',
      '{"phone":"+54 9 3546 442211","email":"diegof@gmail.com","document":"DNI 30.118.225"}'::jsonb
    )
  on conflict (id) do update
  set
    contact_id = excluded.contact_id,
    guest_name = excluded.guest_name,
    metadata = excluded.metadata,
    notes = excluded.notes,
    rate_cents_per_night = excluded.rate_cents_per_night,
    source = excluded.source,
    status = excluded.status;
end $$;
