/**
 * smoke-render.mjs — full-timeline smoke pass: draws EVERY second of the
 * 27.6-minute film through drawFrame() with the edited build, collecting
 * per-scene render errors and guard violations. Proves the whole timeline
 * renders end-to-end (every beat, chapter card, seam and the end screen)
 * with zero scene failures before push.
 */
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createCanvas, registerFont } from 'canvas';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const B = path.join(REPO, '.render-check-build');
const FONTS = [
  ['Inter-400.ttf', 'Inter', 400], ['Inter-600.ttf', 'Inter', 600], ['Inter-700.ttf', 'Inter', 700],
  ['Fraunces-400.ttf', 'Fraunces', 400], ['Fraunces-600.ttf', 'Fraunces', 600], ['Fraunces-700.ttf', 'Fraunces', 700],
];
for (const [f, family, weight] of FONTS) registerFont(path.join(REPO, 'public', 'fonts', f), { family, weight: String(weight) });
globalThis.document = { createElement: () => createCanvas(192, 192) };
globalThis.OffscreenCanvas = class { constructor(w, h) { return createCanvas(w, h); } };

const { SCRIPT } = require(path.join(B, 'script-data.js'));
const { splitSentences } = require(path.join(B, 'easing.js'));
const { buildTimeline } = require(path.join(B, 'timeline.js'));
const { drawFrame, sceneRenderErrors } = require(path.join(B, 'director.js'));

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

const canvas = createCanvas(1920, 1080);
const ctx = canvas.getContext('2d');
const errors = {};
let frames = 0;
const STRIDE_MS = 1000;
const t0 = Date.now();
for (let ms = 0; ms < tl.durationMs; ms += STRIDE_MS) {
  try {
    drawFrame(ctx, tl, ms, OPTS);
  } catch (e) {
    const key = `${Math.floor(ms / 60000)}:${((ms % 60000) / 1000).toFixed(0)}`;
    errors[key] = String(e && e.message || e).slice(0, 160);
  }
  frames++;
  if (frames % 300 === 0) console.log(`  …${(ms / 60000).toFixed(1)} min drawn`);
}
const elapsed = ((Date.now() - t0) / 1000).toFixed(0);
console.log(`smoke pass: ${frames} frames (1 s stride over ${(tl.durationMs / 60000).toFixed(1)} min) in ${elapsed}s`);
const errKeys = Object.keys(errors);
console.log(`scene errors thrown: ${errKeys.length}`);
for (const k of errKeys.slice(0, 12)) console.log(`  ${k}: ${errors[k]}`);
console.log(`director sceneRenderErrors registry: ${sceneRenderErrors.length}`);
for (const e of sceneRenderErrors.slice(0, 12)) console.log(`  ${e.scene}: ${e.message.slice(0, 140)}`);
const lastFramePath = '/home/z/my-project/work/smoke-last.png';
fs.writeFileSync(lastFramePath, canvas.toBuffer('image/png'));
console.log('last frame written:', lastFramePath);
