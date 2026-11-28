// C/D-domain evidence renderer — stills and 12fps full-frame bursts.
// Usage: node tools/cd-evidence.mjs still <ms> <name>
//        node tools/cd-evidence.mjs burst <ms> <name>   (10 frames @83ms)
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createCanvas, registerFont } from 'canvas';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, '.render-check-build');
const MODE = process.argv[2] ?? 'still';
const AT = Number(process.argv[3] ?? 0);
const NAME = process.argv[4] ?? 'frame';
const PHASE = process.argv[5] ?? 'before';
const OUT = `/home/z/my-project/repo_work/frames_cd_${PHASE}`;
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

const frame = createCanvas(1920, 1080);
const fctx = frame.getContext('2d');

if (MODE === 'still') {
  drawFrame(fctx, tl, AT, OPTS);
  const out = path.join(OUT, `${PHASE.toUpperCase()}_${NAME}.png`);
  fs.writeFileSync(out, frame.toBuffer('image/png'));
  console.log(out);
} else {
  // 10 frames @83ms (12fps), tiled 5x2 at 560px wide — the report's burst
  const N = 10, STEP = 83;
  const cw = 560, chh = 315;
  const sheet = createCanvas(cw * 5 + 60, chh * 2 + 70);
  const ctx = sheet.getContext('2d');
  ctx.fillStyle = '#0B1220';
  ctx.fillRect(0, 0, sheet.width, sheet.height);
  ctx.fillStyle = '#F0E8D0';
  ctx.font = '700 24px Inter';
  ctx.fillText(`BURST — ${N} frames @${STEP}ms (12fps) — around t=${AT}ms`, 14, 30);
  for (let i = 0; i < N; i++) {
    drawFrame(fctx, tl, AT + i * STEP, OPTS);
    const col = i % 5, row = Math.floor(i / 5);
    ctx.drawImage(frame, 0, 0, 1920, 1080, 10 + col * (cw + 10), 44 + row * (chh + 10), cw, chh);
  }
  const out = path.join(OUT, `${PHASE.toUpperCase()}_${NAME}.png`);
  fs.writeFileSync(out, sheet.toBuffer('image/png'));
  console.log(out);
}
