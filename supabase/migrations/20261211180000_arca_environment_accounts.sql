-- Keep homologación and producción as separate ARCA accounts for the same organization.
alter table public.arca_accounts
  add column if not exists is_active boolean not null default false;

update public.arca_accounts as account
set is_active = true
where account.environment = 'homologacion'
  and not exists (
    select 1
    from public.arca_accounts as other
    where other.organization_id = account.organization_id
      and other.is_active
  );

alter table public.arca_accounts
  drop constraint if exists arca_accounts_organization_id_key;

alter table public.arca_accounts
  drop constraint if exists arca_accounts_org_environment_key;

alter table public.arca_accounts
  add constraint arca_accounts_org_environment_key unique (organization_id, environment);

create unique index if not exists arca_accounts_one_active_idx
  on public.arca_accounts (organization_id)
  where is_active;
