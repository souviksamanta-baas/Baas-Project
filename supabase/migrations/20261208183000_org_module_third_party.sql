-- Owner-editable operating choice per hospitality module.
-- feature_flags stays staff-managed; this column is the yes/no the owner sets.

alter table public.organizations
  add column if not exists module_settings jsonb not null default '{}'::jsonb;

comment on column public.organizations.module_settings is
  'Owner choices for enabled modules. Alojamiento uses {"thirdParty": true} when another business sells the stays.';

-- Posada Champaqui uses the four operating modules.
update public.organizations
set feature_flags = coalesce(feature_flags, '{}'::jsonb) || jsonb_build_object(
  'services', true,
  'hoteleria', true,
  'gastronomy', true,
  'commerce_pos', true
)
where id = 'a1000000-0000-4000-8000-000000000001'
   or lower(btrim(name)) = 'posada champaqui';
