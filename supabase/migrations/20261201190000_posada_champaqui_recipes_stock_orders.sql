-- Posada Champaqui: dish recipes + inventory for 5 servings of each active plate,
-- and gastro orders with past ordered_at for demoing stock usage over time.
-- Idempotent for fixed demo UUIDs / SKUs.

do $$
declare
  c_org constant uuid := 'a1000000-0000-4000-8000-000000000001';
  c_center constant uuid := 'a1000000-0000-4000-8000-000000000002';

  -- Existing dishes
  c_dish_empanadas constant uuid := 'a1000000-0000-4000-8000-000000000d01';
  c_dish_locro constant uuid := 'a1000000-0000-4000-8000-000000000d02';
  c_dish_asado constant uuid := 'a1000000-0000-4000-8000-000000000d03';
  c_dish_humita constant uuid := 'a1000000-0000-4000-8000-000000000d04';
  c_dish_flan constant uuid := 'a1000000-0000-4000-8000-000000000d05';
  c_dish_mate constant uuid := 'a1000000-0000-4000-8000-000000000d06';
  c_dish_bruschetta constant uuid := 'a1000000-0000-4000-8000-000000000d08';

  -- Ingredient products
  c_prod_carne constant uuid := 'a1000000-0000-4000-8000-000000001001';
  c_prod_masa constant uuid := 'a1000000-0000-4000-8000-000000001002';
  c_prod_cebolla constant uuid := 'a1000000-0000-4000-8000-000000001003';
  c_prod_maiz constant uuid := 'a1000000-0000-4000-8000-000000001004';
  c_prod_porotos constant uuid := 'a1000000-0000-4000-8000-000000001005';
  c_prod_zapallo constant uuid := 'a1000000-0000-4000-8000-000000001006';
  c_prod_asado constant uuid := 'a1000000-0000-4000-8000-000000001007';
  c_prod_chimichurri constant uuid := 'a1000000-0000-4000-8000-000000001008';
  c_prod_choclo constant uuid := 'a1000000-0000-4000-8000-000000001009';
  c_prod_queso constant uuid := 'a1000000-0000-4000-8000-00000000100a';
  c_prod_leche constant uuid := 'a1000000-0000-4000-8000-00000000100b';
  c_prod_huevos constant uuid := 'a1000000-0000-4000-8000-00000000100c';
  c_prod_azucar constant uuid := 'a1000000-0000-4000-8000-00000000100d';
  c_prod_yerba constant uuid := 'a1000000-0000-4000-8000-00000000100e';
  c_prod_pan constant uuid := 'a1000000-0000-4000-8000-00000000100f';
  c_prod_tomate constant uuid := 'a1000000-0000-4000-8000-000000001010';
  c_prod_mozzarella constant uuid := 'a1000000-0000-4000-8000-000000001011';

  -- Inventory item ids
  c_inv_carne constant uuid := 'a1000000-0000-4000-8000-000000001101';
  c_inv_masa constant uuid := 'a1000000-0000-4000-8000-000000001102';
  c_inv_cebolla constant uuid := 'a1000000-0000-4000-8000-000000001103';
  c_inv_maiz constant uuid := 'a1000000-0000-4000-8000-000000001104';
  c_inv_porotos constant uuid := 'a1000000-0000-4000-8000-000000001105';
  c_inv_zapallo constant uuid := 'a1000000-0000-4000-8000-000000001106';
  c_inv_asado constant uuid := 'a1000000-0000-4000-8000-000000001107';
  c_inv_chimichurri constant uuid := 'a1000000-0000-4000-8000-000000001108';
  c_inv_choclo constant uuid := 'a1000000-0000-4000-8000-000000001109';
  c_inv_queso constant uuid := 'a1000000-0000-4000-8000-00000000110a';
  c_inv_leche constant uuid := 'a1000000-0000-4000-8000-00000000110b';
  c_inv_huevos constant uuid := 'a1000000-0000-4000-8000-00000000110c';
  c_inv_azucar constant uuid := 'a1000000-0000-4000-8000-00000000110d';
  c_inv_yerba constant uuid := 'a1000000-0000-4000-8000-00000000110e';
  c_inv_pan constant uuid := 'a1000000-0000-4000-8000-00000000110f';
  c_inv_tomate constant uuid := 'a1000000-0000-4000-8000-000000001110';
  c_inv_mozzarella constant uuid := 'a1000000-0000-4000-8000-000000001111';

  -- Past historical orders
  c_order_past_1 constant uuid := 'a1000000-0000-4000-8000-000000001201';
  c_order_past_2 constant uuid := 'a1000000-0000-4000-8000-000000001202';
  c_order_past_3 constant uuid := 'a1000000-0000-4000-8000-000000001203';
  c_order_past_4 constant uuid := 'a1000000-0000-4000-8000-000000001204';
  c_order_past_5 constant uuid := 'a1000000-0000-4000-8000-000000001205';
begin
  if not exists (select 1 from public.organizations where id = c_org) then
    raise notice 'Posada Champaqui org missing; skip recipes/stock seed';
    return;
  end if;

  -- Wipe previous demo recipes / ingredient products for this org (sku prefix).
  delete from public.gastro_dish_recipes where organization_id = c_org;

  delete from public.inventory_movements
  where organization_id = c_org
    and product_id in (
      select id from public.products
      where organization_id = c_org and sku like 'pc-ing-%'
    );

  delete from public.inventory_items
  where organization_id = c_org
    and product_id in (
      select id from public.products
      where organization_id = c_org and sku like 'pc-ing-%'
    );

  delete from public.products
  where organization_id = c_org and sku like 'pc-ing-%';

  -- Ingredient catalog (kind = service_material). Stock qty = sum of recipe needs * 5 servings.
  -- Empanadas: carne 0.5 + masa 0.4 + cebolla 0.1
  -- Locro: maíz 0.25 + porotos 0.2 + zapallo 0.25 + carne 0.2
  -- Asado: asado 0.45 + chimichurri 0.05
  -- Humita: choclo 0.35 + cebolla 0.08 + queso 0.08
  -- Flan: leche 0.3 + huevos 2 + azúcar 0.06
  -- Mate: yerba 0.04
  -- Bruschetta: pan 0.12 + tomate 0.15 + mozzarella 0.06
  -- Shared: carne (0.5+0.2)*5=3.5; cebolla (0.1+0.08)*5=0.9
  insert into public.products (
    id, organization_id, name, sku, description,
    unit_price_cents, currency, stock_quantity, reorder_threshold,
    is_active, kind, base_unit_code, pricing_unit_code, pricing_unit_quantity, metadata
  )
  values
    (c_prod_carne, c_org, 'Carne molida', 'pc-ing-carne', 'Insumo cocina · empanadas/locro',
     450000, 'ARS', 4, 1, true, 'service_material', 'kg', 'kg', 1,
     '{"demo":"posada_champaqui","servings_buffer":5}'::jsonb),
    (c_prod_masa, c_org, 'Masa para empanadas', 'pc-ing-masa', 'Insumo cocina',
     180000, 'ARS', 2, 1, true, 'service_material', 'kg', 'kg', 1,
     '{"demo":"posada_champaqui"}'::jsonb),
    (c_prod_cebolla, c_org, 'Cebolla', 'pc-ing-cebolla', 'Insumo cocina',
     80000, 'ARS', 1, 1, true, 'service_material', 'kg', 'kg', 1,
     '{"demo":"posada_champaqui"}'::jsonb),
    (c_prod_maiz, c_org, 'Maíz pisado', 'pc-ing-maiz', 'Insumo locro',
     120000, 'ARS', 2, 1, true, 'service_material', 'kg', 'kg', 1,
     '{"demo":"posada_champaqui"}'::jsonb),
    (c_prod_porotos, c_org, 'Porotos blancos', 'pc-ing-porotos', 'Insumo locro',
     150000, 'ARS', 1, 1, true, 'service_material', 'kg', 'kg', 1,
     '{"demo":"posada_champaqui"}'::jsonb),
    (c_prod_zapallo, c_org, 'Zapallo', 'pc-ing-zapallo', 'Insumo locro',
     90000, 'ARS', 2, 1, true, 'service_material', 'kg', 'kg', 1,
     '{"demo":"posada_champaqui"}'::jsonb),
    (c_prod_asado, c_org, 'Asado de tira (crudo)', 'pc-ing-asado', 'Insumo parrilla',
     780000, 'ARS', 3, 1, true, 'service_material', 'kg', 'kg', 1,
     '{"demo":"posada_champaqui"}'::jsonb),
    (c_prod_chimichurri, c_org, 'Chimichurri', 'pc-ing-chimichurri', 'Preparación lista',
     200000, 'ARS', 1, 1, true, 'service_material', 'kg', 'kg', 1,
     '{"demo":"posada_champaqui"}'::jsonb),
    (c_prod_choclo, c_org, 'Choclo', 'pc-ing-choclo', 'Insumo humita',
     110000, 'ARS', 2, 1, true, 'service_material', 'kg', 'kg', 1,
     '{"demo":"posada_champaqui"}'::jsonb),
    (c_prod_queso, c_org, 'Queso cremoso', 'pc-ing-queso', 'Insumo humita',
     320000, 'ARS', 1, 1, true, 'service_material', 'kg', 'kg', 1,
     '{"demo":"posada_champaqui"}'::jsonb),
    (c_prod_leche, c_org, 'Leche entera', 'pc-ing-leche', 'Insumo flan',
     95000, 'ARS', 2, 1, true, 'service_material', 'l', 'l', 1,
     '{"demo":"posada_champaqui"}'::jsonb),
    (c_prod_huevos, c_org, 'Huevos', 'pc-ing-huevos', 'Insumo flan',
     35000, 'ARS', 12, 6, true, 'service_material', 'unit', 'unit', 1,
     '{"demo":"posada_champaqui"}'::jsonb),
    (c_prod_azucar, c_org, 'Azúcar', 'pc-ing-azucar', 'Insumo flan',
     70000, 'ARS', 1, 1, true, 'service_material', 'kg', 'kg', 1,
     '{"demo":"posada_champaqui"}'::jsonb),
    (c_prod_yerba, c_org, 'Yerba mate', 'pc-ing-yerba', 'Insumo mate cocido',
     250000, 'ARS', 1, 1, true, 'service_material', 'kg', 'kg', 1,
     '{"demo":"posada_champaqui"}'::jsonb),
    (c_prod_pan, c_org, 'Pan de campo', 'pc-ing-pan', 'Insumo bruschetta',
     140000, 'ARS', 1, 1, true, 'service_material', 'kg', 'kg', 1,
     '{"demo":"posada_champaqui"}'::jsonb),
    (c_prod_tomate, c_org, 'Tomate', 'pc-ing-tomate', 'Insumo bruschetta',
     100000, 'ARS', 1, 1, true, 'service_material', 'kg', 'kg', 1,
     '{"demo":"posada_champaqui"}'::jsonb),
    (c_prod_mozzarella, c_org, 'Mozzarella', 'pc-ing-mozzarella', 'Insumo bruschetta',
     380000, 'ARS', 1, 1, true, 'service_material', 'kg', 'kg', 1,
     '{"demo":"posada_champaqui"}'::jsonb)
  on conflict (id) do update set
    name = excluded.name,
    sku = excluded.sku,
    description = excluded.description,
    unit_price_cents = excluded.unit_price_cents,
    currency = excluded.currency,
    kind = excluded.kind,
    base_unit_code = excluded.base_unit_code,
    is_active = true,
    updated_at = now();

  -- Center inventory: enough for 5 of each plate (shared ingredients summed).
  insert into public.inventory_items (
    id, organization_id, business_center_id, product_id,
    quantity_on_hand, quantity_reserved, unit_code, reorder_threshold
  )
  values
    (c_inv_carne, c_org, c_center, c_prod_carne, 3.5, 0, 'kg', 0.7),
    (c_inv_masa, c_org, c_center, c_prod_masa, 2.0, 0, 'kg', 0.4),
    (c_inv_cebolla, c_org, c_center, c_prod_cebolla, 0.9, 0, 'kg', 0.2),
    (c_inv_maiz, c_org, c_center, c_prod_maiz, 1.25, 0, 'kg', 0.25),
    (c_inv_porotos, c_org, c_center, c_prod_porotos, 1.0, 0, 'kg', 0.2),
    (c_inv_zapallo, c_org, c_center, c_prod_zapallo, 1.25, 0, 'kg', 0.25),
    (c_inv_asado, c_org, c_center, c_prod_asado, 2.25, 0, 'kg', 0.45),
    (c_inv_chimichurri, c_org, c_center, c_prod_chimichurri, 0.25, 0, 'kg', 0.05),
    (c_inv_choclo, c_org, c_center, c_prod_choclo, 1.75, 0, 'kg', 0.35),
    (c_inv_queso, c_org, c_center, c_prod_queso, 0.4, 0, 'kg', 0.08),
    (c_inv_leche, c_org, c_center, c_prod_leche, 1.5, 0, 'l', 0.3),
    (c_inv_huevos, c_org, c_center, c_prod_huevos, 10, 0, 'unit', 2),
    (c_inv_azucar, c_org, c_center, c_prod_azucar, 0.3, 0, 'kg', 0.06),
    (c_inv_yerba, c_org, c_center, c_prod_yerba, 0.2, 0, 'kg', 0.04),
    (c_inv_pan, c_org, c_center, c_prod_pan, 0.6, 0, 'kg', 0.12),
    (c_inv_tomate, c_org, c_center, c_prod_tomate, 0.75, 0, 'kg', 0.15),
    (c_inv_mozzarella, c_org, c_center, c_prod_mozzarella, 0.3, 0, 'kg', 0.06)
  on conflict (organization_id, business_center_id, product_id) do update set
    quantity_on_hand = excluded.quantity_on_hand,
    unit_code = excluded.unit_code,
    reorder_threshold = excluded.reorder_threshold,
    updated_at = now();

  -- Sync legacy products.stock_quantity roughly (integer units for UI that still reads it).
  update public.products p
  set stock_quantity = greatest(0, ceil(ii.quantity_on_hand)::int),
      updated_at = now()
  from public.inventory_items ii
  where ii.product_id = p.id
    and p.organization_id = c_org
    and p.sku like 'pc-ing-%';

  -- Opening restock movements (auditable).
  insert into public.inventory_movements (
    organization_id, business_center_id, product_id, inventory_item_id,
    movement_type, quantity_delta, unit_code, reference_type, note, created_at
  )
  select
    c_org, c_center, ii.product_id, ii.id,
    'restock', ii.quantity_on_hand, ii.unit_code, 'demo_seed',
    'Stock inicial Posada Champaqui · 5 porciones por plato',
    now() - interval '14 days'
  from public.inventory_items ii
  where ii.organization_id = c_org
    and ii.product_id in (
      select id from public.products where organization_id = c_org and sku like 'pc-ing-%'
    )
    and not exists (
      select 1 from public.inventory_movements im
      where im.organization_id = c_org
        and im.product_id = ii.product_id
        and im.reference_type = 'demo_seed'
        and im.note like 'Stock inicial Posada Champaqui%'
    );

  -- Recipes (qty per 1 plate)
  insert into public.gastro_dish_recipes (
    organization_id, business_center_id, dish_id, product_id, quantity, unit_code
  )
  values
    -- Empanadas de carne
    (c_org, c_center, c_dish_empanadas, c_prod_carne, 0.5, 'kg'),
    (c_org, c_center, c_dish_empanadas, c_prod_masa, 0.4, 'kg'),
    (c_org, c_center, c_dish_empanadas, c_prod_cebolla, 0.1, 'kg'),
    -- Locro
    (c_org, c_center, c_dish_locro, c_prod_maiz, 0.25, 'kg'),
    (c_org, c_center, c_dish_locro, c_prod_porotos, 0.2, 'kg'),
    (c_org, c_center, c_dish_locro, c_prod_zapallo, 0.25, 'kg'),
    (c_org, c_center, c_dish_locro, c_prod_carne, 0.2, 'kg'),
    -- Asado
    (c_org, c_center, c_dish_asado, c_prod_asado, 0.45, 'kg'),
    (c_org, c_center, c_dish_asado, c_prod_chimichurri, 0.05, 'kg'),
    -- Humita
    (c_org, c_center, c_dish_humita, c_prod_choclo, 0.35, 'kg'),
    (c_org, c_center, c_dish_humita, c_prod_cebolla, 0.08, 'kg'),
    (c_org, c_center, c_dish_humita, c_prod_queso, 0.08, 'kg'),
    -- Flan
    (c_org, c_center, c_dish_flan, c_prod_leche, 0.3, 'l'),
    (c_org, c_center, c_dish_flan, c_prod_huevos, 2, 'unit'),
    (c_org, c_center, c_dish_flan, c_prod_azucar, 0.06, 'kg'),
    -- Mate
    (c_org, c_center, c_dish_mate, c_prod_yerba, 0.04, 'kg'),
    -- Bruschetta
    (c_org, c_center, c_dish_bruschetta, c_prod_pan, 0.12, 'kg'),
    (c_org, c_center, c_dish_bruschetta, c_prod_tomate, 0.15, 'kg'),
    (c_org, c_center, c_dish_bruschetta, c_prod_mozzarella, 0.06, 'kg')
  on conflict (dish_id, product_id) do update set
    quantity = excluded.quantity,
    unit_code = excluded.unit_code,
    updated_at = now();

  -- Backdate existing demo orders so the board shows history.
  update public.gastro_orders
  set ordered_at = now() - interval '5 days',
      updated_at = now()
  where id = 'a1000000-0000-4000-8000-000000000e04'; -- delivered pedidosya

  update public.gastro_orders
  set ordered_at = now() - interval '3 days',
      updated_at = now()
  where id = 'a1000000-0000-4000-8000-000000000e05'; -- cancelled rappi

  update public.gastro_orders
  set ordered_at = now() - interval '2 days',
      updated_at = now()
  where id = 'a1000000-0000-4000-8000-000000000e06'; -- ready salon

  update public.gastro_orders
  set ordered_at = now() - interval '1 day',
      updated_at = now()
  where id in (
    'a1000000-0000-4000-8000-000000000e02',
    'a1000000-0000-4000-8000-000000000e08'
  );

  -- Additional past delivered orders (stock already consumed in the demo narrative).
  delete from public.gastro_order_lines
  where order_id in (c_order_past_1, c_order_past_2, c_order_past_3, c_order_past_4, c_order_past_5);

  delete from public.gastro_orders
  where id in (c_order_past_1, c_order_past_2, c_order_past_3, c_order_past_4, c_order_past_5);

  insert into public.gastro_orders (
    id, organization_id, business_center_id, channel, mode, status,
    pay_method, pay_status, subtotal_cents, delivery_fee_cents, total_cents,
    guest_name, guest_phone, ordered_at, notes
  )
  values
    (
      c_order_past_1, c_org, c_center, 'salon', 'mesa', 'delivered',
      'cash', 'paid', 3700000, 0, 3700000,
      'Familia Ríos', '+5493515550201',
      now() - interval '10 days',
      'Pedido histórico · 2 asados + locro'
    ),
    (
      c_order_past_2, c_org, c_center, 'web', 'retiro', 'delivered',
      'mp', 'paid', 2280000, 0, 2280000,
      'Julieta Mora', '+5493515550202',
      now() - interval '8 days',
      'Pedido histórico · empanadas + humita + flan'
    ),
    (
      c_order_past_3, c_org, c_center, 'whatsapp', 'delivery', 'delivered',
      'cash', 'paid', 2060000, 60000, 2120000,
      'Pedro Álvarez', '+5493515550203',
      now() - interval '6 days',
      'Pedido histórico · locro + bruschetta + mate'
    ),
    (
      c_order_past_4, c_org, c_center, 'pedidosya', 'delivery', 'delivered',
      'platform', 'paid', 4400000, 0, 4400000,
      'Cliente PedidosYa #8810', null,
      now() - interval '4 days',
      'Pedido histórico · 2 asados'
    ),
    (
      c_order_past_5, c_org, c_center, 'salon', 'mesa', 'delivered',
      'card', 'paid', 1630000, 0, 1630000,
      'Ana Quiroga', '+5493515550205',
      now() - interval '2 days 6 hours',
      'Pedido histórico · empanadas + flan + mate'
    );

  insert into public.gastro_order_lines (
    organization_id, business_center_id, order_id, dish_id, quantity, unit_price_cents
  )
  values
    (c_org, c_center, c_order_past_1, c_dish_asado, 2, 2200000),
    (c_org, c_center, c_order_past_1, c_dish_locro, 1, 1800000),
    (c_org, c_center, c_order_past_2, c_dish_empanadas, 1, 150000),
    (c_org, c_center, c_order_past_2, c_dish_humita, 1, 1200000),
    (c_org, c_center, c_order_past_2, c_dish_flan, 2, 450000),
    (c_org, c_center, c_order_past_3, c_dish_locro, 1, 1800000),
    (c_org, c_center, c_order_past_3, c_dish_bruschetta, 1, 780000),
    (c_org, c_center, c_order_past_3, c_dish_mate, 1, 80000),
    (c_org, c_center, c_order_past_4, c_dish_asado, 2, 2200000),
    (c_org, c_center, c_order_past_5, c_dish_empanadas, 1, 150000),
    (c_org, c_center, c_order_past_5, c_dish_flan, 1, 450000),
    (c_org, c_center, c_order_past_5, c_dish_mate, 2, 80000);

  -- Sale movements for past orders (illustrates stock usage; on-hand already set to remaining 5 servings).
  insert into public.inventory_movements (
    organization_id, business_center_id, product_id, inventory_item_id,
    movement_type, quantity_delta, unit_code, reference_type, reference_id, note, created_at
  )
  values
    -- past_1: 2 asado + 1 locro
    (c_org, c_center, c_prod_asado, c_inv_asado, 'sale', -0.9, 'kg', 'gastro_order', c_order_past_1, 'Consumo cocina · pedido histórico', now() - interval '10 days'),
    (c_org, c_center, c_prod_chimichurri, c_inv_chimichurri, 'sale', -0.1, 'kg', 'gastro_order', c_order_past_1, 'Consumo cocina · pedido histórico', now() - interval '10 days'),
    (c_org, c_center, c_prod_maiz, c_inv_maiz, 'sale', -0.25, 'kg', 'gastro_order', c_order_past_1, 'Consumo cocina · pedido histórico', now() - interval '10 days'),
    (c_org, c_center, c_prod_porotos, c_inv_porotos, 'sale', -0.2, 'kg', 'gastro_order', c_order_past_1, 'Consumo cocina · pedido histórico', now() - interval '10 days'),
    (c_org, c_center, c_prod_zapallo, c_inv_zapallo, 'sale', -0.25, 'kg', 'gastro_order', c_order_past_1, 'Consumo cocina · pedido histórico', now() - interval '10 days'),
    (c_org, c_center, c_prod_carne, c_inv_carne, 'sale', -0.2, 'kg', 'gastro_order', c_order_past_1, 'Consumo cocina · pedido histórico', now() - interval '10 days'),
    -- past_2: empanadas + humita + 2 flan
    (c_org, c_center, c_prod_carne, c_inv_carne, 'sale', -0.5, 'kg', 'gastro_order', c_order_past_2, 'Consumo cocina · pedido histórico', now() - interval '8 days'),
    (c_org, c_center, c_prod_masa, c_inv_masa, 'sale', -0.4, 'kg', 'gastro_order', c_order_past_2, 'Consumo cocina · pedido histórico', now() - interval '8 days'),
    (c_org, c_center, c_prod_cebolla, c_inv_cebolla, 'sale', -0.18, 'kg', 'gastro_order', c_order_past_2, 'Consumo cocina · pedido histórico', now() - interval '8 days'),
    (c_org, c_center, c_prod_choclo, c_inv_choclo, 'sale', -0.35, 'kg', 'gastro_order', c_order_past_2, 'Consumo cocina · pedido histórico', now() - interval '8 days'),
    (c_org, c_center, c_prod_queso, c_inv_queso, 'sale', -0.08, 'kg', 'gastro_order', c_order_past_2, 'Consumo cocina · pedido histórico', now() - interval '8 days'),
    (c_org, c_center, c_prod_leche, c_inv_leche, 'sale', -0.6, 'l', 'gastro_order', c_order_past_2, 'Consumo cocina · pedido histórico', now() - interval '8 days'),
    (c_org, c_center, c_prod_huevos, c_inv_huevos, 'sale', -4, 'unit', 'gastro_order', c_order_past_2, 'Consumo cocina · pedido histórico', now() - interval '8 days'),
    (c_org, c_center, c_prod_azucar, c_inv_azucar, 'sale', -0.12, 'kg', 'gastro_order', c_order_past_2, 'Consumo cocina · pedido histórico', now() - interval '8 days');

  raise notice 'Posada Champaqui recipes + stock (5 servings/plate) + past orders applied';
end;
$$;
