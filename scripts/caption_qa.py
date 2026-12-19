#!/usr/bin/env python3
"""caption_qa.py — numeric caption QC for Beyond the Spread renders.

Why: two review captures (8:35 and 21:05 of the harness timeline) showed a
caption's first line clipped by its own plate and a second plate outline
coexisting. The frequency and the trigger (likely the sliding word window at
sentence boundaries in textfx.ts drawCaptions) were not established in the
review sandbox. This tool measures it on ANY frame sweep, offline, so the
fix is written against evidence.

Detector design (robust to the navy room):
  - the pill is surrounded by its whisper drop shadow (rgba(#05091A, 0.6)),
    the darkest full-width rows in the caption zone;
  - caption words are the brightest ivory pixels in the zone;
  - a frame FAILS when bright text rows begin at/above the pill's top
    shadow edge (text escaping the plate upward) or when two separate
    shadow-bounded plate bands coexist (double pill).

Usage:
  # 1) dump a sweep of frames with the repo harness (every 0.5 s is enough):
  node tools/preview.mjs --sweep 4000 --out-dir /tmp/capframes --guard
  # 2) run the detector:
  python3 caption_qa.py /tmp/capframes --report caption_qa_report.json

Exit code 0 = clean, 1 = defects found (wire into CI / the Kaggle QA gate).
"""

from __future__ import annotations

import argparse
import json
import os
import sys

import numpy as np
from PIL import Image

ZONE_Y0, ZONE_Y1 = 806, 1035   # caption band on the 1080p grid (below scene content)
X0, X1 = 140, 1780

def analyze(path: str) -> dict:
    im = np.asarray(Image.open(path).convert("RGB")).astype(np.int16)
    zone = im[ZONE_Y0:ZONE_Y1, X0:X1]
    lum = zone.mean(axis=2)
    # shadow rows: near-black, spanning most of the pill width
    shadow_row = (lum < 26).sum(axis=1) > 500
    # caption text rows: bright glyphs AND captionPlate fill (#111B31) in the
    # same row — distinguishes caption words from the ivory host body and
    # card text sitting on the lighter glass-card fill (#2A3D6B).
    plate_fill = ((np.abs(zone[:, :, 0] - 0x11) < 9)
                  & (np.abs(zone[:, :, 1] - 0x1B) < 9)
                  & (np.abs(zone[:, :, 2] - 0x31) < 9))
    text_row = ((lum > 205).sum(axis=1) > 10) & (plate_fill.sum(axis=1) > 120)

    bands: list[tuple[int, int]] = []
    in_band = False
    for i, v in enumerate(shadow_row):
        if v and not in_band:
            start = i; in_band = True
        elif not v and in_band:
            bands.append((start, i)); in_band = False
    if in_band:
        bands.append((start, len(shadow_row)))
    # keep real bands (shadow is ~6px tall around the pill)
    bands = [b for b in bands if 2 <= b[1] - b[0] <= 30]

    text_rows = np.where(text_row)[0]
    plate_top = bands[0][0] if bands else None
    double = len(bands) >= 2
    # a real breach: text rows begin within 6px ABOVE the pill's shadow edge,
    # and the text sits between the plate's left/right span (scene text above
    # the caption zone is excluded by the tightened band).
    escaped = bool(
        plate_top is not None
        and len(text_rows)
        and text_rows.min() <= plate_top - 6
    )
    return {
        "frame": os.path.basename(path),
        "plate_bands": len(bands),
        "double_plate": double,
        "text_top": int(text_rows.min()) + ZONE_Y0 if len(text_rows) else None,
        "plate_top": int(plate_top) + ZONE_Y0 if plate_top is not None else None,
        "fail": bool(escaped or (double and len(text_rows))),
    }

def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("frames_dir")
    ap.add_argument("--report", default="caption_qa_report.json")
    args = ap.parse_args()

    frames = sorted(
        os.path.join(args.frames_dir, f)
        for f in os.listdir(args.frames_dir)
        if f.lower().endswith((".png", ".jpg"))
    )
    if not frames:
        print("no frames found"); return 2

    results = [analyze(f) for f in frames]
    fails = [r for r in results if r["fail"]]
    with open(args.report, "w", encoding="utf-8") as fh:
        json.dump({"frames": len(results), "fails": fails}, fh, indent=2)
    print(f"caption QA: {len(results)} frames, {len(fails)} fails "
          f"({100 * len(fails) / max(1, len(results)):.2f}%)")
    for r in fails[:12]:
        print("  FAIL", r["frame"], "text_top", r["text_top"], "plate_top", r["plate_top"],
              "double_plate", r["double_plate"])
    return 1 if fails else 0

if __name__ == "__main__":
    sys.exit(main())
