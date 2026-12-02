-- Convert desk Servicios mock fixtures (SVC_*) into live Posada Champaqui rows.
-- Replaces prior hospitality service seed for this org only.

do $$
declare
  c_org constant uuid := 'a1000000-0000-4000-8000-000000000001';
  c_center constant uuid := 'a1000000-0000-4000-8000-000000000002';

  -- Providers (desk SVC_PROS)
  c_pro_ana constant uuid := 'a1000000-0000-4000-8000-000000000510';
  c_pro_camila constant uuid := 'a1000000-0000-4000-8000-000000000511';
  c_pro_joaquin constant uuid := 'a1000000-0000-4000-8000-000000000512';
  c_pro_souvik constant uuid := 'a1000000-0000-4000-8000-000000000513';
  c_pro_martin constant uuid := 'a1000000-0000-4000-8000-000000000514';

  -- Resources (desk SVC_RESOURCES)
  c_res_consultorio constant uuid := 'a1000000-0000-4000-8000-000000000610';
  c_res_spa constant uuid := 'a1000000-0000-4000-8000-000000000611';
  c_res_combi constant uuid := 'a1000000-0000-4000-8000-000000000612';
  c_res_kit constant uuid := 'a1000000-0000-4000-8000-000000000613';

  -- Offers (desk SVC_CATALOG)
  c_off_consulta constant uuid := 'a1000000-0000-4000-8000-000000000410';
  c_off_seguimiento constant uuid := 'a1000000-0000-4000-8000-000000000411';
  c_off_masaje constant uuid := 'a1000000-0000-4000-8000-000000000412';
  c_off_tour constant uuid := 'a1000000-0000-4000-8000-000000000413';
  c_off_traslado constant uuid := 'a1000000-0000-4000-8000-000000000414';
  c_off_asesoria constant uuid := 'a1000000-0000-4000-8000-000000000415';
  c_off_instalacion constant uuid := 'a1000000-0000-4000-8000-000000000416';

  -- Bookings (desk SVC_JOBS)
  c_bk_0050 constant uuid := 'a1000000-0000-4000-8000-000000000710';
  c_bk_0049 constant uuid := 'a1000000-0000-4000-8000-000000000711';
  c_bk_0051 constant uuid := 'a1000000-0000-4000-8000-000000000712';
  c_bk_0048 constant uuid := 'a1000000-0000-4000-8000-000000000713';
  c_bk_0047 constant uuid := 'a1000000-0000-4000-8000-000000000714';
  c_bk_0046 constant uuid := 'a1000000-0000-4000-8000-000000000715';
  c_bk_0045 constant uuid := 'a1000000-0000-4000-8000-000000000716';

  -- Commission rules / runs (desk SVC_PAYOUTS)
  c_rule_ana constant uuid := 'a1000000-0000-4000-8000-000000000810';
  c_rule_camila constant uuid := 'a1000000-0000-4000-8000-000000000811';
  c_rule_joaquin constant uuid := 'a1000000-0000-4000-8000-000000000812';
  c_rule_martin constant uuid := 'a1000000-0000-4000-8000-000000000813';

  c_run_ana constant uuid := 'a1000000-0000-4000-8000-000000000820';
  c_run_camila constant uuid := 'a1000000-0000-4000-8000-000000000821';
  c_run_joaquin constant uuid := 'a1000000-0000-4000-8000-000000000822';
  c_run_martin constant uuid := 'a1000000-0000-4000-8000-000000000823';
begin
  if not exists (select 1 from public.organizations where id = c_org) then
    raise notice 'Posada Champaqui services mock seed skipped: organization missing.';
    return;
  end if;

  if not exists (
    select 1 from public.business_centers where id = c_center and organization_id = c_org
  ) then
    raise notice 'Posada Champaqui services mock seed skipped: business center missing.';
    return;
  end if;

  -- Detach sell quotes that point at prior service rows for this org.
  update public.sell_quotes
  set source_id = null
  where organization_id = c_org
    and source in ('service_booking', 'service_commission');

  delete from public.service_commission_runs where organization_id = c_org;
  delete from public.service_commission_rules where organization_id = c_org;
  delete from public.service_bookings where organization_id = c_org;
  delete from public.service_provider_offers where organization_id = c_org;
  delete from public.service_provider_hours where organization_id = c_org;
  delete from public.service_provider_blocks where organization_id = c_org;
  delete from public.service_offer_variants where organization_id = c_org;
  delete from public.service_offer_materials where organization_id = c_org;

  update public.service_offers
  set default_provider_id = null, default_resource_id = null
  where organization_id = c_org;

  delete from public.service_offers where organization_id = c_org;
  delete from public.service_providers where organization_id = c_org;
  delete from public.service_resources where organization_id = c_org;

  -- Providers
  insert into public.service_providers (
    id, organization_id, business_center_id, display_name, role_label, email,
    access_scope, commission_percent, modalities, is_active, metadata
  )
  values
    (
      c_pro_ana, c_org, c_center, 'Ana Torres', 'Profesional · Consultas',
      'ana@posadachampaqui.demo', 'self', 30.00, array['on_site','online'], true,
      jsonb_build_object('deskKey', 'Ana Torres')
    ),
    (
      c_pro_camila, c_org, c_center, 'Camila Vega', 'Terapeuta · Bienestar',
      'camila@posadachampaqui.demo', 'self', 35.00, array['on_site'], true,
      jsonb_build_object('deskKey', 'Camila Vega')
    ),
    (
      c_pro_joaquin, c_org, c_center, 'Joaquín Paz', 'Guía · Experiencias y traslados',
      'joaquin@posadachampaqui.demo', 'self', 20.00, array['on_site','stay'], true,
      jsonb_build_object('deskKey', 'Joaquín Paz')
    ),
    (
      c_pro_souvik, c_org, c_center, 'Souvik Samanta', 'Propietario · Asesoramiento',
      'souvik@posadachampaqui.demo', 'organization', null, array['online','home'], true,
      jsonb_build_object('deskKey', 'Souvik Samanta', 'commissionLabel', 'Sin reparto')
    ),
    (
      c_pro_martin, c_org, c_center, 'Martín Ruiz', 'Técnico · Trabajos a cotizar',
      'martin@posadachampaqui.demo', 'self', 25.00, array['home'], true,
      jsonb_build_object('deskKey', 'Martín Ruiz')
    );

  -- Provider hours (0=Sun … 6=Sat)
  insert into public.service_provider_hours (
    organization_id, business_center_id, provider_id, day_of_week, start_time, end_time
  )
  values
    -- Ana Torres: Lun–Vie 09–17
    (c_org, c_center, c_pro_ana, 1, '09:00', '17:00'),
    (c_org, c_center, c_pro_ana, 2, '09:00', '17:00'),
    (c_org, c_center, c_pro_ana, 3, '09:00', '17:00'),
    (c_org, c_center, c_pro_ana, 4, '09:00', '17:00'),
    (c_org, c_center, c_pro_ana, 5, '09:00', '17:00'),
    -- Camila Vega: Mar–Sáb 10–19
    (c_org, c_center, c_pro_camila, 2, '10:00', '19:00'),
    (c_org, c_center, c_pro_camila, 3, '10:00', '19:00'),
    (c_org, c_center, c_pro_camila, 4, '10:00', '19:00'),
    (c_org, c_center, c_pro_camila, 5, '10:00', '19:00'),
    (c_org, c_center, c_pro_camila, 6, '10:00', '19:00'),
    -- Joaquín Paz: Lun–Sáb 09–21
    (c_org, c_center, c_pro_joaquin, 1, '09:00', '21:00'),
    (c_org, c_center, c_pro_joaquin, 2, '09:00', '21:00'),
    (c_org, c_center, c_pro_joaquin, 3, '09:00', '21:00'),
    (c_org, c_center, c_pro_joaquin, 4, '09:00', '21:00'),
    (c_org, c_center, c_pro_joaquin, 5, '09:00', '21:00'),
    (c_org, c_center, c_pro_joaquin, 6, '09:00', '21:00'),
    -- Souvik: Lun–Vie 10–18
    (c_org, c_center, c_pro_souvik, 1, '10:00', '18:00'),
    (c_org, c_center, c_pro_souvik, 2, '10:00', '18:00'),
    (c_org, c_center, c_pro_souvik, 3, '10:00', '18:00'),
    (c_org, c_center, c_pro_souvik, 4, '10:00', '18:00'),
    (c_org, c_center, c_pro_souvik, 5, '10:00', '18:00'),
    -- Martín: Lun, Mié, Vie 08–16
    (c_org, c_center, c_pro_martin, 1, '08:00', '16:00'),
    (c_org, c_center, c_pro_martin, 3, '08:00', '16:00'),
    (c_org, c_center, c_pro_martin, 5, '08:00', '16:00');

  -- Resources
  insert into public.service_resources (
    id, organization_id, business_center_id, name, resource_type, capacity,
    hours_label, is_active, metadata
  )
  values
    (
      c_res_consultorio, c_org, c_center, 'Consultorio 1', 'space', 1,
      'Lun a vie · 09–18 h', true, jsonb_build_object('uses', 'Consultas')
    ),
    (
      c_res_spa, c_org, c_center, 'Cabina de spa', 'space', 1,
      'Mar a sáb · 10–19 h', true, jsonb_build_object('uses', 'Masaje')
    ),
    (
      c_res_combi, c_org, c_center, 'Combi', 'vehicle', 8,
      'Según salidas', true, jsonb_build_object('uses', 'City tour · Traslado')
    ),
    (
      c_res_kit, c_org, c_center, 'Kit de instalación', 'equipment', 1,
      'Según agenda', true, jsonb_build_object('uses', 'Instalación')
    );

  -- Offers (pricePesos * 100 → price_cents)
  insert into public.service_offers (
    id, organization_id, business_center_id, name, category, kind,
    duration_minutes, capacity, buffer_minutes, price_cents, charge_mode, unit_label,
    deposit_percent, travel_surcharge_cents, modalities,
    default_provider_id, default_resource_id, description, client_notes,
    is_bookable, is_active, metadata
  )
  values
    (
      c_off_consulta, c_org, c_center, 'Consulta inicial', 'Consultas', 'turno',
      45, 1, 10, 2500000, 'fixed', null,
      40, 0, array['on_site','online'],
      c_pro_ana, c_res_consultorio,
      'Primera entrevista para entender el caso y definir los próximos pasos.',
      'Traé la documentación que quieras revisar.',
      true, true, jsonb_build_object('deskIcon', 'layers')
    ),
    (
      c_off_seguimiento, c_org, c_center, 'Seguimiento', 'Consultas', 'turno',
      30, 1, 10, 1800000, 'fixed', null,
      0, 0, array['online'],
      c_pro_ana, null,
      'Continuación de la consulta inicial.',
      null,
      true, true, jsonb_build_object('deskIcon', 'clock')
    ),
    (
      c_off_masaje, c_org, c_center, 'Masaje descontracturante', 'Bienestar', 'turno',
      50, 1, 10, 3200000, 'fixed', null,
      0, 0, array['on_site'],
      c_pro_camila, c_res_spa,
      'Masaje en cabina. Si el huésped lo pide, también se coordina en la habitación.',
      'Avisá si hay alguna zona a evitar.',
      true, true, jsonb_build_object('deskIcon', 'clock')
    ),
    (
      c_off_tour, c_org, c_center, 'City tour al atardecer', 'Experiencias', 'experiencia',
      180, 8, 30, 1800000, 'per_person', 'persona',
      40, 0, array['on_site'],
      c_pro_joaquin, c_res_combi,
      'Recorrido de tres horas con salida desde el hotel. Cada salida tiene cupo para ocho personas.',
      'Punto de encuentro: recepción, 15 minutos antes.',
      true, true, jsonb_build_object('deskIcon', 'globe')
    ),
    (
      c_off_traslado, c_org, c_center, 'Traslado al aeropuerto', 'Traslados', 'extra',
      0, 4, 0, 1500000, 'per_unit', 'trayecto',
      0, 0, array['stay'],
      c_pro_joaquin, c_res_combi,
      'Extra sin horario fijo. Se coordina con el huésped y se puede cargar a la estadía.',
      null,
      true, true, jsonb_build_object('deskIcon', 'cart')
    ),
    (
      c_off_asesoria, c_org, c_center, 'Asesoramiento profesional', 'Asesoramiento', 'turno',
      60, 1, 10, 3000000, 'per_hour', null,
      40, 500000, array['online','home'],
      c_pro_souvik, null,
      'Asesoramiento por hora, en línea o a domicilio.',
      null,
      true, true, jsonb_build_object('deskIcon', 'bot')
    ),
    (
      c_off_instalacion, c_org, c_center, 'Instalación y puesta a punto', 'Trabajos', 'cotizacion',
      120, 1, 15, 0, 'quote', null,
      50, 0, array['home'],
      c_pro_martin, c_res_kit,
      'Trabajo a medida. Se cotiza antes de reservar y puede incluir materiales.',
      null,
      true, true, jsonb_build_object('deskIcon', 'gear')
    );

  -- Variants from desk catalog
  insert into public.service_offer_variants (
    organization_id, business_center_id, offer_id, name, duration_minutes, price_cents, sort_order, is_active
  )
  values
    (c_org, c_center, c_off_consulta, 'Consulta estándar', 45, 2500000, 1, true),
    (c_org, c_center, c_off_consulta, 'Consulta extendida', 60, 3200000, 2, true),
    (c_org, c_center, c_off_masaje, '50 minutos', 50, 3200000, 1, true),
    (c_org, c_center, c_off_masaje, '80 minutos', 80, 4600000, 2, true),
    (c_org, c_center, c_off_tour, 'Compartido', 180, 1800000, 1, true),
    (c_org, c_center, c_off_tour, 'Privado', 180, 9600000, 2, true);

  -- Provider ↔ offer links
  insert into public.service_provider_offers (
    organization_id, business_center_id, provider_id, offer_id, is_active
  )
  values
    (c_org, c_center, c_pro_ana, c_off_consulta, true),
    (c_org, c_center, c_pro_ana, c_off_seguimiento, true),
    (c_org, c_center, c_pro_camila, c_off_masaje, true),
    (c_org, c_center, c_pro_joaquin, c_off_tour, true),
    (c_org, c_center, c_pro_joaquin, c_off_traslado, true),
    (c_org, c_center, c_pro_souvik, c_off_asesoria, true),
    (c_org, c_center, c_pro_martin, c_off_instalacion, true);

  -- Bookings from SVC_JOBS (desk dates preserved)
  insert into public.service_bookings (
    id, organization_id, business_center_id, offer_id,
    client_name, client_phone, provider_id, resource_id, kind,
    party_label, party_count, scheduled_date, start_time, end_time,
    duration_minutes, status, modality, price_cents, deposit_cents, paid_cents,
    pay_status, notes, history, metadata
  )
  values
    (
      c_bk_0050, c_org, c_center, c_off_tour,
      'Familia Rossi', '+54 351 555-0177', c_pro_joaquin, c_res_combi, 'experiencia',
      '4 de 8', 4, date '2026-11-21', '18:00', '21:00',
      180, 'confirmed', 'on_site', 7200000, 2880000, 2880000,
      'deposit', 'Salida desde recepción',
      jsonb_build_array(
        jsonb_build_object('at', '2026-11-21T09:10:00-03:00', 'text', 'Salida reservada'),
        jsonb_build_object('at', '2026-11-21T09:12:00-03:00', 'text', 'Seña de 4 personas registrada')
      ),
      jsonb_build_object('deskId', 'SRV-0050', 'slot', '18:00–21:00', 'payLabel', 'Seña · Transferencia')
    ),
    (
      c_bk_0049, c_org, c_center, c_off_masaje,
      'Diego Fernández', '+54 351 555-0109', c_pro_camila, c_res_spa, 'turno',
      '1 persona', 1, date '2026-11-21', '11:00', '11:50',
      50, 'confirmed', 'on_site', 3200000, 0, 3200000,
      'paid', null,
      jsonb_build_array(
        jsonb_build_object('at', '2026-11-20T19:40:00-03:00', 'text', 'Turno reservado'),
        jsonb_build_object('at', '2026-11-20T19:41:00-03:00', 'text', 'Pago registrado')
      ),
      jsonb_build_object('deskId', 'SRV-0049', 'slot', '11:00–11:50', 'payLabel', 'Pago · Tarjeta')
    ),
    (
      c_bk_0051, c_org, c_center, c_off_traslado,
      'María López', '+54 351 555-0142', c_pro_joaquin, c_res_combi, 'extra',
      '1 trayecto', 1, date '2026-11-21', null, null,
      null, 'confirmed', 'stay', 1500000, 0, 0,
      'unpaid', 'Vuelo a las 16:40',
      jsonb_build_array(
        jsonb_build_object('at', '2026-11-21T08:20:00-03:00', 'text', 'Extra pedido desde recepción')
      ),
      jsonb_build_object('deskId', 'SRV-0051', 'slot', 'A coordinar', 'payLabel', 'A cargar en la estadía')
    ),
    (
      c_bk_0048, c_org, c_center, c_off_consulta,
      'Lucía Gómez', '+54 351 555-0118', c_pro_ana, c_res_consultorio, 'turno',
      '1 persona', 1, date '2026-11-02', '09:00', '09:45',
      45, 'confirmed', 'on_site', 2500000, 1000000, 1000000,
      'deposit', null,
      jsonb_build_array(
        jsonb_build_object('at', '2026-11-01T16:00:00-03:00', 'text', 'Reserva creada'),
        jsonb_build_object('at', '2026-11-01T16:10:00-03:00', 'text', 'Seña registrada'),
        jsonb_build_object('at', '2026-11-01T16:11:00-03:00', 'text', 'Confirmación enviada')
      ),
      jsonb_build_object('deskId', 'SRV-0048', 'slot', '09:00–09:45', 'payLabel', 'Seña · Transferencia')
    ),
    (
      c_bk_0047, c_org, c_center, c_off_asesoria,
      'Diego Fernández', '+54 351 555-0109', c_pro_souvik, null, 'turno',
      '1 persona', 1, date '2026-11-21', '10:00', '12:00',
      120, 'in_progress', 'online', 6000000, 0, 0,
      'unpaid', 'Llamada por Meet',
      jsonb_build_array(
        jsonb_build_object('at', '2026-11-21T10:00:00-03:00', 'text', 'Servicio iniciado')
      ),
      jsonb_build_object('deskId', 'SRV-0047', 'slot', '2 horas', 'payLabel', 'Sin seña')
    ),
    (
      c_bk_0046, c_org, c_center, c_off_instalacion,
      'María López', '+54 351 555-0142', c_pro_martin, c_res_kit, 'cotizacion',
      '1 trabajo', 1, date '2026-11-20', '15:00', '17:00',
      120, 'completed', 'home', 9600000, 4800000, 4800000,
      'partial', null,
      jsonb_build_array(
        jsonb_build_object('at', '2026-10-31T15:00:00-03:00', 'text', 'Presupuesto aceptado'),
        jsonb_build_object('at', '2026-10-31T15:20:00-03:00', 'text', 'Pago parcial registrado')
      ),
      jsonb_build_object('deskId', 'SRV-0046', 'slot', '2 horas', 'payLabel', 'Pago · Efectivo', 'deskServiceName', 'Instalación y materiales')
    ),
    (
      c_bk_0045, c_org, c_center, c_off_seguimiento,
      'Sandra Marengo', '+54 351 555-0190', c_pro_ana, null, 'turno',
      '1 persona', 1, date '2026-11-02', '09:00', '09:30',
      30, 'no_show', 'online', 1800000, 720000, 720000,
      'deposit', null,
      jsonb_build_array(
        jsonb_build_object('at', '2026-10-30T09:00:00-03:00', 'text', 'Reserva creada'),
        jsonb_build_object('at', '2026-10-30T09:05:00-03:00', 'text', 'Seña registrada'),
        jsonb_build_object('at', '2026-11-02T09:30:00-03:00', 'text', 'Ausencia registrada')
      ),
      jsonb_build_object('deskId', 'SRV-0045', 'slot', '30 min', 'payLabel', 'Seña retenida')
    );

  -- Commission rules + November 2026 runs from SVC_PAYOUTS
  insert into public.service_commission_rules (
    id, organization_id, business_center_id, provider_id, base, percent, exclude_materials, is_active, metadata
  )
  values
    (c_rule_ana, c_org, c_center, c_pro_ana, 'collected', 30.00, true, true, '{}'::jsonb),
    (c_rule_camila, c_org, c_center, c_pro_camila, 'collected', 35.00, true, true, '{}'::jsonb),
    (c_rule_joaquin, c_org, c_center, c_pro_joaquin, 'collected', 20.00, true, true, '{}'::jsonb),
    (c_rule_martin, c_org, c_center, c_pro_martin, 'collected', 25.00, true, true, '{}'::jsonb);

  insert into public.service_commission_runs (
    id, organization_id, business_center_id, provider_id,
    period_start, period_end, status, total_cents, notes, metadata
  )
  values
    (
      c_run_ana, c_org, c_center, c_pro_ana,
      date '2026-11-01', date '2026-11-30', 'calculated', 10800000,
      'Ya se liquidaron $60.000. Quedan $48.000 por pagar.',
      jsonb_build_object('basePesos', 360000, 'statusLabel', 'Parcial', 'paidPesos', 60000, 'pendingPesos', 48000)
    ),
    (
      c_run_camila, c_org, c_center, c_pro_camila,
      date '2026-11-01', date '2026-11-30', 'draft', 4200000,
      'Sin liquidaciones este mes.',
      jsonb_build_object('basePesos', 120000, 'statusLabel', 'Pendiente')
    ),
    (
      c_run_joaquin, c_org, c_center, c_pro_joaquin,
      date '2026-11-01', date '2026-11-30', 'draft', 2880000,
      'Incluye city tour y traslados cobrados.',
      jsonb_build_object('basePesos', 144000, 'statusLabel', 'Pendiente')
    ),
    (
      c_run_martin, c_org, c_center, c_pro_martin,
      date '2026-11-01', date '2026-11-30', 'settled', 6000000,
      'Última liquidación el 12 de noviembre.',
      jsonb_build_object('basePesos', 240000, 'statusLabel', 'Liquidado')
    );
end $$;
