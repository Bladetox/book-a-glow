-- Guest (anon) access to bookings goes through these two functions instead of
-- table policies. Guests book without an account, so the booking UUID they
-- receive at checkout is what lets them see or claim that one booking. Each
-- function returns or changes only what the public pages need.
--
-- Step 1 of 2: additive. The anon table policies and grants are removed in
-- the follow-up migration once the frontend calls these functions.

-- Payment return page (/payment-success): appointment date, time and amounts
-- for one booking. No names, contact details, addresses or notes.
create or replace function public.get_public_booking_summary(p_booking_id uuid)
returns table (
  id uuid,
  booking_date date,
  start_time time,
  deposit_amount numeric,
  total_amount numeric,
  deposit_paid boolean,
  full_payment_received boolean,
  tenant_id text,
  service_ids text
)
language sql
stable
security definer
set search_path = public
as $$
  select b.id,
         b.booking_date,
         b.start_time,
         b.deposit_amount,
         b.total_amount,
         b.deposit_paid,
         b.full_payment_received,
         b.tenant_id,
         b.service_ids
    from bookings b
   where b.id = p_booking_id
     and b.status in ('pending', 'payment_claimed', 'confirmed', 'completed');
$$;

-- PayShap checkout: the guest says they are paying by PayShap, which moves the
-- booking from 'pending' to 'payment_claimed' so the tenant can verify the
-- transfer. Idempotent for the same intent, so a retry after a network error
-- succeeds. Only status, payshap_payment_intent and payshap_claimed_at change.
create or replace function public.claim_payshap_payment(
  p_booking_id uuid,
  p_tenant_id text,
  p_intent text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
  v_intent text;
begin
  if p_intent is null or p_intent not in ('deposit', 'full') then
    raise exception 'Invalid PayShap payment selection.' using errcode = '22023';
  end if;

  if not exists (
    select 1
      from app_settings
     where tenant_id = p_tenant_id
       and key = 'payshap_enabled'
       and value = 'true'
  ) then
    raise exception 'PayShap is not enabled for this business.';
  end if;

  select b.status, b.payshap_payment_intent
    into v_status, v_intent
    from bookings b
   where b.id = p_booking_id
     and b.tenant_id = p_tenant_id
     for update;

  if not found then
    raise exception 'Could not verify the PayShap booking claim.' using errcode = 'P0002';
  end if;

  if v_status = 'payment_claimed' then
    if v_intent is distinct from p_intent then
      raise exception 'This booking already has a different PayShap payment selection.';
    end if;
    return;
  end if;

  if v_status <> 'pending' then
    raise exception 'The PayShap booking could not be placed on hold.';
  end if;

  update bookings
     set status = 'payment_claimed',
         payshap_payment_intent = p_intent,
         payshap_claimed_at = now()
   where id = p_booking_id
     and tenant_id = p_tenant_id;
end;
$$;

-- New functions in public get EXECUTE for PUBLIC and, through Supabase's
-- default privileges, for anon, authenticated and service_role. Reset that and
-- grant only the two client roles.
revoke all on function public.get_public_booking_summary(uuid)
  from public, anon, authenticated, service_role;
revoke all on function public.claim_payshap_payment(uuid, text, text)
  from public, anon, authenticated, service_role;

grant execute on function public.get_public_booking_summary(uuid) to anon, authenticated;
grant execute on function public.claim_payshap_payment(uuid, text, text) to anon, authenticated;
