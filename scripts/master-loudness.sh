#!/bin/bash
# master-loudness.sh — F-23: two-pass loudness master for the offline mix.
#
# The shipped pipeline mixed the voice at -21.5 LUFS; YouTube normalizes
# around -14 LUFS and does not meaningfully boost quiet content, so the
# film shipped 7.5 LU under market level. This master targets -16 LUFS
# (the VO-explainer standard), true peak -1.5 dBTP, using a two-pass
# loudnorm (measure, then apply) — the accurate route for sparse mixes
# where the dynamic one-pass mode undershoots.
#
# Usage: bash scripts/master-loudness.sh vo/mix.wav vo/mix-master.wav
set -e
IN="$1"; OUT="$2"
JSON=$(ffmpeg -i "$IN" -af "loudnorm=I=-16:TP=-1.5:LRA=9:print_format=json" -f null - 2>&1 | sed -n '/^{/,/^}/p')
II=$(echo "$JSON"  | sed -n 's/.*"input_i" *: *"\([^"]*\)".*/\1/p')
TP=$(echo "$JSON"  | sed -n 's/.*"input_tp" *: *"\([^"]*\)".*/\1/p')
LRA=$(echo "$JSON" | sed -n 's/.*"input_lra" *: *"\([^"]*\)".*/\1/p')
TH=$(echo "$JSON"  | sed -n 's/.*"input_thresh" *: *"\([^"]*\)".*/\1/p')
# F-SD-5 (review round 1 — THE MISSING DRC STAGE): dialogue intelligibility
# on phone speakers needs gentle compression before the loudness master.
# A soft acompressor (2:1, gentle knee) keeps the voice over the bed in
# noisy environments; the limiter guards the -1.5 dBTP ceiling loudnorm
# targets, so the two-pass numbers stay valid.
ffmpeg -y -i "$IN" -af "acompressor=threshold=0.18:ratio=2:attack=12:release=220:makeup=1: knee=2.5,alimiter=limit=0.84:level=false,loudnorm=I=-16:TP=-1.5:LRA=9:measured_I=${II}:measured_TP=${TP}:measured_LRA=${LRA}:measured_thresh=${TH}:linear=true" -ar 48000 "$OUT"
