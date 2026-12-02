-- Gastronomía domain: floor, reservations, waitlist, carta, orders, tabs, prep/waste.
-- Tenant-scoped with business_center composite FKs and private.user_org_ids() RLS.

-- ---------------------------------------------------------------------------
-- gastro_floor_sectors
-- ---------------------------------------------------------------------------
create table public.gastro_floor_sectors (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  business_center_id uuid not null,
  name text not null,
  geometry jsonb not null default '{}'::jsonb,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint gastro_floor_sectors_name_not_blank check (length(trim(name)) > 0),
  foreign key (organization_id, business_center_id)
    references public.business_centers (organization_id, id)
    on delete cascade
);

create index gastro_floor_sectors_org_center_idx
  on public.gastro_floor_sectors (organization_id, business_center_id);

create trigger set_gastro_floor_sectors_updated_at
before update on public.gastro_floor_sectors
for each row execute function public.set_updated_at();

alter table public.gastro_floor_sectors enable row level security;
alter table public.gastro_floor_sectors force row level security;

create policy gastro_floor_sectors_select_members
on public.gastro_floor_sectors for select to authenticated
using (organization_id in (select private.user_org_ids()));

create policy gastro_floor_sectors_insert_members
on public.gastro_floor_sectors for insert to authenticated
with check (organization_id in (select private.user_org_ids()));

create policy gastro_floor_sectors_update_members
on public.gastro_floor_sectors for update to authenticated
using (organization_id in (select private.user_org_ids()))
with check (organization_id in (select private.user_org_ids()));

create policy gastro_floor_sectors_delete_members
on public.gastro_floor_sectors for delete to authenticated
using (organization_id in (select private.user_org_ids()));

grant select, insert, update, delete on public.gastro_floor_sectors to authenticated;
grant all on public.gastro_floor_sectors to service_role;

-- ---------------------------------------------------------------------------
-- gastro_tables
-- ---------------------------------------------------------------------------
create table public.gastro_tables (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  business_center_id uuid not null,
  sector_id uuid references public.gastro_floor_sectors(id) on delete set null,
  code text not null,
  zone_label text,
  capacity integer not null default 2 check (capacity > 0),
  shape text not null default 'rect'
    check (shape in ('rect', 'round', 'square', 'oval')),
  layout jsonb not null default '{}'::jsonb,
  service_status text not null default 'empty'
    check (service_status in ('empty', 'occupied', 'eating', 'paid', 'call')),
  service_since timestamptz,
  call_pending boolean not null default false,
  is_active boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint gastro_tables_code_not_blank check (length(trim(code)) > 0),
  unique (organization_id, business_center_id, code),
  foreign key (organization_id, business_center_id)
    references public.business_centers (organization_id, id)
    on delete cascade
);

create index gastro_tables_org_center_idx
  on public.gastro_tables (organization_id, business_center_id);

create index gastro_tables_sector_idx
  on public.gastro_tables (sector_id)
  where sector_id is not null;

create index gastro_tables_service_status_idx
  on public.gastro_tables (organization_id, business_center_id, service_status);

create trigger set_gastro_tables_updated_at
before update on public.gastro_tables
for each row execute function public.set_updated_at();

alter table public.gastro_tables enable row level security;
alter table public.gastro_tables force row level security;

create policy gastro_tables_select_members
on public.gastro_tables for select to authenticated
using (organization_id in (select private.user_org_ids()));

create policy gastro_tables_insert_members
on public.gastro_tables for insert to authenticated
with check (organization_id in (select private.user_org_ids()));

create policy gastro_tables_update_members
on public.gastro_tables for update to authenticated
using (organization_id in (select private.user_org_ids()))
with check (organization_id in (select private.user_org_ids()));

create policy gastro_tables_delete_members
on public.gastro_tables for delete to authenticated
using (organization_id in (select private.user_org_ids()));

grant select, insert, update, delete on public.gastro_tables to authenticated;
grant all on public.gastro_tables to service_role;

-- ---------------------------------------------------------------------------
-- gastro_reservation_settings (1 row per center)
-- ---------------------------------------------------------------------------
create table public.gastro_reservation_settings (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  business_center_id uuid not null,
  online_status text not null default 'open'
    check (online_status in ('open', 'paused')),
  approval_mode text not null default 'from'
    check (approval_mode in ('auto', 'all', 'from')),
  large_from integer not null default 5 check (large_from >= 1),
  pacing_covers integer not null default 14 check (pacing_covers >= 1),
  deposit_from integer not null default 6 check (deposit_from >= 1),
  deposit_per_person_cents integer not null default 0 check (deposit_per_person_cents >= 0),
  reminder_hours integer not null default 3 check (reminder_hours >= 0),
  public_link text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, business_center_id),
  foreign key (organization_id, business_center_id)
    references public.business_centers (organization_id, id)
    on delete cascade
);

create index gastro_reservation_settings_org_center_idx
  on public.gastro_reservation_settings (organization_id, business_center_id);

create trigger set_gastro_reservation_settings_updated_at
before update on public.gastro_reservation_settings
for each row execute function public.set_updated_at();

alter table public.gastro_reservation_settings enable row level security;
alter table public.gastro_reservation_settings force row level security;

create policy gastro_reservation_settings_select_members
on public.gastro_reservation_settings for select to authenticated
using (organization_id in (select private.user_org_ids()));

create policy gastro_reservation_settings_insert_members
on public.gastro_reservation_settings for insert to authenticated
with check (organization_id in (select private.user_org_ids()));

create policy gastro_reservation_settings_update_members
on public.gastro_reservation_settings for update to authenticated
using (organization_id in (select private.user_org_ids()))
with check (organization_id in (select private.user_org_ids()));

create policy gastro_reservation_settings_delete_members
on public.gastro_reservation_settings for delete to authenticated
using (organization_id in (select private.user_org_ids()));

grant select, insert, update, delete on public.gastro_reservation_settings to authenticated;
grant all on public.gastro_reservation_settings to service_role;

-- ---------------------------------------------------------------------------
-- gastro_order_settings (1 row per center)
-- ---------------------------------------------------------------------------
create table public.gastro_order_settings (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  business_center_id uuid not null,
  online_status text not null default 'open'
    check (online_status in ('open', 'paused')),
  auto_accept text not null default 'manual'
    check (auto_accept in ('manual', 'auto')),
  prep_pickup_minutes integer not null default 20 check (prep_pickup_minutes >= 0),
  prep_delivery_minutes integer not null default 35 check (prep_delivery_minutes >= 0),
  delay_minutes integer not null default 0 check (delay_minutes >= 0),
  delivery_fee_cents integer not null default 0 check (delivery_fee_cents >= 0),
  delivery_minimum_cents integer not null default 0 check (delivery_minimum_cents >= 0),
  public_link text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, business_center_id),
  foreign key (organization_id, business_center_id)
    references public.business_centers (organization_id, id)
    on delete cascade
);

create index gastro_order_settings_org_center_idx
  on public.gastro_order_settings (organization_id, business_center_id);

create trigger set_gastro_order_settings_updated_at
before update on public.gastro_order_settings
for each row execute function public.set_updated_at();

alter table public.gastro_order_settings enable row level security;
alter table public.gastro_order_settings force row level security;

create policy gastro_order_settings_select_members
on public.gastro_order_settings for select to authenticated
using (organization_id in (select private.user_org_ids()));

create policy gastro_order_settings_insert_members
on public.gastro_order_settings for insert to authenticated
with check (organization_id in (select private.user_org_ids()));

create policy gastro_order_settings_update_members
on public.gastro_order_settings for update to authenticated
using (organization_id in (select private.user_org_ids()))
with check (organization_id in (select private.user_org_ids()));

create policy gastro_order_settings_delete_members
on public.gastro_order_settings for delete to authenticated
using (organization_id in (select private.user_org_ids()));

grant select, insert, update, delete on public.gastro_order_settings to authenticated;
grant all on public.gastro_order_settings to service_role;

-- ---------------------------------------------------------------------------
-- gastro_reservations
-- ---------------------------------------------------------------------------
create table public.gastro_reservations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  business_center_id uuid not null,
  contact_id uuid references public.contacts(id) on delete set null,
  guest_name text not null,
  guest_phone text,
  party_size integer not null default 2 check (party_size >= 1),
  reserved_date date not null,
  reserved_time time not null,
  duration_minutes integer not null default 90 check (duration_minutes > 0),
  table_id uuid references public.gastro_tables(id) on delete set null,
  status text not null default 'pending'
    check (status in ('pending', 'confirmed', 'arrived', 'seated', 'done', 'cancelled', 'noshow')),
  source text not null default 'phone'
    check (source in ('phone', 'web', 'walk_in', 'whatsapp', 'instagram', 'google', 'local', 'other')),
  deposit_cents integer not null default 0 check (deposit_cents >= 0),
  deposit_paid boolean not null default false,
  notes text,
  received_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint gastro_reservations_guest_name_not_blank check (length(trim(guest_name)) > 0),
  foreign key (organization_id, business_center_id)
    references public.business_centers (organization_id, id)
    on delete cascade
);

create index gastro_reservations_org_center_date_idx
  on public.gastro_reservations (organization_id, business_center_id, reserved_date);

create index gastro_reservations_table_idx
  on public.gastro_reservations (table_id)
  where table_id is not null;

create index gastro_reservations_contact_idx
  on public.gastro_reservations (contact_id)
  where contact_id is not null;

create index gastro_reservations_status_idx
  on public.gastro_reservations (organization_id, business_center_id, status);

create trigger set_gastro_reservations_updated_at
before update on public.gastro_reservations
for each row execute function public.set_updated_at();

alter table public.gastro_reservations enable row level security;
alter table public.gastro_reservations force row level security;

create policy gastro_reservations_select_members
on public.gastro_reservations for select to authenticated
using (organization_id in (select private.user_org_ids()));

create policy gastro_reservations_insert_members
on public.gastro_reservations for insert to authenticated
with check (organization_id in (select private.user_org_ids()));

create policy gastro_reservations_update_members
on public.gastro_reservations for update to authenticated
using (organization_id in (select private.user_org_ids()))
with check (organization_id in (select private.user_org_ids()));

create policy gastro_reservations_delete_members
on public.gastro_reservations for delete to authenticated
using (organization_id in (select private.user_org_ids()));

grant select, insert, update, delete on public.gastro_reservations to authenticated;
grant all on public.gastro_reservations to service_role;

-- ---------------------------------------------------------------------------
-- gastro_waitlist_entries
-- ---------------------------------------------------------------------------
create table public.gastro_waitlist_entries (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  business_center_id uuid not null,
  contact_id uuid references public.contacts(id) on delete set null,
  guest_name text not null,
  guest_phone text,
  party_size integer not null default 2 check (party_size >= 1),
  preference_zone text,
  estimate_minutes integer check (estimate_minutes is null or estimate_minutes >= 0),
  status text not null default 'waiting'
    check (status in ('waiting', 'notified', 'seated', 'left')),
  table_id uuid references public.gastro_tables(id) on delete set null,
  notes text,
  arrived_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint gastro_waitlist_entries_guest_name_not_blank check (length(trim(guest_name)) > 0),
  foreign key (organization_id, business_center_id)
    references public.business_centers (organization_id, id)
    on delete cascade
);

create index gastro_waitlist_entries_org_center_status_idx
  on public.gastro_waitlist_entries (organization_id, business_center_id, status);

create index gastro_waitlist_entries_table_idx
  on public.gastro_waitlist_entries (table_id)
  where table_id is not null;

create index gastro_waitlist_entries_contact_idx
  on public.gastro_waitlist_entries (contact_id)
  where contact_id is not null;

create trigger set_gastro_waitlist_entries_updated_at
before update on public.gastro_waitlist_entries
for each row execute function public.set_updated_at();

alter table public.gastro_waitlist_entries enable row level security;
alter table public.gastro_waitlist_entries force row level security;

create policy gastro_waitlist_entries_select_members
on public.gastro_waitlist_entries for select to authenticated
using (organization_id in (select private.user_org_ids()));

create policy gastro_waitlist_entries_insert_members
on public.gastro_waitlist_entries for insert to authenticated
with check (organization_id in (select private.user_org_ids()));

create policy gastro_waitlist_entries_update_members
on public.gastro_waitlist_entries for update to authenticated
using (organization_id in (select private.user_org_ids()))
with check (organization_id in (select private.user_org_ids()));

create policy gastro_waitlist_entries_delete_members
on public.gastro_waitlist_entries for delete to authenticated
using (organization_id in (select private.user_org_ids()));

grant select, insert, update, delete on public.gastro_waitlist_entries to authenticated;
grant all on public.gastro_waitlist_entries to service_role;

-- ---------------------------------------------------------------------------
-- gastro_dishes (carta)
-- ---------------------------------------------------------------------------
create table public.gastro_dishes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  business_center_id uuid not null,
  category text,
  name text not null,
  description text,
  price_cents integer not null default 0 check (price_cents >= 0),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  icon text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint gastro_dishes_name_not_blank check (length(trim(name)) > 0),
  foreign key (organization_id, business_center_id)
    references public.business_centers (organization_id, id)
    on delete cascade
);

create index gastro_dishes_org_center_idx
  on public.gastro_dishes (organization_id, business_center_id);

create index gastro_dishes_org_center_active_idx
  on public.gastro_dishes (organization_id, business_center_id, is_active)
  where is_active = true;

create trigger set_gastro_dishes_updated_at
before update on public.gastro_dishes
for each row execute function public.set_updated_at();

alter table public.gastro_dishes enable row level security;
alter table public.gastro_dishes force row level security;

create policy gastro_dishes_select_members
on public.gastro_dishes for select to authenticated
using (organization_id in (select private.user_org_ids()));

create policy gastro_dishes_insert_members
on public.gastro_dishes for insert to authenticated
with check (organization_id in (select private.user_org_ids()));

create policy gastro_dishes_update_members
on public.gastro_dishes for update to authenticated
using (organization_id in (select private.user_org_ids()))
with check (organization_id in (select private.user_org_ids()));

create policy gastro_dishes_delete_members
on public.gastro_dishes for delete to authenticated
using (organization_id in (select private.user_org_ids()));

grant select, insert, update, delete on public.gastro_dishes to authenticated;
grant all on public.gastro_dishes to service_role;

-- ---------------------------------------------------------------------------
-- gastro_dish_recipes (dish ↔ products / inventory)
-- ---------------------------------------------------------------------------
create table public.gastro_dish_recipes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  business_center_id uuid not null,
  dish_id uuid not null references public.gastro_dishes(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  quantity numeric(18, 6) not null default 1 check (quantity > 0),
  unit_code text not null default 'unit',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (dish_id, product_id),
  foreign key (organization_id, business_center_id)
    references public.business_centers (organization_id, id)
    on delete cascade
);

create index gastro_dish_recipes_dish_idx
  on public.gastro_dish_recipes (dish_id);

create index gastro_dish_recipes_product_idx
  on public.gastro_dish_recipes (product_id);

create index gastro_dish_recipes_org_center_idx
  on public.gastro_dish_recipes (organization_id, business_center_id);

create trigger set_gastro_dish_recipes_updated_at
before update on public.gastro_dish_recipes
for each row execute function public.set_updated_at();

alter table public.gastro_dish_recipes enable row level security;
alter table public.gastro_dish_recipes force row level security;

create policy gastro_dish_recipes_select_members
on public.gastro_dish_recipes for select to authenticated
using (organization_id in (select private.user_org_ids()));

create policy gastro_dish_recipes_insert_members
on public.gastro_dish_recipes for insert to authenticated
with check (organization_id in (select private.user_org_ids()));

create policy gastro_dish_recipes_update_members
on public.gastro_dish_recipes for update to authenticated
using (organization_id in (select private.user_org_ids()))
with check (organization_id in (select private.user_org_ids()));

create policy gastro_dish_recipes_delete_members
on public.gastro_dish_recipes for delete to authenticated
using (organization_id in (select private.user_org_ids()));

grant select, insert, update, delete on public.gastro_dish_recipes to authenticated;
grant all on public.gastro_dish_recipes to service_role;

-- ---------------------------------------------------------------------------
-- gastro_orders
-- ---------------------------------------------------------------------------
create table public.gastro_orders (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  business_center_id uuid not null,
  contact_id uuid references public.contacts(id) on delete set null,
  channel text not null default 'salon'
    check (channel in ('salon', 'web', 'whatsapp', 'pedidosya', 'rappi')),
  mode text not null default 'mesa'
    check (mode in ('mesa', 'retiro', 'delivery')),
  table_id uuid references public.gastro_tables(id) on delete set null,
  status text not null default 'received'
    check (status in (
      'received',
      'confirmed',
      'preparing',
      'ready',
      'out_for_delivery',
      'delivered',
      'cancelled'
    )),
  pay_method text
    check (pay_method is null or pay_method in ('mp', 'cash', 'card', 'platform')),
  pay_status text not null default 'unpaid'
    check (pay_status in ('unpaid', 'paid', 'refunded')),
  subtotal_cents integer not null default 0 check (subtotal_cents >= 0),
  delivery_fee_cents integer not null default 0 check (delivery_fee_cents >= 0),
  total_cents integer not null default 0 check (total_cents >= 0),
  guest_name text,
  guest_phone text,
  delivery_address text,
  courier_name text,
  cancel_reason text,
  notes text,
  prep_minutes integer check (prep_minutes is null or prep_minutes >= 0),
  ordered_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (organization_id, business_center_id)
    references public.business_centers (organization_id, id)
    on delete cascade
);

create index gastro_orders_org_center_ordered_idx
  on public.gastro_orders (organization_id, business_center_id, ordered_at desc);

create index gastro_orders_status_idx
  on public.gastro_orders (organization_id, business_center_id, status);

create index gastro_orders_table_idx
  on public.gastro_orders (table_id)
  where table_id is not null;

create index gastro_orders_contact_idx
  on public.gastro_orders (contact_id)
  where contact_id is not null;

create trigger set_gastro_orders_updated_at
before update on public.gastro_orders
for each row execute function public.set_updated_at();

alter table public.gastro_orders enable row level security;
alter table public.gastro_orders force row level security;

create policy gastro_orders_select_members
on public.gastro_orders for select to authenticated
using (organization_id in (select private.user_org_ids()));

create policy gastro_orders_insert_members
on public.gastro_orders for insert to authenticated
with check (organization_id in (select private.user_org_ids()));

create policy gastro_orders_update_members
on public.gastro_orders for update to authenticated
using (organization_id in (select private.user_org_ids()))
with check (organization_id in (select private.user_org_ids()));

create policy gastro_orders_delete_members
on public.gastro_orders for delete to authenticated
using (organization_id in (select private.user_org_ids()));

grant select, insert, update, delete on public.gastro_orders to authenticated;
grant all on public.gastro_orders to service_role;

-- ---------------------------------------------------------------------------
-- gastro_order_lines
-- ---------------------------------------------------------------------------
create table public.gastro_order_lines (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  business_center_id uuid not null,
  order_id uuid not null references public.gastro_orders(id) on delete cascade,
  dish_id uuid not null references public.gastro_dishes(id) on delete restrict,
  quantity numeric(12, 4) not null default 1 check (quantity > 0),
  unit_price_cents integer not null default 0 check (unit_price_cents >= 0),
  modifiers jsonb not null default '{}'::jsonb,
  notes text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (organization_id, business_center_id)
    references public.business_centers (organization_id, id)
    on delete cascade
);

create index gastro_order_lines_order_idx
  on public.gastro_order_lines (order_id);

create index gastro_order_lines_dish_idx
  on public.gastro_order_lines (dish_id);

create index gastro_order_lines_org_center_idx
  on public.gastro_order_lines (organization_id, business_center_id);

create trigger set_gastro_order_lines_updated_at
before update on public.gastro_order_lines
for each row execute function public.set_updated_at();

alter table public.gastro_order_lines enable row level security;
alter table public.gastro_order_lines force row level security;

create policy gastro_order_lines_select_members
on public.gastro_order_lines for select to authenticated
using (organization_id in (select private.user_org_ids()));

create policy gastro_order_lines_insert_members
on public.gastro_order_lines for insert to authenticated
with check (organization_id in (select private.user_org_ids()));

create policy gastro_order_lines_update_members
on public.gastro_order_lines for update to authenticated
using (organization_id in (select private.user_org_ids()))
with check (organization_id in (select private.user_org_ids()));

create policy gastro_order_lines_delete_members
on public.gastro_order_lines for delete to authenticated
using (organization_id in (select private.user_org_ids()));

grant select, insert, update, delete on public.gastro_order_lines to authenticated;
grant all on public.gastro_order_lines to service_role;

-- ---------------------------------------------------------------------------
-- gastro_tabs (cuentas)
-- ---------------------------------------------------------------------------
create table public.gastro_tabs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  business_center_id uuid not null,
  table_id uuid references public.gastro_tables(id) on delete set null,
  contact_id uuid references public.contacts(id) on delete set null,
  guest_name text,
  waiter_name text,
  guests integer not null default 1 check (guests >= 1),
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  status text not null default 'open'
    check (status in ('open', 'closed', 'cancelled')),
  tip_percent numeric(5, 2) not null default 0
    check (tip_percent >= 0 and tip_percent <= 100),
  split_metadata jsonb not null default '{}'::jsonb,
  notes text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (organization_id, business_center_id)
    references public.business_centers (organization_id, id)
    on delete cascade
);

create index gastro_tabs_org_center_status_idx
  on public.gastro_tabs (organization_id, business_center_id, status);

create index gastro_tabs_table_idx
  on public.gastro_tabs (table_id)
  where table_id is not null;

create index gastro_tabs_contact_idx
  on public.gastro_tabs (contact_id)
  where contact_id is not null;

create trigger set_gastro_tabs_updated_at
before update on public.gastro_tabs
for each row execute function public.set_updated_at();

alter table public.gastro_tabs enable row level security;
alter table public.gastro_tabs force row level security;

create policy gastro_tabs_select_members
on public.gastro_tabs for select to authenticated
using (organization_id in (select private.user_org_ids()));

create policy gastro_tabs_insert_members
on public.gastro_tabs for insert to authenticated
with check (organization_id in (select private.user_org_ids()));

create policy gastro_tabs_update_members
on public.gastro_tabs for update to authenticated
using (organization_id in (select private.user_org_ids()))
with check (organization_id in (select private.user_org_ids()));

create policy gastro_tabs_delete_members
on public.gastro_tabs for delete to authenticated
using (organization_id in (select private.user_org_ids()));

grant select, insert, update, delete on public.gastro_tabs to authenticated;
grant all on public.gastro_tabs to service_role;

-- ---------------------------------------------------------------------------
-- gastro_tab_lines
-- ---------------------------------------------------------------------------
create table public.gastro_tab_lines (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  business_center_id uuid not null,
  tab_id uuid not null references public.gastro_tabs(id) on delete cascade,
  dish_id uuid not null references public.gastro_dishes(id) on delete restrict,
  order_id uuid references public.gastro_orders(id) on delete set null,
  quantity numeric(12, 4) not null default 1 check (quantity > 0),
  unit_price_cents integer not null default 0 check (unit_price_cents >= 0),
  notes text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (organization_id, business_center_id)
    references public.business_centers (organization_id, id)
    on delete cascade
);

create index gastro_tab_lines_tab_idx
  on public.gastro_tab_lines (tab_id);

create index gastro_tab_lines_dish_idx
  on public.gastro_tab_lines (dish_id);

create index gastro_tab_lines_order_idx
  on public.gastro_tab_lines (order_id)
  where order_id is not null;

create index gastro_tab_lines_org_center_idx
  on public.gastro_tab_lines (organization_id, business_center_id);

create trigger set_gastro_tab_lines_updated_at
before update on public.gastro_tab_lines
for each row execute function public.set_updated_at();

alter table public.gastro_tab_lines enable row level security;
alter table public.gastro_tab_lines force row level security;

create policy gastro_tab_lines_select_members
on public.gastro_tab_lines for select to authenticated
using (organization_id in (select private.user_org_ids()));

create policy gastro_tab_lines_insert_members
on public.gastro_tab_lines for insert to authenticated
with check (organization_id in (select private.user_org_ids()));

create policy gastro_tab_lines_update_members
on public.gastro_tab_lines for update to authenticated
using (organization_id in (select private.user_org_ids()))
with check (organization_id in (select private.user_org_ids()));

create policy gastro_tab_lines_delete_members
on public.gastro_tab_lines for delete to authenticated
using (organization_id in (select private.user_org_ids()));

grant select, insert, update, delete on public.gastro_tab_lines to authenticated;
grant all on public.gastro_tab_lines to service_role;

-- ---------------------------------------------------------------------------
-- gastro_prep_plans (producción / insumos)
-- ---------------------------------------------------------------------------
create table public.gastro_prep_plans (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  business_center_id uuid not null,
  plan_date date not null,
  dish_id uuid not null references public.gastro_dishes(id) on delete cascade,
  planned_portions integer not null default 0 check (planned_portions >= 0),
  notes text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, business_center_id, plan_date, dish_id),
  foreign key (organization_id, business_center_id)
    references public.business_centers (organization_id, id)
    on delete cascade
);

create index gastro_prep_plans_org_center_date_idx
  on public.gastro_prep_plans (organization_id, business_center_id, plan_date);

create index gastro_prep_plans_dish_idx
  on public.gastro_prep_plans (dish_id);

create trigger set_gastro_prep_plans_updated_at
before update on public.gastro_prep_plans
for each row execute function public.set_updated_at();

alter table public.gastro_prep_plans enable row level security;
alter table public.gastro_prep_plans force row level security;

create policy gastro_prep_plans_select_members
on public.gastro_prep_plans for select to authenticated
using (organization_id in (select private.user_org_ids()));

create policy gastro_prep_plans_insert_members
on public.gastro_prep_plans for insert to authenticated
with check (organization_id in (select private.user_org_ids()));

create policy gastro_prep_plans_update_members
on public.gastro_prep_plans for update to authenticated
using (organization_id in (select private.user_org_ids()))
with check (organization_id in (select private.user_org_ids()));

create policy gastro_prep_plans_delete_members
on public.gastro_prep_plans for delete to authenticated
using (organization_id in (select private.user_org_ids()));

grant select, insert, update, delete on public.gastro_prep_plans to authenticated;
grant all on public.gastro_prep_plans to service_role;

-- ---------------------------------------------------------------------------
-- gastro_waste_logs (mermas)
-- ---------------------------------------------------------------------------
create table public.gastro_waste_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  business_center_id uuid not null,
  kind text not null
    check (kind in ('item', 'dish')),
  product_id uuid references public.products(id) on delete set null,
  dish_id uuid references public.gastro_dishes(id) on delete set null,
  quantity numeric(18, 6) not null default 1 check (quantity > 0),
  unit_code text not null default 'unit',
  reason text,
  notes text,
  cost_cents integer check (cost_cents is null or cost_cents >= 0),
  logged_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint gastro_waste_logs_ref_matches_kind check (
    (kind = 'item' and product_id is not null)
    or (kind = 'dish' and dish_id is not null)
  ),
  foreign key (organization_id, business_center_id)
    references public.business_centers (organization_id, id)
    on delete cascade
);

create index gastro_waste_logs_org_center_logged_idx
  on public.gastro_waste_logs (organization_id, business_center_id, logged_at desc);

create index gastro_waste_logs_product_idx
  on public.gastro_waste_logs (product_id)
  where product_id is not null;

create index gastro_waste_logs_dish_idx
  on public.gastro_waste_logs (dish_id)
  where dish_id is not null;

create trigger set_gastro_waste_logs_updated_at
before update on public.gastro_waste_logs
for each row execute function public.set_updated_at();

alter table public.gastro_waste_logs enable row level security;
alter table public.gastro_waste_logs force row level security;

create policy gastro_waste_logs_select_members
on public.gastro_waste_logs for select to authenticated
using (organization_id in (select private.user_org_ids()));

create policy gastro_waste_logs_insert_members
on public.gastro_waste_logs for insert to authenticated
with check (organization_id in (select private.user_org_ids()));

create policy gastro_waste_logs_update_members
on public.gastro_waste_logs for update to authenticated
using (organization_id in (select private.user_org_ids()))
with check (organization_id in (select private.user_org_ids()));

create policy gastro_waste_logs_delete_members
on public.gastro_waste_logs for delete to authenticated
using (organization_id in (select private.user_org_ids()));

grant select, insert, update, delete on public.gastro_waste_logs to authenticated;
grant all on public.gastro_waste_logs to service_role;
