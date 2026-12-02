-- Expand Posada Champaqui demo rows: extra lodging types/sources and gastro
-- floor / order / waitlist / dish permutations for desk + API demos.
-- Idempotent inserts (fixed UUIDs). Safe to re-run.

do $$
declare
  c_org constant uuid := 'a1000000-0000-4000-8000-000000000001';
  c_center constant uuid := 'a1000000-0000-4000-8000-000000000002';

  c_unit_depto constant uuid := 'a1000000-0000-4000-8000-000000000203';
  c_unit_suite constant uuid := 'a1000000-0000-4000-8000-000000000204';
  c_unit_inactive constant uuid := 'a1000000-0000-4000-8000-000000000205';

  c_stay_other constant uuid := 'a1000000-0000-4000-8000-000000000306';
  c_stay_suite constant uuid := 'a1000000-0000-4000-8000-000000000307';

  c_sector_salon constant uuid := 'a1000000-0000-4000-8000-000000000901';
  c_sector_galeria constant uuid := 'a1000000-0000-4000-8000-000000000903';

  c_table_galeria_empty constant uuid := 'a1000000-0000-4000-8000-000000000a06';
  c_table_galeria_occ constant uuid := 'a1000000-0000-4000-8000-000000000a07';
  c_table_salon_paid2 constant uuid := 'a1000000-0000-4000-8000-000000000a08';

  c_wait_finished constant uuid := 'a1000000-0000-4000-8000-000000000c05';

  c_dish_inactive constant uuid := 'a1000000-0000-4000-8000-000000000d07';
  c_dish_entrada2 constant uuid := 'a1000000-0000-4000-8000-000000000d08';

  c_order_ready constant uuid := 'a1000000-0000-4000-8000-000000000e06';
  c_order_received constant uuid := 'a1000000-0000-4000-8000-000000000e07';
  c_order_wa_retiro constant uuid := 'a1000000-0000-4000-8000-000000000e08';

  c_tab_empty constant uuid := 'a1000000-0000-4000-8000-000000000f03';
  c_tab_room_closed constant uuid := 'a1000000-0000-4000-8000-000000000f04';
begin
  if not exists (select 1 from public.organizations where id = c_org) then
    raise notice 'Posada Champaqui org missing; skip expand seed';
    return;
  end if;

  insert into public.lodging_units (
    id, organization_id, business_center_id, name, unit_type,
    capacity, base_rate_cents, is_active, amenities
  )
  values
    (
      c_unit_depto, c_org, c_center, 'Depto Sierra', 'departamento',
      4, 8200000, true, '{"wifi":true,"cocina":true}'::jsonb
    ),
    (
      c_unit_suite, c_org, c_center, 'Suite Champaqui', 'suite',
      2, 11000000, true, '{"jacuzzi":true,"desayuno":true}'::jsonb
    ),
    (
      c_unit_inactive, c_org, c_center, 'Cabaña El Espinillo', 'cabana',
      4, 8900000, false, '{"parrilla":true}'::jsonb
    )
  on conflict (id) do update set
    name = excluded.name,
    unit_type = excluded.unit_type,
    capacity = excluded.capacity,
    base_rate_cents = excluded.base_rate_cents,
    is_active = excluded.is_active,
    amenities = excluded.amenities;

  insert into public.lodging_stays (
    id, organization_id, business_center_id, unit_id, contact_id,
    guest_name, adults, kids, start_date, end_date,
    rate_cents_per_night, status, source, external_ref, notes
  )
  values
    (
      c_stay_other, c_org, c_center, c_unit_depto, null,
      'Grupo Andino', 3, 1,
      (current_date + 3), (current_date + 6),
      8200000, 'confirmed', 'other', 'OTA-REG-12', 'Canal OTAs regionales'
    ),
    (
      c_stay_suite, c_org, c_center, c_unit_suite, null,
      'Carla Méndez', 2, 0,
      (current_date - 1), (current_date + 1),
      11000000, 'in_house', 'manual', null, 'Luna de miel · late check-in'
    )
  on conflict (id) do update set
    guest_name = excluded.guest_name,
    status = excluded.status,
    source = excluded.source,
    notes = excluded.notes;

  insert into public.gastro_floor_sectors (
    id, organization_id, business_center_id, name, sort_order, is_active
  )
  values (c_sector_galeria, c_org, c_center, 'Galería', 3, true)
  on conflict (id) do update set name = excluded.name, is_active = true;

  insert into public.gastro_tables (
    id, organization_id, business_center_id, sector_id, code, zone_label,
    capacity, shape, service_status, service_since, call_pending, is_active
  )
  values
    (
      c_table_galeria_empty, c_org, c_center, c_sector_galeria, 'G1', 'Galería',
      4, 'rect', 'empty', null, false, true
    ),
    (
      c_table_galeria_occ, c_org, c_center, c_sector_galeria, 'G2', 'Galería',
      6, 'round', 'occupied', now() - interval '15 minutes', true, true
    ),
    (
      c_table_salon_paid2, c_org, c_center, c_sector_salon, 'M4', 'Salón',
      6, 'rect', 'paid', now() - interval '2 hours', false, true
    )
  on conflict (id) do update set
    service_status = excluded.service_status,
    call_pending = excluded.call_pending,
    is_active = true;

  insert into public.gastro_waitlist_entries (
    id, organization_id, business_center_id, contact_id,
    guest_name, guest_phone, party_size, preference_zone,
    estimate_minutes, status, table_id, notes, arrived_at
  )
  values (
    c_wait_finished, c_org, c_center, null,
    'Ana Pérez', '+5493515550130', 2, 'Galería',
    15, 'seated', c_table_galeria_empty, 'Finalizado (histórico)', now() - interval '2 hours'
  )
  on conflict (id) do nothing;

  insert into public.gastro_dishes (
    id, organization_id, business_center_id, category, name, description,
    price_cents, is_active, sort_order
  )
  values
    (
      c_dish_inactive, c_org, c_center, 'Platos', 'Menú degustación',
      'Fuera de carta esta temporada', 2850000, false, 99
    ),
    (
      c_dish_entrada2, c_org, c_center, 'Entradas', 'Bruschetta de tomate',
      'Pan tostado, tomate y mozzarella', 780000, true, 7
    )
  on conflict (id) do update set
    is_active = excluded.is_active,
    price_cents = excluded.price_cents,
    description = excluded.description;

  insert into public.gastro_orders (
    id, organization_id, business_center_id, contact_id, channel, mode,
    table_id, status, pay_method, pay_status, subtotal_cents, delivery_fee_cents,
    total_cents, guest_name, guest_phone, delivery_address, lodging_stay_id, notes
  )
  values
    (
      c_order_ready, c_org, c_center, null, 'salon', 'mesa',
      c_table_galeria_occ, 'ready', 'cash', 'unpaid', 2180000, 0, 2180000,
      'Grupo Galería', null, null, null, null
    ),
    (
      c_order_received, c_org, c_center, null, 'pedidosya', 'delivery',
      null, 'received', 'platform', 'unpaid', 1890000, 0, 1890000,
      'PedidosYa #9921', null, null, null, null
    ),
    (
      c_order_wa_retiro, c_org, c_center, null, 'whatsapp', 'retiro',
      null, 'ready', 'mp', 'paid', 980000, 0, 980000,
      'Tomás Vidal', '+5493515550188', null, null, 'Pasa en 10 min'
    )
  on conflict (id) do update set
    status = excluded.status,
    channel = excluded.channel,
    mode = excluded.mode,
    total_cents = excluded.total_cents;

  insert into public.gastro_order_lines (
    organization_id, business_center_id, order_id, dish_id, quantity, unit_price_cents
  )
  select c_org, c_center, c_order_ready, c_dish_entrada2, 2, 780000
  where not exists (
    select 1 from public.gastro_order_lines
    where order_id = c_order_ready and dish_id = c_dish_entrada2
  );

  insert into public.gastro_tabs (
    id, organization_id, business_center_id, table_id, contact_id,
    guest_name, waiter_name, guests, opened_at, closed_at, status,
    tip_percent, lodging_stay_id, notes
  )
  values
    (
      c_tab_empty, c_org, c_center, c_table_galeria_empty, null,
      null, 'Franco', 2, now() - interval '5 minutes', null, 'open',
      0, null, 'Cuenta vacía'
    ),
    (
      c_tab_room_closed, c_org, c_center, null, null,
      'Carla Méndez · Suite', 'Recepción', 2,
      now() - interval '3 hours', now() - interval '1 hour', 'closed',
      0, c_stay_suite, 'Room service cerrado'
    )
  on conflict (id) do update set
    status = excluded.status,
    notes = excluded.notes,
    lodging_stay_id = excluded.lodging_stay_id;

  -- Keep hospitality flags on
  update public.organizations
  set feature_flags = coalesce(feature_flags, '{}'::jsonb) || jsonb_build_object(
    'services', true,
    'gastronomy', true,
    'hoteleria', true,
    'clients', true
  )
  where id = c_org;
end $$;
