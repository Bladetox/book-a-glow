# Quality control

Reviewed on the finished files in `renders/`, against section 10 of the brief. Figures were measured on those
files with ffmpeg, speech recognition and the library's checks; the commands are listed at the end.

## Technical
| | Vertical 1080×1920 | 16:9 1920×1080 |
|---|---|---|
| Picture | H.264, 30 fps, 900 frames, 30.0 s | H.264, 30 fps, 900 frames, 30.0 s |
| Sound | AAC 256k, 48 kHz stereo (the `.mov` master: 24-bit PCM) | same |
| Loudness | −14.0 LUFS integrated, loudness range 2.3 LU | −14.0 LUFS integrated, loudness range 2.3 LU |
| Peak | −1.4 dBTP (true peak) | −1.4 dBTP (true peak) |
| Start and end | rises from silence (−51 dB in the first 0.1 s); the voice ends at 29.16 s, the logo chord rings out and fades to −47 dB in the last 0.2 s | same mix |

−14 LUFS with the peak under −1 dBTP is what TikTok, Instagram and YouTube normalise to, so the film is neither
turned down nor pushed into a limiter on upload.

## Mobile-safe areas (vertical)
Measured on the rendered text layer. The guide is the strictest common one, Meta's for Reels: keep text out of
the top 14% (269 px), the bottom 35% (below 1248 px) and 6% at each side (65 px).

| Text | Top–bottom (px) | Left–right (px) |
|------|-----------------|-----------------|
| YOU BUILT / THE BUSINESS. | 312–430 | 260–815 |
| MORE TO MANAGE. / MORE TO THINK ABOUT. | 312–430 | 94–986 |
| WHAT COMES NEXT? | 312–359 | 153–922 |
| Sample-data note | 276–314 | 239–841 |
| UNDERSTAND … / SEE THE … / DECIDE WHAT … | about 340–465 | within 226–854 |
| YOU BUILT THE BUSINESS. / NOW BUILD WHAT / COMES NEXT. | 310–483 | 96–979 |
| Lockup: icon, NextSlot, MAKE ROOM TO GROW., nextslot.co.za | 471–704 | 230–852 |

All text is inside the safe area. Two things were moved after the first render to get there:
- The closing super's first line ran to 51 px from the edges. It is now set at 60 px instead of 66 px, in the vertical cut only.
- The sample-data note sat at 232 px, inside the top band. It is now at 276 px on a darker pill, with the scene-4
  supers 30 px lower.

Those frames (14.6–21.7 s and 23.9–26.5 s) were re-rendered and cut back in.

Below the words, the phone's own interface (the Analytics screen) reaches into the bottom band. That is picture,
not text the viewer must read, and the parts that matter (KPI tiles, heatmap, Nexty's card) sit in the middle of the
frame when the camera stops on them.

**16:9.** All words and the lockup sit at least 119 px from the left or right edge and 161 px from the top. Title-safe
is 96 and 54 px. The note sits 90 px from the bottom.

One fix was made after the first render. During the dive (13.95–14.25 s) the cup swept behind the gold "NEXT?" of
WHAT COMES NEXT?, which was set on the left. The super now sits on the right on two lines, like the scene-4 supers,
over open stone for its whole 2 s. Frames 12.2–14.3 s were re-rendered and cut back in.

## Story
| Question | Answer |
|----------|--------|
| Do the first five seconds make an independent owner recognise themselves? | Yes. The opening is a paper diary in a stylist's handwriting ("9:00 Gel overlay – T.", "11:30 Brows – K.", "14:00 Lash lift – N."), a cappuccino on the desk, and "You built your business one client at a time." No software appears until 14 s. |
| Is there a clear emotional progression? | Yes. Pride (the diary) → pressure (the phone buzzing, entries crossed out and moved, notes piling up) → the question (the camera pulls back, the voice stops, the music holds its breath) → clarity (one screen, three stops) → composure (the desk clears, the diary closes) → possibility (the campaign line and the lockup). |
| Does the viewer understand why a full calendar is not the entire ambition? | With sound, yes: "But growing a business takes more than a full calendar" plays over the full diary as the camera pulls back. Muted, it is carried by the picture (the filled diary, the word "full?" in the margin) and by WHAT COMES NEXT?, so it is implied rather than stated. |
| Does NextSlot enter as the solution to a meaningful problem? | Yes. It arrives only after the question, at 14 s, and answers it with understanding (the week's figures), an opportunity (the quiet Tuesday block) and a decision (Nexty's suggestion, "Change Hours"). |
| Does the ending communicate possibility rather than list features? | Yes. After 21 s no feature is named. The desk is composed, and the words are "You built the business. Now build what comes next." and "Make room to grow." |

## Product
| Question | Answer |
|----------|--------|
| Are all showcased screens real and accurate? | One screen, Analytics, built from the app's own components on `main` (see `screens-and-assets.md`). The header is redrawn and the Money section left out; both are noted in the production note. The lock screen is generic and not presented as NextSlot. |
| Is the interface readable? | Nexty's card is the one thing meant to be read. It spans the width of the vertical frame, with its title held still for 2.4 s while the voice says the matching words. The KPI tiles and heatmap pass as a camera move; their headings are legible, and the figures are context rather than claims. |
| Are the claims supported by current functionality? | Yes. Analytics is live on Professional; Nexty's tips are in the live bundle, and Nexty is sold on the Professional plan. The words claim understanding, opportunities and a next move, and the screen shows each. No outcome, figure or testimonial is claimed. Every number on screen is sample data and is labelled so. |
| Does the product feel like part of the story rather than an inserted feature montage? | The app fills the frame for about 6.5 of 30 s (14.4–20.9 s), reached in one continuous move from the phone already on the desk. There is no cut to a screen recording and no list of features. |

## Visuals
| Question | Answer |
|----------|--------|
| Does the tabletop feel premium? | Travertine, black leather with gilt edges, a lacquer pen with gold trim, warm low sun and shallow focus. Black and gold throughout, with no clutter in the final composition. |
| Is the camera smooth and intentional? | One take with no cuts. The largest frame-to-frame change in camera speed is 1.5°/s; nothing jerks. The two fastest moments are deliberate: the dive into the phone at 14.3 s and the rise to the top-down view at 23.3 s (25°/s at its peak). Both are softened by motion blur. |
| Are shadows, lighting and depth consistent? | One low sun from a fixed direction, with a sky fill. Over the 30 s the sun climbs from 17° to 24° and brightens a little as NextSlot arrives, so shadows shorten gradually and never jump. Focus follows the subject. The phone screen is self-lit, as a real one is. |
| Premium product-launch feel? | Within the limits of software rendering (4 samples per frame), yes. A GPU render on a Mac (`render-mac.sh`, 16 samples) is smoother in motion blur and focus. See the production note, item 7. |
| Is the NextSlot brand recognisable? | The gold icon, wordmark, tagline and address are held for the last 3.5 s, on the site's own colours and type. The app's black-and-gold interface carries the brand through scene 4. |

## Audio
| Question | Answer |
|----------|--------|
| Is the voice-over natural? | It is paced naturally (0.95 of the voice's normal rate, never faster) with breaths between lines. Speech recognition on the finished mix heard all seven lines exactly as written. It is a synthetic, American voice; a South African voice artist is recommended for paid media (production note, item 4). |
| Does the music support the emotional progression? | Piano and strings for pride. A quiet pulse joins for pressure. It thins and stops under the question, and the music holds its breath for 0.8 s. The pulse, violins and a low heartbeat return with NextSlot, then everything settles and resolves on the logo. |
| Are the sound effects restrained? | About twenty small sounds (phone buzz, pen on paper, a page, two swipes, the diary closing, the pen set down) and a quiet room tone, mixed under the music. The voice stays 12–16 dB above the music throughout. |
| Does the advert finish cleanly? | Yes. The last word ends at 29.16 s, the chord rings out and the mix fades to silence by 30.0 s. Nothing is cut off. |

## Final tests
**Without sound.** The words alone tell the story in order: YOU BUILT THE BUSINESS. → MORE TO MANAGE. MORE TO THINK
ABOUT. → WHAT COMES NEXT? → UNDERSTAND YOUR BUSINESS. → SEE THE OPPORTUNITIES. → DECIDE WHAT COMES NEXT. → YOU BUILT
THE BUSINESS. NOW BUILD WHAT COMES NEXT. → NextSlot · MAKE ROOM TO GROW. · nextslot.co.za. The picture matches each
line. Passed, with two caveats:
- Two of the scene-4 supers are short: 1.8 s and 1.4 s for two or three words each (see the production note, item 5).
- "A full calendar is not the whole ambition" is implied, not spelt out.

**Without picture.** The seven voice lines form a complete argument, from what you built, to what it now costs you,
to what growing takes, to what NextSlot gives you and the invitation. The name is spoken twice (20.2 and 27.25 s).
Passed. The web address is on screen only, not spoken.

## Reading time
`documentation/readcheck_*.txt`: the library's strict rule (15 characters a second plus 1.5 s) is passed by the first
two supers and the scene-4 DECIDE WHAT COMES NEXT. The rest are shorter than that rule, because each is spoken at the
moment it appears. Details and the options to lengthen them are in the production note, item 5.

## How these were measured
- Loudness and true peak: `ffmpeg -i <file> -af ebur128=peak=true -f null -`
- Speech: each line cut from the finished MP4 at its `audio/vo/timeline.json` time and checked with the library's
  `core/tts/asr_check.py` (Whisper base.en): 0 mismatches.
- Text positions: the film rendered with `?text=1` (words only) and measured per pixel.
- Camera: `scripts/camspeed.mjs` (turn rate and travel per frame).
- Frames: extracted from the MP4s at 22 points and reviewed as contact sheets.
- Re-rendered stretches: at every join, the change from one frame to the next equals the original render's
  (within 0.01 grey levels), so the joins cannot be seen.
