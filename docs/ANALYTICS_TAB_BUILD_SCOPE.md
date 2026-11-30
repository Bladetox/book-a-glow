# Analytics tab — Build Scope

Status: scope agreed and built 2026-11-30 (steps 1–4). Section 11 lists what changed during the build.
Owner decisions: Professional plan feature, locked preview for lower plans,
switched per tenant in Super Admin (no automatic plan→feature linking),
visit tracking runs for every tenant, chart-first design, Nexty reads the
same analytics.

## 1. Product definition

A new **Analytics** item in the tenant admin. The Dashboard answers "how is
today and this month going?". Analytics answers "how am I trending, and what
should I change?" for a chosen period, compared with the period before it.

Audience: solo operators and very small teams. Their scarce resource is their
own working hours, so every section ties back to time, money or repeat clients.

Design rules for every chart:
- Title is a plain question ("When are you busiest?").
- One computed sentence under the title gives the answer ("Saturday 10–12 is 95% full").
- An info button gives the plain definition (reuse `AdminMetricExplanation` and `metricDefinitions.ts`).
- Hover/tap tooltip on every mark.
- Empty state when there is too little data ("Needs 5 completed bookings in this period").
- Works at phone width: one column, KPI tiles two per row, no sideways scrolling.
- Colour follows the `dataviz` skill: one accent hue for "this period", grey for
  "previous period", categorical colours only where the categories are the
  subject. Validate the palette with the skill's validator against the dark admin surface.

## 2. Explicit non-goals (v1)

- Staff comparisons (solo operators; revisit for multi-staff tenants).
- Marketing spend, cost per enquiry, return on ad spend (no spend data in the app).
- Revenue per tracked visit source (needs the visit stored on the booking; v2).
- Deposit/payment step in the visit funnel (payments are shown from bookings data instead).
- Tenant-supplied Google Analytics / Meta Pixel IDs (separate feature).
- Automatic plan→feature linking (switches stay manual in Super Admin).
- Custom date ranges (fixed periods only in v1).
- Exports (CSV/PDF).

## 3. Existing architecture findings

- Admin views live in `src/pages/Admin.tsx` (`ALL_VIEWS`, `CORE_VIEWS`, lazy components).
- Feature flags: `src/lib/featureFlags/registry.ts` (labels only; `plan` is display metadata)
  resolved by `src/hooks/useFeatureFlags.ts`: lifetime-free → all on; trial → same as active in practice (see §11);
  arrears → only `ARREARS_ALLOWED`; active → global default then tenant override.
  Super Admin lists registry entries automatically (`FeatureFlagParts.tsx`).
- Dashboard metric definitions (`src/hooks/useSupabaseDashboard.ts`, `metricDefinitions.ts`):
  - Booked value: bookings not cancelled and not no-show.
  - Collections: `payments` with status `completed` or `paid`, by `created_at`.
  - Fill rate: booked minutes (future confirmed bookings and no-shows count) ÷ available minutes
    from `staff_availability`, with `specific_date` overrides replacing that day's recurring rows.
  - Cancellation rate: cancelled ÷ all outcomes; no-shows tracked separately.
  - Client identity: `buildClientIdentityKeys` in `src/lib/clientIdentity.ts`.
- Nexty insights: `src/hooks/useNextyInsights.ts` builds `NextyInsight` objects
  (`id`, `type`, `priority`, `title`, `message`, `actionLabel`, `actionView`, `impactRand`),
  suppressed via `nexty_insight_actions`; shown in Recommendations (flag `ai_insights`, Professional).
- Public booking page: tenant subdomain `/` and `/book` → `src/pages/Book.tsx`,
  steps `Services → Schedule → Details → Review` (`StepIndicator.tsx`), booking created by
  `create_booking_with_consultation` in `ReviewStep.tsx`.
- No visit tracking exists. `bookings.lead_source` is self-reported at the Review step.
- Charts: `recharts` 2.15 is installed. `BookingHeatmap` exists in `src/components/shared/`.
- `pg_cron` is in use (existing scheduled jobs).

## 4. What the tab contains

Period picker (one row, top of the tab): **7 days · 30 days · 90 days · 12 months**.
Comparison is always the previous period of the same length. Buckets: daily (7d, 30d),
weekly (90d), monthly (12m). All dates in South African time (Africa/Johannesburg).

| ID | Section | Chart | Form | Data |
|---|---|---|---|---|
| **K1** | Headline row | Money collected, Completed bookings, Earnings per hour, Fill rate, Rebooking rate, Visit→booking conversion | 6 stat tiles: value, % change vs previous period, sparkline | bookings, availability, events |
| **M1** | Money | "Is revenue growing?" booked value per bucket | Line: this period accent, previous period grey | bookings |
| **M2** | Money | "How much have you actually collected?" collected vs still owed | Meter + two figures | payments, bookings |
| **M3** | Money | "Where does the money come from?" services vs call-out fees | Thin segmented bar with figures | bookings (`call_out_fee`) |
| **M4** | Money | Average booking value trend | Stat tile with sparkline | bookings |
| **T1** | Time | "How full is your diary?" fill rate per bucket | Area chart, single series, 0–100% | bookings, availability |
| **T2** | Time | "When are you busiest?" weekday × 2-hour block, % full | Heatmap, one hue (reuse `BookingHeatmap`) | bookings, availability |
| **T3** | Time | "Which days fill up?" booked vs open hours per weekday | Meter list (one row per open weekday) | bookings, availability |
| **T4** | Time | "How far ahead do clients book?" same day, 1–2 days, 3–7 days, 1–2 weeks, 2+ weeks | Columns in natural order, one hue | bookings (`created_at` → appointment start) |
| **T5** | Time | "Which services earn the most per hour?" | Ranked horizontal bars, one hue, R/hour labels | bookings + items |
| **C1** | Clients | "New or returning?" per bucket | Stacked columns, 2 categories | bookings + identity |
| **C2** | Clients | "Do first-timers come back?" returned within 6 weeks | Meter + "X of Y first-time clients" | bookings + identity |
| **C3** | Clients | "How long until clients return?" 0–2, 2–4, 4–6, 6–8, 8–12, 12+ weeks, not yet | Histogram columns | bookings + identity |
| **C4** | Clients | "How much rides on your top 5 clients?" | Meter (% of revenue) + link to Client Management | bookings + identity |
| **C5** | Clients | Clients overdue to return | Stat tile with button → Client Management | existing `useClientAlerts` |
| **L1** | Lost revenue | "How much did cancellations and no-shows cost?" per bucket | Stacked columns (cancelled, no-show) + rand total tile | bookings |
| **L2** | Lost revenue | "How many cancel at the last minute?" cancelled < 24h before start | Meter | bookings (`cancelled_at`) |
| **S1** | Services | "What sells?" bookings and revenue per service | Ranked horizontal bars, booking count label | bookings + items |
| **S2** | Services | "What do people pick but not book?" picked vs booked per service | Dumbbell (2 shades, 1 hue) | events + bookings |
| **S3** | Services | Add-on attach rate | Meter | bookings + items |
| **V1** | Booking link | "How many people opened your link?" unique visits per bucket | Area chart, single series | events |
| **V2** | Booking link | "Where do people drop off?" Opened → Chose service → Chose time → Entered details → Booked | Horizontal bars in step order, one hue, % drop between steps | events |
| **V3** | Booking link | "Where do visitors come from?" visits, bookings and conversion per source | Ranked horizontal bars + figures per row | events |
| **V4** | Booking link | Tracked links | Copy buttons (not a chart): Instagram, WhatsApp, Facebook, Google, TikTok, QR/flyer | tenant subdomain |
| **R1** | Travel (shown only when the period has call-out bookings) | Call-out fees vs fuel logged per bucket | Grouped columns, rand, one axis | bookings, `fuel_expenses` |
| **R2** | Travel | Km driven, income per km | 2 stat tiles | bookings (`call_out_distance_km`) |

### Metric definitions

| Metric | Definition |
|---|---|
| Revenue (booked value) | Sum of `total_amount` for bookings in the period that are not cancelled and not no-show, by appointment date. Same as Dashboard. |
| Completed bookings | Status `completed`/`complete` in the period. |
| Collected | `payments` with status `completed`/`paid`, by payment date. Same as Dashboard collections. |
| Earnings per hour | Revenue of completed bookings ÷ their booked minutes × 60. |
| Fill rate | Booked minutes ÷ available minutes. Same rules as Dashboard, extended to any date range. |
| Rebooking rate | Of clients whose first-ever completed visit falls in the period **and** was at least 6 weeks ago, the share with another non-cancelled booking within 6 weeks of it. Clients newer than 6 weeks are left out so the rate isn't falsely low. |
| Return gap | Days between consecutive completed visits for the same client. |
| Cancellation rate | Cancelled ÷ all outcomes (Dashboard definition). No-show rate = no-shows ÷ (completed + no-shows). |
| Late cancellation | `cancelled_at` within 24 hours of the appointment start. |
| Lead time | Appointment start minus `created_at`. |
| Unique visits | Distinct visit IDs with a `visit` event. |
| Visit→booking conversion | Distinct visits with `booking_submitted` ÷ unique visits. |

Minimum data before a chart shows numbers: 5 bookings (money/services), 10 first-time clients (C2/C3),
20 visits (V1–V3). Below that, show the empty state.

### Locked preview (Starter, Flow, arrears)

- The Analytics item is visible in every plan's sidebar.
- When `analytics_tab` is off: show the layout with **clearly labelled sample charts**, blurred,
  plus two real numbers from the teaser RPC: "**N** people opened your booking link in the last
  30 days" and "**B** of them booked". Button "Upgrade to Professional" opens Settings → billing.
- No real tenant analytics beyond those two numbers are fetched while locked.
- Lifetime-free businesses get the full tab automatically. Trial accounts follow the platform default for `analytics_tab` (off unless switched on in Super Admin).

## 5. Nexty

| ID | Behaviour |
|---|---|
| **N1** | Each Analytics section shows one "Nexty says" card above its charts: the highest-priority insight for that section, with its action button. Only when `ai_insights` is on. |
| **N2** | New insight rules in `useNextyInsights`, each with a minimum sample and an `actionView` (Analytics section or the screen where the fix happens): |
| | • Biggest booking-link drop-off step (≥ 30% drop, ≥ 20 visits) with advice for that step. |
| | • Most visits have no known source (≥ 60% direct) → use tracked links. |
| | • Best-converting source (≥ 1.5× the overall rate, ≥ 10 visits). |
| | • First-timers who didn't rebook within 6 weeks (≥ 8 eligible, rate < 50%). |
| | • Fill rate down ≥ 10 points vs previous period. |
| | • Open hours that rarely get booked (block with ≥ 10 open hours under 15% full while overall fill ≥ 30%). |
| | • Bookings made at short notice (≥ 40% under a day ahead, ≥ 15 bookings). |
| | • Late cancellations ≥ 25% of cancellations (≥ 5 cancellations) → review terms and reminders. |
| | • Service often picked but rarely booked (≥ 8 picks, < 25% and under half the average). |
| **N3** | Nexty and the charts use the same metric functions (`src/lib/analytics/`), so the numbers always match. |
| **N4** | Insights can open Analytics at a section (`?view=Analytics&section=<id>`). |

## 6. Data and security design

### 6.1 Visit tracking (all tenants)

Table `public.booking_page_events`:
`id bigint identity`, `tenant_id text not null references tenants(id)`, `visit_id uuid not null`,
`event text not null check (event in ('visit','service_selected','time_selected','details_completed','booking_submitted'))`,
`source text not null`, `service_ids uuid[]` (only on `service_selected`/`booking_submitted`),
`occurred_at timestamptz not null default now()`. Index `(tenant_id, occurred_at)`.
RLS on, **no** SELECT/INSERT policies for `anon`/`authenticated`; only `service_role` and the RPCs below.

No personal data: no names, emails, phones, IP addresses, user agents, booking IDs or cookies.

`track_booking_page_event(p_tenant_id text, p_visit_id uuid, p_event text, p_source text, p_service_ids uuid[])`,
SECURITY DEFINER, `search_path = public`, EXECUTE to `anon`, `authenticated`:
- Ignores the call (no error) when: the tenant doesn't exist or is blocked; the event is unknown;
  the caller is an admin of that tenant (`auth.uid()` set and `is_tenant_admin`) so owners don't
  count themselves; the visit already has a `visit` event and this is another `visit`;
  the visit already has 30 events.
- Unknown sources are stored as `other`.

Client helper `src/lib/bookingPageTracking.ts`:
- Visit ID: random UUID in `sessionStorage` per tenant (one tab = one visit; reloads don't double count).
- Source, in order: `?src=` → `utm_source` → referrer host map (Instagram, Facebook, Google,
  TikTok, WhatsApp, X, email providers) → `direct`. Allowed values:
  `instagram, whatsapp, facebook, google, tiktok, x, email, website, qr, other, direct`.
- Fire-and-forget; failures are swallowed; never blocks or slows the booking flow.
- Called from `Book.tsx` on mount (`visit`) and on leaving each step, and from `ReviewStep.tsx`
  after a successful booking (`booking_submitted`).

Retention: `pg_cron` job deletes events older than 13 months (monthly).

Privacy: add one line to `src/pages/Privacy.tsx` about anonymous booking-page usage statistics.

### 6.2 Reading analytics

- `analytics_tab_enabled(p_tenant_id text) returns boolean`: SQL version of
  `useFeatureFlags` resolution (lifetime-free, trial, arrears, active + overrides). Keep both in step;
  comment each with a pointer to the other.
- `get_booking_page_stats(p_tenant_id text, p_start date, p_end date) returns jsonb`,
  SECURITY DEFINER: raises unless `is_tenant_admin(auth.uid(), p_tenant_id)` **and**
  `analytics_tab_enabled(p_tenant_id)`. Returns visits per day, funnel
  counts (distinct visits reaching each event), per-source visits/bookings, per-service picked/booked.
- `get_booking_page_teaser(p_tenant_id text) returns jsonb`: admin check only; last-30-day
  unique visits and `booking_submitted` count. Used by the locked preview.
- Booking, payment, availability and fuel metrics are computed in the browser from RLS-protected
  rows by pure functions in `src/lib/analytics/` (the same data the Dashboard already loads),
  reusing the Dashboard's availability and client-identity rules.
  Trade-off: more rows loaded client-side; fine at solo-operator volume (hundreds to low
  thousands of bookings a year). Move to a server RPC if a tenant exceeds ~10,000 bookings/year.

### 6.3 Feature flag

Add `analytics_tab` to `registry.ts`: plan `professional`, label "Analytics", status `live`,
wired `ui`+`backend`. Not default-on, not in `ARREARS_ALLOWED`. Switched per tenant in Super Admin.

## 7. Implementation sequence

Each phase ships on its own and is verified before the next.

1. **Tracking foundation** — migration (table, RPCs, `analytics_tab_enabled`, retention job),
   registry flag, `bookingPageTracking.ts` + calls in the booking flow, privacy line.
   Ship first so visit data starts building up.
2. **Shared metrics** — extract availability resolution and fill-rate maths from
   `useSupabaseDashboard.ts` into `src/lib/analytics/` (Dashboard switched to the shared
   version with identical output), then add one pure function per metric in §4 with Vitest tests
   written first. `useAnalyticsData(period)` fetches current + previous period.
3. **Analytics tab** — `AdminAnalytics.tsx` (lazy) + `src/components/admin/analytics/*`,
   sidebar entry after Dashboard (always visible), period picker, sections K1–R2, locked preview.
4. **Nexty** — N1–N4 using the shared metrics and `get_booking_page_stats`.
5. **Rollout** — switch on for PhenomeBeauty in Super Admin, check on phone and desktop,
   then enable for Professional tenants.

## 8. Acceptance criteria

Tracking
- [ ] Opening a tenant link records one `visit`; reloading the tab does not add another.
- [ ] Each step change records its event once; a successful booking records `booking_submitted`.
- [ ] `?src=instagram` → `instagram`; unknown `src` → `other`; no referrer and no param → `direct`.
- [ ] Signed-in admin of the tenant visiting their own link records nothing.
- [ ] Tracking failure (network blocked) does not affect booking.
- [ ] `anon` cannot SELECT from `booking_page_events`; an admin of tenant A cannot read tenant B's stats.
- [ ] No personal data columns exist on the events table.

Gating
- [ ] Flag off: locked preview with sample charts and the two teaser numbers; `get_booking_page_stats` raises.
- [ ] Flag on or lifetime-free: full tab. Arrears: locked preview. Trial: follows the platform default.
- [ ] `analytics_tab_enabled` matches `useFeatureFlags` for lifetime-free, trial, arrears, active+override cases.

Metrics and charts
- [ ] Revenue, fill rate and cancellation rate for "this month" match the Dashboard to the cent / percentage point.
- [ ] Each metric function has unit tests covering empty data, cancellations, no-shows, overrides and period boundaries.
- [ ] Every chart has a question title, an answer sentence, an info definition, a tooltip and an empty state.
- [ ] No horizontal scrolling at 375px width; KPI tiles two per row on phone.
- [ ] Travel section hidden when the period has no call-out bookings.
- [ ] Palette passes the `dataviz` validator in dark mode.

Nexty
- [ ] Each new rule fires only above its minimum sample and can be dismissed like existing insights.
- [ ] Numbers in Nexty messages equal the numbers on the matching chart.
- [ ] "See chart" opens Analytics at the right section.

## 9. Verification commands

```bash
bunx eslint src
bunx tsc --noEmit -p tsconfig.app.json
bunx vitest run
VITE_SUPABASE_URL=https://placeholder.supabase.co VITE_SUPABASE_ANON_KEY=placeholder bunx vite build
```

Plus, per `CLAUDE.md`: apply migrations via Supabase MCP `apply_migration`, rename the repo file to
the applied version, check migration versions are in sync, regenerate
`src/integrations/supabase/types.ts`, and run `graphify update .`.

## 10. Assumptions to confirm during build

- A1. Headline money figure is money collected (the Dashboard's "revenue" is collections); booked value is shown in M2 and average booking value.
- A2. Rebooking window is 6 weeks for every tenant in v1 (suits waxing; may need a per-tenant setting for other trades).
- A3. "Upgrade to Professional" goes to the existing billing screen in Settings.

## 11. Build notes (2026-11-30)

- Headline money is collections, to match the Dashboard (A1).
- The flag check is a dedicated `analytics_tab_enabled` function rather than a generic one, so it cannot drift for flags with different defaults.
- `useFeatureFlags` overwrites trial defaults with the platform defaults, so trial accounts get what the platform default says; the SQL mirror follows that behaviour.
- "Lowest earnings-per-hour block" became "open hours that rarely get booked": earnings per service per hour already has a Nexty tip (`rpm_gap`).
- Recommendations shows the analytics tips for the last 90 days; the Analytics tab's "Nexty says" cards use the selected period, so their numbers match the charts on screen.
- Tips use the existing Nexty types (growth, retention, capacity) so they appear under the Recommendations filters.

