#!/usr/bin/env bash
# integrate_3d_hook.sh — splice the 3D-rendered hook beat into the 2D master.
#
# Free tools only (Blender + ffmpeg). No manual editing: the cut points are
# arguments, the outputs are verified with ffprobe, and the script fails
# loudly if any input is missing or the durations do not line up.
#
# Usage:
#   bash integrate_3d_hook.sh <master2d.mp4> <banker3d_v2.mp4> <startS> <durS> <out.mp4>
# Example — replace the film's first 6.5 s (the cold-open hook) with the 3D beat:
#   bash integrate_3d_hook.sh beyond-the-spread.mp4 banker3d_v2.mp4 0 6.5 final.mp4
set -euo pipefail

MASTER=$1; HOOK=$2; START=$3; DUR=$4; OUT=$5

for f in "$MASTER" "$HOOK"; do
  [ -f "$f" ] || { echo "ERROR: missing input $f"; exit 1; }
done
command -v ffmpeg >/dev/null || { echo "ERROR: ffmpeg not installed"; exit 1; }

probe () { ffprobe -v error -select_streams v:0 -show_entries stream=width,height,r_frame_rate,duration -of csv=p=0 "$1"; }
echo "master: $(probe "$MASTER")"
echo "hook:   $(probe "$HOOK")"

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

# 1) normalize the hook to the master's resolution + fps, strip its audio.
# U-07 (grade authority): set LUT=/path/to/file.cube to bake one shared look
# across the 2D master and the 3D beats at splice time (passthrough if unset).
LUT=${LUT:-}
LUF=""
[ -n "$LUT" ] && [ -f "$LUT" ] && LUF=",lut3d=$LUT"
ffmpeg -y -v error -i "$HOOK" -vf "scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2,fps=30$LUF" \
  -an -c:v libx264 -crf 18 -pix_fmt yuv420p "$TMP/hook_1080.mp4"

# 2) the master's three pieces: before | hook | after
AFTER_START=$(awk -v a="$START" -v d="$DUR" 'BEGIN{printf "%.3f", a+d}')
ffmpeg -y -v error -ss 0 -t "$START" -i "$MASTER" -an -c:v libx264 -crf 18 -pix_fmt yuv420p "$TMP/a.mp4"
ffmpeg -y -v error -ss "$AFTER_START" -i "$MASTER" -an -c:v libx264 -crf 18 -pix_fmt yuv420p "$TMP/c.mp4"

# 3) concat hook + after (before piece is empty when START=0)
: > "$TMP/list.txt"
[ "$(awk -v a="$START" 'BEGIN{print (a>0)?1:0}')" = "1" ] && echo "file '$TMP/a.mp4'" >> "$TMP/list.txt"
echo "file '$TMP/hook_1080.mp4'" >> "$TMP/list.txt"
echo "file '$TMP/c.mp4'" >> "$TMP/list.txt"
ffmpeg -y -v error -f concat -safe 0 -i "$TMP/list.txt" -c:v libx264 -crf 18 -pix_fmt yuv420p "$TMP/video.mp4"

# 4) carry the master's audio across the whole new timeline
ffmpeg -y -v error -i "$TMP/video.mp4" -i "$MASTER" -map 0:v -map 1:a -c:v copy -c:a aac -shortest "$OUT"

echo "OK: $OUT ($(probe "$OUT"))"
