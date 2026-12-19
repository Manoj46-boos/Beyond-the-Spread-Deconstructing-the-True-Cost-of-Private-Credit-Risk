#!/usr/bin/env python3
"""
kaggle_pipeline.py — Beyond the Spread · end-to-end Kaggle render + Hugging Face publish
========================================================================================
One command, one notebook cell. Free tools only.

    # In a Kaggle notebook (CPU or GPU instance — render is CPU-bound):
    !python kaggle_pipeline.py --repo <your-hf-user>/beyond-the-spread

Stages (each checkpointed to /kaggle/working/pipeline_state.json, resumable):
  setup   → system deps (ffmpeg) + pip (edge-tts, huggingface_hub) + npm install
  script  → dump the beat script from the compiled engine (script.json)
  voice   → Edge-TTS pass with WordBoundary timings → vo/*.mp3 + manifest.json
  audio   → music bed + SFX bed + mix + two-pass loudness master (-14 LUFS)
  render  → chunked node-canvas render (scripts/kaggle-render.mjs) + concat
  upload  → push final MP4 to Hugging Face (token from Kaggle Secrets)

Token handling: the HF token lives in Kaggle Secrets as HF_TOKEN
(Kaggle UI → Add-ons → Secrets). It is read at runtime, never printed,
never written to disk or logs.
"""

from __future__ import annotations

import argparse
import json
import logging
import os
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path

LOG_FMT = "%(asctime)s %(levelname)-7s %(message)s"
logging.basicConfig(format=LOG_FMT, level=logging.INFO)
log = logging.getLogger("pipeline")

WORK = Path("/kaggle/working")          # Kaggle's durable output dir
REPO = Path("/kaggle/working/repo")     # clone target
REPO_URL = ("https://github.com/Manoj46-boos/"
            "Beyond-the-Spread-Deconstructing-the-True-Cost-of-Private-Credit-Risk")
STATE = WORK / "pipeline_state.json"
DEFAULT_DURATION_S = 1658               # 27:38 — measured timeline (49,758 frames @30fps)
CHUNK_S = 300                           # render 5-minute chunks; resume skips completed ones

# ---------------------------------------------------------------- utilities

def sh(cmd: list[str] | str, cwd: Path | None = None, env: dict | None = None) -> str:
    """Run a command, stream to log, raise on failure. Returns combined output."""
    log.info("$ %s", cmd if isinstance(cmd, str) else " ".join(cmd))
    r = subprocess.run(cmd, cwd=str(cwd) if cwd else None, env=env,
                       shell=isinstance(cmd, str), text=True,
                       stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    if r.returncode != 0:
        log.error(r.stdout[-4000:])
        raise RuntimeError(f"command failed ({r.returncode}): {cmd}")
    return r.stdout


def load_state() -> dict:
    if STATE.exists():
        return json.loads(STATE.read_text())
    return {}


def save_state(st: dict) -> None:
    STATE.write_text(json.dumps(st, indent=2))


def stage_done(st: dict, name: str) -> bool:
    return bool(st.get("done", {}).get(name))


def mark_done(st: dict, name: str, info: dict | None = None) -> None:
    st.setdefault("done", {})[name] = {"at": time.time(), **(info or {})}
    save_state(st)


def get_hf_token() -> str:
    """Read HF_TOKEN from Kaggle Secrets. Never log or persist it."""
    try:
        from kaggle_secrets import UserSecretsClient  # type: ignore
        tok = UserSecretsClient().get_secret("HF_TOKEN")
        if tok and tok.strip():
            return tok.strip()
    except Exception:
        pass
    tok = os.environ.get("HF_TOKEN", "").strip()
    if not tok:
        raise SystemExit(
            "HF_TOKEN not found. Add it via Kaggle Add-ons → Secrets "
            "(or export HF_TOKEN) and rerun.")
    return tok


def total_duration(vo_dir: Path) -> int:
    """Film duration = last manifest word end + 3s tail, else the default."""
    mf = vo_dir / "manifest.json"
    if mf.exists():
        try:
            data = json.loads(mf.read_text())
            ends = [0.0]
            for line in data.values():
                words = line.get("words") or []
                if words:
                    ends.append(max(w.get("offsetMs", 0) + w.get("durationMs", 0)
                                    for w in words))
                ends.append(line.get("durationMs", 0))
            return int(max(ends) / 1000) + 3
        except Exception:
            log.warning("manifest parse failed; using default duration")
    return DEFAULT_DURATION_S

# ---------------------------------------------------------------- stages

def stage_setup(args) -> None:
    if shutil.which("ffmpeg") is None:
        sh("apt-get -y update && apt-get -y install ffmpeg")
    sh([sys.executable, "-m", "pip", "install", "-q", "edge-tts", "huggingface_hub"])
    if not (REPO / ".git").exists():
        sh(["git", "clone", "--depth", "1", REPO_URL, str(REPO)])
    sh("npm install --no-audit --no-fund", cwd=REPO)
    # kaggle-render.mjs compiles the engine into .render-check-build on first
    # run; nothing more is needed here.


def stage_script(args) -> None:
    if (REPO / "script.json").exists():
        return
    if not (REPO / ".render-check-build" / "script-data.js").exists():
        sh(["node_modules/.bin/tsc", "src/lib/engine/script-data.ts",
            "--outDir", ".render-check-build", "--module", "commonjs",
            "--moduleResolution", "node", "--target", "es2022",
            "--skipLibCheck", "--esModuleInterop", "--resolveJsonModule"], cwd=REPO)
    # F-SD-2 (review round 1): the dump carries each beat's voStyle so the
    # voice pass can apply the script's own vocal direction (rate/pitch).
    sh(["node", "-e",
        "const {SCRIPT}=require('./.render-check-build/script-data.js');"
        "console.log(JSON.stringify(SCRIPT.map(c=>c.beats.map(b=>({vo:b.vo,style:b.voStyle||'neutral'})))))"],
       cwd=REPO)


def stage_voice(args) -> None:
    vo = REPO / "vo"
    vo.mkdir(exist_ok=True)
    for attempt in range(3):
        r = subprocess.run([sys.executable, "scripts/kaggle-voice.py",
                            "--out", str(vo), "--voice", args.voice],
                           cwd=REPO, text=True)
        if r.returncode == 0 and (vo / "manifest.json").exists():
            return
        log.warning("voice pass attempt %d failed; retrying", attempt + 1)
        time.sleep(10 * (attempt + 1))
    raise RuntimeError("voice generation failed after 3 attempts "
                       "(Edge-TTS needs outbound network; use a phone-hotspot "
                       "notebook run if the datacenter network blocks it)")


def stage_audio(args) -> None:
    vo = REPO / "vo"
    dur = total_duration(vo)
    log.info("audio bed duration: %ds", dur)
    sh(["node", "scripts/music-bed.mjs", "--dur", str(dur), "--out", "vo/bed.wav"], cwd=REPO)
    sh(["node", "scripts/sfx-bed.mjs", "--manifest", "vo/manifest.json", "--out", "vo/sfx.wav"], cwd=REPO)
    sh(["node", "scripts/build-mix.mjs", "--vo", "vo", "--out", "vo/mix.wav"], cwd=REPO)
    # two-pass loudness master to -14 LUFS (YouTube normalizes to ~-14)
    sh(["bash", "scripts/master-loudness.sh", "vo/mix.wav", "vo/mix-master.wav"], cwd=REPO)


def stage_render(args) -> None:
    dur = args.duration or total_duration(REPO / "vo")
    outdir = WORK / "chunks"
    outdir.mkdir(exist_ok=True)
    starts = list(range(0, dur, CHUNK_S))
    todo = []
    for a in starts:
        b = min(a + CHUNK_S, dur)
        f = outdir / f"chunk_{a:05d}.mp4"
        todo.append((a, b, f))
    n_cpu = max(1, (os.cpu_count() or 2) - 1)
    log.info("rendering %d chunks (~%ds each), %d in parallel",
             len(todo), CHUNK_S, max(1, n_cpu // 2))

    import concurrent.futures as cf
    def run_chunk(a: int, b: int, f: Path) -> Path:
        if f.exists() and f.stat().st_size > 100_000:
            log.info("chunk %d-%ds already done", a, b)
            return f
        sh(["node", "scripts/kaggle-render.mjs", "--from", str(a), "--to", str(b),
            "--out", str(f), "--manifest", "vo/manifest.json", "--fps", "30"],
           cwd=REPO)
        return f

    with cf.ThreadPoolExecutor(max_workers=max(1, n_cpu // 2)) as ex:
        futs = [ex.submit(run_chunk, a, b, f) for a, b, f in todo]
        for fu in cf.as_completed(futs):
            fu.result()

    # concat + faststart
    lst = outdir / "list.txt"
    lst.write_text("\n".join(f"file '{f}'" for _, _, f in sorted(todo)))
    final = WORK / "final.mp4"
    sh(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(lst),
        "-c", "copy", "-movflags", "+faststart", str(final)])
    if not final.exists() or final.stat().st_size < 1_000_000:
        raise RuntimeError("final mux produced an implausibly small file")


def stage_upload(args) -> str:
    # REVIEW FIX (F-38 — THE QA GATE): the render ships to Hugging Face only
    # after the sampled-frame QC pass (edge clearance, blank share) — the
    # defect classes the review caught (a stat card cut by the frame edge,
    # caption plate breaches) become blocking instead of cosmetic. The gate
    # never touches the HF token (it stays in Kaggle Secrets, read below).
    final_qc = WORK / "final.mp4"
    sh([sys.executable, "scripts/kaggle_qa_gate.py", "--video", str(final_qc),
        "--strict", "--out", str(WORK / "qa_gate_report.json")], cwd=REPO)
    token = get_hf_token()
    final = WORK / "final.mp4"
    env = dict(os.environ, HF_TOKEN=token)
    out = sh([sys.executable, "scripts/hf-upload.py", str(final),
              "--repo", args.repo, "--repo-type", "dataset"], cwd=REPO, env=env)
    url = re.search(r"https://huggingface\.co/\S+", out)
    return url.group(0) if url else f"https://huggingface.co/{args.repo}"

# ---------------------------------------------------------------- main

def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--repo", help="HF repo id, e.g. youruser/beyond-the-spread "
                                    "(required for the upload stage)")
    ap.add_argument("--from-stage", default="setup",
                    choices=["setup", "script", "voice", "audio", "render", "upload"],
                    help="start at a specific stage (earlier stages are skipped)")
    ap.add_argument("--to-stage", default="upload",
                    choices=["setup", "script", "voice", "audio", "render", "upload"])
    ap.add_argument("--duration", type=int, default=None,
                    help="override film duration in seconds")
    ap.add_argument("--voice", default="en-US-AndrewMultilingualNeural")
    ap.add_argument("--dry-run", action="store_true",
                    help="print the plan without executing")
    args = ap.parse_args()

    order = ["setup", "script", "voice", "audio", "render", "upload"]
    i0, i1 = order.index(args.from_stage), order.index(args.to_stage)
    plan = order[i0:i1 + 1]
    log.info("plan: %s", " → ".join(plan))
    if args.dry_run:
        for s in plan:
            log.info("[dry-run] would run stage: %s", s)
        return

    WORK.mkdir(parents=True, exist_ok=True)
    st = load_state()
    for s in plan:
        if stage_done(st, s) and s != "upload":
            log.info("stage %s: already done (checkpoint) — skipping", s)
            continue
        log.info("=== stage: %s ===", s)
        globals()[f"stage_{s}"](args)
        mark_done(st, s)
        log.info("=== stage %s complete ===", s)

    if "upload" in plan:
        log.info("DONE — film published. Checkpoint at %s", STATE)


if __name__ == "__main__":
    main()
