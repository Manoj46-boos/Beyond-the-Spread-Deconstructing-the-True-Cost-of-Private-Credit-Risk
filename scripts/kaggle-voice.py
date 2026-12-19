#!/usr/bin/env python3
"""
kaggle-voice.py — the free Edge-TTS voice pass with word boundaries (U-18).

Produces exactly what the engine's buildTimeline() eats:
  vo/<chapter>-<beat>-<sentence>.mp3   the neural voice clip (en-US Andrew)
  manifest.json                        { "<ci>-<bi>-<si>": {key, durationMs, words[] } }

The words[] carry the real per-word onset/duration (ms) from Edge-TTS's
WordBoundary stream, so the karaoke captions and the viseme/talk envelope
key to the actual voice, not the estimator. Network is needed ONCE for
this step; the video render itself is 100% offline.

Usage:
  pip install edge-tts
  python scripts/kaggle-voice.py [--out /kaggle/working/vo] [--voice en-US-AndrewMultilingualNeural]
The SCRIPT (chapters→beats→vo) is dumped from the repo with:
  node -e "const {SCRIPT}=require('./.render-check-build/script-data.js'); \
    console.log(JSON.stringify(SCRIPT.map(c=>c.beats.map(b=>b.vo))))" > script.json
"""
import argparse
import asyncio
import json
import os
import re

import edge_tts

SENT_SPLIT = re.compile(r"(?<=[.!?])\s+")


# F-SD-2 (review round 1 — THE FLAT DELIVERY): the script assigns each beat
# a vocal direction (voStyle: urgent / reveal / calm / quote); the browser
# TTS service applies it as rate+pitch, but the offline pass dropped it —
# 27.6 minutes of one flat register. The style map below mirrors
# src/lib/server/tts-service.ts's per-style offsets.
STYLE_RATE = {
    'calm': '-8%', 'neutral': '+0%', 'urgent': '+8%',
    'reveal': '-6%', 'quote': '-4%',
}
STYLE_PITCH = {
    'calm': '-2Hz', 'neutral': '+0Hz', 'urgent': '+2Hz',
    'reveal': '-1Hz', 'quote': '+1Hz',
}


def load_sentences():
    with open("script.json", "r", encoding="utf-8") as f:
        chapters = json.load(f)
    out = []
    for ci, beats in enumerate(chapters):
        for bi, beat in enumerate(beats):
            # backward compatible: a beat may be the vo string or {vo, style}
            if isinstance(beat, dict):
                vo, style = beat.get('vo', ''), beat.get('style', 'neutral')
            else:
                vo, style = beat, 'neutral'
            style = style if style in STYLE_RATE else 'neutral'
            for si, text in enumerate(SENT_SPLIT.split(vo.strip())):
                if text.strip():
                    out.append((ci, bi, si, text.strip(), style))
    return out


async def synth_one(ci, bi, si, text, voice, outdir, lines, style='neutral'):
    key = f"{ci}-{bi}-{si}"
    mp3 = os.path.join(outdir, f"{key}.mp3")
    # F-24 (Visual Quality Review): edge-tts >= 7 emits SentenceBoundary by
    # default, so this stream saw zero WordBoundary events and every manifest
    # line fell back to durationMs=1000 — collapsing the timeline and killing
    # the karaoke captions. boundary="WordBoundary" restores the word stream
    # on every edge-tts version.
    comm = edge_tts.Communicate(
        text, voice, boundary="WordBoundary",
        rate=STYLE_RATE.get(style, '+0%'), pitch=STYLE_PITCH.get(style, '+0Hz'),
    )
    words = []
    dur_ms = 0
    with open(mp3, "wb") as f:
        async for chunk in comm.stream():
            if chunk["type"] == "audio":
                f.write(chunk["data"])
            elif chunk["type"] == "WordBoundary":
                words.append({
                    "t": int(chunk["offset"] / 1e4),      # 100ns → ms
                    "d": int(chunk["duration"] / 1e4),
                    "w": chunk["text"],
                })
                dur_ms = max(dur_ms, (chunk["offset"] + chunk["duration"]) // 1e4)
    # F-24: fail loudly instead of shipping a silent 1s line — a broken
    # manifest desyncs every caption and beat length downstream.
    if dur_ms <= 0 or not words:
        raise RuntimeError(
            f"{key}: no WordBoundary events from edge-tts — check the "
            f"edge-tts version (>=7 needs boundary='WordBoundary')"
        )
    lines[key] = {"key": f"syn-{key}", "durationMs": int(dur_ms), "words": words}
    print(f"  {key}: {dur_ms} ms, {len(words)} words")


async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="vo")
    ap.add_argument("--voice", default="en-US-AndrewMultilingualNeural")
    ap.add_argument("--concurrency", type=int, default=4)
    args = ap.parse_args()
    os.makedirs(args.out, exist_ok=True)
    lines = {}

    async def worker(jobs):
        while jobs:
            ci, bi, si, text, style = jobs.pop(0)
            for attempt in range(3):
                try:
                    await synth_one(ci, bi, si, text, args.voice, args.out, lines, style)
                    break
                except Exception as e:  # network retry
                    print(f"  retry {attempt + 1} for {ci}-{bi}-{si}: {e}")
                    await asyncio.sleep(2 * (attempt + 1))

    jobs = load_sentences()
    print(f"{len(jobs)} sentences → {args.out}/ + manifest.json")
    workers = [worker(jobs) for _ in range(args.concurrency)]
    await asyncio.gather(*workers)
    with open("manifest.json", "w", encoding="utf-8") as f:
        json.dump({"lines": lines}, f)
    print("manifest.json written")


if __name__ == "__main__":
    asyncio.run(main())
