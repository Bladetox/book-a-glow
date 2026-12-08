#!/bin/sh
# One command: NextSlot · "What comes next" (30 s brand film, Tabletop App Flythrough), both cuts.
#   LIB=/path/to/lemo-opuscar sh marketing/nextslot-brand-ad/scripts/build.sh
# Steps: (voice) → voice clock → sound cues → score, foley, mix → picture (vertical, then 16:9) → master (−14 LUFS) → reading-time
# check → subtitles → posters. Outputs go to renders/; intermediate files to renders/work/ (not committed).
# Options (environment):
#   N=4            motion-blur / anti-aliasing / depth-of-field samples per frame (4 in the delivered cut; 8–16 on a GPU)
#   WORKERS=4      parallel browsers
#   SIZES="1080x1920 1920x1080"   which cuts to render
#   REVOICE=1      regenerate the voice-over with Kokoro (otherwise the committed audio/vo/*.wav are used)
#   APP=/path/to/book-a-glow-main  recapture the Analytics screenshots from that checkout first (scripts/screen-harness)
# Needs the Lemo-Opuscar library (github.com/lemomo-ai/lemo-opuscar, MIT) with its venv and the CC0/CC-BY sample packs
# (tools/fetch.sh: vsco2ce, vcsl, salamander), Node 20+, ffmpeg and Python 3.11+. Without a GPU set LEMO_ANGLE=swiftshader.
set -e
HERE=$(cd "$(dirname "$0")/.." && pwd)
[ -n "$LIB" ] && [ -f "$LIB/core/render/video.mjs" ] || { echo "set LIB to the Lemo-Opuscar library folder"; exit 1; }
export LIB DUR=30
PY="$LIB/.venv/bin/python"; FPS=30; N=${N:-4}; WORKERS=${WORKERS:-4}; SIZES=${SIZES:-"1080x1920 1920x1080"}
NAME=nextslot-what-comes-next; W="$HERE/renders/work"; mkdir -p "$W"

# 0. the real screen, rendered from the app's own components with sample data (optional)
[ -n "$APP" ] && node "$HERE/scripts/screen-harness/capture.mjs" "$APP" "$HERE/screenshots"

cd "$LIB"
# 1. voice: American English (Kokoro af_heart, 0.95), then every line is checked by speech recognition
if [ "$REVOICE" = 1 ]; then
  "$PY" core/tts/tts.py "$HERE/audio/vo/lines.json" "$HERE/audio/vo"
  "$PY" core/tts/asr_check.py "$HERE/audio/vo/lines.json" "$HERE/audio/vo" --lang en
fi
python3 "$HERE/audio/vo_timeline.py"

# 2. sound: cues from the page, score, foley, mix (about −16 LUFS before the master)
node core/render/events.mjs "$HERE" --size 1080x1920 --out "$W/events.json"
"$PY" -I "$HERE/audio/compose.py"
"$PY" -I "$HERE/audio/foley.py" "$W/events.json" "$W/foley.wav"
"$PY" -I "$HERE/audio/mix.py" "$HERE/audio/music/score.wav" "$W/foley.wav" "$W/mix.wav" 2
ffmpeg -v error -y -i "$W/mix.wav" -c:a flac -compression_level 8 "$HERE/audio/mix.flac"

# 3. picture and master, per cut: H.264 delivery file (AAC, −14 LUFS) and a master (same picture, PCM audio)
for SIZE in $SIZES; do
  node core/render/video.mjs "$HERE" --fps $FPS --workers $WORKERS --size $SIZE --q n=$N --out "$W/video_$SIZE.mp4"
  sh "$HERE/scripts/master.sh" "$W/video_$SIZE.mp4" "$W/mix.wav" "$HERE/renders/${NAME}_$SIZE.mp4"
  sh "$HERE/scripts/master.sh" "$W/video_$SIZE.mp4" "$W/mix.wav" "$HERE/renders/${NAME}_${SIZE}_master.mov"
  ffmpeg -v error -y -ss 29.5 -i "$HERE/renders/${NAME}_$SIZE.mp4" -frames:v 1 -q:v 2 "$HERE/renders/poster_$SIZE.jpg"
  # 4. reading time of every word the viewer is meant to read (window.TEXTS); see documentation/production-note.md
  node core/render/readcheck.mjs "$HERE" --size $SIZE --q text=1 > "$HERE/documentation/readcheck_$SIZE.txt" 2>&1 || true
done

# 5. subtitles (sidecar; the film has no burnt-in captions)
python3 "$HERE/scripts/srt.py" "$HERE/audio/vo/timeline.json" "$HERE/documentation/subtitles_en.srt"
echo "done: $(ls "$HERE"/renders/*.mp4 | tr '\n' ' ')"
