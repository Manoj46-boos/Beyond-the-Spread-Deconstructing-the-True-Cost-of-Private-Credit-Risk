import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createCanvas, registerFont } from 'canvas';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, '.render-check-build');

for (const [f, family, weight] of [
  ['Inter-400.ttf','Inter',400],['Inter-600.ttf','Inter',600],['Inter-700.ttf','Inter',700],
  ['Fraunces-400.ttf','Fraunces',400],['Fraunces-600.ttf','Fraunces',600],['Fraunces-700.ttf','Fraunces',700],
]) registerFont(path.join(REPO, 'public', 'fonts', f), { family, weight: String(weight) });

globalThis.document = { createElement: () => createCanvas(192,192) };
globalThis.OffscreenCanvas = class { constructor(w,h){ return createCanvas(w,h); } };

const out = process.argv[process.argv.indexOf('--out') + 1] || '/tmp/walk-strip.png';
const at = Number(process.argv[process.argv.indexOf('--at') + 1] || 1560000);

const { SCRIPT } = require(path.join(BUILD, 'script-data.js'));
const { splitSentences } = require(path.join(BUILD, 'easing.js'));
const { buildTimeline } = require(path.join(BUILD, 'timeline.js'));
const { drawFrame } = require(path.join(BUILD, 'director.js'));

function estWords(text){
  const words = text.split(/\s+/).filter(Boolean);
  const out = []; let t = 0;
  for (const w of words){
    const d = Math.min(650, 180 + w.length * 38);
    out.push({ t: Math.round(t), d: Math.round(d), w });
    t += d + 45;
  }
  return { words: out, durMs: Math.round(t) };
}
const manifest = { lines: {} };
SCRIPT.forEach((ch,ci)=>{
  ch.beats.forEach((b,bi)=>{
    splitSentences(b.vo).forEach((text,si)=>{
      const { words, durMs } = estWords(text);
      manifest.lines[`${ci}-${bi}-${si}`] = { key:`s-${ci}-${bi}-${si}`, durationMs: durMs, words };
    });
  });
});
const tl = buildTimeline(manifest, 30);
const OPTS = { captions: 'karaoke', channelName: 'The Data Desk',
  nextVideoTitle: 'The 7 Companies That ARE the Market',
  watermark: true, progressBar: true };

// 13 frames, 100ms apart, cropped to the walk lane (x 480..1440, y 240..1010)
const N = 13, STEP = 100;
const cw = 640, chh = 530;
const canvas = createCanvas(cw * 4 + 50, chh * 4 + 60);
const ctx = canvas.getContext('2d');
ctx.fillStyle = '#0B1220';
ctx.fillRect(0, 0, canvas.width, canvas.height);
ctx.fillStyle = '#F0E8D0';
ctx.font = '700 26px Inter';
ctx.fillText(`WALK STRIP — 13 frames @100ms — around t=${at}ms`, 14, 32);
const frame = createCanvas(1920, 1080);
const fctx = frame.getContext('2d');
fctx.imageSmoothingQuality = 'high';
for (let i = 0; i < N; i++) {
  drawFrame(fctx, tl, at + i * STEP, OPTS);
  const col = i % 4, row = Math.floor(i / 4);
  ctx.drawImage(frame, 480, 240, 960, 770, 14 + col * (cw + 6), 48 + row * (chh + 6), cw, chh);
}
fs.writeFileSync(out, canvas.toBuffer('image/png'));
console.log('saved', out);
