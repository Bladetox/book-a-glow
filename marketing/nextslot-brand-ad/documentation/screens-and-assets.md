# Product screens and assets used

## Product screen (one): Analytics, at phone width
The film shows a single NextSlot screen, the admin **Analytics** tab (Professional plan). It is built from the app's
own React components and styles, with fictional sample data, by `scripts/screen-harness/` (see "How the screen
was made").

| Part on screen | Source in the app (`main`, commit 28924cca) | Where in the film |
|----------------|---------------------------------------------|-------------------|
| Period pills (7 days / 30 days / 90 days / 12 months, "compared with the previous 30 days") and section chips | `src/lib/analytics/period.ts` (`PERIOD_OPTIONS`), `src/lib/analytics/sections.ts` (`SECTION_TITLES`) | top of the screen, 14.5–16 s |
| KPI tiles: Collected, Completed, Per hour, Fill rate, Rebooked, Visits → booked, each with its trend and change | `KpiRow` in `src/components/admin/analytics/Sections.tsx` | stop 1, 14.75–16.05 s |
| "How full is your diary?" fill chart, "When are you busiest?" heatmap, "Which days fill up?" | `TimeSection` in `src/components/admin/analytics/Sections.tsx` | stop 2, 16.5–17.6 s |
| Nexty's tip card: "Nexty says · Tue 14–16 Rarely Gets Booked", with its explanation and the "Change Hours" action | `NextySectionCard` in `src/components/admin/analytics/NextyCard.tsx`. The text follows the app's own quiet-hours insight template (`src/lib/analytics/insights.ts`, title "… Rarely Gets Booked", action "Change Hours") | stop 3, 18.05–20.45 s |
| Bottom navigation (Dashboard, Schedule, Catalogue, Clients, Business) | `AdminMobileNav` in `src/components/admin/AdminMobileNav.tsx` | bottom of the screen |
| Header: menu icon, "Analytics", the tenant's initials, bell | drawn by the harness in the admin's styles (`src/index.css`, `src/styles/admin-glass.css`); the real header needs a signed-in business | top of the screen |

Verified live: `src/lib/featureFlags/registry.ts` lists `analytics_tab` (Professional, *live*; other plans see a locked
preview) and `ai_insights` (Nexty Business Insights, Professional, *partial*). The Analytics view passes
`nextyEnabled={flags.ai_insights}` (`src/pages/Admin.tsx`). The production bundle on nextslot.co.za contains the
strings "How full is your diary?", "When are you busiest?" and "Nexty says". The homepage pricing preview lists
"Unlock your growth advisor, Nexty" under Professional. The on-screen note says *Analytics and Nexty tips: Professional plan*.

Captured files (3×, 1170 px wide):
- `screenshots/analytics-header.png`, `analytics-content.png`, `analytics-nav.png`
- `screenshots/analytics-layout.json`: where the KPI row, heatmap and Nexty card sit, for the camera.

### How the screen was made
`scripts/screen-harness/capture.mjs <checkout of main> screenshots/` copies `harness.tsx` and `harness.html` into a
checkout of `main` for the duration of the capture. It starts that checkout's own Vite on 127.0.0.1, screenshots the
page at 390 px width and 3× scale with the system Chromium, and then removes the two files again. Nothing is
committed to the app, the live site is never touched, and no database, booking, payment or login is involved.

### Sample data (fictional, labelled on screen)
Collected R 18 460 (+4%), Completed 52 (−3%), Per hour R 386/h (+2%), Fill rate 64% (+1 pt), Rebooked 41% (−2 pts),
Visits → booked 18% (±0). Heatmap Mon–Sat × 08–18 h, Saturday 10–12 busiest (95%), Tuesday 14–16 quietest (10%).
The tenant is shown only by the initials "YS". None of these numbers is a customer's result.

## Not a product screen
- **Lock screen (scene 2):** a generic phone lock screen (date, time, three "New message" banners). It is not NextSlot
  and not any named app. It only shows that the owner is busy, and it claims nothing about the product.

## Brand assets
- `assets/nextslot-icon.png`: the gold clock-gear icon (from the app's `public/web-app-manifest-512x512.png`).
- Wordmark set as on the website: "Next" in black and "Slot" in #B88B52, Montserrat 800, −0.04 em.
- Colours: site gold #B88B52 and #94672F, app gold #C8A46B and #F5CD8B, black #080808 and #14120F, cream #F5F0E7 and #F6F1E6.
- Fonts (SIL Open Font License 1.1), in `assets/fonts/`: Montserrat 700/800 (display, as on the site), Inter
  500/600/700 and variable (body, as in the app), Caveat (the handwriting in the diary).

## Tabletop (all modelled in code, `scenes/props.js`, `scenes/world.js`)
Travertine desk (procedural texture), black-leather diary with gilt edges and a ribbon (opens and closes), phone,
cappuccino cup and saucer, black lacquer pen with gold trim, a stack of business cards ("BY APPOINTMENT"), a cream
jar with a gold lid (the beauty-business object), a sticky note, a card-machine slip.

Fictional printed and written content (`scenes/screens.js`): diary entries for 24–29 November with client initials
only (e.g. "10:00 Gel – R.", "13:30 Lash lift – J."), the sticky note ("Call back K. / Sat or Mon? / restock tint!"),
the slip ("CARD PAYMENT · SALE · R 350.00 · APPROVED · 24/11 08:04"), and the three lock-screen messages. There are no
real names, numbers or businesses.

## Sound
- Voice: Kokoro-82M (Apache-2.0), voice af_heart: `audio/vo/v1.wav` … `v7.wav`.
- Music (`audio/compose.py`): Salamander Grand Piano V3 by Alexander Holm (CC BY 3.0); strings, bowed vibraphone,
  contrabass and hand chimes from VS Chamber Orchestra: Community Edition and the Versilian Community Sample Library
  (CC0). The pulse, the synth pad and the low heartbeat are synthesised in code.
- Foley (`audio/foley.py`): all synthesised in code.
