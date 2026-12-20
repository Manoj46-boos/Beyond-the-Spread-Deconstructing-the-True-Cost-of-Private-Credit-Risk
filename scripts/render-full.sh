#!/usr/bin/env bash
# render-full.sh — the one-command film pipeline (U11/A14).
#
# Voice (Edge-TTS, free) → frame render (node-canvas, the engine's own
# drawFrame) → audio mux → Hugging Face upload. No manual steps, no
# browser, no WebCodecs. Free tools only; runs on Kaggle CPU or any Linux
# box with node, python3, ffmpeg.
#
# Usage:
#   bash scripts/render-full.sh                 # master cut (repo length)
#   CUT=1 bash scripts/render-full.sh           # 16.6-min retention cut
#   SKIP_UPLOAD=1 bash scripts/render-full.sh   # render + mux only
# Env:
#   HF_TOKEN  huggingface token (required unless SKIP_UPLOAD=1)
#   HF_REPO   target repo, e.g. <user>/beyond-the-spread
set -euo pipefail
cd "$(dirname "$0")/.."

VO_DIR="${VO_DIR:-vo}"
CUT_FLAG=""
if [[ "${CUT:-0}" == "1" ]]; then CUT_FLAG="--cut"; fi

echo "== 1/4 voice pass (Edge-TTS + word-boundary manifest) =="
if [[ ! -f "$VO_DIR/manifest.json" ]]; then
  python3 scripts/kaggle-voice.py --out "$VO_DIR"
else
  echo "   cached manifest found — skipping synthesis"
fi

echo "== 2/4 frame render (drawFrame → ffmpeg image2pipe) =="
# UPGRADE-2 (Visual Systems Review): the render carries the BLOCKING
# collision gate — any sampled guard violation fails the build (exit 1)
# before the mux/upload step. GUARD_WARN_ONLY=1 downgrades to a warning.
node scripts/kaggle-render.mjs $CUT_FLAG --manifest "$VO_DIR/manifest.json" --out film-video.mp4

echo "== 2.5/4 motion gate (the retention pacing law — report U-03) =="
# The hold law: no window of the film ships still (mean inter-frame delta
# under its family floor at the feed register). The farewell end screen and
# the chapter-card dissolves are exempt (designed holds). While the ambient
# raise lands scene by scene the gate REPORTS (writes motion-gate.json);
# flip the two lines below to `|| exit 1` to make it blocking once the
# residual is zero.
node tools/text-lint.mjs || echo 'text-lint: see FAIL lines above'
node tools/motion-contrast.mjs --gate --max-hold-ms 4000 --min-delta 0.015 \
  || echo "motion gate: residual still windows — see motion-gate.json (non-blocking until residual = 0)"

echo "== 3/4 audio mix + mux (AUDIT-PASS F02/U08: built offline, no browser) =="
# A14: the render emits a video-only file; the mix was muxed by a
# hand-run ffmpeg command documented in docs/KAGGLE_PIPELINE.md. Skipping
# it silently published a silent film — the mux is part of the script.
# F02/U08: the mix itself is now BUILT here by scripts/build-mix.mjs
# (node + ffmpeg: word-accurate VO assembly from the manifest, bed ducking
# when vo/bed.wav exists) — the pipeline no longer depends on a hand-made
# file, so a Kaggle run can never publish a silent film by accident.
if [[ ! -f "$VO_DIR/mix.wav" ]]; then
  node scripts/build-mix.mjs --vo "$VO_DIR" --out "$VO_DIR/mix.wav"
fi
if [[ ! -f "$VO_DIR/mix.wav" ]]; then
  echo "missing $VO_DIR/mix.wav after build-mix — see docs/KAGGLE_PIPELINE.md §mix" >&2
  exit 1
fi
ffmpeg -y -i film-video.mp4 -i "$VO_DIR/mix.wav" -c:v copy -c:a aac -shortest final.mp4

echo "== 4/4 Hugging Face upload =="
if [[ "${SKIP_UPLOAD:-0}" == "1" ]]; then
  echo "SKIP_UPLOAD=1 — final.mp4 kept locally"
else
  : "${HF_TOKEN:?HF_TOKEN required for upload}"
  : "${HF_REPO:?HF_REPO required for upload}"
  pip install -q huggingface_hub
  python3 scripts/hf-upload.py final.mp4 --repo "$HF_REPO"
fi
echo "done: final.mp4"
