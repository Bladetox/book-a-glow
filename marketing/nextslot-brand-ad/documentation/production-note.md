# Production note

## 1. Production assessment (before production)
I inspected the product first: the repository on `main` (commit 28924cca), the three documents named in the brief, the
feature-flag register, and the production bundle served by nextslot.co.za.

**Assets that can be reused**
- The app's own Analytics components (KPI tiles, the "How full is your diary?" chart, the "When are you busiest?"
  heatmap, the Nexty tip card, the mobile navigation) and its styles. They can be rendered with sample data, without
  a login.
- The brand: the gold clock-gear icon, the black-and-gold palette, Montserrat (site display) and Inter (app body).

**Product screens that can be showcased**
- **Analytics (Professional):** live (`analytics_tab`), with Nexty's tips in it (`ai_insights`, Professional, marked
  *partial* in the register, which means the sidebar entry is gated; the tip cards in Analytics are in the live bundle).
  This is the screen that answers "what comes next?": it turns bookings into patterns and a suggested next step. The
  roadmap's own progression runs from *recording activity* to *understanding it* to *acting on opportunities*.
- Also live but not used: the booking page, calendar, clients, deposits and payments (Yoco, PayShap, iKhokha),
  and Google Calendar sync. See section 3.

**Missing visual assets**
- No product photography, tabletop footage or brand video exists, so the desk and every object on it are modelled in code.
- There is no screen capture of the admin with presentable data. Capturing the real admin would need a real business's
  login and would show client data, so the screen is rendered from the real components with fictional data (see
  `screens-and-assets.md`).

**Claims that cannot be demonstrated, and were left out**
- Outcomes: more bookings, fewer no-shows, revenue growth, time saved. There is no customer evidence with permission,
  and the brief rules these out.
- Automation of messages or replies, and any marketplace or opportunity network (roadmap Phase 5: "a strategic side
  quest, not a current delivery commitment").
- Studio features. The film is about the independent practitioner; Nexty is on Professional.

## 2. Method
The film uses the Lemo-Opuscar library's Tabletop App Flythrough style (github.com/lemomo-ai/lemo-opuscar, MIT):
a three.js page rendered frame by frame in headless Chromium. There is one continuous camera with depth of field,
soft shadows from a low sun, light motion blur and a warm grade. Words are set as HTML over the picture and rendered
with it. The voice is Kokoro (offline). The score and foley are made in Python from CC0/CC-BY samples and synthesis.
No paid service or subscription was used, and nothing was added to the app's dependencies. The production lives in
`marketing/nextslot-brand-ad/` on the `marketing/nextslot-ad` branch. The app on `main` is untouched.

## 3. Limitations and compromises
1. **One product screen.** The brief invites the calendar, dashboard, clients and payments. The film shows only
   Analytics, and within it three stops. That keeps the product reveal the payoff rather than a montage, as the brief
   asks. The other screens need a live business account to look real, and showing them would turn the reveal into a
   feature tour.
2. **The screen is a faithful re-render, not a recording.** The components are the app's own. The header (menu, title,
   initials, bell) is redrawn because the real one needs a signed-in business. The Money section that sits between the
   KPI tiles and the Time section in the app is left out, so the scroll stays short. The screen is a still capture
   scrolled on the phone; nothing on it is tapped.
3. **Sample data.** Every figure is fictional and the screen carries the note *Sample data · Analytics and Nexty tips:
   Professional plan* while it is visible (14.6–21.6 s).
4. **Synthetic, American voice.** Kokoro's *af_heart* is warm and unhurried, but it is a text-to-speech voice with an
   American accent. For paid media, record a South African voice artist. `audio/vo_timeline.py` places new takes on
   the same clock. Keep each line within about 5% of the current length, or move the start times there.
5. **Reading time is tight in scene 4, by design.** The library's reading check is strict: 15 characters a second plus
   1.5 s, for text nobody reads aloud. Scenes 1 and 2 pass it. The other words are short and spoken at the same moment
   they appear, so they are read along rather than read cold. They are still briefer than that rule asks:
   - UNDERSTAND YOUR BUSINESS. 1.8 s, SEE THE OPPORTUNITIES. 1.4 s, DECIDE WHAT COMES NEXT. 3.0 s. The brief asks for three
     supers one at a time within one voice line, and that line is 5.4 s long.
   - WHAT COMES NEXT? 2.0 s; Nexty's tip 2.5 s (vertical) and 3.2 s (16:9).
   - The closing super 2.6 s (its first half repeats the opening super).
   - The lockup 3.5 s, with the web address fully shown for the last 2.2 s.

   If the film will mostly run muted, a 35 s version, or dropping voice line 5, would give each scene-4 super about
   3 s. Results: `documentation/readcheck_*.txt`.
6. **No people.** The owner is present only through their handwriting, their cup and their cards. No hands or faces
   are shown: modelled people would look artificial, and the brief rules out stock footage.
7. **Rendered without a GPU.** The cloud machine has no graphics card, so the film was rendered in software at 4
   samples per frame for motion blur, anti-aliasing and depth of field. On a Mac,
   `sh marketing/render-mac.sh nextslot-brand-ad` renders the same film on the GPU. There 16 samples per frame, its
   default, are practical, for smoother motion blur and focus.
8. **No burnt-in captions.** The supers carry the story without sound. The full voice-over is in
   `documentation/subtitles_en.srt` for platforms that take a caption file.
9. **Credits.** The piano is Salamander Grand Piano (CC BY 3.0), which requires attribution. It is in `CREDITS`;
   keep it with the files.

## 4. Quality control
Filled in from the finished renders; see `qc.md`.
