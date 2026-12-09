/**
 * review-pairs.mjs — BEFORE/AFTER evidence for the Visual Quality Review
 * (report IDs F1-F20 / U1-U6, NOT the repo's internal audit IDs).
 * Same engine path as tools/preview.mjs: builds the synthetic-VO timeline,
 * renders exact timestamps through drawFrame(), writes
 * BEFORE_<id>_<scene>.png / AFTER_<id>_<scene>.png to
 * /home/z/my-project/download/before-after/  (strips: .png frame sequences).
 *
 * Usage: node tools/review-pairs.mjs --tag BEFORE
 *        node tools/review-pairs.mjs --tag AFTER
 *        node tools/review-pairs.mjs --tag AFTER --strip stamp|slotwalk
 */
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createCanvas, registerFont } from 'canvas';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = '/home/z/my-project/download/before-after';
fs.mkdirSync(OUT, { recursive: true });

function arg(name, def) { const i = process.argv.indexOf('--' + name); return i >= 0 ? process.argv[i + 1] : def; }
const TAG = arg('tag', 'BEFORE');
const STRIP = arg('strip', '');
const BUILD = arg('build', '.render-check-build');

const FONTS = [
  ['Inter-400.ttf', 'Inter', 400], ['Inter-600.ttf', 'Inter', 600], ['Inter-700.ttf', 'Inter', 700],
  ['Fraunces-400.ttf', 'Fraunces', 400], ['Fraunces-600.ttf', 'Fraunces', 600], ['Fraunces-700.ttf', 'Fraunces', 700],
];
for (const [f, family, weight] of FONTS) registerFont(path.join(REPO, 'public', 'fonts', f), { family, weight: String(weight) });
globalThis.document = { createElement: () => createCanvas(192, 192) };
globalThis.OffscreenCanvas = class { constructor(w, h) { return createCanvas(w, h); } };

const { SCRIPT } = require(path.join(REPO, BUILD, 'script-data.js'));
const { splitSentences } = require(path.join(REPO, BUILD, 'easing.js'));
const { buildTimeline } = require(path.join(REPO, BUILD, 'timeline.js'));
const { drawFrame } = require(path.join(REPO, BUILD, 'director.js'));

// synthetic manifest — identical to tools/preview.mjs (deterministic timeline)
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
const OPTS = { captions: 'karaoke', channelName: 'Beyond the Spread', nextVideoTitle: 'The Five Questions Behind Every Yield', watermark: true, progressBar: true };
console.log(`timeline ${(tl.durationMs / 60000).toFixed(1)}min beats=${tl.beats.length} tag=${TAG}`);

// ── the review manifest (report ID, label, seconds) ──
const PAIRS = [
  ['F01', 'c4-question-payoff', 557.2],   // CRITICAL payoff clip + dots overlap
  ['F02', 'c1-letter-stamp', 9.0],        // stamp label x note-chip collision
  ['F04', 'c11-best-5dot', 1597.0],       // 5-dot payoff degenerate
  ['F05', 'c1-not-contradiction', 28.0],  // statement bottom band empty
  ['F06', 'c11-check-ghost', 1458.0],     // checklist worksheet hold
  ['F07', 'c4-defaultmix', 505.0],        // mix crowding / thin bars
  ['F09', 'c3-upstream-continuation', 313.0], // slot host vanished
  ['F10', 'c7-firstbrands-prof', 918.0],  // prof 1.15 speck
  ['F13', 'c1-stamp-room', 60.0],         // room tone (pixel-measured too)
  ['F16', 'c9-vl-parked', 1157.0],        // parked host, secondary motion
  ['F17', 'c2-statcards-row', 133.0],     // card-row composition (mitigated)
  ['F18', 'c1-letter-distribution', 16.0],// hook beat two (no assigned fix)
  ['U5b', 'c2-bigtext-host', 148.0],      // statement host presence #2
  ['F14a', 'c5-room-set', 660.0],         // room variety A
  ['F14b', 'c9-room-set', 1253.0],        // room variety B
];

const STRIPS = {
  // F15 / U6.1 — the stamp arrival spring (snappy register) vs old single spring
  stamp: ['F15-stamp-settle', 57.15, 58.65, 30],
  // U2 — the slot host entrance: fades in standing (BEFORE) vs walks in once per group (AFTER)
  slotwalk: ['U2-slot-entrance', 299.6, 303.6, 12],
};

const canvas = createCanvas(1920, 1080);
const ctx = canvas.getContext('2d');
let n = 0;
if (!STRIP) {
  for (const [id, key, sec] of PAIRS) {
    const ms = Math.round(sec * 1000);
    drawFrame(ctx, tl, ms, OPTS);
    fs.writeFileSync(path.join(OUT, `${TAG}_${id}_${key}.png`), canvas.toBuffer('image/png'));
    n++;
  }
  console.log(`${TAG}: ${n} frames -> ${OUT}`);
} else {
  const [name, s0, s1, fps] = STRIPS[STRIP];
  for (let t = s0 * 1000; t < s1 * 1000; t += 1000 / fps) {
    drawFrame(ctx, tl, Math.round(t), OPTS);
    fs.writeFileSync(path.join(OUT, `${TAG}_${name}_${String(Math.round(t)).padStart(7, '0')}.png`), canvas.toBuffer('image/png'));
    n++;
  }
  console.log(`${TAG}: ${n} strip frames (${STRIP}) -> ${OUT}`);
}
