-- Idempotent demo seed: Posada Champaqui (hospitality + quotes/invoices).
-- Fixed UUIDs (a1000000-0000-4000-8000-*). Re-run wipes domain rows for this org only.

do $$
declare
  v_owner_id uuid;
  v_vertical_id uuid;
  v_member_id uuid;
  v_flags jsonb;

  -- Fixed demo ids
  c_org constant uuid := 'a1000000-0000-4000-8000-000000000001';
  c_center constant uuid := 'a1000000-0000-4000-8000-000000000002';
  c_member constant uuid := 'a1000000-0000-4000-8000-000000000003';
  c_bcmember constant uuid := 'a1000000-0000-4000-8000-000000000004';

  c_contact_walkin constant uuid := 'a1000000-0000-4000-8000-000000000101';
  c_contact_phone constant uuid := 'a1000000-0000-4000-8000-000000000102';
  c_contact_airbnb constant uuid := 'a1000000-0000-4000-8000-000000000103';
  c_contact_wa constant uuid := 'a1000000-0000-4000-8000-000000000104';
  c_contact_manual constant uuid := 'a1000000-0000-4000-8000-000000000105';

  c_unit_hab constant uuid := 'a1000000-0000-4000-8000-000000000201';
  c_unit_cab constant uuid := 'a1000000-0000-4000-8000-000000000202';

  c_stay_confirmed constant uuid := 'a1000000-0000-4000-8000-000000000301';
  c_stay_in_house constant uuid := 'a1000000-0000-4000-8000-000000000302';
  c_stay_checked_out constant uuid := 'a1000000-0000-4000-8000-000000000303';
  c_stay_cancelled constant uuid := 'a1000000-0000-4000-8000-000000000304';
  c_stay_no_show constant uuid := 'a1000000-0000-4000-8000-000000000305';

  c_offer_turno constant uuid := 'a1000000-0000-4000-8000-000000000401';
  c_offer_exp constant uuid := 'a1000000-0000-4000-8000-000000000402';
  c_offer_extra constant uuid := 'a1000000-0000-4000-8000-000000000403';
  c_offer_cotiz constant uuid := 'a1000000-0000-4000-8000-000000000404';
  c_offer_inactive constant uuid := 'a1000000-0000-4000-8000-000000000405';

  c_provider_ana constant uuid := 'a1000000-0000-4000-8000-000000000501';
  c_provider_diego constant uuid := 'a1000000-0000-4000-8000-000000000502';

  c_resource_masajes constant uuid := 'a1000000-0000-4000-8000-000000000601';
  c_resource_yoga constant uuid := 'a1000000-0000-4000-8000-000000000602';

  c_booking_confirmed constant uuid := 'a1000000-0000-4000-8000-000000000701';
  c_booking_in_progress constant uuid := 'a1000000-0000-4000-8000-000000000702';
  c_booking_completed constant uuid := 'a1000000-0000-4000-8000-000000000703';
  c_booking_cancelled constant uuid := 'a1000000-0000-4000-8000-000000000704';
  c_booking_no_show constant uuid := 'a1000000-0000-4000-8000-000000000705';

  c_comm_rule constant uuid := 'a1000000-0000-4000-8000-000000000801';
  c_comm_run constant uuid := 'a1000000-0000-4000-8000-000000000802';

  c_sector_salon constant uuid := 'a1000000-0000-4000-8000-000000000901';
  c_sector_terraza constant uuid := 'a1000000-0000-4000-8000-000000000902';

  c_table_empty constant uuid := 'a1000000-0000-4000-8000-000000000a01';
  c_table_occupied constant uuid := 'a1000000-0000-4000-8000-000000000a02';
  c_table_eating constant uuid := 'a1000000-0000-4000-8000-000000000a03';
  c_table_paid constant uuid := 'a1000000-0000-4000-8000-000000000a04';
  c_table_call constant uuid := 'a1000000-0000-4000-8000-000000000a05';

  c_res_pending constant uuid := 'a1000000-0000-4000-8000-000000000b01';
  c_res_confirmed constant uuid := 'a1000000-0000-4000-8000-000000000b02';
  c_res_arrived constant uuid := 'a1000000-0000-4000-8000-000000000b03';
  c_res_seated constant uuid := 'a1000000-0000-4000-8000-000000000b04';
  c_res_done constant uuid := 'a1000000-0000-4000-8000-000000000b05';
  c_res_cancelled constant uuid := 'a1000000-0000-4000-8000-000000000b06';
  c_res_noshow constant uuid := 'a1000000-0000-4000-8000-000000000b07';

  c_wait_waiting constant uuid := 'a1000000-0000-4000-8000-000000000c01';
  c_wait_notified constant uuid := 'a1000000-0000-4000-8000-000000000c02';
  c_wait_seated constant uuid := 'a1000000-0000-4000-8000-000000000c03';
  c_wait_left constant uuid := 'a1000000-0000-4000-8000-000000000c04';

  c_dish_empanadas constant uuid := 'a1000000-0000-4000-8000-000000000d01';
  c_dish_locro constant uuid := 'a1000000-0000-4000-8000-000000000d02';
  c_dish_asado constant uuid := 'a1000000-0000-4000-8000-000000000d03';
  c_dish_humita constant uuid := 'a1000000-0000-4000-8000-000000000d04';
  c_dish_flan constant uuid := 'a1000000-0000-4000-8000-000000000d05';
  c_dish_mate constant uuid := 'a1000000-0000-4000-8000-000000000d06';

  c_order_salon constant uuid := 'a1000000-0000-4000-8000-000000000e01';
  c_order_web constant uuid := 'a1000000-0000-4000-8000-000000000e02';
  c_order_wa constant uuid := 'a1000000-0000-4000-8000-000000000e03';
  c_order_py constant uuid := 'a1000000-0000-4000-8000-000000000e04';
  c_order_rappi constant uuid := 'a1000000-0000-4000-8000-000000000e05';

  c_tab_open constant uuid := 'a1000000-0000-4000-8000-000000000f01';
  c_tab_closed constant uuid := 'a1000000-0000-4000-8000-000000000f02';

  c_invoice_1 constant uuid := 'a1000000-0000-4000-8000-000000001001';
  c_invoice_2 constant uuid := 'a1000000-0000-4000-8000-000000001002';
  c_invoice_3 constant uuid := 'a1000000-0000-4000-8000-000000001003';
begin
  -- 1) Resolve owner (required)
  select id
  into v_owner_id
  from auth.users
  where lower(email) = lower('souvik.samanta@gmail.com')
  limit 1;

  if v_owner_id is null then
    raise notice
      'Posada Champaqui seed skipped: auth.users row for souvik.samanta@gmail.com not found.';
    return;
  end if;

  select id
  into v_vertical_id
  from public.organization_verticals
  where slug = 'hoteleria'
  limit 1;

  if v_vertical_id is null then
    raise notice
      'Posada Champaqui seed skipped: organization_verticals.slug=hoteleria missing. Apply hospitality foundation first.';
    return;
  end if;

  v_flags := jsonb_build_object(
    'account', true,
    'appointments', false,
    'billing_arca', true,
    'billing_cash', false,
    'billing_invoices', true,
    'billing_quotes', true,
    'browser_session', true,
    'commerce_inventory', true,
    'commerce_lots', true,
    'commerce_nav_shortcut', true,
    'commerce_pos', true,
    'commerce_purchases', true,
    'commerce_suppliers', true,
    'copi_basic_reports', true,
    'copi_custom_reports', false,
    'copi_enabled', true,
    'copi_freeform_questions', true,
    'copi_pro_agent', false,
    'copi_vision', false,
    'copi_voice', false,
    'clients', true,
    'gastronomy', true,
    'help_privacy', true,
    'hoteleria', true,
    'inbox', true,
    'integrations', true,
    'integrations_email', true,
    'integrations_instagram', true,
    'integrations_messenger', true,
    'integrations_sms', true,
    'integrations_whatsapp', true,
    'multi_sucursales', false,
    'notifications', true,
    'services', true,
    'tasks', true
  );

  -- 2) Upsert organization by fixed id
  insert into public.organizations (
    id,
    name,
    timezone,
    vertical_id,
    feature_flags
  )
  values (
    c_org,
    'Posada Champaqui',
    'America/Argentina/Cordoba',
    v_vertical_id,
    v_flags
  )
  on conflict (id) do update
  set
    name = excluded.name,
    timezone = excluded.timezone,
    vertical_id = excluded.vertical_id,
    feature_flags = coalesce(public.organizations.feature_flags, '{}'::jsonb) || excluded.feature_flags,
    updated_at = now();

  -- 3) Owner membership
  insert into public.organization_members (id, organization_id, user_id, role)
  values (c_member, c_org, v_owner_id, 'owner')
  on conflict (organization_id, user_id) do update
  set role = 'owner';

  select id
  into v_member_id
  from public.organization_members
  where organization_id = c_org
    and user_id = v_owner_id
  limit 1;

  -- 4) Default business center
  insert into public.business_centers (
    id,
    organization_id,
    name,
    code,
    timezone,
    is_default,
    is_active
  )
  values (
    c_center,
    c_org,
    'Sede principal',
    'main',
    'America/Argentina/Cordoba',
    true,
    true
  )
  on conflict (id) do update
  set
    name = excluded.name,
    code = excluded.code,
    timezone = excluded.timezone,
    is_default = true,
    is_active = true,
    updated_at = now();

  -- 5) Center manager membership
  insert into public.business_center_members (
    id,
    organization_id,
    business_center_id,
    organization_member_id,
    role
  )
  values (
    c_bcmember,
    c_org,
    c_center,
    v_member_id,
    'manager'
  )
  on conflict (organization_id, business_center_id, organization_member_id)
  do update set role = excluded.role;

  -- 6) Wipe domain rows for this org only (idempotent re-seed)
  delete from public.invoices
  where organization_id = c_org
    and (
      id in (c_invoice_1, c_invoice_2, c_invoice_3)
      or sell_quote_id like 'pc-pq-%'
    );

  delete from public.service_commission_runs where organization_id = c_org;
  delete from public.service_commission_rules where organization_id = c_org;

  delete from public.gastro_tab_lines where organization_id = c_org;
  delete from public.gastro_tabs where organization_id = c_org;
  delete from public.gastro_order_lines where organization_id = c_org;
  delete from public.gastro_orders where organization_id = c_org;
  delete from public.gastro_waste_logs where organization_id = c_org;
  delete from public.gastro_prep_plans where organization_id = c_org;
  delete from public.gastro_dish_recipes where organization_id = c_org;
  delete from public.gastro_dishes where organization_id = c_org;
  delete from public.gastro_waitlist_entries where organization_id = c_org;
  delete from public.gastro_reservations where organization_id = c_org;
  delete from public.gastro_tables where organization_id = c_org;
  delete from public.gastro_floor_sectors where organization_id = c_org;
  delete from public.gastro_reservation_settings where organization_id = c_org;
  delete from public.gastro_order_settings where organization_id = c_org;

  delete from public.service_bookings where organization_id = c_org;
  delete from public.service_provider_offers where organization_id = c_org;
  delete from public.service_provider_blocks where organization_id = c_org;
  delete from public.service_provider_hours where organization_id = c_org;
  delete from public.service_offer_materials where organization_id = c_org;
  delete from public.service_offer_variants where organization_id = c_org;

  update public.service_offers
  set default_provider_id = null, default_resource_id = null
  where organization_id = c_org;

  delete from public.service_offers where organization_id = c_org;
  delete from public.service_providers where organization_id = c_org;
  delete from public.service_resources where organization_id = c_org;

  delete from public.lodging_stays where organization_id = c_org;
  delete from public.lodging_units where organization_id = c_org;

  delete from public.sell_quotes
  where organization_id = c_org
    and id like 'pc-pq-%';

  delete from public.contacts
  where organization_id = c_org
    and id in (
      c_contact_walkin,
      c_contact_phone,
      c_contact_airbnb,
      c_contact_wa,
      c_contact_manual
    );

  -- 7) Contacts (walk_in, phone, airbnb + extras)
  insert into public.contacts (
    id,
    organization_id,
    business_center_id,
    channel,
    external_contact_id,
    phone_number,
    display_name,
    lead_status,
    guest_profile
  )
  values
    (
      c_contact_walkin,
      c_org,
      c_center,
      'walk_in',
      'pc-walkin-carlos',
      null,
      'Carlos Pérez',
      'new',
      '{}'::jsonb
    ),
    (
      c_contact_phone,
      c_org,
      c_center,
      'phone',
      'pc-phone-maria',
      '+5493515550101',
      'María González',
      'active',
      '{"preferencias":"habitación quieta"}'::jsonb
    ),
    (
      c_contact_airbnb,
      c_org,
      c_center,
      'airbnb',
      'pc-airbnb-sofia',
      null,
      'Sofía Ruiz',
      'active',
      '{"listing":"cabaña-sierra"}'::jsonb
    ),
    (
      c_contact_wa,
      c_org,
      c_center,
      'whatsapp',
      '5493515550104',
      '+5493515550104',
      'Martín Acosta',
      'active',
      '{}'::jsonb
    ),
    (
      c_contact_manual,
      c_org,
      c_center,
      'manual',
      'pc-manual-lucia',
      '+5493515550103',
      'Lucía Fernández',
      'won',
      '{"origen":"recepción"}'::jsonb
    );

  -- 8) Lodging units (habitacion + cabana) + stays (no overlapping confirmed/in_house)
  insert into public.lodging_units (
    id, organization_id, business_center_id, name, unit_type,
    capacity, base_rate_cents, is_active, amenities
  )
  values
    (
      c_unit_hab, c_org, c_center, 'Habitación Sierra', 'habitacion',
      2, 4500000, true,
      '{"wifi":true,"desayuno":true}'::jsonb
    ),
    (
      c_unit_cab, c_org, c_center, 'Cabaña Los Algarrobos', 'cabana',
      4, 8500000, true,
      '{"parrilla":true,"chimenea":true}'::jsonb
    );

  insert into public.lodging_stays (
    id, organization_id, business_center_id, unit_id, contact_id,
    guest_name, adults, kids, start_date, end_date,
    rate_cents_per_night, status, source, external_ref, notes
  )
  values
    (
      c_stay_in_house, c_org, c_center, c_unit_hab, c_contact_manual,
      'Lucía Fernández', 2, 0,
      (current_date - 1), (current_date + 2),
      4500000, 'in_house', 'manual', null, 'Huésped en casa'
    ),
    (
      c_stay_confirmed, c_org, c_center, c_unit_cab, c_contact_phone,
      'María González', 2, 1,
      (current_date + 5), (current_date + 8),
      8500000, 'confirmed', 'booking', 'BK-88421', 'Reserva Booking.com'
    ),
    (
      c_stay_checked_out, c_org, c_center, c_unit_cab, c_contact_airbnb,
      'Sofía Ruiz', 2, 0,
      (current_date - 10), (current_date - 7),
      8500000, 'checked_out', 'airbnb', 'ABB-3312', 'Estadía finalizada'
    ),
    (
      c_stay_cancelled, c_org, c_center, c_unit_hab, c_contact_wa,
      'Martín Acosta', 1, 0,
      (current_date - 20), (current_date - 18),
      4500000, 'cancelled', 'manual', null, 'Canceló por clima'
    ),
    (
      c_stay_no_show, c_org, c_center, c_unit_cab, c_contact_walkin,
      'Carlos Pérez', 2, 0,
      (current_date - 4), (current_date - 2),
      8500000, 'no_show', 'booking', 'BK-99102', 'No se presentó'
    );

  -- 9) Services: providers, resources, offers, bookings
  insert into public.service_providers (
    id, organization_id, business_center_id, organization_member_id,
    display_name, role_label, commission_percent, modalities, is_active
  )
  values
    (
      c_provider_ana, c_org, c_center, v_member_id,
      'Ana Guías', 'Guía de trekking', 15.00, array['on_site','stay'], true
    ),
    (
      c_provider_diego, c_org, c_center, null,
      'Diego Spa', 'Masajista', 20.00, array['on_site'], true
    );

  insert into public.service_resources (
    id, organization_id, business_center_id, name, resource_type, capacity, hours_label, is_active
  )
  values
    (
      c_resource_masajes, c_org, c_center, 'Sala de masajes', 'space', 1, '10:00–20:00', true
    ),
    (
      c_resource_yoga, c_org, c_center, 'Sala de yoga', 'space', 8, '07:00–12:00', true
    );

  insert into public.service_offers (
    id, organization_id, business_center_id, name, category, kind,
    duration_minutes, capacity, price_cents, charge_mode,
    default_provider_id, default_resource_id, description,
    is_bookable, is_active, modalities
  )
  values
    (
      c_offer_turno, c_org, c_center, 'Masaje relajante', 'Bienestar', 'turno',
      60, 1, 1800000, 'fixed',
      c_provider_diego, c_resource_masajes, 'Masaje de 60 minutos',
      true, true, array['on_site','stay']
    ),
    (
      c_offer_exp, c_org, c_center, 'Trekking Champaquí', 'Aventura', 'experiencia',
      240, 8, 4500000, 'per_person',
      c_provider_ana, null, 'Ascenso guiado al Cerro Champaquí',
      true, true, array['on_site']
    ),
    (
      c_offer_extra, c_org, c_center, 'Late checkout', 'Habitación', 'extra',
      null, null, 500000, 'fixed',
      null, null, 'Salida hasta las 16:00',
      true, true, array['stay']
    ),
    (
      c_offer_cotiz, c_org, c_center, 'Evento privado', 'Eventos', 'cotizacion',
      null, 40, 0, 'quote',
      c_provider_ana, c_resource_yoga, 'Presupuesto a medida',
      true, true, array['on_site']
    ),
    (
      c_offer_inactive, c_org, c_center, 'Cabalgata nocturna', 'Aventura', 'experiencia',
      120, 6, 3500000, 'per_person',
      c_provider_ana, null, 'Temporada pausada',
      false, false, array['on_site']
    );

  insert into public.service_provider_offers (
    organization_id, business_center_id, provider_id, offer_id, is_active
  )
  values
    (c_org, c_center, c_provider_diego, c_offer_turno, true),
    (c_org, c_center, c_provider_ana, c_offer_exp, true),
    (c_org, c_center, c_provider_ana, c_offer_cotiz, true);

  insert into public.service_bookings (
    id, organization_id, business_center_id, offer_id, contact_id,
    client_name, client_phone, provider_id, resource_id, kind,
    party_label, party_count, scheduled_date, start_time, end_time,
    duration_minutes, status, modality, price_cents, deposit_cents,
    paid_cents, pay_status, lodging_stay_id, notes
  )
  values
    (
      c_booking_confirmed, c_org, c_center, c_offer_turno, c_contact_phone,
      'María González', '+5493515550101', c_provider_diego, c_resource_masajes, 'turno',
      null, 1, (current_date + 1), '11:00', '12:00',
      60, 'confirmed', 'on_site', 1800000, 0, 0, 'unpaid', null, null
    ),
    (
      c_booking_in_progress, c_org, c_center, c_offer_exp, c_contact_manual,
      'Lucía Fernández', '+5493515550103', c_provider_ana, null, 'experiencia',
      'Familia Fernández', 2, current_date, '08:00', '12:00',
      240, 'in_progress', 'stay', 9000000, 2000000, 2000000, 'deposit',
      c_stay_in_house, 'Vinculado a estadía en curso'
    ),
    (
      c_booking_completed, c_org, c_center, c_offer_extra, c_contact_airbnb,
      'Sofía Ruiz', null, null, null, 'extra',
      null, 1, (current_date - 7), null, null,
      null, 'completed', 'stay', 500000, 0, 500000, 'paid',
      c_stay_checked_out, 'Late checkout cobrado'
    ),
    (
      c_booking_cancelled, c_org, c_center, c_offer_cotiz, c_contact_wa,
      'Martín Acosta', '+5493515550104', c_provider_ana, c_resource_yoga, 'cotizacion',
      'Cumpleaños', 20, (current_date + 14), '18:00', '22:00',
      240, 'cancelled', 'on_site', 0, 0, 0, 'unpaid', null, 'Canceló el evento'
    ),
    (
      c_booking_no_show, c_org, c_center, c_offer_turno, c_contact_walkin,
      'Carlos Pérez', null, c_provider_diego, c_resource_masajes, 'turno',
      null, 1, (current_date - 1), '16:00', '17:00',
      60, 'no_show', 'on_site', 1800000, 0, 0, 'unpaid', null, 'No asistió'
    );

  insert into public.service_commission_rules (
    id, organization_id, business_center_id, provider_id,
    base, percent, exclude_materials, is_active
  )
  values (
    c_comm_rule, c_org, c_center, c_provider_ana,
    'collected', 15.00, true, true
  );

  -- 10) Sell quotes — every source + mixed statuses (incl. all status values)
  insert into public.sell_quotes (
    id, organization_id, business_center_id, created_by, status, source, source_id, draft
  )
  values
    (
      'pc-pq-pos-1', c_org, c_center, v_owner_id, 'cobrado', 'pos', null,
      jsonb_build_object(
        'cart', jsonb_build_array(
          jsonb_build_object(
            'id', 'line-pos-1',
            'name', 'Mate cocido',
            'productId', 'demo-mate',
            'quantity', 2,
            'soldByWeight', false,
            'unitCostCents', 20000,
            'unitPriceCents', 80000,
            'weightGramsInput', null
          )
        ),
        'clientLabel', 'Consumidor final',
        'discountMode', 'none',
        'discountValue', 0,
        'paymentMethod', 'efectivo',
        'receiptLabel', 'Ticket POS'
      )
    ),
    (
      'pc-pq-booking-1', c_org, c_center, v_owner_id, 'enviado', 'service_booking', c_booking_confirmed::text,
      jsonb_build_object(
        'cart', jsonb_build_array(
          jsonb_build_object(
            'id', 'line-book-1',
            'name', 'Masaje relajante',
            'productId', 'demo-masaje',
            'quantity', 1,
            'soldByWeight', false,
            'unitCostCents', 500000,
            'unitPriceCents', 1800000,
            'weightGramsInput', null
          )
        ),
        'clientLabel', 'María González',
        'discountMode', 'none',
        'discountValue', 0,
        'paymentMethod', 'efectivo',
        'receiptLabel', 'Servicio'
      )
    ),
    (
      'pc-pq-commission-1', c_org, c_center, v_owner_id, 'guardado', 'service_commission', c_comm_run::text,
      jsonb_build_object(
        'cart', jsonb_build_array(
          jsonb_build_object(
            'id', 'line-comm-1',
            'name', 'Comisión Ana Guías — mes en curso',
            'productId', 'demo-comm',
            'quantity', 1,
            'soldByWeight', false,
            'unitCostCents', 0,
            'unitPriceCents', 1350000,
            'weightGramsInput', null
          )
        ),
        'clientLabel', 'Ana Guías',
        'discountMode', 'none',
        'discountValue', 0,
        'paymentMethod', 'efectivo',
        'receiptLabel', 'Comisión'
      )
    ),
    (
      'pc-pq-stay-1', c_org, c_center, v_owner_id, 'cobrado', 'lodging_stay', c_stay_checked_out::text,
      jsonb_build_object(
        'cart', jsonb_build_array(
          jsonb_build_object(
            'id', 'line-stay-1',
            'name', 'Estadía Cabaña Los Algarrobos (3 noches)',
            'productId', 'demo-stay',
            'quantity', 3,
            'soldByWeight', false,
            'unitCostCents', 3000000,
            'unitPriceCents', 8500000,
            'weightGramsInput', null
          )
        ),
        'clientLabel', 'Sofía Ruiz',
        'discountMode', 'none',
        'discountValue', 0,
        'paymentMethod', 'efectivo',
        'receiptLabel', 'Estadía'
      )
    ),
    (
      'pc-pq-tab-1', c_org, c_center, v_owner_id, 'cobrado', 'gastro_tab', c_tab_closed::text,
      jsonb_build_object(
        'cart', jsonb_build_array(
          jsonb_build_object(
            'id', 'line-tab-1',
            'name', 'Asado de tira',
            'productId', 'demo-asado',
            'quantity', 1,
            'soldByWeight', false,
            'unitCostCents', 800000,
            'unitPriceCents', 2200000,
            'weightGramsInput', null
          ),
          jsonb_build_object(
            'id', 'line-tab-2',
            'name', 'Flan casero',
            'productId', 'demo-flan',
            'quantity', 2,
            'soldByWeight', false,
            'unitCostCents', 100000,
            'unitPriceCents', 450000,
            'weightGramsInput', null
          )
        ),
        'clientLabel', 'Lucía Fernández',
        'discountMode', 'none',
        'discountValue', 0,
        'paymentMethod', 'efectivo',
        'receiptLabel', 'Cuenta salón'
      )
    ),
    (
      'pc-pq-order-1', c_org, c_center, v_owner_id, 'aceptado', 'gastro_order', c_order_web::text,
      jsonb_build_object(
        'cart', jsonb_build_array(
          jsonb_build_object(
            'id', 'line-ord-1',
            'name', 'Empanadas de carne',
            'productId', 'demo-emp',
            'quantity', 6,
            'soldByWeight', false,
            'unitCostCents', 50000,
            'unitPriceCents', 150000,
            'weightGramsInput', null
          )
        ),
        'clientLabel', 'Martín Acosta',
        'discountMode', 'none',
        'discountValue', 0,
        'paymentMethod', 'efectivo',
        'receiptLabel', 'Pedido web'
      )
    ),
    (
      'pc-pq-manual-1', c_org, c_center, v_owner_id, 'vencido', 'manual', null,
      jsonb_build_object(
        'cart', jsonb_build_array(
          jsonb_build_object(
            'id', 'line-man-1',
            'name', 'Paquete fin de semana',
            'productId', 'demo-pack',
            'quantity', 1,
            'soldByWeight', false,
            'unitCostCents', 5000000,
            'unitPriceCents', 15000000,
            'weightGramsInput', null
          )
        ),
        'clientLabel', 'Carlos Pérez',
        'discountMode', 'none',
        'discountValue', 0,
        'paymentMethod', 'efectivo',
        'receiptLabel', 'Presupuesto manual'
      )
    ),
    (
      'pc-pq-pos-2', c_org, c_center, v_owner_id, 'cancelado', 'pos', null,
      jsonb_build_object(
        'cart', jsonb_build_array(
          jsonb_build_object(
            'id', 'line-pos-2',
            'name', 'Agua mineral',
            'productId', 'demo-agua',
            'quantity', 1,
            'soldByWeight', false,
            'unitCostCents', 10000,
            'unitPriceCents', 50000,
            'weightGramsInput', null
          )
        ),
        'clientLabel', 'Consumidor final',
        'discountMode', 'none',
        'discountValue', 0,
        'paymentMethod', 'efectivo',
        'receiptLabel', 'Ticket cancelado'
      )
    );

  insert into public.service_commission_runs (
    id, organization_id, business_center_id, provider_id,
    period_start, period_end, status, sell_quote_id, total_cents, notes
  )
  values (
    c_comm_run, c_org, c_center, c_provider_ana,
    date_trunc('month', current_date)::date,
    (date_trunc('month', current_date) + interval '1 month - 1 day')::date,
    'quoted',
    'pc-pq-commission-1',
    1350000,
    'Comisión del mes en curso'
  );

  -- 11) Gastronomy
  insert into public.gastro_floor_sectors (
    id, organization_id, business_center_id, name, sort_order, is_active
  )
  values
    (c_sector_salon, c_org, c_center, 'Salón principal', 1, true),
    (c_sector_terraza, c_org, c_center, 'Terraza', 2, true);

  insert into public.gastro_tables (
    id, organization_id, business_center_id, sector_id, code, zone_label,
    capacity, shape, service_status, service_since, call_pending, is_active
  )
  values
    (
      c_table_empty, c_org, c_center, c_sector_salon, 'M1', 'Salón',
      2, 'rect', 'empty', null, false, true
    ),
    (
      c_table_occupied, c_org, c_center, c_sector_salon, 'M2', 'Salón',
      4, 'square', 'occupied', now() - interval '20 minutes', false, true
    ),
    (
      c_table_eating, c_org, c_center, c_sector_terraza, 'T1', 'Terraza',
      4, 'round', 'eating', now() - interval '45 minutes', false, true
    ),
    (
      c_table_paid, c_org, c_center, c_sector_salon, 'M3', 'Salón',
      2, 'rect', 'paid', now() - interval '90 minutes', false, true
    ),
    (
      c_table_call, c_org, c_center, c_sector_terraza, 'T2', 'Terraza',
      6, 'oval', 'call', now() - interval '10 minutes', true, true
    );

  insert into public.gastro_reservation_settings (
    organization_id, business_center_id, online_status, approval_mode
  )
  values (c_org, c_center, 'open', 'from')
  on conflict (organization_id, business_center_id) do nothing;

  insert into public.gastro_order_settings (
    organization_id, business_center_id, online_status, auto_accept,
    delivery_fee_cents, delivery_minimum_cents
  )
  values (c_org, c_center, 'open', 'manual', 50000, 300000)
  on conflict (organization_id, business_center_id) do nothing;

  insert into public.gastro_reservations (
    id, organization_id, business_center_id, contact_id,
    guest_name, guest_phone, party_size, reserved_date, reserved_time,
    duration_minutes, table_id, status, source, deposit_cents, deposit_paid, notes
  )
  values
    (
      c_res_pending, c_org, c_center, c_contact_phone,
      'María González', '+5493515550101', 2, (current_date + 2), '21:00',
      90, null, 'pending', 'phone', 0, false, null
    ),
    (
      c_res_confirmed, c_org, c_center, c_contact_wa,
      'Martín Acosta', '+5493515550104', 4, (current_date + 1), '20:30',
      120, c_table_occupied, 'confirmed', 'whatsapp', 200000, true, null
    ),
    (
      c_res_arrived, c_org, c_center, c_contact_walkin,
      'Carlos Pérez', null, 2, current_date, '13:00',
      90, c_table_empty, 'arrived', 'walk_in', 0, false, null
    ),
    (
      c_res_seated, c_org, c_center, c_contact_manual,
      'Lucía Fernández', '+5493515550103', 3, current_date, '20:00',
      90, c_table_eating, 'seated', 'web', 0, false, null
    ),
    (
      c_res_done, c_org, c_center, c_contact_airbnb,
      'Sofía Ruiz', null, 2, (current_date - 1), '21:00',
      90, c_table_paid, 'done', 'instagram', 0, false, null
    ),
    (
      c_res_cancelled, c_org, c_center, null,
      'Valentina Soto', '+5493515550199', 5, (current_date + 3), '21:30',
      120, null, 'cancelled', 'google', 0, false, 'Canceló por viaje'
    ),
    (
      c_res_noshow, c_org, c_center, null,
      'Joaquín Méndez', null, 2, (current_date - 2), '20:00',
      90, null, 'noshow', 'other', 0, false, null
    );

  insert into public.gastro_waitlist_entries (
    id, organization_id, business_center_id, contact_id,
    guest_name, guest_phone, party_size, preference_zone,
    estimate_minutes, status, table_id, notes, arrived_at
  )
  values
    (
      c_wait_waiting, c_org, c_center, c_contact_walkin,
      'Carlos Pérez', null, 2, 'Salón', 25, 'waiting', null, null, now() - interval '15 minutes'
    ),
    (
      c_wait_notified, c_org, c_center, c_contact_wa,
      'Martín Acosta', '+5493515550104', 3, 'Terraza', 10, 'notified', null, 'Avisado por WhatsApp', now() - interval '30 minutes'
    ),
    (
      c_wait_seated, c_org, c_center, c_contact_manual,
      'Lucía Fernández', '+5493515550103', 2, 'Salón', 0, 'seated', c_table_eating, null, now() - interval '50 minutes'
    ),
    (
      c_wait_left, c_org, c_center, null,
      'Elena Vargas', null, 4, 'Terraza', 40, 'left', null, 'Se fue sin esperar', now() - interval '2 hours'
    );

  insert into public.gastro_dishes (
    id, organization_id, business_center_id, category, name, description,
    price_cents, is_active, sort_order
  )
  values
    (
      c_dish_empanadas, c_org, c_center, 'Entradas', 'Empanadas de carne',
      'Docena horneadas criollas', 150000, true, 1
    ),
    (
      c_dish_locro, c_org, c_center, 'Platos', 'Locro cordobés',
      'Porción generosa de invierno', 1800000, true, 2
    ),
    (
      c_dish_asado, c_org, c_center, 'Platos', 'Asado de tira',
      'Con chimichurri casero', 2200000, true, 3
    ),
    (
      c_dish_humita, c_org, c_center, 'Platos', 'Humita en chala',
      'Receta serrana', 1200000, true, 4
    ),
    (
      c_dish_flan, c_org, c_center, 'Postres', 'Flan casero',
      'Con dulce de leche', 450000, true, 5
    ),
    (
      c_dish_mate, c_org, c_center, 'Bebidas', 'Mate cocido',
      'Jarra para dos', 80000, true, 6
    );

  insert into public.gastro_orders (
    id, organization_id, business_center_id, contact_id, channel, mode,
    table_id, status, pay_method, pay_status, subtotal_cents, delivery_fee_cents,
    total_cents, guest_name, guest_phone, delivery_address, lodging_stay_id, notes
  )
  values
    (
      c_order_salon, c_org, c_center, c_contact_manual, 'salon', 'mesa',
      c_table_eating, 'preparing', 'cash', 'unpaid', 2650000, 0, 2650000,
      'Lucía Fernández', '+5493515550103', null, c_stay_in_house, 'Cargo a habitación'
    ),
    (
      c_order_web, c_org, c_center, c_contact_wa, 'web', 'retiro',
      null, 'confirmed', 'mp', 'paid', 900000, 0, 900000,
      'Martín Acosta', '+5493515550104', null, null, null
    ),
    (
      c_order_wa, c_org, c_center, c_contact_phone, 'whatsapp', 'delivery',
      null, 'out_for_delivery', 'cash', 'unpaid', 1800000, 50000, 1850000,
      'María González', '+5493515550101', 'Calle Los Cedros 120, Villa General Belgrano', null, null
    ),
    (
      c_order_py, c_org, c_center, null, 'pedidosya', 'delivery',
      null, 'delivered', 'platform', 'paid', 2200000, 0, 2200000,
      'Cliente PedidosYa', null, null, null, null
    ),
    (
      c_order_rappi, c_org, c_center, null, 'rappi', 'delivery',
      null, 'cancelled', 'platform', 'refunded', 1200000, 0, 1200000,
      'Cliente Rappi', null, null, null, 'Canceló el local'
    );

  insert into public.gastro_order_lines (
    organization_id, business_center_id, order_id, dish_id, quantity, unit_price_cents
  )
  values
    (c_org, c_center, c_order_salon, c_dish_asado, 1, 2200000),
    (c_org, c_center, c_order_salon, c_dish_flan, 1, 450000),
    (c_org, c_center, c_order_web, c_dish_empanadas, 6, 150000),
    (c_org, c_center, c_order_wa, c_dish_locro, 1, 1800000),
    (c_org, c_center, c_order_py, c_dish_asado, 1, 2200000),
    (c_org, c_center, c_order_rappi, c_dish_humita, 1, 1200000);

  insert into public.gastro_tabs (
    id, organization_id, business_center_id, table_id, contact_id,
    guest_name, waiter_name, guests, opened_at, closed_at, status,
    tip_percent, lodging_stay_id, notes
  )
  values
    (
      c_tab_open, c_org, c_center, c_table_eating, c_contact_manual,
      'Lucía Fernández', 'Camila', 2, now() - interval '40 minutes', null, 'open',
      0, c_stay_in_house, 'Cuenta abierta vinculada a estadía'
    ),
    (
      c_tab_closed, c_org, c_center, c_table_paid, c_contact_airbnb,
      'Sofía Ruiz', 'Camila', 2, now() - interval '3 hours', now() - interval '90 minutes', 'closed',
      10, null, 'Cuenta cerrada'
    );

  insert into public.gastro_tab_lines (
    organization_id, business_center_id, tab_id, dish_id, order_id, quantity, unit_price_cents
  )
  values
    (c_org, c_center, c_tab_open, c_dish_asado, c_order_salon, 1, 2200000),
    (c_org, c_center, c_tab_open, c_dish_mate, null, 1, 80000),
    (c_org, c_center, c_tab_closed, c_dish_asado, null, 1, 2200000),
    (c_org, c_center, c_tab_closed, c_dish_flan, null, 2, 450000);

  -- 12) Invoices for cobrado quotes (FB / code 6 / PV 1 / authorized)
  insert into public.invoices (
    id, organization_id, business_center_id, sell_quote_id, contact_id, created_by,
    voucher_type, voucher_type_code, point_of_sale, voucher_number,
    issue_date, currency, exchange_rate,
    net_amount_cents, vat_amount_cents, exempt_amount_cents, total_amount_cents,
    customer_document_type, customer_document_number, customer_tax_condition, customer_name,
    line_items, arca_status, cae, cae_expiration
  )
  values
    (
      c_invoice_1, c_org, c_center, 'pc-pq-pos-1', c_contact_walkin, v_owner_id,
      'FB', 6, 1, 1001,
      current_date, 'ARS', 1,
      132231, 27769, 0, 160000,
      'DNI', '30111222', 'consumidor_final', 'Carlos Pérez',
      '[{"name":"Mate cocido","qty":2,"unit_price_cents":80000,"total_cents":160000}]'::jsonb,
      'authorized', '71234567890123', (current_date + 10)
    ),
    (
      c_invoice_2, c_org, c_center, 'pc-pq-stay-1', c_contact_airbnb, v_owner_id,
      'FB', 6, 1, 1002,
      current_date, 'ARS', 1,
      21074380, 4425620, 0, 25500000,
      'DNI', '28444555', 'consumidor_final', 'Sofía Ruiz',
      '[{"name":"Estadía Cabaña Los Algarrobos (3 noches)","qty":3,"unit_price_cents":8500000,"total_cents":25500000}]'::jsonb,
      'authorized', '71234567890124', (current_date + 10)
    ),
    (
      c_invoice_3, c_org, c_center, 'pc-pq-tab-1', c_contact_manual, v_owner_id,
      'FB', 6, 1, 1003,
      current_date, 'ARS', 1,
      2561983, 538017, 0, 3100000,
      'DNI', '32999888', 'consumidor_final', 'Lucía Fernández',
      '[{"name":"Asado de tira","qty":1,"unit_price_cents":2200000},{"name":"Flan casero","qty":2,"unit_price_cents":450000}]'::jsonb,
      'authorized', '71234567890125', (current_date + 10)
    );

  raise notice 'Posada Champaqui seed complete for org % (center %)', c_org, c_center;
end;
$$;
