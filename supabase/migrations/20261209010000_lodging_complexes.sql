-- Lodging complexes (own org + third-party lenders) and unit linkage.

create table public.lodging_complexes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  business_center_id uuid not null,
  name text not null,
  contact_name text not null default '',
  phone text not null default '',
  share_mode text not null default 'none'
    check (share_mode in ('none', 'percent', 'fixed')),
  share_value numeric(12, 2) not null default 0 check (share_value >= 0),
  is_owned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint lodging_complexes_name_not_blank check (length(trim(name)) > 0),
  constraint lodging_complexes_percent_range check (
    share_mode <> 'percent' or share_value <= 100
  ),
  foreign key (organization_id, business_center_id)
    references public.business_centers (organization_id, id)
    on delete cascade
);

create unique index lodging_complexes_owned_unique
  on public.lodging_complexes (organization_id, business_center_id)
  where is_owned = true;

create index lodging_complexes_org_center_idx
  on public.lodging_complexes (organization_id, business_center_id);

create trigger set_lodging_complexes_updated_at
before update on public.lodging_complexes
for each row execute function public.set_updated_at();

alter table public.lodging_complexes enable row level security;
alter table public.lodging_complexes force row level security;

create policy lodging_complexes_select_members
on public.lodging_complexes for select to authenticated
using (organization_id in (select private.user_org_ids()));

create policy lodging_complexes_insert_members
on public.lodging_complexes for insert to authenticated
with check (organization_id in (select private.user_org_ids()));

create policy lodging_complexes_update_members
on public.lodging_complexes for update to authenticated
using (organization_id in (select private.user_org_ids()))
with check (organization_id in (select private.user_org_ids()));

create policy lodging_complexes_delete_members
on public.lodging_complexes for delete to authenticated
using (organization_id in (select private.user_org_ids()));

grant select, insert, update, delete on public.lodging_complexes to authenticated;
grant all on public.lodging_complexes to service_role;

alter table public.lodging_units
  add column if not exists complex_id uuid references public.lodging_complexes(id) on delete set null;

create index if not exists lodging_units_complex_id_idx
  on public.lodging_units (complex_id)
  where complex_id is not null;
