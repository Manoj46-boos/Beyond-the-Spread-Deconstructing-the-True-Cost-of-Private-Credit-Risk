#!/usr/bin/env python3
"""
kaggle_run_banker3d.py — one-cell Kaggle driver for the 3D upgrade.

What it does, end to end, on a free Kaggle CPU (or GPU) notebook:
  1. installs headless Blender (pip `bpy` wheel when the notebook Python
     matches; otherwise the official tarball — both free, no GPU needed),
  2. runs banker3d_blender.py to render the beat to H.264 MP4,
  3. uploads the MP4 to your Hugging Face repo with huggingface_hub.

NO TOKEN IS WRITTEN IN THIS FILE: the HF token is read from the Kaggle
"Secrets" add-on (or any environment variable), standard Kaggle practice:
    from kaggle_secrets import UserSecretsClient
    os.environ["HF_TOKEN"] = UserSecretsClient().get_secret("HF_TOKEN")

Usage (a single notebook cell):
    !python kaggle_run_banker3d.py --frames 195 --res 1920x1080 --samples 48 \
        --repo <your-name>/banker3d --file banker3d_hook.mp4

Render time on Kaggle's 4-core CPU: ~20-40 min at 1080p/48spp for 195
frames; drop --samples to 24 for ~half that (the scene is deliberately
cheap: primitives only, three area lights, no textures).
"""

import os
import argparse
import shutil
import subprocess
import sys
import urllib.request
import tarfile


def install_blender():
    """pip bpy first (clean), tarball fallback (always works, any Python)."""
    try:
        import bpy  # noqa: F401  (wheel exposes Blender as a module)
        print("[install] bpy wheel already available")
        return "bpy"
    except ImportError:
        pass
    try:
        subprocess.check_call([sys.executable, "-m", "pip", "install", "-q", "bpy==4.2.0"])
        import bpy  # noqa: F401
        print("[install] installed bpy==4.2.0 wheel")
        return "bpy"
    except Exception as e:
        print(f"[install] bpy wheel unavailable ({e}); falling back to the tarball")
    url = "https://download.blender.org/release/Blender4.2/blender-4.2.9-linux-x64.tar.xz"
    dest = "/kaggle/working/blender.tar.xz"
    if not os.path.exists(dest):
        print(f"[install] downloading {url}")
        urllib.request.urlretrieve(url, dest)
    if not os.path.exists("/kaggle/working/blender/blender"):
        with tarfile.open(dest) as t:
            t.extractall("/kaggle/working")
        # normalize the folder name
        for n in os.listdir("/kaggle/working"):
            if n.startswith("blender-") and os.path.isdir(f"/kaggle/working/{n}"):
                os.rename(f"/kaggle/working/{n}", "/kaggle/working/blender")
                break
    print("[install] tarball Blender ready")
    return "bin"


def render(args, mode):
    script = os.path.join(os.path.dirname(os.path.abspath(__file__)), "banker3d_blender.py")
    if not os.path.exists(script):
        raise SystemExit("banker3d_blender.py must sit next to this driver")
    out = os.path.join("/kaggle/working", args.file)
    cmd_base = (["/kaggle/working/blender/blender", "-b", "-P", script]
                if mode == "bin"
                else [sys.executable, script])  # bpy module mode: run as plain python
    cmd = cmd_base + (["--"] if mode == "bin" else []) + [
        "--frames", str(args.frames), "--fps", str(args.fps),
        "--res", args.res, "--samples", str(args.samples), "--out", out,
    ]
    print("[render]", " ".join(cmd))
    subprocess.check_call(cmd)
    if not os.path.exists(out):
        raise SystemExit(f"render produced no file at {out}")
    print(f"[render] done: {out} ({os.path.getsize(out) / 1e6:.1f} MB)")
    return out


def upload(args, path):
    """HF upload. The token comes from the environment / Kaggle Secrets —
    never from a literal in this file."""
    token = os.environ.get("HF_TOKEN")
    if not token:
        try:  # Kaggle's secret store
            from kaggle_secrets import UserSecretsClient
            token = UserSecretsClient().get_secret("HF_TOKEN")
            os.environ["HF_TOKEN"] = token
        except Exception:
            pass
    if not token:
        print("[upload] no HF_TOKEN found in env or Kaggle Secrets — "
              "render kept locally at", path)
        return
    from huggingface_hub import HfApi
    api = HfApi(token=token)
    repo_id = args.repo
    if "/" not in repo_id:
        me = api.whoami()["name"]
        repo_id = f"{me}/{repo_id}"
    api.create_repo(repo_id, exist_ok=True, repo_type="dataset")
    api.upload_file(path_or_fileobj=path, path_in_repo=args.file,
                    repo_id=repo_id, repo_type="dataset")
    print(f"[upload] https://huggingface.co/datasets/{repo_id}/blob/main/{args.file}")


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--frames", type=int, default=195)
    p.add_argument("--fps", type=int, default=30)
    p.add_argument("--res", default="1920x1080")
    p.add_argument("--samples", type=int, default=48)
    p.add_argument("--file", default="banker3d_hook.mp4")
    p.add_argument("--repo", default="banker3d-upgrade")
    args = p.parse_args()
    mode = install_blender()
    path = render(args, mode)
    upload(args, path)


if __name__ == "__main__":
    main()
