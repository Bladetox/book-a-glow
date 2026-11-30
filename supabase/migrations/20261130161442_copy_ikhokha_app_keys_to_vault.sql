-- iKhokha app keys, step 1 of 2: copy each tenant's plain-text
-- app_settings.ikhokha_app_key into the encrypted tenant secret store
-- (the same store save-secret uses; read via get_tenant_secret).
--
-- The plain-text values stay in app_settings until the iKhokha edge
-- functions read the encrypted copy; step 2 then replaces them with the
-- 'vault:configured' marker. This file contains no key material: it moves
-- values that are already in the database.

select public.upsert_tenant_secret(s.tenant_id, 'ikhokha_app_key', btrim(s.value))
from public.app_settings s
where s.key = 'ikhokha_app_key'
  and coalesce(btrim(s.value), '') <> ''
  and s.value <> 'vault:configured';
