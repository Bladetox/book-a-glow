# NextSlot · "What comes next" (30 s brand film)

A Cinematic Tabletop App Flythrough. On a stone desk in low morning sun, an independent business owner's paper diary
fills up and their phone keeps buzzing. The camera pulls back and asks *what comes next?*, then dives into NextSlot's
real Analytics screen: the week's numbers, the busy and quiet hours, and Nexty's suggestion for the quiet block. It
pulls back out to a desk that has been put in order, and ends on *You built the business. Now build what comes
next.* NextSlot. Make room to grow.

| | |
|---|---|
| Vertical (priority) | `renders/nextslot-what-comes-next_1080x1920.mp4`: 1080×1920, 30 fps, H.264, AAC 256k, −14 LUFS |
| 16:9 | `renders/nextslot-what-comes-next_1920x1080.mp4`: 1920×1080, same |
| Masters | `renders/*_master.mov`: the same picture (H.264, CRF 14) with 24-bit PCM audio |
| Posters | `renders/poster_1080x1920.jpg`, `renders/poster_1920x1080.jpg` |
| Storyboard with durations | `documentation/storyboard.md` |
| Final voice-over script | `documentation/vo-script.md` |
| Screens and assets used | `documentation/screens-and-assets.md` |
| Production note (assessment, method, limitations) | `documentation/production-note.md` |
| Quality control | `documentation/qc.md`, `documentation/readcheck_*.txt` |
| Subtitles (sidecar) | `documentation/subtitles_en.srt` |

## Folders
- `scenes/`: the film itself (a three.js page). `film.js` holds the layout, timing, words and sound cues;
  `shots.js` the camera; `props.js` and `world.js` the desk and its objects; `screens.js` the diary pages and the
  phone screen; `supers.js` the words; `main.js` the renderer contract.
- `screenshots/`: the Analytics screen, captured from the app's own components with sample data.
- `scripts/screen-harness/`: how those screenshots were made, against a checkout of `main`, without changing it.
- `audio/`: voice (`vo/`), `compose.py` (score), `foley.py`, `mix.py`, and the finished mix `mix.flac`.
- `assets/`: brand icon and fonts.
- `scripts/`: `build.sh` (everything, one command), `master.sh`, `camspeed.mjs`, `srt.py`.
- `renders/`: the deliverables (`renders/work/` holds intermediate files and is not committed).

## Rebuild
```bash
LIB=/path/to/lemo-opuscar sh marketing/nextslot-brand-ad/scripts/build.sh
```
On a Mac, render on the GPU with the committed mix:
```bash
sh marketing/render-mac.sh nextslot-brand-ad
```
Preview any moment while editing: from the library folder, `node core/render/still.mjs <this folder> 17.2 --q n=1 --size 1080x1920`.

## Claims
The film shows one product screen, NextSlot's Analytics tab with a Nexty tip in it. Both are on the Professional plan,
and the screen says so. All figures, names and messages are fictional. No outcomes are promised.
