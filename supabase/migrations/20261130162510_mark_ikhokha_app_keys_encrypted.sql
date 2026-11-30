-- iKhokha app keys, step 2 of 2: the iKhokha edge functions now read the
-- encrypted copy (get_tenant_secret), so replace each plain-text
-- app_settings.ikhokha_app_key with the 'vault:configured' marker.
-- Only rows whose encrypted copy exists and matches are changed, so no key
-- can be lost. Contains no key material.

update public.app_settings s
set value = 'vault:configured',
    updated_at = now()
where s.key = 'ikhokha_app_key'
  and s.value <> 'vault:configured'
  and public.get_tenant_secret(s.tenant_id, 'ikhokha_app_key') = btrim(s.value);
