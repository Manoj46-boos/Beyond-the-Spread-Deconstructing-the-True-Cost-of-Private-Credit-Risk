#!/usr/bin/env node
/**
 * thumbnail.mjs — U9/F-20 (Visual Quality Review): a DESIGNED thumbnail,
 * not a raw frame. The committed public/thumbnail.png was a mid-film film
 * frame with a baked-in caption pill and progress rail — packaging that
 * undersells the channel's strongest asset (the marble banker).
 *
 * Composition (the report's spec): the host LARGE on the left third (a
 * close-up register the film never prints), the film's sharpest number
 * ("9.2%") as the right-third hero in Fraunces, one 3-word kicker ("THE
 * GATE CLOSED") over a gold rule, a 2-stop navy scrim behind the text —
 * caption pill, room rail and progress bar are all OUT (packaging, not
 * film). 1280×720 with a 1920×1080 design grid.
 *
 * Usage: node tools/thumbnail.mjs [--out public/thumbnail.png]
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, '.render-check-build');
const OUT = path.resolve(process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : path.join(REPO, 'public', 'thumbnail.png'));

// one-time engine compile (visual modules only, same list as tools/preview.mjs)
if (!fs.existsSync(path.join(BUILD, 'director.js'))) {
  const files = [
    'theme', 'easing', 'collision', 'composition', 'stage', 'effects', 'particles',
    'perception', 'stickman', 'stickman-v2', 'charts', 'textfx', 'scene-context',
    'scene-props', 'scale-law', 'pivots', 'analytics', 'script-data', 'timeline',
    'scenes-credit', 'scenes-text', 'director',
  ].map((f) => path.join(REPO, 'src/lib/engine', f + '.ts'));
  execFileSync('node_modules/.bin/tsc', [...files, '--outDir', BUILD, '--module', 'commonjs',
    '--moduleResolution', 'node', '--target', 'es2022', '--skipLibCheck',
    '--esModuleInterop', '--resolveJsonModule'], { stdio: 'inherit', cwd: REPO });
}
const { createCanvas, registerFont } = require('canvas');
for (const [f, family, weight] of [
  ['Inter-400.ttf', 'Inter', 400], ['Inter-600.ttf', 'Inter', 600], ['Inter-700.ttf', 'Inter', 700],
  ['Inter-800.ttf', 'Inter', 800],
  ['Fraunces-400.ttf', 'Fraunces', 400], ['Fraunces-600.ttf', 'Fraunces', 600], ['Fraunces-700.ttf', 'Fraunces', 700],
]) {
  const p = path.join(REPO, 'public', 'fonts', f);
  if (fs.existsSync(p)) registerFont(p, { family, weight: String(weight) });
}
globalThis.document = { createElement: (tag) => createCanvas(192, 192) };
globalThis.OffscreenCanvas = class { constructor(w, h) { return createCanvas(w, h); } };

const { POSES } = require(path.join(BUILD, 'stickman.js'));
const { drawStickmanV2 } = require(path.join(BUILD, 'stickman-v2.js'));

const W = 1920, H = 1080;
const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');
ctx.imageSmoothingQuality = 'high';

// ── the MIDNIGHT VAULT ground ── deep navy, never black
const g = ctx.createLinearGradient(0, 0, W, H);
g.addColorStop(0, '#0B1326');
g.addColorStop(0.62, '#12203C');
g.addColorStop(1, '#0D1526');
ctx.fillStyle = g;
ctx.fillRect(0, 0, W, H);
// the key light — a champagne wash from the upper right (the film's look)
const kg = ctx.createRadialGradient(W * 0.78, H * 0.18, 60, W * 0.78, H * 0.18, W * 0.6);
kg.addColorStop(0, 'rgba(201,168,76,0.22)');
kg.addColorStop(1, 'rgba(201,168,76,0)');
ctx.fillStyle = kg;
ctx.fillRect(0, 0, W, H);
// floor line + vignette framing
ctx.strokeStyle = 'rgba(255,255,255,0.10)';
ctx.lineWidth = 3;
ctx.beginPath();
ctx.moveTo(0, H * 0.72);
ctx.lineTo(W, H * 0.72);
ctx.stroke();
const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
vg.addColorStop(0, 'rgba(0,0,0,0)');
vg.addColorStop(1, 'rgba(4,8,18,0.55)');
ctx.fillStyle = vg;
ctx.fillRect(0, 0, W, H);

// ── the marble banker — hero close-up, left third ──
ctx.save();
const glow = ctx.createRadialGradient(470, 560, 80, 470, 560, 560);
glow.addColorStop(0, 'rgba(201,168,76,0.16)');
glow.addColorStop(1, 'rgba(201,168,76,0)');
ctx.fillStyle = glow;
ctx.fillRect(0, 0, 1100, H);
drawStickmanV2(ctx, 470, 950, 4.4, 0.6, {
  pose: POSES.present,
  hostBody: true,
  shadow: 0.9,
  talk: 0,
});
ctx.restore();

// ── the text stack — right third, over a navy scrim ──
const scrim = ctx.createLinearGradient(W * 0.42, 0, W, 0);
scrim.addColorStop(0, 'rgba(11,19,38,0)');
scrim.addColorStop(0.45, 'rgba(11,19,38,0.78)');
scrim.addColorStop(1, 'rgba(11,19,38,0.92)');
ctx.fillStyle = scrim;
ctx.fillRect(W * 0.42, 0, W * 0.58, H);

ctx.textAlign = 'left';
ctx.fillStyle = '#C9A84C';
ctx.font = '800 66px Inter, sans-serif';
ctx.fillText('THE GATE CLOSED', 1065, 268);
// the gold rule under the kicker
ctx.fillStyle = '#C9A84C';
ctx.fillRect(1067, 300, 560, 7);

ctx.fillStyle = '#F2EFE6';
ctx.font = '700 300px Fraunces, serif';
ctx.fillText('9.2%', 1058, 610);

ctx.fillStyle = 'rgba(242,239,230,0.85)';
ctx.font = '600 46px Inter, sans-serif';
ctx.fillText('the yield that froze', 1067, 712);
ctx.fillStyle = 'rgba(242,239,230,0.62)';
ctx.font = '400 40px Inter, sans-serif';
ctx.fillText('private credit · 2026', 1067, 776);

// frame 0 of the composition → 1280×720
const thumb = createCanvas(1280, 720);
const tctx = thumb.getContext('2d');
tctx.imageSmoothingQuality = 'high';
tctx.drawImage(canvas, 0, 0, 1280, 720);
fs.writeFileSync(OUT, thumb.toBuffer('image/png'));
console.log(`thumbnail: wrote ${OUT} (1280×720) — designed composition: host left, 9.2% hero right, kicker over the gold rule`);
