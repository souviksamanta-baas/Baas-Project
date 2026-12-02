-- Hospitality foundation: hoteleria vertical, independent feature flags,
-- contacts guest channels, products.kind, sell_quotes.source for presupuesto counters.

-- ---------------------------------------------------------------------------
-- Vertical: hoteleria
-- ---------------------------------------------------------------------------
insert into public.organization_verticals (slug, display_name, description, sort_order, suggested_feature_flags)
values (
  'hoteleria',
  'Hotelería',
  'Alojamiento con habitaciones, estadías y cobros.',
  29,
  jsonb_build_object(
    'hoteleria', true,
    'gastronomy', false,
    'services', false,
    'appointments', false,
    'commerce_inventory', true,
    'commerce_pos', true
  )
)
on conflict (slug) do update
set
  display_name = excluded.display_name,
  description = excluded.description,
  sort_order = excluded.sort_order,
  suggested_feature_flags = excluded.suggested_feature_flags,
  is_active = true,
  updated_at = now();

-- ---------------------------------------------------------------------------
-- Vertical: restaurante — gastronomy flags
-- ---------------------------------------------------------------------------
update public.organization_verticals
set
  suggested_feature_flags = coalesce(suggested_feature_flags, '{}'::jsonb) || jsonb_build_object(
    'gastronomy', true,
    'hoteleria', false,
    'services', false,
    'appointments', false,
    'commerce_inventory', true,
    'commerce_pos', true,
    'commerce_purchases', true,
    'commerce_suppliers', true
  ),
  updated_at = now()
where slug = 'restaurante';

-- ---------------------------------------------------------------------------
-- Services verticals — merge services:true
-- ---------------------------------------------------------------------------
update public.organization_verticals
set
  suggested_feature_flags = coalesce(suggested_feature_flags, '{}'::jsonb) || jsonb_build_object('services', true),
  updated_at = now()
where slug in ('servicios_profesionales', 'clinica', 'taller');

-- ---------------------------------------------------------------------------
-- organizations.feature_flags default (+ services / gastronomy / hoteleria)
-- ---------------------------------------------------------------------------
alter table public.organizations
  alter column feature_flags set default jsonb_build_object(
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
    'gastronomy', false,
    'help_privacy', true,
    'hoteleria', false,
    'inbox', true,
    'integrations', true,
    'integrations_email', true,
    'integrations_instagram', true,
    'integrations_messenger', true,
    'integrations_sms', true,
    'integrations_whatsapp', true,
    'multi_sucursales', false,
    'notifications', true,
    'services', false,
    'tasks', true
  );

-- ---------------------------------------------------------------------------
-- contacts: wider channels + guest_profile
-- ---------------------------------------------------------------------------
alter table public.contacts
  drop constraint if exists contacts_channel_check;

alter table public.contacts
  add constraint contacts_channel_check
  check (channel in (
    'whatsapp',
    'instagram',
    'facebook',
    'email',
    'phone',
    'manual',
    'walk_in',
    'airbnb',
    'booking'
  ));

alter table public.contacts
  add column if not exists guest_profile jsonb not null default '{}'::jsonb;

-- ---------------------------------------------------------------------------
-- products.kind
-- ---------------------------------------------------------------------------
alter table public.products
  add column if not exists kind text not null default 'stock';

alter table public.products
  drop constraint if exists products_kind_check;

alter table public.products
  add constraint products_kind_check
  check (kind in ('stock', 'service_material', 'other'));

-- ---------------------------------------------------------------------------
-- sell_quotes: presupuesto source counter
-- ---------------------------------------------------------------------------
alter table public.sell_quotes
  add column if not exists source text not null default 'pos';

alter table public.sell_quotes
  drop constraint if exists sell_quotes_source_check;

alter table public.sell_quotes
  add constraint sell_quotes_source_check
  check (source in (
    'pos',
    'service_booking',
    'service_commission',
    'lodging_stay',
    'gastro_tab',
    'gastro_order',
    'manual'
  ));

alter table public.sell_quotes
  add column if not exists source_id text;

create index if not exists sell_quotes_center_source_created_idx
  on public.sell_quotes (organization_id, business_center_id, source, created_at desc);
