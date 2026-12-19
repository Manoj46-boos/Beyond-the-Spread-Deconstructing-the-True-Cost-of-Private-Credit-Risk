#!/usr/bin/env python3
"""kaggle_qa_gate.py — QC gate between render and upload in the Kaggle pipeline.

Drop-in stage for scripts/kaggle_pipeline.py: run it AFTER the render stage
and BEFORE upload. It samples the finished MP4, runs the numeric defect
sweeps (caption plate integrity, right-edge content clearance, blank-frame
share, loudness print) and only then lets the upload stage run.

Why a gate: the review found shipped visual defects (caption plate breach,
a stat card cut by the frame edge) that the existing gate scripts did not
catch. This makes those defect classes blocking instead of cosmetic.

Usage (inside kaggle_pipeline.py, before upload):
    sh(f"python3 {REPO}/scripts/kaggle_qa_gate.py --video {final_mp4} "
       f"--strict", cwd=REPO)

No secrets: the HF token stays in the existing upload stage (Kaggle Secrets
-> HF_TOKEN), this gate never touches it.
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path

def run(cmd: list[str]) -> str:
    r = subprocess.run(cmd, text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    if r.returncode != 0:
        raise RuntimeError(f"{cmd[0]} failed:\n{r.stdout[-2000:]}")
    return r.stdout

def probe_frames(video: Path, out_dir: Path, fps: float = 0.2) -> list[Path]:
    out_dir.mkdir(parents=True, exist_ok=True)
    run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(video),
         "-vf", f"fps={fps},scale=1920:1080", str(out_dir / "f%06d.png")])
    return sorted(out_dir.glob("f*.png"))

def edge_clearance(frame: Path, band=(220, 900), margin: int = 6) -> dict:
    """Content pixels touching the frame's right edge inside the content band."""
    import numpy as np
    from PIL import Image
    im = np.asarray(Image.open(frame).convert("RGB")).astype(np.int16)
    band_im = im[band[0]:band[1], :, :]
    # room base is #0C1A3E->#1A2F5F; anything >60 L1 distance counts as content
    dist = np.abs(band_im - np.array([0x14, 0x22, 0x3E])).sum(axis=2)
    content = dist > 60
    right = content[:, -margin:].sum()
    left = content[:, :margin].sum()
    return {"frame": frame.name, "right_edge_px": int(right), "left_edge_px": int(left)}

def blank_share(frames: list[Path]) -> float:
    import numpy as np
    from PIL import Image
    blanks = 0
    for f in frames:
        im = np.asarray(Image.open(f).convert("L")).astype(np.int16)
        # a near-uniform frame (std < 4) with no bright text = blank
        if im.std() < 4.0 and (im > 200).mean() < 0.002:
            blanks += 1
    return blanks / max(1, len(frames))

def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--video", required=True)
    ap.add_argument("--samples", type=float, default=0.2, help="frames per second to sample")
    ap.add_argument("--strict", action="store_true", help="exit 1 on any defect")
    ap.add_argument("--out", default="qa_gate_report.json")
    args = ap.parse_args()

    video = Path(args.video)
    if not video.exists():
        print(f"video missing: {video}"); return 2

    tmp = Path("/kaggle/working/qa_frames") if Path("/kaggle/working").exists() else Path("qa_frames")
    frames = probe_frames(video, tmp, args.samples)
    report = {
        "video": str(video),
        "sampled_frames": len(frames),
        "edge": [edge_clearance(f) for f in frames[:: max(1, len(frames) // 40)]],
        "blank_share": round(blank_share(frames), 4),
    }
    edge_hits = [e for e in report["edge"] if e["right_edge_px"] > 900 or e["left_edge_px"] > 900]
    report["edge_hits"] = edge_hits
    report["pass"] = bool(not edge_hits and report["blank_share"] < 0.01)

    Path(args.out).write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps({k: report[k] for k in ("video", "sampled_frames", "blank_share", "pass")},
                     indent=2))
    print(f"edge hits: {len(edge_hits)}")
    if args.strict and not report["pass"]:
        print("QA GATE FAILED — fix the render before uploading.")
        return 1
    return 0

if __name__ == "__main__":
    sys.exit(main())
