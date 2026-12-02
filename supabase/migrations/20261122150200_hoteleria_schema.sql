-- Hotelería domain: lodging units and stays with overlap exclusion.
-- Tenant-scoped with business_center composite FKs and private.user_org_ids() RLS.

create extension if not exists btree_gist with schema extensions;

-- ---------------------------------------------------------------------------
-- lodging_units (habitaciones / cabañas)
-- ---------------------------------------------------------------------------
create table public.lodging_units (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  business_center_id uuid not null,
  name text not null,
  unit_type text not null,
  capacity integer not null default 2 check (capacity > 0),
  base_rate_cents integer not null default 0 check (base_rate_cents >= 0),
  is_active boolean not null default true,
  amenities jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint lodging_units_name_not_blank check (length(trim(name)) > 0),
  constraint lodging_units_unit_type_not_blank check (length(trim(unit_type)) > 0),
  foreign key (organization_id, business_center_id)
    references public.business_centers (organization_id, id)
    on delete cascade
);

create index lodging_units_org_center_idx
  on public.lodging_units (organization_id, business_center_id);

create index lodging_units_org_center_active_idx
  on public.lodging_units (organization_id, business_center_id, is_active)
  where is_active = true;

create trigger set_lodging_units_updated_at
before update on public.lodging_units
for each row execute function public.set_updated_at();

alter table public.lodging_units enable row level security;
alter table public.lodging_units force row level security;

create policy lodging_units_select_members
on public.lodging_units for select to authenticated
using (organization_id in (select private.user_org_ids()));

create policy lodging_units_insert_members
on public.lodging_units for insert to authenticated
with check (organization_id in (select private.user_org_ids()));

create policy lodging_units_update_members
on public.lodging_units for update to authenticated
using (organization_id in (select private.user_org_ids()))
with check (organization_id in (select private.user_org_ids()));

create policy lodging_units_delete_members
on public.lodging_units for delete to authenticated
using (organization_id in (select private.user_org_ids()));

grant select, insert, update, delete on public.lodging_units to authenticated;
grant all on public.lodging_units to service_role;

-- ---------------------------------------------------------------------------
-- lodging_stays (estadías / reservas)
-- ---------------------------------------------------------------------------
create table public.lodging_stays (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  business_center_id uuid not null,
  unit_id uuid not null references public.lodging_units(id) on delete restrict,
  contact_id uuid references public.contacts(id) on delete set null,
  guest_name text not null,
  adults integer not null default 1 check (adults >= 0),
  kids integer not null default 0 check (kids >= 0),
  start_date date not null,
  end_date date not null,
  rate_cents_per_night integer not null default 0 check (rate_cents_per_night >= 0),
  status text not null default 'confirmed'
    check (status in ('confirmed', 'in_house', 'checked_out', 'cancelled', 'no_show')),
  source text not null default 'manual'
    check (source in ('manual', 'booking', 'airbnb', 'other')),
  external_ref text,
  notes text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint lodging_stays_guest_name_not_blank check (length(trim(guest_name)) > 0),
  constraint lodging_stays_end_after_start check (end_date > start_date),
  constraint lodging_stays_no_overlap exclude using gist (
    unit_id with =,
    daterange(start_date, end_date, '[)') with &&
  ) where (status in ('confirmed', 'in_house')),
  foreign key (organization_id, business_center_id)
    references public.business_centers (organization_id, id)
    on delete cascade
);

create index lodging_stays_org_center_dates_idx
  on public.lodging_stays (organization_id, business_center_id, start_date, end_date);

create index lodging_stays_unit_dates_idx
  on public.lodging_stays (unit_id, start_date, end_date);

create index lodging_stays_contact_idx
  on public.lodging_stays (contact_id)
  where contact_id is not null;

create index lodging_stays_status_idx
  on public.lodging_stays (organization_id, business_center_id, status);

create trigger set_lodging_stays_updated_at
before update on public.lodging_stays
for each row execute function public.set_updated_at();

alter table public.lodging_stays enable row level security;
alter table public.lodging_stays force row level security;

create policy lodging_stays_select_members
on public.lodging_stays for select to authenticated
using (organization_id in (select private.user_org_ids()));

create policy lodging_stays_insert_members
on public.lodging_stays for insert to authenticated
with check (organization_id in (select private.user_org_ids()));

create policy lodging_stays_update_members
on public.lodging_stays for update to authenticated
using (organization_id in (select private.user_org_ids()))
with check (organization_id in (select private.user_org_ids()));

create policy lodging_stays_delete_members
on public.lodging_stays for delete to authenticated
using (organization_id in (select private.user_org_ids()));

grant select, insert, update, delete on public.lodging_stays to authenticated;
grant all on public.lodging_stays to service_role;
