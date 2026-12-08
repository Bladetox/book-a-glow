#!/bin/sh
# Render NextSlot's 3D ads on your own Mac, on its GPU (Metal), instead of in the cloud.
#
#   sh marketing/render-mac.sh ad-grow          → marketing/ad-grow/nextslot-two-studios.mp4   ("Two studios", 39.5 s)
#   sh marketing/render-mac.sh ad-flythrough    → marketing/ad-flythrough/nextslot-11pm.mp4    ("11 pm", 30 s)
#   sh marketing/render-mac.sh nextslot-brand-ad → marketing/nextslot-brand-ad/renders/nextslot-what-comes-next_1080x1920.mp4
#                                                  and _1920x1080.mp4 ("What comes next", 30 s brand film, both cuts; SIZES=1080x1920 for one)
#
# Run it from the repository folder, on the marketing/nextslot-ad branch. The first run installs what's missing:
#   - Node and ffmpeg (and uv, for Python) with Homebrew, if they aren't installed (https://brew.sh must already be there);
#   - the Lemo-Opuscar library into ~/lemo-opuscar (or $LEMO_OPUSCAR_HOME), with its Node packages, its headless browser
#     and its core Python packages (a few minutes, about 1 GB on disk).
# Later runs go straight to the render. The soundtrack is already mixed (<film>/audio/mix.flac), so only the picture is
# rendered here, then mastered to −14 LUFS with the mix.
#
# Quality: N motion-blur/anti-aliasing samples per frame (default 16; the cloud renders used 2). WORKERS parallel browsers (default 3).
#   N=8 sh marketing/render-mac.sh ad-grow       faster, a little less smooth
set -e
FILM=${1:-}
case "$FILM" in
  ad-grow) NAME=nextslot-two-studios; POSTER=38 ;;
  ad-flythrough) NAME=nextslot-11pm; POSTER=28.5 ;;
  nextslot-brand-ad) NAME=nextslot-what-comes-next; POSTER=29.5 ;;
  *) echo "usage: sh marketing/render-mac.sh ad-grow | ad-flythrough | nextslot-brand-ad"; exit 1 ;;
esac
HERE=$(cd "$(dirname "$0")" && pwd); DIR=$HERE/$FILM
[ -f "$DIR/index.html" ] && [ -f "$DIR/audio/mix.flac" ] || { echo "✗ $DIR is incomplete: pull the marketing/nextslot-ad branch first"; exit 1; }
N=${N:-16}; WORKERS=${WORKERS:-3}

# 0. this machine
if [ "$(uname -s)" != Darwin ]; then echo "! not a Mac: the render will work but without Metal it is slow"
elif [ "$(uname -m)" != arm64 ]; then echo "! Intel Mac: Metal still helps, but expect it to be much slower than on Apple silicon"; fi

# 1. tools: Node 20+, ffmpeg, and uv (it fetches the Python the library wants)
need() { command -v "$1" >/dev/null 2>&1; }
brew_add() {
  need brew || { echo "✗ $1 is missing and Homebrew isn't installed. Install Homebrew (https://brew.sh), then run this again."; exit 1; }
  echo "↓ installing $1 with Homebrew"; brew install "$1"
}
need node || brew_add node
[ "$(node -p 'process.versions.node.split(".")[0]')" -ge 20 ] || { echo "✗ Node 20+ is needed (found $(node -v)): brew upgrade node"; exit 1; }
need ffmpeg || brew_add ffmpeg
need uv || python3 -c 'import sys; sys.exit(sys.version_info < (3, 11))' 2>/dev/null || brew_add uv

# 2. the library (its own setup script clones it on the first run and updates it later), then its core packages
export LEMO_OPUSCAR_HOME=${LEMO_OPUSCAR_HOME:-$HOME/lemo-opuscar}
SETUP=$LEMO_OPUSCAR_HOME/plugin/skills/lemo-opuscar/scripts/setup.sh
if [ ! -f "$SETUP" ]; then
  TMP=$(mktemp -d)
  curl -fsSL -o "$TMP/setup.sh" https://raw.githubusercontent.com/lemomo-ai/lemo-opuscar/main/plugin/skills/lemo-opuscar/scripts/setup.sh
  sh "$TMP/setup.sh"; rm -rf "$TMP"
fi
sh "$SETUP" deps
LIB=$LEMO_OPUSCAR_HOME; export LIB

# 3. the picture, on the GPU (the library picks Metal on macOS by itself), then 4. the master (−14 LUFS, AAC 256k) and the poster
START=$(date +%s)
if [ "$FILM" = nextslot-brand-ad ]; then
  # the brand film: both cuts into renders/ (and a PCM master .mov per cut)
  mkdir -p "$DIR/renders/work"
  for SIZE in ${SIZES:-1080x1920 1920x1080}; do
    echo "▶ rendering $FILM at $SIZE, 30 fps, $N samples per frame, $WORKERS workers"
    (cd "$LIB" && node core/render/video.mjs "$DIR" --fps 30 --workers "$WORKERS" --size "$SIZE" --q "n=$N" --out "$DIR/renders/work/video_$SIZE.mp4")
    sh "$DIR/scripts/master.sh" "$DIR/renders/work/video_$SIZE.mp4" "$DIR/audio/mix.flac" "$DIR/renders/${NAME}_$SIZE.mp4"
    sh "$DIR/scripts/master.sh" "$DIR/renders/work/video_$SIZE.mp4" "$DIR/audio/mix.flac" "$DIR/renders/${NAME}_${SIZE}_master.mov"
    ffmpeg -v error -y -ss "$POSTER" -i "$DIR/renders/${NAME}_$SIZE.mp4" -frames:v 1 -q:v 2 "$DIR/renders/poster_$SIZE.jpg"
    echo "✓ $DIR/renders/${NAME}_$SIZE.mp4"
  done
else
  mkdir -p "$DIR/out"
  echo "▶ rendering $FILM at 1080×1920, 30 fps, $N samples per frame, $WORKERS workers"
  (cd "$LIB" && node core/render/video.mjs "$DIR" --fps 30 --workers "$WORKERS" --size 1080x1920 --q "n=$N" --out "$DIR/out/video.mp4")
  sh "$DIR/tools/master.sh" "$DIR/out/video.mp4" "$DIR/audio/mix.flac" "$DIR/$NAME.mp4"
  ffmpeg -v error -y -ss "$POSTER" -i "$DIR/$NAME.mp4" -frames:v 1 -q:v 2 "$DIR/poster.jpg"
  echo "✓ $DIR/$NAME.mp4"
fi
echo "done in $(( ($(date +%s) - START) / 60 )) min"
