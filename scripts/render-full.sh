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
#
# U11 (audit R11 — RELEASE STRATEGY): the 16.6-minute retention cut is the
# recommended RELEASE master (it keeps every hook/chapter opener/statement/
# checklist beat; 20-min explainers land the format's 35-50% APV band), with
# the 27.6-minute master as the "extended edition". The default here stays
# the full-length master so the repo's render contract (same video length)
# is unchanged; the release command is:
#   CUT=1 SKIP_UPLOAD=0 bash scripts/render-full.sh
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
node scripts/kaggle-render.mjs $CUT_FLAG --manifest "$VO_DIR/manifest.json" --out film-video.mp4

echo "== 3/4 audio mux (the U-18 gap: previously a manual step) =="
# A14: the render emits a video-only file; the mix was muxed by a
# hand-run ffmpeg command documented in docs/KAGGLE_PIPELINE.md. Skipping
# it silently published a silent film — the mux is now part of the script
# and fails loudly if mix.wav is missing.
if [[ ! -f "$VO_DIR/mix.wav" ]]; then
  echo "missing $VO_DIR/mix.wav — build the score/VO mix first (see docs/KAGGLE_PIPELINE.md §mix)" >&2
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
