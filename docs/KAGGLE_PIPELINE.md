# The Kaggle → Hugging Face pipeline (audit U-18) and the pacing decision (U-19)

## U-19 — pacing decision (recorded)

The audit's Part 3b offered two options: (a) cut the film to ~17–19 minutes, or
(b) keep the full 27.6-minute runtime and enforce the market's "pattern break
every 3–4 s" rule through content events. **Option (b) is adopted** because the
implementation constraint fixes the deliverable to "the same video length as the
repo". The pattern-break density is delivered by:

- U-09 — every statement beat now carries an event roughly every 2.5–4 s
  (slam → underline + host at 0.9 s → reading sweep at 3 s and 6 s → the
  reaction close-up on the twist beats);
- U-10 — the 89-second checklist hold is broken into alternating stagings
  (card side flips per question, the current box waits unticked);
- U-11 — the three empty-half data rooms (defaultGrid build, leverageMath
  headline, pikToggle) carry content from the first second;
- U-06 — every host beat presents its own key line in the serif column.

Runtime, language (English/US) and resolution (1080p/30) are unchanged.

## U-18 — the offline pipeline (free tools, Kaggle-ready)

The studio's WebCodecs path needs Chromium. The Kaggle path renders the very
same `drawFrame()` with node-canvas and streams the PNGs into ffmpeg's
image2pipe — no browser, no intermediate files.

### 1. Voice (needs network once)

```bash
pip install "edge-tts==7.4.2"            # F-24: pin the version; >=7 needs boundary="WordBoundary" (kaggle-voice.py passes it)
node -e "require('typescript'); const {execSync}=require('child_process'); execSync('node_modules/.bin/tsc src/lib/engine/script-data.ts --outDir .render-check-build --module commonjs --moduleResolution node --target es2022 --skipLibCheck --esModuleInterop --resolveJsonModule',{stdio:'inherit'}); const {SCRIPT}=require('./.render-check-build/script-data.js'); console.log(JSON.stringify(SCRIPT.map(c=>c.beats.map(b=>b.vo))))" > script.json
python scripts/kaggle-voice.py --out vo          # → vo/*.mp3 + manifest.json
node tools/manifest-gate.mjs --vo vo             # F-25: fails the build on a broken manifest (0 word timings / duration drift)
```

### 2. Video (offline)

```bash
npm install && npm i -D canvas typescript
node scripts/kaggle-render.mjs --manifest manifest.json --out out.mp4
```

Progress prints every 500 frames with a real fps/ETA. Full film ≈ 49,758 frames
at ~0.7 s/frame ≈ 10 h on one CPU — split it:

```bash
for i in 0 1 2 3 4 5 6 7 8 9 10; do
  node scripts/kaggle-render.mjs --chapter $i --out ch$i.mp4 &   # per-chapter processes
done
# then concat: ffmpeg -f concat -safe 0 -i list.txt -c copy out.mp4
```

### 3. Audio (score + SFX + voice, offline)

```bash
node scripts/music-bed.mjs --dur 1548 --out vo/bed.wav   # U1/F-21: the D-minor score bed (ducked under the voice by build-mix)
node scripts/sfx-bed.mjs --manifest manifest.json --out vo/sfx.wav   # U11/F-22: slams/dings/pops/ticks at timeline event times
node scripts/build-mix.mjs --vo vo --out vo/mix.wav      # 3-track mix: voice + ducked bed + SFX
bash scripts/master-loudness.sh vo/mix.wav vo/mix-master.wav   # F-23: two-pass master to -16 LUFS / -1.5 dBTP
```

### 4. Mux

```bash
ffmpeg -i out.mp4 -i vo/mix-master.wav -c:v copy -c:a aac -shortest final.mp4
```

### 5. Publish

```bash
pip install huggingface_hub
HF_TOKEN=hf_xxx python scripts/hf-upload.py final.mp4 --repo <user>/beyond-the-spread
```

The token lives in the environment only — never in a file that gets committed.
