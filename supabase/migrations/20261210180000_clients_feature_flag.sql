-- CRM Clientes is a selectable org flag, suggested with lodging, services, and gastronomy.

update public.organization_verticals
set
  description = 'Complejos, habitaciones, estadías, huéspedes y cuenta.',
  suggested_feature_flags = coalesce(suggested_feature_flags, '{}'::jsonb) || jsonb_build_object(
    'hoteleria', true,
    'clients', true
  ),
  updated_at = now()
where slug = 'hoteleria';

update public.organization_verticals
set
  suggested_feature_flags = coalesce(suggested_feature_flags, '{}'::jsonb) || jsonb_build_object('clients', true),
  updated_at = now()
where slug in ('restaurante', 'servicios_profesionales', 'clinica', 'taller');
