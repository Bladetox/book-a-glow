-- Step 2 of 2: remove anon's direct access to bookings and booking_items.
--
-- The policies below (from 20260704221224) filtered only on status, so the
-- public anon key could read every tenant's bookings, including client names,
-- emails, phones, addresses and notes, and update any pending booking.
-- Guests now use get_public_booking_summary and claim_payshap_payment
-- (20261130111816), which are keyed by the booking UUID.
--
-- Guest booking without an account is unchanged: booking creation, slot holds
-- and availability go through SECURITY DEFINER RPCs, and the checkout edge
-- functions read bookings with the service role.

drop policy if exists "anon can read booking for payment pages" on public.bookings;
drop policy if exists "anon can update booking payshap fields" on public.bookings;
drop policy if exists "anon can read booking_items for payshap proof" on public.booking_items;

-- No anon code path reads or writes these tables directly any more. Revoking
-- the grants means a future anon policy cannot reopen access by itself.
revoke all on table public.bookings from anon;
revoke all on table public.booking_items from anon;
revoke all on table public.bookings_with_client from anon;
