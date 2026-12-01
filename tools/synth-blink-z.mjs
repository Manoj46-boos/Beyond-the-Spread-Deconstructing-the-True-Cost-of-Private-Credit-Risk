/**
 * synth-blink.mjs — U-02 evidence: the take() blink now closes (0.98 floor).
 * Draws a hero-scale face at dt=60 (open), dt=120 (closed), dt=300 (reopened)
 * from the REAL take() helper.
 */
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { createCanvas, registerFont } from 'canvas';

const REPO = '/home/z/my-project/repo_review/Beyond-the-Spread-Deconstructing-the-True-Cost-of-Private-Credit-Risk';
const BUILD = path.join(REPO, '.render-check-build');
const OUT = '/home/z/my-project/render_ba/synth';
const require = createRequire(import.meta.url);
for (const [f, family, weight] of [
  ['Inter-400.ttf', 'Inter', 400], ['Inter-600.ttf', 'Inter', 600], ['Inter-700.ttf', 'Inter', 700],
  ['Fraunces-400.ttf', 'Fraunces', 400], ['Fraunces-600.ttf', 'Fraunces', 600], ['Fraunces-700.ttf', 'Fraunces', 700],
]) registerFont(path.join(REPO, 'public', 'fonts', f), { family, weight: String(weight) });
globalThis.document = { createElement: () => createCanvas(192, 192) };
globalThis.OffscreenCanvas = class { constructor(w, h) { return createCanvas(w, h); } };

const { Stickman, take, POSES } = require(path.join(BUILD, 'stickman.js'));
const { drawStickmanV2 } = require(path.join(BUILD, 'stickman-v2.js'));

const W = 1680, H = 560;
const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');
ctx.imageSmoothingQuality = 'high';
const grad = ctx.createLinearGradient(0, 0, 0, H);
grad.addColorStop(0, '#0E1830'); grad.addColorStop(1, '#1C2C50');
ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);

const dts = [60, 120, 300];
dts.forEach((dt, i) => {
  const t0 = 1000;
  const pose = take({ ...POSES.idle, browRaise: 0.3 }, t0 + dt, t0);
  drawStickmanV2(ctx, 280 + i * 560, 540, 2.4, t0 + dt, {
    pose, alpha: 1, look: 0, gazeY: 0, shadow: 0.8, faceScale: 1.25,
  }, 91);
  // label the closure value
  ctx.fillStyle = '#F2EFE6';
  ctx.font = '600 26px Inter';
  ctx.textAlign = 'center';
  ctx.fillText(`dt=${dt}ms  blinkT=${pose.blinkT === undefined ? '—' : pose.blinkT.toFixed(2)}`, 280 + i * 560, 40);
});
fs.writeFileSync(path.join(OUT, 'SYNTH_U02_blink.png'), canvas.toBuffer('image/png'));
console.log('wrote SYNTH_U02_blink.png');
