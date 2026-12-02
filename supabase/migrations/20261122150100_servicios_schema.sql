-- Servicios domain: offers, providers, resources, bookings, commissions.
-- Tenant-scoped with business_center composite FKs and private.user_org_ids() RLS.

-- ---------------------------------------------------------------------------
-- service_offers (catálogo)
-- ---------------------------------------------------------------------------
create table public.service_offers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  business_center_id uuid not null,
  name text not null,
  category text,
  kind text not null
    check (kind in ('turno', 'experiencia', 'extra', 'cotizacion')),
  duration_minutes integer,
  capacity integer,
  buffer_minutes integer not null default 0 check (buffer_minutes >= 0),
  price_cents integer not null default 0 check (price_cents >= 0),
  charge_mode text not null default 'fixed'
    check (charge_mode in ('fixed', 'per_person', 'per_hour', 'per_unit', 'quote')),
  unit_label text,
  deposit_percent numeric(5, 2) check (deposit_percent is null or (deposit_percent >= 0 and deposit_percent <= 100)),
  travel_surcharge_cents integer not null default 0 check (travel_surcharge_cents >= 0),
  modalities text[] not null default '{}',
  default_provider_id uuid,
  default_resource_id uuid,
  description text,
  client_notes text,
  is_bookable boolean not null default true,
  is_active boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint service_offers_name_not_blank check (length(trim(name)) > 0),
  foreign key (organization_id, business_center_id)
    references public.business_centers (organization_id, id)
    on delete cascade
);

create index service_offers_org_center_idx
  on public.service_offers (organization_id, business_center_id);

create index service_offers_org_center_active_idx
  on public.service_offers (organization_id, business_center_id, is_active)
  where is_active = true;

create trigger set_service_offers_updated_at
before update on public.service_offers
for each row execute function public.set_updated_at();

alter table public.service_offers enable row level security;
alter table public.service_offers force row level security;

create policy service_offers_select_members
on public.service_offers for select to authenticated
using (organization_id in (select private.user_org_ids()));

create policy service_offers_insert_members
on public.service_offers for insert to authenticated
with check (organization_id in (select private.user_org_ids()));

create policy service_offers_update_members
on public.service_offers for update to authenticated
using (organization_id in (select private.user_org_ids()))
with check (organization_id in (select private.user_org_ids()));

create policy service_offers_delete_members
on public.service_offers for delete to authenticated
using (organization_id in (select private.user_org_ids()));

grant select, insert, update, delete on public.service_offers to authenticated;
grant all on public.service_offers to service_role;

-- ---------------------------------------------------------------------------
-- service_offer_variants
-- ---------------------------------------------------------------------------
create table public.service_offer_variants (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  business_center_id uuid not null,
  offer_id uuid not null references public.service_offers(id) on delete cascade,
  name text not null,
  duration_minutes integer,
  price_cents integer not null default 0 check (price_cents >= 0),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint service_offer_variants_name_not_blank check (length(trim(name)) > 0),
  foreign key (organization_id, business_center_id)
    references public.business_centers (organization_id, id)
    on delete cascade
);

create index service_offer_variants_offer_idx
  on public.service_offer_variants (offer_id);

create index service_offer_variants_org_center_idx
  on public.service_offer_variants (organization_id, business_center_id);

create trigger set_service_offer_variants_updated_at
before update on public.service_offer_variants
for each row execute function public.set_updated_at();

alter table public.service_offer_variants enable row level security;
alter table public.service_offer_variants force row level security;

create policy service_offer_variants_select_members
on public.service_offer_variants for select to authenticated
using (organization_id in (select private.user_org_ids()));

create policy service_offer_variants_insert_members
on public.service_offer_variants for insert to authenticated
with check (organization_id in (select private.user_org_ids()));

create policy service_offer_variants_update_members
on public.service_offer_variants for update to authenticated
using (organization_id in (select private.user_org_ids()))
with check (organization_id in (select private.user_org_ids()));

create policy service_offer_variants_delete_members
on public.service_offer_variants for delete to authenticated
using (organization_id in (select private.user_org_ids()));

grant select, insert, update, delete on public.service_offer_variants to authenticated;
grant all on public.service_offer_variants to service_role;

-- ---------------------------------------------------------------------------
-- service_offer_materials
-- ---------------------------------------------------------------------------
create table public.service_offer_materials (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  business_center_id uuid not null,
  offer_id uuid not null references public.service_offers(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  quantity numeric(12, 4) not null default 1 check (quantity > 0),
  billing text not null default 'included'
    check (billing in ('included', 'extra')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (offer_id, product_id),
  foreign key (organization_id, business_center_id)
    references public.business_centers (organization_id, id)
    on delete cascade
);

create index service_offer_materials_offer_idx
  on public.service_offer_materials (offer_id);

create index service_offer_materials_org_center_idx
  on public.service_offer_materials (organization_id, business_center_id);

create trigger set_service_offer_materials_updated_at
before update on public.service_offer_materials
for each row execute function public.set_updated_at();

alter table public.service_offer_materials enable row level security;
alter table public.service_offer_materials force row level security;

create policy service_offer_materials_select_members
on public.service_offer_materials for select to authenticated
using (organization_id in (select private.user_org_ids()));

create policy service_offer_materials_insert_members
on public.service_offer_materials for insert to authenticated
with check (organization_id in (select private.user_org_ids()));

create policy service_offer_materials_update_members
on public.service_offer_materials for update to authenticated
using (organization_id in (select private.user_org_ids()))
with check (organization_id in (select private.user_org_ids()));

create policy service_offer_materials_delete_members
on public.service_offer_materials for delete to authenticated
using (organization_id in (select private.user_org_ids()));

grant select, insert, update, delete on public.service_offer_materials to authenticated;
grant all on public.service_offer_materials to service_role;

-- ---------------------------------------------------------------------------
-- service_providers (equipo)
-- ---------------------------------------------------------------------------
create table public.service_providers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  business_center_id uuid not null,
  organization_member_id uuid,
  display_name text not null,
  role_label text,
  email text,
  access_scope text not null default 'center'
    check (access_scope in ('center', 'organization', 'self')),
  commission_percent numeric(5, 2)
    check (commission_percent is null or (commission_percent >= 0 and commission_percent <= 100)),
  modalities text[] not null default '{}',
  is_active boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint service_providers_display_name_not_blank check (length(trim(display_name)) > 0),
  foreign key (organization_id, business_center_id)
    references public.business_centers (organization_id, id)
    on delete cascade,
  foreign key (organization_id, organization_member_id)
    references public.organization_members (organization_id, id)
    on delete set null
);

create index service_providers_org_center_idx
  on public.service_providers (organization_id, business_center_id);

create index service_providers_member_idx
  on public.service_providers (organization_member_id)
  where organization_member_id is not null;

create trigger set_service_providers_updated_at
before update on public.service_providers
for each row execute function public.set_updated_at();

alter table public.service_providers enable row level security;
alter table public.service_providers force row level security;

create policy service_providers_select_members
on public.service_providers for select to authenticated
using (organization_id in (select private.user_org_ids()));

create policy service_providers_insert_members
on public.service_providers for insert to authenticated
with check (organization_id in (select private.user_org_ids()));

create policy service_providers_update_members
on public.service_providers for update to authenticated
using (organization_id in (select private.user_org_ids()))
with check (organization_id in (select private.user_org_ids()));

create policy service_providers_delete_members
on public.service_providers for delete to authenticated
using (organization_id in (select private.user_org_ids()));

grant select, insert, update, delete on public.service_providers to authenticated;
grant all on public.service_providers to service_role;

-- ---------------------------------------------------------------------------
-- service_provider_hours
-- ---------------------------------------------------------------------------
create table public.service_provider_hours (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  business_center_id uuid not null,
  provider_id uuid not null references public.service_providers(id) on delete cascade,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  start_time time not null,
  end_time time not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint service_provider_hours_end_after_start check (end_time > start_time),
  foreign key (organization_id, business_center_id)
    references public.business_centers (organization_id, id)
    on delete cascade
);

create index service_provider_hours_provider_idx
  on public.service_provider_hours (provider_id, day_of_week);

create index service_provider_hours_org_center_idx
  on public.service_provider_hours (organization_id, business_center_id);

create trigger set_service_provider_hours_updated_at
before update on public.service_provider_hours
for each row execute function public.set_updated_at();

alter table public.service_provider_hours enable row level security;
alter table public.service_provider_hours force row level security;

create policy service_provider_hours_select_members
on public.service_provider_hours for select to authenticated
using (organization_id in (select private.user_org_ids()));

create policy service_provider_hours_insert_members
on public.service_provider_hours for insert to authenticated
with check (organization_id in (select private.user_org_ids()));

create policy service_provider_hours_update_members
on public.service_provider_hours for update to authenticated
using (organization_id in (select private.user_org_ids()))
with check (organization_id in (select private.user_org_ids()));

create policy service_provider_hours_delete_members
on public.service_provider_hours for delete to authenticated
using (organization_id in (select private.user_org_ids()));

grant select, insert, update, delete on public.service_provider_hours to authenticated;
grant all on public.service_provider_hours to service_role;

-- ---------------------------------------------------------------------------
-- service_provider_blocks
-- ---------------------------------------------------------------------------
create table public.service_provider_blocks (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  business_center_id uuid not null,
  provider_id uuid not null references public.service_providers(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint service_provider_blocks_ends_after_starts check (ends_at > starts_at),
  foreign key (organization_id, business_center_id)
    references public.business_centers (organization_id, id)
    on delete cascade
);

create index service_provider_blocks_provider_range_idx
  on public.service_provider_blocks (provider_id, starts_at, ends_at);

create index service_provider_blocks_org_center_idx
  on public.service_provider_blocks (organization_id, business_center_id);

create trigger set_service_provider_blocks_updated_at
before update on public.service_provider_blocks
for each row execute function public.set_updated_at();

alter table public.service_provider_blocks enable row level security;
alter table public.service_provider_blocks force row level security;

create policy service_provider_blocks_select_members
on public.service_provider_blocks for select to authenticated
using (organization_id in (select private.user_org_ids()));

create policy service_provider_blocks_insert_members
on public.service_provider_blocks for insert to authenticated
with check (organization_id in (select private.user_org_ids()));

create policy service_provider_blocks_update_members
on public.service_provider_blocks for update to authenticated
using (organization_id in (select private.user_org_ids()))
with check (organization_id in (select private.user_org_ids()));

create policy service_provider_blocks_delete_members
on public.service_provider_blocks for delete to authenticated
using (organization_id in (select private.user_org_ids()));

grant select, insert, update, delete on public.service_provider_blocks to authenticated;
grant all on public.service_provider_blocks to service_role;

-- ---------------------------------------------------------------------------
-- service_provider_offers (M:N)
-- ---------------------------------------------------------------------------
create table public.service_provider_offers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  business_center_id uuid not null,
  provider_id uuid not null references public.service_providers(id) on delete cascade,
  offer_id uuid not null references public.service_offers(id) on delete cascade,
  override_price_cents integer check (override_price_cents is null or override_price_cents >= 0),
  is_active boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider_id, offer_id),
  foreign key (organization_id, business_center_id)
    references public.business_centers (organization_id, id)
    on delete cascade
);

create index service_provider_offers_offer_idx
  on public.service_provider_offers (offer_id);

create index service_provider_offers_org_center_idx
  on public.service_provider_offers (organization_id, business_center_id);

create trigger set_service_provider_offers_updated_at
before update on public.service_provider_offers
for each row execute function public.set_updated_at();

alter table public.service_provider_offers enable row level security;
alter table public.service_provider_offers force row level security;

create policy service_provider_offers_select_members
on public.service_provider_offers for select to authenticated
using (organization_id in (select private.user_org_ids()));

create policy service_provider_offers_insert_members
on public.service_provider_offers for insert to authenticated
with check (organization_id in (select private.user_org_ids()));

create policy service_provider_offers_update_members
on public.service_provider_offers for update to authenticated
using (organization_id in (select private.user_org_ids()))
with check (organization_id in (select private.user_org_ids()));

create policy service_provider_offers_delete_members
on public.service_provider_offers for delete to authenticated
using (organization_id in (select private.user_org_ids()));

grant select, insert, update, delete on public.service_provider_offers to authenticated;
grant all on public.service_provider_offers to service_role;

-- ---------------------------------------------------------------------------
-- service_resources (espacios)
-- ---------------------------------------------------------------------------
create table public.service_resources (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  business_center_id uuid not null,
  name text not null,
  resource_type text not null default 'space'
    check (resource_type in ('space', 'vehicle', 'equipment')),
  capacity integer check (capacity is null or capacity >= 0),
  hours_label text,
  hours jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint service_resources_name_not_blank check (length(trim(name)) > 0),
  foreign key (organization_id, business_center_id)
    references public.business_centers (organization_id, id)
    on delete cascade
);

create index service_resources_org_center_idx
  on public.service_resources (organization_id, business_center_id);

create trigger set_service_resources_updated_at
before update on public.service_resources
for each row execute function public.set_updated_at();

alter table public.service_resources enable row level security;
alter table public.service_resources force row level security;

create policy service_resources_select_members
on public.service_resources for select to authenticated
using (organization_id in (select private.user_org_ids()));

create policy service_resources_insert_members
on public.service_resources for insert to authenticated
with check (organization_id in (select private.user_org_ids()));

create policy service_resources_update_members
on public.service_resources for update to authenticated
using (organization_id in (select private.user_org_ids()))
with check (organization_id in (select private.user_org_ids()));

create policy service_resources_delete_members
on public.service_resources for delete to authenticated
using (organization_id in (select private.user_org_ids()));

grant select, insert, update, delete on public.service_resources to authenticated;
grant all on public.service_resources to service_role;

-- Deferred FKs from service_offers → providers / resources
alter table public.service_offers
  add constraint service_offers_default_provider_id_fkey
  foreign key (default_provider_id)
    references public.service_providers(id)
    on delete set null;

alter table public.service_offers
  add constraint service_offers_default_resource_id_fkey
  foreign key (default_resource_id)
    references public.service_resources(id)
    on delete set null;

-- ---------------------------------------------------------------------------
-- service_bookings (reservas / jobs)
-- ---------------------------------------------------------------------------
create table public.service_bookings (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  business_center_id uuid not null,
  offer_id uuid not null references public.service_offers(id) on delete restrict,
  variant_id uuid references public.service_offer_variants(id) on delete set null,
  contact_id uuid references public.contacts(id) on delete set null,
  client_name text,
  client_phone text,
  provider_id uuid references public.service_providers(id) on delete set null,
  resource_id uuid references public.service_resources(id) on delete set null,
  kind text not null
    check (kind in ('turno', 'experiencia', 'extra', 'cotizacion')),
  party_label text,
  party_count integer check (party_count is null or party_count >= 0),
  scheduled_date date not null,
  start_time time,
  end_time time,
  duration_minutes integer check (duration_minutes is null or duration_minutes >= 0),
  status text not null default 'confirmed'
    check (status in ('confirmed', 'in_progress', 'completed', 'cancelled', 'no_show')),
  modality text
    check (modality is null or modality in ('on_site', 'online', 'home', 'stay')),
  location_text text,
  price_cents integer not null default 0 check (price_cents >= 0),
  deposit_cents integer not null default 0 check (deposit_cents >= 0),
  paid_cents integer not null default 0 check (paid_cents >= 0),
  pay_status text not null default 'unpaid'
    check (pay_status in ('unpaid', 'deposit', 'partial', 'paid', 'refunded')),
  notes text,
  history jsonb not null default '[]'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (organization_id, business_center_id)
    references public.business_centers (organization_id, id)
    on delete cascade
);

create index service_bookings_org_center_date_idx
  on public.service_bookings (organization_id, business_center_id, scheduled_date);

create index service_bookings_provider_date_idx
  on public.service_bookings (provider_id, scheduled_date)
  where provider_id is not null;

create index service_bookings_resource_date_idx
  on public.service_bookings (resource_id, scheduled_date)
  where resource_id is not null;

create index service_bookings_offer_idx
  on public.service_bookings (offer_id);

create index service_bookings_contact_idx
  on public.service_bookings (contact_id)
  where contact_id is not null;

create trigger set_service_bookings_updated_at
before update on public.service_bookings
for each row execute function public.set_updated_at();

alter table public.service_bookings enable row level security;
alter table public.service_bookings force row level security;

create policy service_bookings_select_members
on public.service_bookings for select to authenticated
using (organization_id in (select private.user_org_ids()));

create policy service_bookings_insert_members
on public.service_bookings for insert to authenticated
with check (organization_id in (select private.user_org_ids()));

create policy service_bookings_update_members
on public.service_bookings for update to authenticated
using (organization_id in (select private.user_org_ids()))
with check (organization_id in (select private.user_org_ids()));

create policy service_bookings_delete_members
on public.service_bookings for delete to authenticated
using (organization_id in (select private.user_org_ids()));

grant select, insert, update, delete on public.service_bookings to authenticated;
grant all on public.service_bookings to service_role;

-- ---------------------------------------------------------------------------
-- service_commission_rules
-- ---------------------------------------------------------------------------
create table public.service_commission_rules (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  business_center_id uuid not null,
  provider_id uuid not null references public.service_providers(id) on delete cascade,
  base text not null default 'collected'
    check (base in ('collected', 'completed')),
  percent numeric(5, 2) not null
    check (percent >= 0 and percent <= 100),
  exclude_materials boolean not null default true,
  is_active boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (organization_id, business_center_id)
    references public.business_centers (organization_id, id)
    on delete cascade
);

create index service_commission_rules_provider_idx
  on public.service_commission_rules (provider_id);

create index service_commission_rules_org_center_idx
  on public.service_commission_rules (organization_id, business_center_id);

create trigger set_service_commission_rules_updated_at
before update on public.service_commission_rules
for each row execute function public.set_updated_at();

alter table public.service_commission_rules enable row level security;
alter table public.service_commission_rules force row level security;

create policy service_commission_rules_select_members
on public.service_commission_rules for select to authenticated
using (organization_id in (select private.user_org_ids()));

create policy service_commission_rules_insert_members
on public.service_commission_rules for insert to authenticated
with check (organization_id in (select private.user_org_ids()));

create policy service_commission_rules_update_members
on public.service_commission_rules for update to authenticated
using (organization_id in (select private.user_org_ids()))
with check (organization_id in (select private.user_org_ids()));

create policy service_commission_rules_delete_members
on public.service_commission_rules for delete to authenticated
using (organization_id in (select private.user_org_ids()));

grant select, insert, update, delete on public.service_commission_rules to authenticated;
grant all on public.service_commission_rules to service_role;

-- ---------------------------------------------------------------------------
-- service_commission_runs (period metadata → sell_quotes, not a money ledger)
-- ---------------------------------------------------------------------------
create table public.service_commission_runs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  business_center_id uuid not null,
  provider_id uuid not null references public.service_providers(id) on delete restrict,
  period_start date not null,
  period_end date not null,
  status text not null default 'draft'
    check (status in ('draft', 'calculated', 'quoted', 'settled', 'cancelled')),
  sell_quote_id text references public.sell_quotes(id) on delete set null,
  total_cents integer not null default 0 check (total_cents >= 0),
  notes text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint service_commission_runs_period_valid check (period_end >= period_start),
  foreign key (organization_id, business_center_id)
    references public.business_centers (organization_id, id)
    on delete cascade
);

create index service_commission_runs_org_center_period_idx
  on public.service_commission_runs (organization_id, business_center_id, period_start, period_end);

create index service_commission_runs_provider_idx
  on public.service_commission_runs (provider_id);

create index service_commission_runs_sell_quote_idx
  on public.service_commission_runs (sell_quote_id)
  where sell_quote_id is not null;

create trigger set_service_commission_runs_updated_at
before update on public.service_commission_runs
for each row execute function public.set_updated_at();

alter table public.service_commission_runs enable row level security;
alter table public.service_commission_runs force row level security;

create policy service_commission_runs_select_members
on public.service_commission_runs for select to authenticated
using (organization_id in (select private.user_org_ids()));

create policy service_commission_runs_insert_members
on public.service_commission_runs for insert to authenticated
with check (organization_id in (select private.user_org_ids()));

create policy service_commission_runs_update_members
on public.service_commission_runs for update to authenticated
using (organization_id in (select private.user_org_ids()))
with check (organization_id in (select private.user_org_ids()));

create policy service_commission_runs_delete_members
on public.service_commission_runs for delete to authenticated
using (organization_id in (select private.user_org_ids()));

grant select, insert, update, delete on public.service_commission_runs to authenticated;
grant all on public.service_commission_runs to service_role;
