-- Setup checklist "Set up payments" gate: report which payment gateways a
-- tenant has configured, as booleans only.
--
-- The browser cannot read the tenants payment columns (column privileges
-- deny them to authenticated), so the checklist's direct select always
-- failed and the gate never completed. This SECURITY DEFINER function reads
-- each gateway where it is actually configured and returns no secrets:
--   PayShap  app_settings payshap_enabled = 'true' with a registered number
--            (payshap_phone, or the legacy tenants.payshap_account_number)
--   Yoco     tenants.yoco_secret_key / _live / _test (read by yoco-checkout)
--   iKhokha  app_settings ikhokha_enabled = 'true' with app id + app key
--   PayFast  app_settings payfast_enabled = 'true' (live keys saved, so
--            clients can pay)
-- Callers must administer the tenant, or be a superadmin / platform owner.

create or replace function public.get_payment_setup_status(p_tenant_id text)
returns table (
  plan             text,
  is_lifetime_free boolean,
  has_payshap      boolean,
  has_yoco         boolean,
  has_ikhokha      boolean,
  has_payfast      boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (
    public.is_tenant_admin(auth.uid(), p_tenant_id)
    or public.is_super_admin()
    or public.is_platform_owner()
  ) then
    raise exception 'not authorized for tenant %', p_tenant_id using errcode = '42501';
  end if;

  return query
  with s as (
    select a.key, a.value
    from public.app_settings a
    where a.tenant_id = p_tenant_id
  )
  select
    t.plan,
    t.is_lifetime_free,
    (
      exists (select 1 from s where s.key = 'payshap_enabled' and s.value = 'true')
      and (
        exists (select 1 from s where s.key = 'payshap_phone' and coalesce(btrim(s.value), '') <> '')
        or coalesce(btrim(t.payshap_account_number), '') <> ''
      )
    ),
    (
      coalesce(btrim(t.yoco_secret_key), '') <> ''
      or coalesce(btrim(t.yoco_secret_key_live), '') <> ''
      or coalesce(btrim(t.yoco_secret_key_test), '') <> ''
    ),
    (
      exists (select 1 from s where s.key = 'ikhokha_enabled' and s.value = 'true')
      and exists (select 1 from s where s.key = 'ikhokha_app_id' and coalesce(btrim(s.value), '') <> '')
      and exists (select 1 from s where s.key = 'ikhokha_app_key' and coalesce(btrim(s.value), '') <> '')
    ),
    exists (select 1 from s where s.key = 'payfast_enabled' and s.value = 'true')
  from public.tenants t
  where t.id = p_tenant_id;
end;
$$;

revoke all on function public.get_payment_setup_status(text) from public, anon;
grant execute on function public.get_payment_setup_status(text) to authenticated;
