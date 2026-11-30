-- Organization sites: multiple verticals, public_site suggestions, site document.

alter table public.organization_verticals
  add column if not exists public_sections text[] not null default '{}';

update public.organization_verticals
set
  suggested_feature_flags = suggested_feature_flags || jsonb_build_object('public_site', false),
  public_sections = '{}'::text[]
where slug in ('kiosco', 'dietetica', 'servicios_profesionales');

insert into public.organization_verticals (slug, display_name, description, sort_order, suggested_feature_flags, public_sections)
values
  (
    'gastronomia',
    'Gastronomía',
    'Restaurante o rotisería con carta pública y comercio.',
    40,
    jsonb_build_object(
      'appointments', true,
      'commerce_inventory', true,
      'commerce_lots', true,
      'commerce_nav_shortcut', true,
      'commerce_pos', true,
      'commerce_purchases', true,
      'commerce_suppliers', true,
      'public_site', true
    ),
    array['menu']::text[]
  ),
  (
    'alojamiento',
    'Alojamiento',
    'Hotel o posada con estadía pública.',
    50,
    jsonb_build_object(
      'appointments', true,
      'commerce_inventory', false,
      'commerce_lots', false,
      'commerce_nav_shortcut', false,
      'commerce_pos', false,
      'commerce_purchases', false,
      'commerce_suppliers', false,
      'public_site', true
    ),
    array['stay', 'policies', 'arrival']::text[]
  )
on conflict (slug) do update
set
  display_name = excluded.display_name,
  description = excluded.description,
  sort_order = excluded.sort_order,
  suggested_feature_flags = excluded.suggested_feature_flags,
  public_sections = excluded.public_sections,
  is_active = true,
  updated_at = now();

create table if not exists public.organization_vertical_links (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  vertical_id uuid not null references public.organization_verticals(id) on delete restrict,
  created_at timestamptz not null default now(),
  primary key (organization_id, vertical_id)
);

insert into public.organization_vertical_links (organization_id, vertical_id)
select id, vertical_id
from public.organizations
where vertical_id is not null
on conflict do nothing;

alter table public.organization_vertical_links enable row level security;
alter table public.organization_vertical_links force row level security;

drop policy if exists organization_vertical_links_select_members on public.organization_vertical_links;
create policy organization_vertical_links_select_members
on public.organization_vertical_links
for select
to authenticated
using (organization_id in (select private.user_org_ids()));

grant select on public.organization_vertical_links to authenticated;
grant all on public.organization_vertical_links to service_role;

create or replace function public.replace_organization_verticals(
  target_organization_id uuid,
  vertical_ids uuid[]
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  ordered_ids uuid[] := '{}';
  vid uuid;
  current_primary uuid;
  active_count integer;
begin
  if target_organization_id is null then
    raise exception 'organization is required';
  end if;
  if vertical_ids is null or cardinality(vertical_ids) = 0 then
    raise exception 'at least one vertical is required';
  end if;

  foreach vid in array vertical_ids loop
    if vid is null then
      raise exception 'unknown vertical';
    end if;
    if vid <> all(ordered_ids) then
      ordered_ids := ordered_ids || vid;
    end if;
  end loop;

  select count(*) into active_count
  from public.organization_verticals v
  where v.id = any(ordered_ids)
    and v.is_active;

  if active_count <> cardinality(ordered_ids) then
    raise exception 'unknown or inactive vertical';
  end if;

  select organizations.vertical_id into current_primary
  from public.organizations
  where organizations.id = target_organization_id;

  if current_primary is null and not found then
    raise exception 'organization not found';
  end if;

  delete from public.organization_vertical_links
  where organization_id = target_organization_id
    and not (vertical_id = any(ordered_ids));

  insert into public.organization_vertical_links (organization_id, vertical_id)
  select target_organization_id, incoming.id
  from unnest(ordered_ids) with ordinality as incoming(id, ord)
  where not exists (
    select 1
    from public.organization_vertical_links existing
    where existing.organization_id = target_organization_id
      and existing.vertical_id = incoming.id
  );

  if current_primary is null or not (current_primary = any(ordered_ids)) then
    update public.organizations
    set vertical_id = ordered_ids[1],
        updated_at = now()
    where id = target_organization_id;
  end if;
end;
$$;

revoke all on function public.replace_organization_verticals(uuid, uuid[]) from public;
revoke all on function public.replace_organization_verticals(uuid, uuid[]) from anon;
revoke all on function public.replace_organization_verticals(uuid, uuid[]) from authenticated;
grant execute on function public.replace_organization_verticals(uuid, uuid[]) to service_role;

create or replace function public.organization_vertical_links_keep_one()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  remaining integer;
  current_primary uuid;
  fallback uuid;
begin
  if not exists (
    select 1 from public.organizations where id = old.organization_id
  ) then
    return null;
  end if;

  select count(*) into remaining
  from public.organization_vertical_links
  where organization_id = old.organization_id;

  if remaining = 0 then
    raise exception 'an organization must keep at least one vertical';
  end if;

  select vertical_id into current_primary
  from public.organizations
  where id = old.organization_id;

  if current_primary is null or not exists (
    select 1
    from public.organization_vertical_links
    where organization_id = old.organization_id
      and vertical_id = current_primary
  ) then
    select vertical_id into fallback
    from public.organization_vertical_links
    where organization_id = old.organization_id
    order by created_at asc
    limit 1;

    update public.organizations
    set vertical_id = fallback,
        updated_at = now()
    where id = old.organization_id;
  end if;

  return null;
end;
$$;

drop trigger if exists organization_vertical_links_keep_one on public.organization_vertical_links;
create constraint trigger organization_vertical_links_keep_one
after delete on public.organization_vertical_links
deferrable initially deferred
for each row
execute function public.organization_vertical_links_keep_one();

drop function if exists public.create_organization_with_owner(text, text, jsonb, uuid, jsonb);

create or replace function public.create_organization_with_owner(
  org_name text,
  org_timezone text default 'UTC',
  org_business_hours jsonb default null,
  org_vertical_id uuid default null,
  org_feature_flags jsonb default null,
  org_vertical_ids uuid[] default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid := auth.uid();
  new_organization_id uuid;
  new_member_id uuid;
  new_business_center_id uuid;
  chosen_ids uuid[];
  kiosco_id uuid;
begin
  if current_user_id is null then
    raise exception 'create_organization_with_owner requires an authenticated user';
  end if;

  if org_name is null or length(trim(org_name)) = 0 then
    raise exception 'organization name is required';
  end if;

  if org_feature_flags is null then
    insert into public.organizations (name, timezone, business_hours)
    values (
      trim(org_name),
      coalesce(nullif(trim(org_timezone), ''), 'UTC'),
      org_business_hours
    )
    returning id into new_organization_id;
  else
    insert into public.organizations (name, timezone, business_hours, feature_flags)
    values (
      trim(org_name),
      coalesce(nullif(trim(org_timezone), ''), 'UTC'),
      org_business_hours,
      org_feature_flags
    )
    returning id into new_organization_id;
  end if;

  if org_vertical_ids is not null and cardinality(org_vertical_ids) > 0 then
    chosen_ids := org_vertical_ids;
  elsif org_vertical_id is not null then
    chosen_ids := array[org_vertical_id];
  else
    select id into kiosco_id
    from public.organization_verticals
    where slug = 'kiosco'
      and is_active
    limit 1;
    if kiosco_id is null then
      raise exception 'kiosco vertical is missing';
    end if;
    chosen_ids := array[kiosco_id];
  end if;

  perform public.replace_organization_verticals(new_organization_id, chosen_ids);

  insert into public.organization_members (organization_id, user_id, role)
  values (new_organization_id, current_user_id, 'owner')
  returning id into new_member_id;

  insert into public.business_centers (
    organization_id,
    name,
    code,
    timezone,
    business_hours,
    is_default,
    is_active
  )
  values (
    new_organization_id,
    'Main',
    'main',
    coalesce(nullif(trim(org_timezone), ''), 'UTC'),
    org_business_hours,
    true,
    true
  )
  returning id into new_business_center_id;

  insert into public.business_center_members (
    organization_id,
    business_center_id,
    organization_member_id,
    role
  )
  values (new_organization_id, new_business_center_id, new_member_id, 'manager');

  return new_organization_id;
end;
$$;

revoke all on function public.create_organization_with_owner(text, text, jsonb, uuid, jsonb, uuid[]) from public;
revoke all on function public.create_organization_with_owner(text, text, jsonb, uuid, jsonb, uuid[]) from anon;
grant execute on function public.create_organization_with_owner(text, text, jsonb, uuid, jsonb, uuid[]) to authenticated;

alter table public.leads
  add column if not exists vertical_slugs text[] not null default '{}';

alter table public.products
  add column if not exists show_on_site boolean not null default false;

create table if not exists public.organization_sites (
  id uuid primary key default extensions.gen_random_uuid(),
  organization_id uuid not null unique references public.organizations(id) on delete cascade,
  slug text not null,
  mode text not null default 'hosted' check (mode in ('hosted', 'redirect')),
  status text not null default 'draft' check (status in ('draft', 'published', 'suspended')),
  status_before_pause text,
  hero_title text,
  hero_summary text,
  about text,
  policies text,
  arrival_notes text,
  hidden_sections text[] not null default '{}',
  redirect_url text,
  content_version integer not null default 1,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint organization_sites_slug_shape check (
    slug ~ '^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$'
    and slug not in ('www', 'admin', 'web', 'api', 'app', 'mail', 'sites', 'sitio', 'static', 'cdn', 'status')
  )
);

create unique index if not exists organization_sites_slug_uidx
  on public.organization_sites (slug);

create trigger set_organization_sites_updated_at
before update on public.organization_sites
for each row execute function public.set_updated_at();

create table if not exists public.organization_site_domains (
  id uuid primary key default extensions.gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  site_id uuid not null references public.organization_sites(id) on delete cascade,
  hostname text not null,
  verification_status text not null default 'pending'
    check (verification_status in ('pending', 'active', 'failed')),
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists organization_site_domains_hostname_uidx
  on public.organization_site_domains (lower(hostname));

create trigger set_organization_site_domains_updated_at
before update on public.organization_site_domains
for each row execute function public.set_updated_at();

create table if not exists public.site_stay_units (
  id uuid primary key default extensions.gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  summary text,
  capacity integer not null default 1 check (capacity > 0),
  amenities text[] not null default '{}',
  photo_urls text[] not null default '{}',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint site_stay_units_name_not_blank check (length(trim(name)) > 0)
);

create trigger set_site_stay_units_updated_at
before update on public.site_stay_units
for each row execute function public.set_updated_at();

alter table public.organization_sites enable row level security;
alter table public.organization_sites force row level security;
alter table public.organization_site_domains enable row level security;
alter table public.organization_site_domains force row level security;
alter table public.site_stay_units enable row level security;
alter table public.site_stay_units force row level security;

drop policy if exists organization_sites_select_members on public.organization_sites;
create policy organization_sites_select_members
on public.organization_sites for select to authenticated
using (organization_id in (select private.user_org_ids()));

drop policy if exists organization_site_domains_select_members on public.organization_site_domains;
create policy organization_site_domains_select_members
on public.organization_site_domains for select to authenticated
using (organization_id in (select private.user_org_ids()));

drop policy if exists site_stay_units_select_members on public.site_stay_units;
create policy site_stay_units_select_members
on public.site_stay_units for select to authenticated
using (organization_id in (select private.user_org_ids()));

grant select on public.organization_sites to authenticated;
grant select on public.organization_site_domains to authenticated;
grant select on public.site_stay_units to authenticated;
grant all on public.organization_sites to service_role;
grant all on public.organization_site_domains to service_role;
grant all on public.site_stay_units to service_role;

alter table public.contacts drop constraint if exists contacts_channel_check;
alter table public.contacts
  add constraint contacts_channel_check
  check (channel in ('whatsapp', 'instagram', 'facebook', 'email', 'site'));

alter table public.conversations drop constraint if exists conversations_channel_check;
alter table public.conversations
  add constraint conversations_channel_check
  check (channel in ('whatsapp', 'instagram', 'facebook', 'email', 'site'));


create or replace function public.get_owner_dashboard(p_organization_id uuid default null)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with memberships as (
    select * from public.get_my_organizations()
  ),
  active_org as (
    select
      my_org.organization_id,
      my_org.name,
      my_org.role,
      organizations.vertical_id,
      organizations.feature_flags,
      organizations.nav_shortcut,
      default_centers.id as business_center_id,
      default_centers.name as business_center_name,
      default_centers.timezone,
      default_centers.ai_auto_send,
      default_centers.ai_follow_up_delay_hours,
      default_centers.business_hours,
      my_org.created_at
    from memberships my_org
    join public.organizations
      on organizations.id = my_org.organization_id
     and organizations.archived_at is null
     and organizations.license_status is distinct from 'paused'
    join public.business_centers default_centers
      on default_centers.organization_id = my_org.organization_id
     and default_centers.is_default = true
     and default_centers.is_active = true
    where p_organization_id is null
       or my_org.organization_id = p_organization_id
       or not exists (
         select 1
         from memberships preferred
         join public.organizations preferred_org
           on preferred_org.id = preferred.organization_id
         where p_organization_id is not null
           and preferred.organization_id = p_organization_id
           and preferred_org.archived_at is null
           and preferred_org.license_status is distinct from 'paused'
       )
    order by
      case
        when p_organization_id is not null and my_org.organization_id = p_organization_id then 0
        else 1
      end,
      my_org.created_at desc
    limit 1
  ),
  whatsapp_connection as (
    select
      wc.phone_number_id,
      wc.display_phone_number,
      wc.connection_status,
      wc.verified_at,
      wc.last_status_check_at,
      wc.last_error
    from public.whatsapp_config wc
    join active_org ao
      on ao.organization_id = wc.organization_id
     and ao.business_center_id = wc.business_center_id
    limit 1
  ),
  instagram_connection as (
    select
      ic.page_id,
      ic.ig_user_id,
      ic.ig_username,
      ic.connection_status,
      ic.verified_at,
      ic.last_status_check_at,
      ic.last_error
    from public.instagram_config ic
    join active_org ao
      on ao.organization_id = ic.organization_id
     and ao.business_center_id = ic.business_center_id
    limit 1
  ),
  dashboard_metrics as (
    select
      coalesce((select count(*) from public.contacts c join active_org ao on ao.organization_id = c.organization_id and ao.business_center_id = c.business_center_id), 0) as contacts,
      coalesce((select count(*) from public.conversations cv join active_org ao on ao.organization_id = cv.organization_id and ao.business_center_id = cv.business_center_id where cv.status = 'open'), 0) as open_conversations,
      coalesce((select count(*) from public.products p join active_org ao on ao.organization_id = p.organization_id where p.is_active = true), 0) as products,
      coalesce((select count(*) from public.inventory_items i join active_org ao on ao.organization_id = i.organization_id and ao.business_center_id = i.business_center_id join public.products p on p.id = i.product_id where p.is_active = true and i.quantity_on_hand <= i.reorder_threshold), 0) as low_stock_items,
      coalesce((select count(*) from public.owner_tasks t join active_org ao on ao.organization_id = t.organization_id and ao.business_center_id = t.business_center_id where t.status in ('pending', 'snoozed')), 0) as pending_follow_ups,
      coalesce((select count(*) from public.ai_drafts d join active_org ao on ao.organization_id = d.organization_id and ao.business_center_id = d.business_center_id where d.status = 'pending_approval'), 0) as pending_ai_drafts,
      coalesce((
        select count(*)
        from public.conversation_messages cm
        join active_org ao
          on ao.organization_id = cm.organization_id
         and ao.business_center_id = cm.business_center_id
        where cm.created_at >= date_trunc(
          'day',
          timezone(ao.timezone, now())
        ) at time zone ao.timezone
      ), 0) as messages_today,
      coalesce((
        select sum(round(abs(im.quantity_delta) * p.unit_price_cents))::bigint
        from public.inventory_movements im
        join active_org ao
          on ao.organization_id = im.organization_id
         and ao.business_center_id = im.business_center_id
        join public.products p
          on p.id = im.product_id
        where im.movement_type = 'sale'
          and im.created_at >= (now() - interval '7 days')
      ), 0) as weekly_sales_cents
  )
  select jsonb_build_object(
    -- Memberships (incl. paused) still count; only truly empty accounts onboard.
    'shouldOnboard', not exists (select 1 from memberships),
    'licensePaused', exists (select 1 from memberships) and not exists (select 1 from active_org),
    'organization', (
      select jsonb_build_object(
        'id', organization_id,
        'name', name,
        'role', role,
        'verticalId', vertical_id,
        'verticals', (
          select coalesce(jsonb_agg(jsonb_build_object(
            'id', v.id,
            'slug', v.slug,
            'displayName', v.display_name
          ) order by v.sort_order), '[]'::jsonb)
          from public.organization_vertical_links l
          join public.organization_verticals v on v.id = l.vertical_id
          where l.organization_id = active_org.organization_id
            and v.is_active
        ),
        'timezone', timezone,
        'navShortcut', coalesce(nav_shortcut, 'ventas'),
        'aiAutoSend', ai_auto_send,
        'businessHours', business_hours,
        'followUpDelayHours', ai_follow_up_delay_hours
      )
      from active_org
    ),
    'businessCenter', (
      select jsonb_build_object(
        'id', business_center_id,
        'name', business_center_name,
        'timezone', timezone,
        'aiAutoSend', ai_auto_send,
        'businessHours', business_hours,
        'followUpDelayHours', ai_follow_up_delay_hours
      )
      from active_org
    ),
    'features', coalesce((select feature_flags from active_org), '{}'::jsonb),
    'whatsappConnection', coalesce(
      (
        select jsonb_build_object(
          'status', connection_status,
          'phoneNumberId', phone_number_id,
          'displayPhoneNumber', display_phone_number,
          'verifiedAt', verified_at,
          'lastStatusCheckAt', last_status_check_at,
          'lastError', last_error
        )
        from whatsapp_connection
      ),
      jsonb_build_object(
        'status', 'not_configured',
        'phoneNumberId', null,
        'displayPhoneNumber', null,
        'verifiedAt', null,
        'lastStatusCheckAt', null,
        'lastError', null
      )
    ),
    'instagramConnection', coalesce(
      (
        select jsonb_build_object(
          'status', connection_status,
          'pageId', page_id,
          'igUserId', ig_user_id,
          'igUsername', ig_username,
          'verifiedAt', verified_at,
          'lastStatusCheckAt', last_status_check_at,
          'lastError', last_error
        )
        from instagram_connection
      ),
      jsonb_build_object(
        'status', 'not_configured',
        'pageId', null,
        'igUserId', null,
        'igUsername', null,
        'verifiedAt', null,
        'lastStatusCheckAt', null,
        'lastError', null
      )
    ),
    'metrics', (
      select jsonb_build_object(
        'contacts', contacts,
        'openConversations', open_conversations,
        'products', products,
        'lowStockItems', low_stock_items,
        'pendingFollowUps', pending_follow_ups,
        'pendingAiDrafts', pending_ai_drafts,
        'messagesToday', messages_today,
        'weeklySalesCents', weekly_sales_cents
      )
      from dashboard_metrics
    ),
    'emptyStates', jsonb_build_array(
      'Connect WhatsApp to start receiving customer messages.',
      'Add products to answer stock and price questions.',
      'Review AI drafts before enabling auto-send.'
    )
  )
$$;



revoke all on function public.get_owner_dashboard(uuid) from public;
revoke all on function public.get_owner_dashboard(uuid) from anon;
grant execute on function public.get_owner_dashboard(uuid) to authenticated;
