#!/usr/bin/env node
/**
 * check-motion.mjs — F-AD-1 / F-USER-2 / U-1: THE MOTION-FLOOR GATE.
 *
 * Measures the film exactly as the review did: render pairs of frames 1s
 * apart across the whole film (sampled), compute the mean absolute
 * luminance difference, and fail when a sampled pair shows a "parked
 * frame" (diff < 0.4%) — the repetition defect the review measured at
 * 60-80% of sampled holds.
 *
 * Pass law (the rubric): >= 80% of sampled 1s pairs show visible change.
 * Usage: node tools/check-motion.mjs [--sample 10] [--threshold 0.004]
 */
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, '.render-check-build');
const argv = process.argv.slice(2);
const argOf = (name, def) => {
  const i = argv.indexOf(name);
  return i >= 0 ? Number(argv[i + 1]) : def;
};
const SAMPLE_S = argOf('--sample', 10);
const THRESH = argOf('--threshold', 0.004);

const { createCanvas, registerFont } = require('canvas');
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
  const out = [];
  let t = 0;
  for (const w of words) {
    const d = Math.min(650, 180 + w.length * 38);
    out.push({ t: Math.round(t), d: Math.round(d), w });
    t += d + 45;
  }
  return { words: out, durMs: Math.round(t) };
}
const manifest = { lines: {} };
SCRIPT.forEach((chapter, ci) => {
  chapter.beats.forEach((beat, bi) => {
    splitSentences(beat.vo).forEach((text, si) => {
      const { words, durMs } = estWords(text);
      manifest.lines[`${ci}-${bi}-${si}`] = { key: `syn-${ci}-${bi}-${si}`, durationMs: durMs, words };
    });
  });
});
const FPS = 30;
const tl = buildTimeline(manifest, FPS);
const W = 960, H = 540; // half-res is plenty for a 0.4% luminance gate
const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d', { willReadFrequently: true });
const OPTS = { captions: 'karaoke', channelName: 'Beyond the Spread', watermark: true, progressBar: true };

function lumAt(tMs) {
  ctx.clearRect(0, 0, W, H);
  drawFrame(ctx, tl, Math.round(tMs), OPTS);
  const d = ctx.getImageData(0, 0, W, H).data;
  let sum = 0, n = 0;
  for (let i = 0; i < d.length; i += 32) { // every 8th pixel, 4 channels
    sum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    n++;
  }
  return { sum: sum / n, buf: d };
}
function diffPct(a, b) {
  let s = 0, n = 0;
  for (let i = 0; i < a.length; i += 32) {
    const la = 0.299 * a[i] + 0.587 * a[i + 1] + 0.114 * a[i + 2];
    const lb = 0.299 * b[i] + 0.587 * b[i + 1] + 0.114 * b[i + 2];
    s += Math.abs(la - lb);
    n++;
  }
  return s / n / 255;
}

const totalS = tl.durationMs / 1000;
const pairs = [];
const worst = [];
let parked = 0;
for (let tS = 1; tS < totalS - 1; tS += SAMPLE_S) {
  const a = lumAt(tS * 1000);
  const b = lumAt((tS + 1) * 1000);
  const d = diffPct(a.buf, b.buf);
  pairs.push(d);
  if (d < THRESH) { parked++; worst.push({ tS, d }); }
}
const pct = (100 * parked / Math.max(1, pairs.length)).toFixed(1);
console.log(`motion-floor: ${pairs.length} sampled 1s pairs · threshold ${(THRESH * 100).toFixed(1)}% · parked ${parked} (${pct}%)`);
if (worst.length) {
  console.log('worst windows (t in s, diff %):');
  worst.slice(0, 12).forEach((w) => console.log(`  ${Math.floor(w.tS / 60)}:${String(Math.floor(w.tS % 60)).padStart(2, '0')}  ${(w.d * 100).toFixed(2)}%`));
}
const passRatio = 1 - parked / Math.max(1, pairs.length);
if (passRatio >= 0.8) {
  console.log(`motion-floor: PASS — ${(passRatio * 100).toFixed(1)}% of sampled pairs show visible change (>= 80% required)`);
  process.exit(0);
}
console.log(`motion-floor: FAIL — only ${(passRatio * 100).toFixed(1)}% of sampled pairs show visible change (>= 80% required)`);
process.exit(1);
