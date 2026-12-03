-- Consistency pricing: admin booking-count adjustments.
--
-- Automatic streak tracking stays the source of truth. Admins add dated,
-- reasoned adjustments that are folded into recalculate_consistency_status:
--   * a positive adjustment counts as credited visits on its date, so it adds
--     to the count and keeps the streak alive from that date (e.g. a guest who
--     attended a booking made under a companion's account);
--   * a negative adjustment subtracts from the streak its date falls in;
--   * adjustments belong to a streak, so they lapse when that streak lapses.
-- With no adjustments the calculation is unchanged.
-- Writes go only through the admin-checked RPCs below; removal is a soft void
-- so the audit trail is kept.

create table if not exists public.consistency_count_adjustments (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references public.consistency_programs(id) on delete cascade,
  canonical_client_id uuid not null references public.loyalty_tracker(id) on delete cascade,
  delta integer not null check (delta <> 0 and delta between -50 and 50),
  effective_date date not null,
  reason text not null check (char_length(btrim(reason)) between 3 and 500),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  voided_at timestamptz,
  voided_by uuid
);

comment on table public.consistency_count_adjustments is
  'Admin adjustments to consistency streak counts. Folded into recalculate_consistency_status; written only via adjust_consistency_count / void_consistency_count_adjustment.';

create index if not exists consistency_count_adjustments_program_client_idx
  on public.consistency_count_adjustments (program_id, canonical_client_id);
create index if not exists consistency_count_adjustments_client_idx
  on public.consistency_count_adjustments (canonical_client_id);

alter table public.consistency_count_adjustments enable row level security;

drop policy if exists consistency_count_adjustments_tenant_admin_select
  on public.consistency_count_adjustments;
create policy consistency_count_adjustments_tenant_admin_select
  on public.consistency_count_adjustments
  for select to authenticated
  using (
    exists (
      select 1 from public.consistency_programs cp
      where cp.id = consistency_count_adjustments.program_id
        and public.is_tenant_admin((select auth.uid()), cp.tenant_id)
    )
  );

revoke all on public.consistency_count_adjustments from anon, authenticated;
grant select on public.consistency_count_adjustments to authenticated;

comment on column public.consistency_guest_status.streak_last_booking is
  'Latest visit in the current streak: completed qualifying bookings plus dates of positive admin adjustments.';

-- Streak calculation, now including adjustments. Identical output when a
-- client has no adjustments.
create or replace function public.recalculate_consistency_status(p_canonical_client_id uuid)
returns void
language plpgsql
set search_path to 'public'
as $function$
DECLARE
  r RECORD;
  v_today date := (now() AT TIME ZONE 'Africa/Johannesburg')::date;
BEGIN
  FOR r IN
    SELECT cp.id AS program_id, cp.cycle_days, cp.grace_days, cp.required_bookings
    FROM public.consistency_programs AS cp
    WHERE cp.is_active = true
      AND cp.tenant_id = (
        SELECT lt.tenant_id FROM public.loyalty_tracker AS lt
        WHERE lt.id = p_canonical_client_id
      )
  LOOP
    WITH relevant_bookings AS (
      SELECT DISTINCT b.id, b.booking_date
      FROM public.bookings AS b
      WHERE b.canonical_client_id = p_canonical_client_id
        AND b.status = 'completed'
        AND EXISTS (
          SELECT 1
          FROM public.booking_items AS bi
          INNER JOIN public.consistency_program_services AS cps
            ON cps.service_id = bi.service_id
           AND cps.program_id = r.program_id
          WHERE bi.booking_id = b.id
        )
    ),
    adjustments AS (
      SELECT a.id, a.effective_date, a.delta
      FROM public.consistency_count_adjustments AS a
      WHERE a.program_id = r.program_id
        AND a.voided_at IS NULL
        AND (
          a.canonical_client_id = p_canonical_client_id
          OR EXISTS (
            SELECT 1 FROM public.loyalty_tracker AS m
            WHERE m.id = a.canonical_client_id
              AND m.merged_into_id = p_canonical_client_id
          )
        )
    ),
    -- Completed bookings and positive adjustments are visits: they count
    -- and they keep the streak alive.
    visits AS (
      SELECT rb.booking_date AS visit_date, rb.id AS sort_id, 1 AS weight
      FROM relevant_bookings AS rb
      UNION ALL
      SELECT a.effective_date, a.id, a.delta
      FROM adjustments AS a
      WHERE a.delta > 0
    ),
    gapped AS (
      SELECT visit_date, sort_id, weight,
             visit_date - LAG(visit_date) OVER (ORDER BY visit_date, sort_id) AS gap
      FROM visits
    ),
    streaks AS (
      SELECT visit_date, weight,
             SUM(CASE WHEN gap IS NULL OR gap > (r.cycle_days + r.grace_days) THEN 1 ELSE 0 END)
               OVER (ORDER BY visit_date, sort_id) AS streak_id
      FROM gapped
    ),
    current_streak AS (
      SELECT COALESCE(SUM(weight), 0)::integer AS visit_count,
             MIN(visit_date) AS streak_start,
             MAX(visit_date) AS streak_last
      FROM streaks
      WHERE streak_id = (SELECT MAX(streak_id) FROM streaks)
    ),
    evaluated AS (
      SELECT cs.streak_start,
             cs.streak_last,
             -- Negative adjustments reduce the streak their date falls in.
             GREATEST(
               cs.visit_count + COALESCE((
                 SELECT SUM(a.delta) FROM adjustments AS a
                 WHERE a.delta < 0 AND a.effective_date >= cs.streak_start
               ), 0),
               0
             )::integer AS adjusted_count,
             (cs.streak_last IS NOT NULL
              AND cs.streak_last >= v_today - (r.cycle_days + r.grace_days)) AS still_alive
      FROM current_streak cs
    )
    INSERT INTO public.consistency_guest_status (
      program_id, canonical_client_id, consecutive_count,
      streak_start, streak_last_booking, is_active, updated_at
    )
    SELECT
      r.program_id,
      p_canonical_client_id,
      CASE WHEN e.still_alive THEN e.adjusted_count ELSE 0 END,
      CASE WHEN e.still_alive THEN e.streak_start ELSE NULL END,
      e.streak_last,
      e.still_alive AND e.adjusted_count >= r.required_bookings,
      now()
    FROM evaluated AS e
    ON CONFLICT (program_id, canonical_client_id) DO UPDATE SET
      consecutive_count   = EXCLUDED.consecutive_count,
      streak_start        = EXCLUDED.streak_start,
      streak_last_booking = EXCLUDED.streak_last_booking,
      is_active           = EXCLUDED.is_active,
      updated_at          = now();
  END LOOP;
END;
$function$;

-- Add an adjustment for a guest and recalculate their streak.
create or replace function public.adjust_consistency_count(
  p_program_id uuid,
  p_canonical_client_id uuid,
  p_delta integer,
  p_effective_date date,
  p_reason text
)
returns table (adjustment_id uuid, consecutive_count integer, is_active boolean)
language plpgsql
security definer
set search_path to 'public'
as $function$
#variable_conflict use_column
DECLARE
  v_program public.consistency_programs%ROWTYPE;
  v_client_tenant text;
  v_client_id uuid;
  v_reason text := btrim(coalesce(p_reason, ''));
  v_today date := (now() AT TIME ZONE 'Africa/Johannesburg')::date;
  v_id uuid;
BEGIN
  SELECT * INTO v_program FROM public.consistency_programs WHERE id = p_program_id;
  IF NOT FOUND OR NOT public.is_tenant_admin(auth.uid(), v_program.tenant_id) THEN
    RAISE EXCEPTION 'You are not allowed to adjust this program.' USING ERRCODE = '42501';
  END IF;
  IF NOT v_program.is_active THEN
    RAISE EXCEPTION 'Turn on consistency pricing before adjusting guest counts.' USING ERRCODE = '22023';
  END IF;
  IF p_delta IS NULL OR p_delta = 0 OR p_delta NOT BETWEEN -50 AND 50 THEN
    RAISE EXCEPTION 'Adjust by a whole number between -50 and 50.' USING ERRCODE = '22023';
  END IF;
  IF p_effective_date IS NULL OR p_effective_date > v_today THEN
    RAISE EXCEPTION 'Choose a date on or before today.' USING ERRCODE = '22023';
  END IF;
  IF char_length(v_reason) NOT BETWEEN 3 AND 500 THEN
    RAISE EXCEPTION 'Add a reason (3 to 500 characters).' USING ERRCODE = '22023';
  END IF;

  -- Resolve to the surviving client if this one was merged.
  SELECT l.tenant_id, COALESCE(t.id, l.id)
  INTO v_client_tenant, v_client_id
  FROM public.loyalty_tracker AS l
  LEFT JOIN public.loyalty_tracker AS t
    ON t.id = l.merged_into_id
   AND t.tenant_id = l.tenant_id
   AND t.merged_into_id IS NULL
  WHERE l.id = p_canonical_client_id;
  IF NOT FOUND OR v_client_tenant IS DISTINCT FROM v_program.tenant_id THEN
    RAISE EXCEPTION 'Guest not found for this business.' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.consistency_count_adjustments (
    program_id, canonical_client_id, delta, effective_date, reason, created_by
  )
  VALUES (v_program.id, v_client_id, p_delta, p_effective_date, v_reason, auth.uid())
  RETURNING id INTO v_id;

  PERFORM public.recalculate_consistency_status(v_client_id);

  RETURN QUERY
  SELECT v_id, s.consecutive_count, s.is_active
  FROM public.consistency_guest_status AS s
  WHERE s.program_id = v_program.id
    AND s.canonical_client_id = v_client_id;
END;
$function$;

-- Remove (void) an adjustment and recalculate the guest's streak.
create or replace function public.void_consistency_count_adjustment(p_adjustment_id uuid)
returns table (consecutive_count integer, is_active boolean)
language plpgsql
security definer
set search_path to 'public'
as $function$
#variable_conflict use_column
DECLARE
  v_program_id uuid;
  v_tenant_id text;
  v_client_id uuid;
  v_voided_at timestamptz;
BEGIN
  SELECT a.program_id, cp.tenant_id, a.canonical_client_id, a.voided_at
  INTO v_program_id, v_tenant_id, v_client_id, v_voided_at
  FROM public.consistency_count_adjustments AS a
  JOIN public.consistency_programs AS cp ON cp.id = a.program_id
  WHERE a.id = p_adjustment_id
  FOR UPDATE OF a;
  IF NOT FOUND OR NOT public.is_tenant_admin(auth.uid(), v_tenant_id) THEN
    RAISE EXCEPTION 'You are not allowed to change this adjustment.' USING ERRCODE = '42501';
  END IF;

  IF v_voided_at IS NULL THEN
    UPDATE public.consistency_count_adjustments
    SET voided_at = now(), voided_by = auth.uid()
    WHERE id = p_adjustment_id;
  END IF;

  -- Resolve to the surviving client if this one was merged since.
  SELECT COALESCE(t.id, l.id) INTO v_client_id
  FROM public.loyalty_tracker AS l
  LEFT JOIN public.loyalty_tracker AS t
    ON t.id = l.merged_into_id
   AND t.tenant_id = l.tenant_id
   AND t.merged_into_id IS NULL
  WHERE l.id = v_client_id;

  PERFORM public.recalculate_consistency_status(v_client_id);

  RETURN QUERY
  SELECT s.consecutive_count, s.is_active
  FROM public.consistency_guest_status AS s
  WHERE s.program_id = v_program_id
    AND s.canonical_client_id = v_client_id;
END;
$function$;

revoke all on function public.adjust_consistency_count(uuid, uuid, integer, date, text) from public, anon;
grant execute on function public.adjust_consistency_count(uuid, uuid, integer, date, text) to authenticated;
revoke all on function public.void_consistency_count_adjustment(uuid) from public, anon;
grant execute on function public.void_consistency_count_adjustment(uuid) to authenticated;
