# NextSlot · "Two studios" (Tabletop App Flythrough)

A 39.5-second vertical (1080×1920, 30 fps, −14 LUFS) ad in the same 3D tabletop style as "11 pm"
(`marketing/ad-flythrough`). A ruler splits one desk: behind it, a studio that runs on chats and a paper diary;
in front, the same studio on NextSlot. Both grow through the same stages.

1. **10 clients a month:** both look fine.
2. **40 clients:** behind the ruler a queue of clients waits on replies, the unread count runs to 156, a tower of chat
   bubbles climbs until it topples ("11:40 PM · still replying"). In front, every client lies down into the calendar,
   which fills; deposits stack up and are marked paid.
3. **"How do you grow from here?"** Behind: guesses ("Raise prices?", "Post more?", "Which service pays?"). In front: a
   dashboard, and the line "Anyone can give you a dashboard. But numbers mean nothing if you can't read them." Then Nexty
   reads them: the real "Revenue Per Minute Gap" insight, its "Reorder Services" action, and the booking page reorders.

It ends on the title card landing on the ruler: "Grow on answers, not guesses. Start free at nextslot.co.za".

Files: `nextslot-two-studios.mp4`, `poster.jpg`, `subtitles_en.srt`, `TREATMENT.md` (structure, shots, beat sheet,
cue map, sound, claims), `CREDITS`, `build.sh` (`LIB=/path/to/lemo-opuscar sh build.sh`).

Claims: booking page, calendar, deposits and health metrics are on every plan; Nexty insights are on Professional (the
card says so). Names, counts and dashboard figures are illustrative.

## Render it on your Mac (fast)

The cloud session has no GPU, so a render there takes about 2 hours. On a Mac the library uses Metal:

```bash
sh marketing/render-mac.sh ad-grow
```

The first run installs what's missing (Node, ffmpeg and uv via Homebrew; the Lemo-Opuscar library in `~/lemo-opuscar`).
The soundtrack is already mixed in `audio/mix.flac`, so only the picture is rendered. `N=8` renders faster, with a little
less motion blur; the default is 16. The same script renders "11 pm": `sh marketing/render-mac.sh ad-flythrough`.
