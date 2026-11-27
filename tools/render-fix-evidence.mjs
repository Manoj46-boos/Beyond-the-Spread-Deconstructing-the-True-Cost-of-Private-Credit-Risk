// Render BEFORE/AFTER evidence frames for fixes A1-A5.
// Usage: node tools/render-fix-evidence.mjs before|after
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createCanvas, registerFont } from 'canvas';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, '.render-check-build');
const PHASE = process.argv[2] ?? 'before';
const OUT = `/home/z/my-project/repo_work/frames_${PHASE}`;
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

function estWords(text) {
  const words = text.split(/\s+/).filter(Boolean);
  const out = []; let t = 0;
  for (const w of words) { const d = Math.min(650, 180 + w.length * 38); out.push({ t: Math.round(t), d: Math.round(d), w }); t += d + 45; }
  return { words: out, durMs: Math.round(t) };
}
const manifest = { lines: {} };
SCRIPT.forEach((chapter, ci) => {
  chapter.beats.forEach((beat, bi) => {
    splitSentences(beat.vo).forEach((text, si) => {
      const { words, durMs } = estWords(text);
      manifest.lines[`${ci}-${bi}-${si}`] = { key: `s-${ci}-${bi}-${si}`, durationMs: durMs, words };
    });
  });
});
const tl = buildTimeline(manifest, 30);
const OPTS = {
  captions: 'karaoke', channelName: 'Beyond the Spread',
  nextVideoTitle: 'The Five Questions Behind Every Yield', watermark: true, progressBar: true,
};

const W = 1920, H = 1080;
const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');
ctx.imageSmoothingQuality = 'high';

// [fixId, name, seconds] — canonical evidence times
const SHOTS = [
  ['A1', 'host_empty_stage', 53],
  ['A2', 'coldopen_numeral', 7],
  ['A3', 'comment_prompt', 1598],
  ['A4', 'bigtext_underline', 28],
  ['A5', 'endscreen_point', 1636],
  ['A5b', 'endscreen_early', 1632],
  ['A5c', 'endscreen_late', 1640],
];

for (const [fix, name, sec] of SHOTS) {
  drawFrame(ctx, tl, Math.round(sec * 1000), OPTS);
  const out = path.join(OUT, `${PHASE.toUpperCase()}_${fix}_${name}.png`);
  fs.writeFileSync(out, canvas.toBuffer('image/png'));
  console.log(out);
}
console.log(`${PHASE} done`);
