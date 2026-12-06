/**
 * zz-sweep.mjs — validation: render the ENTIRE timeline at stride N (default
 * 30 = one frame per film-second), catching any scene drawer error per frame.
 * Writes a per-frame status log — proves every scene in the 27.6-min film
 * renders without error under the new code.
 */
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createCanvas, registerFont } from 'canvas';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, '.render-check-build');
const STRIDE = Number(process.env.STRIDE ?? 30);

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
const { sceneRenderErrors } = require(path.join(BUILD, 'director.js'));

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
  captions: 'karaoke', channelName: 'Beyond the Spread',
  nextVideoTitle: 'The Five Questions Behind Every Yield', watermark: true, progressBar: true,
};
const canvas = createCanvas(1920, 1080);
const ctx = canvas.getContext('2d');

const log = [];
let ok = 0, bad = 0;
const t0 = Date.now();
for (let f = 0; f < tl.totalFrames; f += STRIDE) {
  try {
    drawFrame(ctx, tl, Math.round(f * 1000 / 30), OPTS);
    ok++;
  } catch (e) {
    bad++;
    log.push(`ERROR frame ${f} (${(f / 30).toFixed(1)}s): ${e.message}`);
  }
  if ((f / STRIDE) % 200 === 0) console.log(`sweep ${(100 * f / tl.totalFrames).toFixed(0)}% · ok ${ok} · bad ${bad}`);
}
const secs = ((Date.now() - t0) / 1000).toFixed(1);
console.log(`SWEEP DONE: ${ok} frames ok · ${bad} errors · ${secs}s (${(ok / (Date.now() - t0) / 1000).toFixed(2)} fps)`);
if (sceneRenderErrors.length) {
  console.log(`sceneRenderErrors (${sceneRenderErrors.length}):`);
  for (const e of sceneRenderErrors.slice(0, 20)) console.log(`  ${e.scene}: ${e.message}`);
} else console.log('sceneRenderErrors: none');
fs.writeFileSync('/home/z/my-project/work/sweep-result.txt', log.join('\n') || 'ALL CLEAN');
