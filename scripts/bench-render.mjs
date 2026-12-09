/**
 * bench-render.mjs — per-frame render timing, BEFORE (pre-edit) vs AFTER
 * (edited) builds, on a representative frame sample spanning all scene
 * classes. Extrapolates the full 49,758-frame Kaggle render against the
 * repo's documented baseline (~0.7 s/frame ≈ 10 h on Kaggle CPU).
 */
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createCanvas, registerFont } from 'canvas';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FONTS = [
  ['Inter-400.ttf', 'Inter', 400], ['Inter-600.ttf', 'Inter', 600], ['Inter-700.ttf', 'Inter', 700],
  ['Fraunces-400.ttf', 'Fraunces', 400], ['Fraunces-600.ttf', 'Fraunces', 600], ['Fraunces-700.ttf', 'Fraunces', 700],
];
for (const [f, family, weight] of FONTS) registerFont(path.join(REPO, 'public', 'fonts', f), { family, weight: String(weight) });
globalThis.document = { createElement: () => createCanvas(192, 192) };
globalThis.OffscreenCanvas = class { constructor(w, h) { return createCanvas(w, h); } };

const BUILD = process.argv[2] || '.render-check-build';
const LABEL = process.argv[3] || BUILD;
const B = path.join(REPO, BUILD);

const { SCRIPT } = require(path.join(B, 'script-data.js'));
const { splitSentences } = require(path.join(B, 'easing.js'));
const { buildTimeline } = require(path.join(B, 'timeline.js'));
const { drawFrame } = require(path.join(B, 'director.js'));

function estWords(text) {
  const words = text.split(/\s+/).filter(Boolean);
  const out = []; let t = 0;
  for (const w of words) { const d = Math.min(650, 180 + w.length * 38); out.push({ t: Math.round(t), d: Math.round(d), w }); t += d + 45; }
  return { words: out, durMs: Math.round(t) };
}
const manifest = { lines: {} };
SCRIPT.forEach((ch, ci) => ch.beats.forEach((beat, bi) =>
  splitSentences(beat.vo).forEach((text, si) => {
    const { words, durMs } = estWords(text);
    manifest.lines[`${ci}-${bi}-${si}`] = { key: 's', durationMs: durMs, words };
  })));
const tl = buildTimeline(manifest, 30);
const OPTS = { captions: 'karaoke', channelName: 'Beyond the Spread', nextVideoTitle: 'X', watermark: true, progressBar: true };

// 24 sample frames spread across the whole film (every chapter, host/data/statement mix)
const totalS = tl.durationMs / 1000;
const picks = [];
for (let k = 0; k < 24; k++) picks.push(Math.round(((k + 0.5) / 24) * totalS * 1000));

const canvas = createCanvas(1920, 1080);
const ctx = canvas.getContext('2d');
// warm-up (font caches, grain tiles)
drawFrame(ctx, tl, picks[0], OPTS);
let worst = 0, sum = 0;
const t0 = Date.now();
for (const ms of picks) {
  const a = Date.now();
  drawFrame(ctx, tl, ms, OPTS);
  const d = Date.now() - a;
  sum += d; if (d > worst) worst = d;
}
const n = picks.length;
const avg = sum / n;
const perFrameS = avg / 1000;
console.log(`${LABEL}: avg ${avg.toFixed(0)} ms/frame over ${n} frames · worst ${worst} ms`);
console.log(`  full 49,758-frame render ≈ ${(49758 * perFrameS / 3600).toFixed(1)} h (repo baseline ~0.7 s/f ≈ 9.7 h; Kaggle CPU session cap 12 h)`);
