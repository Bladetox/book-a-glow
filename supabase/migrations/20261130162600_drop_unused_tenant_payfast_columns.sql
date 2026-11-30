-- Drop the unused PayFast configuration columns on tenants.
--
-- PayFast settings live in app_settings (payfast_enabled, payfast_mode,
-- payfast_merchant_id) and the merchant key + passphrase are stored
-- encrypted (get_tenant_secret). Nothing reads these columns any more; they
-- were never filled and two of them were meant to hold secrets in plain
-- text. The bookings.payfast_* reference columns are in use and stay.
--
-- Refuses to run if any tenant has a non-default value, so no data is lost.

do $$
begin
  if exists (
    select 1 from public.tenants
    where payfast_enabled
       or coalesce(payfast_merchant_id, '') <> ''
       or coalesce(payfast_merchant_key, '') <> ''
       or coalesce(payfast_passphrase, '') <> ''
       or coalesce(payfast_mode, 'sandbox') <> 'sandbox'
  ) then
    raise exception 'tenants.payfast_* columns hold data; not dropping them';
  end if;
end $$;

alter table public.tenants
  drop column if exists payfast_merchant_id,
  drop column if exists payfast_merchant_key,
  drop column if exists payfast_passphrase,
  drop column if exists payfast_mode,
  drop column if exists payfast_enabled;
