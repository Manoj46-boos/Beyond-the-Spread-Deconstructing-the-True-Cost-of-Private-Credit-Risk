#!/usr/bin/env python3
"""
hf-upload.py — publish the finished render to Hugging Face (U-18, free tier).

Usage:
  pip install huggingface_hub
  HF_TOKEN=hf_xxx python scripts/hf-upload.py final.mp4 \
      --repo <user>/beyond-the-spread --repo-type dataset
"""
import argparse
import os

from huggingface_hub import HfApi

ap = argparse.ArgumentParser()
ap.add_argument("file")
ap.add_argument("--repo", required=True)
ap.add_argument("--repo-type", default="dataset")
ap.add_argument("--path-in-repo", default=None)
args = ap.parse_args()

token = os.environ.get("HF_TOKEN")
if not token:
    raise SystemExit("set HF_TOKEN in the environment (never commit it)")

path_in_repo = args.path_in_repo or os.path.basename(args.file)
api = HfApi(token=token)
api.upload_file(
    path_or_fileobj=args.file,
    path_in_repo=path_in_repo,
    repo_id=args.repo,
    repo_type=args.repo_type,
)
print(f"uploaded {args.file} → https://huggingface.co/{args.repo}/{path_in_repo}")
