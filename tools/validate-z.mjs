/**
 * validate-full-timeline.mjs — full-timeline validation render for the push gate.
 * Renders every Nth frame across the entire 49,758-frame timeline (N=30 → 1,659
 * frames at full 1080p), in 2 parallel worker shards, each piping PNGs straight
 * into an ffmpeg x264 encoder (segment files — no PNG disk buildup on 5.2 GB).
 * Measures per-frame render speed to confirm the Kaggle budget still holds.
 */
import path from 'node:path';
import fs from 'node:fs';
import { execSync, spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { createCanvas, registerFont } from 'canvas';

const REPO = '/home/z/my-project/repo_review/Beyond-the-Spread-Deconstructing-the-True-Cost-of-Private-Credit-Risk';
const BUILD = path.join(REPO, '.render-check-build');
const OUT = '/home/z/my-project/render_validate';
const FPS = 30;
const STEP = Number(process.env.STEP || 30);
const WORKERS = 2;

const require = createRequire(import.meta.url);
for (const [f, family, weight] of [
  ['Inter-400.ttf', 'Inter', 400], ['Inter-600.ttf', 'Inter', 600], ['Inter-700.ttf', 'Inter', 700],
  ['Fraunces-400.ttf', 'Fraunces', 400], ['Fraunces-600.ttf', 'Fraunces', 600], ['Fraunces-700.ttf', 'Fraunces', 700],
]) registerFont(path.join(REPO, 'public', 'fonts', f), { family, weight: String(weight) });
globalThis.document = { createElement: () => createCanvas(192, 192) };
globalThis.OffscreenCanvas = class { constructor(w, h) { return createCanvas(w, h); } };

const { SCRIPT } = require(path.join(BUILD, 'script-data.js'));
const { splitSentences } = require(path.join(BUILD, 'easing.js'));
const { buildTimeline } = require(path.join(BUILD, 'timeline.js'));
const { drawFrame } = require(path.join(BUILD, 'director.js'));

function estWords(text) {
  const words = text.split(/\s+/).filter(Boolean);
  const out = []; let t = 0;
  for (const w of words) {
    const d = Math.min(650, 180 + w.length * 38);
    out.push({ t: Math.round(t), d: Math.round(d), w }); t += d + 45;
  }
  return { words: out, durMs: Math.round(t) };
}
const manifest = { lines: {} };
SCRIPT.forEach((chapter, ci) => chapter.beats.forEach((beat, bi) => {
  splitSentences(beat.vo).forEach((text, si) => {
    const { words, durMs } = estWords(text);
    manifest.lines[`${ci}-${bi}-${si}`] = { key: `syn-${ci}-${bi}-${si}`, durationMs: durMs, words };
  });
}));
const tl = buildTimeline(manifest, FPS);
const totalFrames = tl.totalFrames;
console.log(`timeline ${tl.durationMs}ms · ${totalFrames} frames · validating every ${STEP}th = ${Math.ceil(totalFrames / STEP)} frames`);

const OPTS = { captions: 'karaoke', channelName: 'Beyond the Spread', nextVideoTitle: 'The Five Questions Behind Every Yield', watermark: true, progressBar: true };
const canvas = createCanvas(1920, 1080);
const ctx = canvas.getContext('2d');
ctx.imageSmoothingQuality = 'high';

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const picks = [];
for (let f = 0; f < totalFrames; f += STEP) picks.push(f);
const shardSize = Math.ceil(picks.length / WORKERS);

async function runShard(si) {
  const from = si * shardSize;
  const to = Math.min((si + 1) * shardSize, picks.length);
  const segPath = path.join(OUT, `seg_${si}.mp4`);
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-',
    '-c:v', 'libx264', '-preset', 'fast', '-crf', '20', '-pix_fmt', 'yuv420p', segPath], { stdio: ['pipe', 'ignore', 'pipe'] });
  let err = '';
  ff.stderr.on('data', (d) => { err += d; });
  const t0 = Date.now();
  let count = 0;
  for (let i = from; i < to; i++) {
    drawFrame(ctx, tl, picks[i], OPTS);
    const ok = ff.stdin.write(canvas.toBuffer('image/png'));
    if (!ok) await new Promise((r) => ff.stdin.once('drain', r));
    count++;
    if (count % 200 === 0) {
      const rate = count / ((Date.now() - t0) / 1000);
      console.log(`[shard ${si}] ${count}/${to - from} · ${rate.toFixed(2)} fps`);
    }
  }
  ff.stdin.end();
  await new Promise((r) => ff.on('close', r));
  if (ff.exitCode !== 0) { console.error(`[shard ${si}] ffmpeg failed: ${err.slice(-400)}`); throw new Error('encode'); }
  const rate = count / ((Date.now() - t0) / 1000);
  console.log(`[shard ${si}] done ${count} frames · ${rate.toFixed(2)} fps · ${segPath}`);
  return rate;
}

const t0 = Date.now();
const rates = await Promise.all(Array.from({ length: WORKERS }, (_, si) => runShard(si)));
const wall = (Date.now() - t0) / 1000;
const perFrame = 1 / (rates.reduce((a, b) => a + b, 0) / WORKERS);
console.log(`VALIDATION DONE in ${wall.toFixed(0)}s · mean ${perFrame.toFixed(3)}s/frame/worker`);
console.log(`FULL RENDER estimate (2 workers): ${(totalFrames * perFrame / WORKERS / 3600).toFixed(1)} h · on Kaggle 4 workers: ${(totalFrames * perFrame / 4 / 3600).toFixed(1)} h`);
// concat segments into the demo file
execSync(`ffmpeg -y -loglevel error -f concat -safe 0 -i <(for f in ${OUT}/seg_*.mp4; do echo "file '$f'"; done) -c copy -movflags +faststart ${OUT}/validation_demo.mp4`, { shell: '/bin/bash' });
console.log('demo:', `${OUT}/validation_demo.mp4`, (fs.statSync(`${OUT}/validation_demo.mp4`).size / 1e6).toFixed(1), 'MB');
