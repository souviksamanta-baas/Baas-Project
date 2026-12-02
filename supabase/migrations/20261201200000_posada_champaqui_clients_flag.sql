-- Enable CRM Clientes module only for Posada Champaqui.
update public.organizations
set feature_flags = coalesce(feature_flags, '{}'::jsonb) || jsonb_build_object('clients', true)
where id = 'a1000000-0000-4000-8000-000000000001'
   or lower(btrim(name)) = 'posada champaqui';
