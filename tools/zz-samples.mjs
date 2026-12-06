/**
 * zz-samples.mjs — render evidence frames at chosen absolute times + a short
 * clip of the cold open. Same build/brand/OPTS as scripts/kaggle-render.mjs.
 * Usage: node tools/zz-samples.mjs
 */
import path from 'node:path';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createCanvas, registerFont } from 'canvas';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, '.render-check-build');
const OUT = '/home/z/my-project/work/frames';
fs.mkdirSync(OUT, { recursive: true });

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

const manifest = { lines: {} };
const estWords = (text) => {
  const words = text.split(/\s+/).filter(Boolean);
  const out = []; let t = 0;
  for (const w of words) {
    const d = Math.min(650, 180 + w.length * 38);
    out.push({ t: Math.round(t), d: Math.round(d), w });
    t += d + 45;
  }
  return { words: out, durMs: Math.round(t) };
};
SCRIPT.forEach((chapter, ci) => {
  chapter.beats.forEach((beat, bi) => {
    splitSentences(beat.vo).forEach((text, si) => {
      const { words, durMs } = estWords(text);
      manifest.lines[`${ci}-${bi}-${si}`] = { key: `syn-${ci}-${bi}-${si}`, durationMs: durMs, words };
    });
  });
});
const tl = buildTimeline(manifest, 30);
const OPTS = {
  captions: 'karaoke',
  channelName: 'Beyond the Spread',
  nextVideoTitle: 'The Five Questions Behind Every Yield',
  watermark: true,
  progressBar: true,
};

const W = 1920, H = 1080;
const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');
ctx.imageSmoothingQuality = 'high';

const SAMPLES = process.env.SAMPLES ? JSON.parse(process.env.SAMPLES) : [
  0.2, 1.0, 2.6, 5.0, 8.0, 12.0, 16.0, 19.0, 24.0, 31.0,
  40.0, 45.0, 53.0, 58.0, 62.0, 70.0, 77.0, 82.0,
  101.0, 118.0, 132.0, 150.0, 160.0, 172.0, 180.0, 188.0,
  255.0, 266.0, 300.0, 310.0, 330.0, 352.0, 365.0, 371.0,
  425.0, 434.0, 460.0, 467.0, 500.0, 512.0,
  575.0, 585.0, 620.0, 700.0, 710.0, 760.0, 772.0, 790.0,
  800.0, 835.0, 845.0, 900.0, 910.0, 935.0, 990.0,
  1025.0, 1038.0, 1105.0, 1160.0, 1172.0, 1210.0, 1280.0,
  1315.0, 1330.0, 1345.0, 1450.0, 1462.0, 1500.0, 1520.0,
  1555.0, 1572.0, 1598.0, 1615.0, 1630.0, 1642.0, 1652.0, 1658.0,
];

const only = process.env.ONLY_FRAMES ? process.env.ONLY_FRAMES.split(',').map(Number) : null;
const t0 = Date.now();
for (let i = 0; i < SAMPLES.length; i++) {
  if (only && !only.includes(i)) continue;
  const tSec = SAMPLES[i];
  drawFrame(ctx, tl, Math.round(tSec * 1000), OPTS);
  fs.writeFileSync(path.join(OUT, `f${String(i).padStart(2, '0')}_${tSec}s.png`), canvas.toBuffer('image/png'));
  const rate = (i + 1) / ((Date.now() - t0) / 1000);
  console.log(`frame ${i} @${tSec}s  (${rate.toFixed(1)} fps avg)`);
}

// short motion clip: the cold open 0-6s @30fps
if (!process.env.NO_CLIP) {
  const ff = spawn('ffmpeg', ['-y', '-f', 'image2pipe', '-framerate', '30', '-i', '-',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-pix_fmt', 'yuv420p',
    path.join(OUT, 'clip-coldopen.mp4')], { stdio: ['pipe', 'inherit', 'inherit'] });
  const start = Number(process.env.CLIP_START ?? 0), end = Number(process.env.CLIP_END ?? 6);
  for (let fms = start * 1000; fms < end * 1000; fms += 1000 / 30) {
    drawFrame(ctx, tl, Math.round(fms), OPTS);
    ff.stdin.write(canvas.toBuffer('image/png'));
  }
  ff.stdin.end();
  ff.on('close', (c) => console.log(`clip done exit ${c}`));
}
console.log('timeline', (tl.durationMs / 60000).toFixed(2), 'min');
