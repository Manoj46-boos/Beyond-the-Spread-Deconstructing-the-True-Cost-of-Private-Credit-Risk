// probe-sub.mjs — why is the statement sub missing on c1-not-contradiction?
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { createCanvas, registerFont } from 'canvas';
const require = createRequire(import.meta.url);
const REPO = '/home/z/my-project/work/repo';
const BUILD = path.join(REPO, '.render-check-build');
for (const [f, family, weight] of [
  ['Inter-400.ttf', 'Inter', 400], ['Inter-600.ttf', 'Inter', 600], ['Inter-700.ttf', 'Inter', 700],
  ['Fraunces-400.ttf', 'Fraunces', 400], ['Fraunces-600.ttf', 'Fraunces', 600], ['Fraunces-700.ttf', 'Fraunces', 700],
]) registerFont(path.join(REPO, 'public', 'fonts', f), { family, weight: String(weight) });
globalThis.document = { createElement: (tag) => createCanvas(192, 192) };
globalThis.OffscreenCanvas = class { constructor(w, h) { return createCanvas(w, h); } };

// monkey-patch drawStatementSubFixed to log its inputs
const pf = require(path.join(BUILD, 'upgrade-payoff-fix.js'));
const orig = pf.drawStatementSubFixed;
pf.drawStatementSubFixed = function (ctx, W, H, t, sub, hostBodyLeft, hasPayoff) {
  console.log('SUB call:', JSON.stringify({ t, sub: sub?.slice(0, 40), hostBodyLeft, hasPayoff }));
  return orig(ctx, W, H, t, sub, hostBodyLeft, hasPayoff);
};

const { SCRIPT } = require(path.join(BUILD, 'script-data.js'));
const { splitSentences } = require(path.join(BUILD, 'easing.js'));
const { buildTimeline } = require(path.join(BUILD, 'timeline.js'));
const { drawFrame } = require(path.join(BUILD, 'director.js'));
const estWords = (text) => {
  const words = text.split(/\s+/).filter(Boolean);
  const out = []; let t = 0;
  for (const w of words) { const d = Math.min(650, 180 + w.length * 38); out.push({ t: Math.round(t), d: Math.round(d), w }); t += d + 45; }
  return { words: out, durMs: Math.round(t) };
};
const manifest = { lines: {} };
SCRIPT.forEach((chapter, ci) => chapter.beats.forEach((beat, bi) => {
  splitSentences(beat.vo).forEach((text, si) => {
    const { words, durMs } = estWords(text);
    manifest.lines[`${ci}-${bi}-${si}`] = { key: `syn-${ci}-${bi}-${si}`, durationMs: durMs, words };
  });
}));
const tl = buildTimeline(manifest, 30);
const cv = createCanvas(1920, 1080);
const ctx = cv.getContext('2d');
const oft = ctx.fillText.bind(ctx);
ctx.fillText = function (t2, x, y) {
  if (y > 560 && y < 780) console.log('TXT:', 'fillText:', JSON.stringify(String(t2).slice(0, 40)), 'at', Math.round(x), Math.round(y));
  return oft(t2, x, y); // logged
};
drawFrame(ctx, tl, 1452561, { captions: 'karaoke', channelName: 'Beyond the Spread', nextVideoTitle: 'X', watermark: true, progressBar: true });
fs.writeFileSync('/tmp/render/probe-sub.png', cv.toBuffer('image/png'));
console.log('done');
