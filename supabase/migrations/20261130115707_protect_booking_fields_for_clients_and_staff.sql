-- Make protect_booking_fields_trigger enforce its rule, and close the RLS
-- paths that let clients and staff write protected booking fields.
--
-- protect_booking_financial_fields() was SECURITY DEFINER and owned by
-- postgres. Inside a SECURITY DEFINER function current_user is the owner, so
-- its "current_user = 'postgres'" early exit fired for every update and the
-- field checks never ran. Any role that could update a booking through RLS
-- (a client on their own pending booking, a staff member on an assigned
-- booking) could change amounts, payment flags, status, staff and tenant.
--
-- Rule: only these callers may change total_amount, deposit_amount,
-- deposit_paid, full_payment_received, call_out_fee, status, staff_id or
-- tenant_id:
--   * the service role (edge functions);
--   * SECURITY DEFINER functions owned by postgres, and pg_cron, which run as
--     postgres. These do their own authorization: update_booking_status,
--     claim_payshap_payment, reject_payshap_booking,
--     release_failed_gateway_booking, reschedule_booking,
--     cancel_expired_pending_bookings, the call-out fee RPCs;
--   * owners and admins of the booking's tenant;
--   * super admins and platform owners, who already have an UPDATE policy on
--     every booking and whom update_booking_status accepts.
-- Clients and staff can still update the other columns RLS lets them update.
--
-- The function is now SECURITY INVOKER, so current_user is the role that ran
-- the UPDATE: 'authenticated' for a signed-in request, 'service_role' for the
-- service key, the function owner inside a SECURITY DEFINER function.
-- auth.uid() and the role helpers are executable by authenticated and
-- service_role, and the helpers are SECURITY DEFINER themselves.
create or replace function public.protect_booking_financial_fields()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.total_amount is not distinct from old.total_amount
     and new.deposit_amount is not distinct from old.deposit_amount
     and new.deposit_paid is not distinct from old.deposit_paid
     and new.full_payment_received is not distinct from old.full_payment_received
     and new.call_out_fee is not distinct from old.call_out_fee
     and new.status is not distinct from old.status
     and new.staff_id is not distinct from old.staff_id
     and new.tenant_id is not distinct from old.tenant_id
  then
    return new;
  end if;

  if current_user in ('service_role', 'postgres', 'supabase_admin') then
    return new;
  end if;

  if public.is_tenant_admin(auth.uid(), old.tenant_id)
     or public.is_super_admin()
     or public.is_platform_owner()
  then
    return new;
  end if;

  raise exception 'Cannot modify protected booking fields'
    using errcode = '42501';
end;
$$;

comment on function public.protect_booking_financial_fields() is
  'BEFORE UPDATE guard on bookings. SECURITY INVOKER on purpose: current_user '
  'must be the role that ran the UPDATE. Only service_role, postgres-owned '
  'SECURITY DEFINER functions, tenant admins, super admins and platform owners '
  'may change amounts, payment flags, status, staff_id or tenant_id.';

-- Make the staff policy's new-row check explicit. Without WITH CHECK Postgres
-- reuses USING for the new row, so this changes no behaviour; moving a booking
-- to another tenant (staff_id unchanged) is stopped by the trigger above.
alter policy "Staff update assigned bookings" on public.bookings
  with check (auth.uid() = staff_id);

-- Both INSERT policies let any signed-in user create a booking for any tenant
-- with any status and amounts ("Guests can create bookings" also allowed
-- client_id IS NULL). Nothing uses them: guest and client booking goes through
-- the SECURITY DEFINER RPC create_booking_with_consultation, gateway and
-- webhook writes use the service role, and the API logs show no direct
-- inserts. Tenant admins keep INSERT through "Tenant admins manage bookings".
drop policy if exists "Guests can create bookings" on public.bookings;
drop policy if exists "Clients create bookings" on public.bookings;
