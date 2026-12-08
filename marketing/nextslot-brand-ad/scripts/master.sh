#!/bin/sh
# master.sh <video.mp4> <mix.wav> <out.mp4|out.mov>: mux the picture with the mix, two-pass loudnorm to −14 LUFS (true peak −1.5 dBTP);
# AAC 256k in an .mp4 (delivery), 24-bit PCM in a .mov (master).
# Works with ffmpeg 6 or 7 (the library's mux.sh wants 7). Prints the measured loudness of the result.
set -e
V=$1; A=$2; O=$3
# a .mov output is the master: the same picture with 24-bit PCM audio; anything else gets AAC 256k for delivery
case "$O" in *.mov) ACODEC="-c:a pcm_s24le"; MOVFLAGS="" ;; *) ACODEC="-c:a aac -b:a 256k -aac_pns 0"; MOVFLAGS="-movflags +faststart" ;; esac
J=$(ffmpeg -hide_banner -nostats -i "$A" -af loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json -f null - 2>&1 | sed -n '/^{/,/^}/p')
g() { echo "$J" | sed -n "s/.*\"$1\" : \"\([^\"]*\)\".*/\1/p"; }
ffmpeg -v error -y -i "$V" -i "$A" -map 0:v -map 1:a -c:v copy \
  -af "loudnorm=I=-14:TP=-1.5:LRA=11:measured_I=$(g input_i):measured_TP=$(g input_tp):measured_LRA=$(g input_lra):measured_thresh=$(g input_thresh):offset=$(g target_offset):linear=true,aresample=48000" \
  $ACODEC -shortest $MOVFLAGS "$O"
ffmpeg -hide_banner -nostats -i "$O" -af ebur128=peak=true -f null - 2>&1 | grep -E "^\s+(I|Peak):" | tail -2
