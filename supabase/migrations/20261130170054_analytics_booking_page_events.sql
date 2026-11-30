-- Analytics tab, step 1: anonymous booking-link visit tracking.
-- Stores no personal data: no names, contact details, IP addresses, user agents or booking IDs.

-- ── Events ──────────────────────────────────────────────────────────────────
create table public.booking_page_events (
  id          bigint generated always as identity primary key,
  tenant_id   text        not null references public.tenants(id) on delete cascade,
  visit_id    uuid        not null,
  event       text        not null check (event in (
                'visit', 'service_selected', 'time_selected', 'details_completed', 'booking_submitted')),
  source      text        not null check (source in (
                'instagram', 'whatsapp', 'facebook', 'google', 'tiktok', 'x',
                'email', 'website', 'qr', 'other', 'direct')),
  service_ids uuid[],
  occurred_at timestamptz not null default now()
);

create index booking_page_events_tenant_time_idx on public.booking_page_events (tenant_id, occurred_at);
create index booking_page_events_visit_idx on public.booking_page_events (visit_id);

-- Only the functions below read or write this table.
alter table public.booking_page_events enable row level security;
revoke all on public.booking_page_events from public, anon, authenticated;
grant all on public.booking_page_events to service_role;

-- ── Feature switch (server-side mirror of src/hooks/useFeatureFlags.ts) ─────
-- Keep in step with useFeatureFlags: lifetime-free → on; arrears/blocked → off
-- (analytics_tab is not in ARREARS_ALLOWED); otherwise tenant row, then the
-- platform default row, then off (analytics_tab is not in DEFAULT_ON_FLAGS).
create or replace function public.analytics_tab_enabled(p_tenant_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  with t as (
    select
      is_lifetime_free,
      case
        when is_lifetime_free is true then 'active'
        when subscription_status = 'active' then 'active'
        when subscription_status is null or subscription_status = 'trial' then
          case
            when trial_ends_at is null then 'trial'
            when now() > trial_ends_at + interval '7 days' then 'arrears'
            else 'trial'
          end
        when subscription_status in ('cancelled', 'disabled') then 'blocked'
        else 'arrears'
      end as account_state
    from public.tenants
    where id = p_tenant_id
  )
  select case
    when not exists (select 1 from t) then false
    when (select is_lifetime_free from t) is true then true
    when (select account_state from t) in ('arrears', 'blocked') then false
    else coalesce(
      (select btrim(value) = 'true' from public.app_settings
        where tenant_id = p_tenant_id and key = 'feature_flag_analytics_tab' limit 1),
      (select btrim(value) = 'true' from public.app_settings
        where tenant_id = '00000000-0000-0000-0000-000000000000' and key = 'feature_flag_analytics_tab' limit 1),
      false)
  end;
$$;

-- ── Record an event (public booking page) ───────────────────────────────────
create or replace function public.track_booking_page_event(
  p_tenant_id   text,
  p_visit_id    uuid,
  p_event       text,
  p_source      text default 'direct',
  p_service_ids uuid[] default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_visit_tenant text;
  v_visit_source text;
  v_event_count  int;
begin
  if p_tenant_id is null or p_visit_id is null or p_event is null then return; end if;
  if p_event not in ('visit', 'service_selected', 'time_selected', 'details_completed', 'booking_submitted') then
    return;
  end if;
  if not exists (select 1 from public.tenants where id = p_tenant_id) then return; end if;

  -- The business's own admins previewing their link are not counted.
  if auth.uid() is not null and public.is_tenant_admin(auth.uid(), p_tenant_id) then return; end if;

  -- One visit ID = one browser tab. Serialise per visit so the caps below hold.
  perform pg_advisory_xact_lock(hashtextextended(p_visit_id::text, 0));

  select tenant_id, source into v_visit_tenant, v_visit_source
  from public.booking_page_events
  where visit_id = p_visit_id and event = 'visit'
  limit 1;

  if p_event = 'visit' then
    if v_visit_tenant is not null then return; end if;  -- already counted
    insert into public.booking_page_events (tenant_id, visit_id, event, source)
    values (
      p_tenant_id, p_visit_id, 'visit',
      case when p_source in ('instagram', 'whatsapp', 'facebook', 'google', 'tiktok', 'x',
                             'email', 'website', 'qr', 'other', 'direct')
           then p_source else 'other' end
    );
    return;
  end if;

  -- Step events need a visit on the same business; they inherit its source.
  if v_visit_tenant is distinct from p_tenant_id then return; end if;

  select count(*) into v_event_count from public.booking_page_events where visit_id = p_visit_id;
  if v_event_count >= 30 then return; end if;

  insert into public.booking_page_events (tenant_id, visit_id, event, source, service_ids)
  values (
    p_tenant_id, p_visit_id, p_event, v_visit_source,
    case when p_event in ('service_selected', 'booking_submitted')
              and coalesce(cardinality(p_service_ids), 0) between 1 and 20
         then p_service_ids end
  );
end;
$$;

-- ── Read stats for the Analytics tab (Professional) ─────────────────────────
-- Dates are South African calendar days, inclusive. Counts visits that started
-- in the range and every step those visits reached.
create or replace function public.get_booking_page_stats(p_tenant_id text, p_start date, p_end date)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_from timestamptz;
  v_to   timestamptz;
  v_result jsonb;
begin
  if auth.uid() is null or not public.is_tenant_admin(auth.uid(), p_tenant_id) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if not public.analytics_tab_enabled(p_tenant_id) then
    raise exception 'Analytics is not enabled for this business' using errcode = '42501';
  end if;
  if p_start is null or p_end is null or p_end < p_start or p_end - p_start > 800 then
    raise exception 'Invalid date range' using errcode = '22023';
  end if;

  v_from := p_start::timestamp at time zone 'Africa/Johannesburg';
  v_to   := (p_end + 1)::timestamp at time zone 'Africa/Johannesburg';

  with v as (
    select visit_id, source, (occurred_at at time zone 'Africa/Johannesburg')::date as day
    from public.booking_page_events
    where tenant_id = p_tenant_id and event = 'visit'
      and occurred_at >= v_from and occurred_at < v_to
  ),
  e as (
    select ev.visit_id, ev.event, ev.service_ids
    from public.booking_page_events ev
    join v using (visit_id)
    where ev.tenant_id = p_tenant_id and ev.event <> 'visit'
  ),
  reached as (
    select visit_id, array_agg(distinct event) as events from e group by visit_id
  ),
  svc as (
    select s.service_id, e.event, count(distinct e.visit_id) as visits
    from e, unnest(e.service_ids) as s(service_id)
    where e.event in ('service_selected', 'booking_submitted')
    group by s.service_id, e.event
  )
  select jsonb_build_object(
    'daily', coalesce((
      select jsonb_agg(jsonb_build_object('day', day, 'visits', n) order by day)
      from (select day, count(*) as n from v group by day) d), '[]'::jsonb),
    'funnel', jsonb_build_object(
      'visit',             (select count(*) from v),
      'service_selected',  (select count(*) from reached where 'service_selected'  = any(events)),
      'time_selected',     (select count(*) from reached where 'time_selected'     = any(events)),
      'details_completed', (select count(*) from reached where 'details_completed' = any(events)),
      'booking_submitted', (select count(*) from reached where 'booking_submitted' = any(events))),
    'sources', coalesce((
      select jsonb_agg(jsonb_build_object('source', source, 'visits', visits, 'bookings', bookings)
                       order by visits desc, source)
      from (
        select v.source, count(*) as visits,
               count(*) filter (where 'booking_submitted' = any(r.events)) as bookings
        from v left join reached r using (visit_id)
        group by v.source) s), '[]'::jsonb),
    'services', coalesce((
      select jsonb_agg(jsonb_build_object('service_id', service_id, 'picked', picked, 'booked', booked)
                       order by picked desc)
      from (
        select service_id,
               coalesce(sum(visits) filter (where event = 'service_selected'), 0)  as picked,
               coalesce(sum(visits) filter (where event = 'booking_submitted'), 0) as booked
        from svc group by service_id) x), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

-- ── Teaser numbers for the locked preview (all plans) ───────────────────────
create or replace function public.get_booking_page_teaser(p_tenant_id text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  if auth.uid() is null or not public.is_tenant_admin(auth.uid(), p_tenant_id) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  with v as (
    select visit_id from public.booking_page_events
    where tenant_id = p_tenant_id and event = 'visit' and occurred_at >= now() - interval '30 days'
  )
  select jsonb_build_object(
    'visits',   (select count(*) from v),
    'bookings', (select count(distinct ev.visit_id) from public.booking_page_events ev
                 join v using (visit_id)
                 where ev.tenant_id = p_tenant_id and ev.event = 'booking_submitted')
  ) into v_result;

  return v_result;
end;
$$;

-- ── Privileges ──────────────────────────────────────────────────────────────
revoke execute on function public.analytics_tab_enabled(text) from public, anon, authenticated;
grant  execute on function public.analytics_tab_enabled(text) to service_role;

revoke execute on function public.track_booking_page_event(text, uuid, text, text, uuid[]) from public, anon, authenticated;
grant  execute on function public.track_booking_page_event(text, uuid, text, text, uuid[]) to anon, authenticated, service_role;

revoke execute on function public.get_booking_page_stats(text, date, date) from public, anon, authenticated;
grant  execute on function public.get_booking_page_stats(text, date, date) to authenticated, service_role;

revoke execute on function public.get_booking_page_teaser(text) from public, anon, authenticated;
grant  execute on function public.get_booking_page_teaser(text) to authenticated, service_role;

-- ── Retention: keep 13 months of raw events ─────────────────────────────────
select cron.schedule(
  'purge-old-booking-page-events',
  '23 3 * * *',
  $$delete from public.booking_page_events where occurred_at < now() - interval '13 months'$$
);
