/**
 * ba-render.mjs — BEFORE/AFTER evidence harness (audit F-01..F-18 / U-01..U-12).
 * Renders the fixed evidence manifest through drawFrame() using either the
 * pre-edit build (.render-check-build-before) or the current build
 * (.render-check-build), writing BEFORE_<id>_<scene>.png / AFTER_<id>_<scene>.png
 * pairs to /home/z/my-project/download/evidence-pairs/.
 *
 * Usage: node tools/ba-render.mjs --build .render-check-build-before --tag BEFORE
 *        node tools/ba-render.mjs --build .render-check-build --tag AFTER
 *        node tools/ba-render.mjs --build .render-check-build --tag AFTER --strip coldopen
 */
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createCanvas, registerFont } from 'canvas';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = '/home/z/my-project/download/evidence-pairs';
fs.mkdirSync(OUT, { recursive: true });

function arg(name, def) { const i = process.argv.indexOf('--' + name); return i >= 0 ? process.argv[i + 1] : def; }
const BUILD = path.join(REPO, arg('build', '.render-check-build'));
const TAG = arg('tag', 'BEFORE');
const STRIP = arg('strip', '');

const FONTS = [
  ['Inter-400.ttf', 'Inter', 400], ['Inter-600.ttf', 'Inter', 600], ['Inter-700.ttf', 'Inter', 700],
  ['Fraunces-400.ttf', 'Fraunces', 400], ['Fraunces-600.ttf', 'Fraunces', 600], ['Fraunces-700.ttf', 'Fraunces', 700],
];
for (const [f, family, weight] of FONTS) registerFont(path.join(REPO, 'public', 'fonts', f), { family, weight: String(weight) });
globalThis.document = { createElement: () => createCanvas(192, 192) };
globalThis.OffscreenCanvas = class { constructor(w, h) { return createCanvas(w, h); } };

const { SCRIPT } = require(path.join(BUILD, 'script-data.js'));
const { splitSentences } = require(path.join(BUILD, 'easing.js'));
const { buildTimeline } = require(path.join(BUILD, 'timeline.js'));
const { drawFrame } = require(path.join(BUILD, 'director.js'));

// synthetic manifest — identical to tools/preview.mjs and the audit timeline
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
console.log(`timeline ${(tl.durationMs / 60000).toFixed(1)}min beats=${tl.beats.length} build=${path.basename(BUILD)}`);

// ── the fixed evidence manifest (id, scene, seconds) ──
const PAIRS = [
  ['F01a', 'c1-not-contradiction', 28], ['F01b', 'c7-break4', 1008],
  ['F02a', 'c2-investor', 208], ['F02b', 'c8-outcomes', 1055],
  ['F02c', 'c9-fsb', 1191], ['F02d', 'c10-matter', 1396],
  ['F03a', 'c7-firstbrands', 899], ['F03b', 'c7-tricolor', 934],
  ['F04a', 'c1-letter', 2.5], ['F04b', 'c1-letter', 7],
  ['F05a', 'c2-host2', 223], ['F05b', 'c3-host', 293], ['F05c', 'c4-host', 481], ['F05d', 'c7-host2', 969],
  ['F06a', 'c4-question', 561], ['F06b', 'c8-break5', 1146],
  ['F07', 'c4-distinction', 405],
  ['F08', 'c11-check', 1452.8],
  ['F09', 'c4-question', 557.3],
  ['F10a', 'ch7-entry', 872.3], ['F10b', 'ch3-entry', 245.2],
  ['F11', 'c4-question', 557.6],
  ['F12', 'c1-not-contradiction', 28],
  ['F13a', 'c1-chain', 75], ['F13b', 'c11-final', 1556],
  ['F14', 'c1-letter', 7],
  ['F15a', 'c3-seesaw', 363.5], ['F15b', 'c3-seesaw', 371],
  ['F16a', 'c3-score', 343], ['F16b', 'c6-leverage', 793], ['F16c', 'c10-columns', 1314],
  ['F17a', 'c5-host', 612], ['F17b', 'c9-vl', 1158],
  ['F18a', 'c6-pik', 835], ['F18b', 'c6-host2', 819],
  ['U09a', 'c8-wall', 1030], ['U10', 'c11-save', 1616], ['U11a', 'c8-host', 1089],
  ['U11b', 'c2-scope', 162], ['U11c', 'c5-host2', 676],
];

const canvas = createCanvas(1920, 1080);
const ctx = canvas.getContext('2d');
let n = 0;
if (!STRIP) {
  for (const [id, key, sec] of PAIRS) {
    const ms = sec * 1000;
    drawFrame(ctx, tl, ms, OPTS);
    fs.writeFileSync(path.join(OUT, `${TAG}_${id}_${key}.png`), canvas.toBuffer('image/png'));
    n++;
  }
  console.log(`${TAG}: ${n} frames -> ${OUT}`);
} else {
  const STRIPS = {
    coldopen: ['F04-strip', 0.5, 10, 6],
    seam: ['F08-strip', 1448.6, 1450.2, 10],
    seesaw: ['F15-strip', 361.5, 373, 6],
  };
  const [name, s0, s1, fps] = STRIPS[STRIP];
  for (let t = s0 * 1000; t < s1 * 1000; t += 1000 / fps) {
    drawFrame(ctx, tl, Math.round(t), OPTS);
    fs.writeFileSync(path.join(OUT, `${TAG}_${name}_${String(Math.round(t)).padStart(7, '0')}.png`), canvas.toBuffer('image/png'));
    n++;
  }
  console.log(`${TAG}: ${n} strip frames (${STRIP}) -> ${OUT}`);
}
