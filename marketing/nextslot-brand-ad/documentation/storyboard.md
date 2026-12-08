# Storyboard: "What comes next" (30 s)

One continuous take over a warm travertine desk in low morning sun. Nothing cuts: the camera travels from
the paper diary to the phone, into NextSlot, and back out to a composed desk. Times are from the film
(`scenes/film.js`, `scenes/shots.js`, `audio/vo/timeline.json`); both cuts share them.

The brief's scene boundaries (0–5, 5–11, 11–16, 16–25, 25–30 s) moved 1–2 s earlier. Each voice line now lands on
the picture it describes, and the voice-over runs from 0.8 s to 29.2 s at a natural pace.

| # | Time | Length | Picture | On screen | Voice |
|---|------|--------|---------|-----------|-------|
| 1 | 0.0–4.3 | 4.3 s | **The business they built.** Low, slow move from the left, past a cappuccino, to an open black-leather diary in a stylist's handwriting. Focus pulls from the cup to the diary (1.3–2.6 s). No software. | YOU BUILT / THE **BUSINESS.** (1.1–4.1) | "You built your business one client at a time." (0.8) |
| 2 | 4.3–9.2 | 4.9 s | **Busier, not anxious.** The phone wakes (4.85). Three messages stack quietly on its lock screen (5.0, 6.05, 7.1). The diary fills: a booking written in (5.25); Saturday 10:00 crossed out and moved to 3 pm (6.15/6.45); "call Q. re deposit" (7.35); "full?" (8.05). A sticky note (6.25) and a card-machine slip (7.45) are set down. The camera trucks across the diary, then closes on the phone. | MORE TO MANAGE. / MORE TO THINK ABOUT. (5.0, second line 6.35; to 8.9) | "Now, as it grows, so does everything that comes with running it." (4.5) |
| 3 | 9.2–14.3 | 5.1 s | **The bigger question.** Pull back and rise until the whole desk sits small in open stone. The pause: no voice from 12.3 s, and the music holds its breath from 13.5 to 14.3 s. | WHAT COMES **NEXT?** (12.2–14.25) | "But growing a business takes more than a full calendar." (9.3) |
| 4 | 14.3–23.8 | 9.5 s | **NextSlot.** The camera dives onto the phone as the lock screen gives way to NextSlot's **Analytics** screen (13.95–14.45). Three stops on the one real screen: the KPI tiles (14.75); the "When are you busiest?" heatmap, settling on the quiet Tue 14–16 block (16.5); Nexty's tip on that block, with its "Change Hours" action (18.05–20.45). Then the pull-back: the note and slip lift away (20.75/20.9), the diary closes (21.5–22.35), the pen comes to rest beside it, the cards square up. | UNDERSTAND / YOUR BUSINESS. (14.6) · SEE THE / OPPORTUNITIES. (16.45) · DECIDE WHAT / COMES NEXT. (17.95–20.9), one at a time. Small note: *Sample data · Analytics and Nexty tips: Professional plan* (14.6–21.6) | "You need to understand your business, see the opportunities, and make your next move with confidence." (14.4) · "NextSlot brings it all together, with clarity and control." (20.2) |
| 5 | 23.8–30.0 | 6.2 s | **The possibility.** The camera rises over the composed desk: closed diary, pen, cards, cup, a cream jar, and the phone still showing NextSlot. Open stone above the objects (vertical) or to their left (16:9) leaves room for the words. Brand reveal at 26.45 s, held to the last frame. | YOU BUILT THE BUSINESS. / NOW BUILD WHAT / COMES **NEXT.** (23.9; second part 25.2) → **NextSlot** (icon + wordmark, 26.45) / MAKE ROOM TO GROW. (27.45) / nextslot.co.za (27.8), held to 30.0 | "You built the business. Now build what comes next." (24.0) · "NextSlot. Make room to grow." (27.25) |

## Transitions (connected, never cut)
- **Diary to digital (S2):** the camera trucks off the handwriting onto the phone as it buzzes on the stone.
- **Notification to information (S3 → S4):** the messages on the lock screen dissolve into NextSlot's Analytics screen as the camera dives in.
- **Pull back from the dashboard (S4 → S5):** the camera leaves the Nexty card; the clutter lifts away, the diary closes and the desk settles.

## Frames
- **Vertical (1080×1920, the priority):** words centred in the upper third (from 310 px), clear of the top 14% and bottom 35% that TikTok, Reels and Shorts cover with their own controls, and at least 94 px from the sides. During the Analytics scene the sample-data note sits at 276 px with the light words below it (from 340 px), over a soft dark scrim. The lockup is centred, 471–704 px. Measurements: `qc.md`.
- **16:9 (1920×1080):** words on the left over open stone. In scenes 2, 3 and 4 they move to the right: in 2 and 4 the phone slides left, and in 3 the desk slides left as the camera dives. The words never sit over the interface or the props. The note is bottom right; the lockup is on the left with the desk on the right.

## Sound map
| Time | Music (`audio/compose.py`) | Foley (`audio/foley.py`) |
|------|------|------|
| 0–4.3 | Warm piano notes over a soft string pad (Dadd9) | Quiet room |
| 4.3–9.2 | A quiet synth pulse in eighths joins (Bm7, Gmaj7) | Phone buzzes on stone; pen on paper; paper set down |
| 9.2–14.3 | The pulse thins, then stops at 11.6. Asus4 hangs under the question; held breath 13.5–14.3; low swell into NextSlot | Soft air on the pull-back and the dive |
| 14.3–23.8 | The pulse returns with a low heartbeat; D → Bm7 → Gmaj9 → Em7 → A | Unlock tick, two fingertip swipes, paper lifted, the diary closing, the pen set down |
| 23.8–30 | Pulse out; Bm7, Gmaj7, then the Dadd9 resolution on the logo (26.45) with hand chimes; rings out clean | A breath of air and a low warm bloom under the logo |
