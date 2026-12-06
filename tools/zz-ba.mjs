/**
 * zz-ba.mjs — BEFORE/AFTER evidence renderer.
 * MODE=before|after node tools/zz-ba.mjs
 * Renders one frame per rubric ID at the audited timestamp, named
 * BEFORE_<ID>_<scene>.png / AFTER_<ID>_<scene>.png in download/evidence-ba/.
 * Same build/OPTS as scripts/kaggle-render.mjs.
 */
import path from 'node:path';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createCanvas, registerFont } from 'canvas';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, '.render-check-build');
const MODE = process.env.MODE ?? 'before';
const OUT = '/home/z/my-project/download/evidence-ba';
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
  captions: 'karaoke',
  channelName: 'Beyond the Spread',
  nextVideoTitle: 'The Five Questions Behind Every Yield',
  watermark: true,
  progressBar: true,
};

// [id, scene, seconds] — one entry per rubric ID (IDs sharing a frame repeat it)
const SHOTS = process.env.SHOTS ? JSON.parse(process.env.SHOTS) : [
  ['F10', 'ch1-coldopen-face', 1.0],
  ['F11', 'ch1-letter-gate-lift', 5.0],
  ['F12', 'ch1-gate-numeral-contact', 5.0],
  ['F01', 'ch1-distribution-title-clip', 19.0],
  ['F10b', 'ch1-distribution-host-cut', 19.0],
  ['F12b', 'ch1-distribution-numeral-contact', 19.0],
  ['F04a', 'ch1-statCards-no-host', 40.0],
  ['F08', 'ch2-bigText-line2-clip', 150.0],
  ['F13a', 'ch2-host-ghost-panes', 123.5],
  ['F04b', 'ch3-loanTicket-void', 245.0],
  ['F03', 'ch3-upstream-static-pose', 310.0],
  ['F18', 'ch3-seesaw-empty-plank', 365.0],
  ['F15', 'ch3-breakpoint-typo', 395.0],
  ['F04c', 'ch4-defaultGrid-no-host', 425.0],
  ['F04d', 'ch4-defaultMix-no-host', 500.0],
  ['F16', 'ch5-waterfall-risk-chips', 620.0],
  ['F17', 'ch5-waterfall-briefcase-float', 620.0],
  ['F04e', 'ch6-covenantClock-sparse', 700.0],
  ['F19', 'ch6-covenantClock-one-lane', 700.0],
  ['F04f', 'ch6-covLite-no-host', 760.0],
  ['F04g', 'ch6-leverage-no-host', 790.0],
  ['F21', 'ch6-pikToggle-coins', 830.0],
  ['F09', 'ch7-fraudDocs-small-rig-outfit', 910.0],
  ['F05', 'ch7-chipsRow-truncation', 990.0],
  ['F07', 'ch7-chipsRow-universe-label', 990.0],
  ['F04h', 'ch8-maturityWall-no-host', 1025.0],
  ['F04i', 'ch9-valueLiquidity-no-host', 1160.0],
  ['F04j', 'ch10-returnColumns-sparse', 1315.0],
  ['F20', 'ch11-checklist-empty-card', 1450.0],
  ['F02', 'ch11-checklist-entry-replay', 1462.0],
  ['F06', 'ch11-comment-card-ellipsis', 1615.0],
  ['F12c', 'ch11-endScreen-grip-smear', 1642.0],
];

const canvas = createCanvas(1920, 1080);
const ctx = canvas.getContext('2d');
ctx.imageSmoothingQuality = 'high';

const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
const t0 = Date.now();
for (let i = 0; i < SHOTS.length; i++) {
  const [id, scene, sec] = SHOTS[i];
  if (only && !only.includes(id)) continue;
  drawFrame(ctx, tl, Math.round(sec * 1000), OPTS);
  fs.writeFileSync(path.join(OUT, `${MODE === 'before' ? 'BEFORE' : 'AFTER'}_${id}_${scene}.png`), canvas.toBuffer('image/png'));
  console.log(`${MODE} ${id} @${sec}s  (${((i + 1) / ((Date.now() - t0) / 1000)).toFixed(1)} fps)`);
}

// motion clips
const CLIPS = process.env.CLIPS ? JSON.parse(process.env.CLIPS) : [];
for (const [name, start, end] of CLIPS) {
  const outPath = path.join(OUT, `${MODE === 'before' ? 'BEFORE' : 'AFTER'}_${name}.mp4`);
  const ff = spawn('ffmpeg', ['-y', '-f', 'image2pipe', '-framerate', '30', '-i', '-',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-pix_fmt', 'yuv420p', outPath],
    { stdio: ['pipe', 'inherit', 'inherit'] });
  for (let fms = start * 1000; fms < end * 1000; fms += 1000 / 30) {
    drawFrame(ctx, tl, Math.round(fms), OPTS);
    ff.stdin.write(canvas.toBuffer('image/png'));
  }
  ff.stdin.end();
  await new Promise((r) => ff.on('close', r));
  console.log(`${MODE} clip ${name} done`);
}
console.log('timeline', (tl.durationMs / 60000).toFixed(2), 'min');
