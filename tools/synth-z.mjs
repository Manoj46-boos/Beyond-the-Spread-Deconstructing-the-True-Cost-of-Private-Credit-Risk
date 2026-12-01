/**
 * synth-charts.mjs — renders the latent chart systems (gauge, barRow) that no
 * film scene currently calls, so their fixes can be verified frame-by-frame.
 * Reuses the repo's compiled engine build (.render-check-build).
 */
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createCanvas, registerFont } from 'canvas';

const REPO = '/home/z/my-project/repo_review/Beyond-the-Spread-Deconstructing-the-True-Cost-of-Private-Credit-Risk';
const BUILD = path.join(REPO, '.render-check-build');
const OUT = process.argv[2] || '/home/z/my-project/render_ba/synth';
fs.mkdirSync(OUT, { recursive: true });
const TAG = process.argv[3] || 'AFTER';

const require = createRequire(import.meta.url);
for (const [f, family, weight] of [
  ['Inter-400.ttf', 'Inter', 400], ['Inter-600.ttf', 'Inter', 600], ['Inter-700.ttf', 'Inter', 700],
  ['Fraunces-400.ttf', 'Fraunces', 400], ['Fraunces-600.ttf', 'Fraunces', 600], ['Fraunces-700.ttf', 'Fraunces', 700],
]) registerFont(path.join(REPO, 'public', 'fonts', f), { family, weight: String(weight) });
globalThis.document = { createElement: () => createCanvas(192, 192) };
globalThis.OffscreenCanvas = class { constructor(w, h) { return createCanvas(w, h); } };

const { gauge } = require(path.join(BUILD, 'charts.js'));
const { barRow } = require(path.join(BUILD, 'charts.js'));
const { PALETTE, rgba, roundRect } = require(path.join(BUILD, 'theme.js'));

const W = 1920, H = 1080;
const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');
ctx.imageSmoothingQuality = 'high';
// navy room backdrop (the charts' real ground)
const grad = ctx.createLinearGradient(0, 0, 0, H);
grad.addColorStop(0, '#0E1830');
grad.addColorStop(1, '#1C2C50');
ctx.fillStyle = grad;
ctx.fillRect(0, 0, W, H);

// ── gauge driven past 100 (the pinned-needle readout defect) ──
gauge(ctx, { cx: 480, cy: 560, r: 260, value: 118, p: 1, t: 4000, label: 'RECESSION ODDS' });

// ── barRow: a ~0 value row (the 30px stub lie) + a 100% row (value overrun) ──
const rows = [
  { label: 'record year — full bar', value: 100, maxV: 100, tone: 'gold', tag: 'best since 2003' },
  { label: 'near-zero year — must read as zero', value: 0.2, maxV: 100, tone: 'up' },
];
let y = 820;
for (const r of rows) {
  barRow(ctx, { x: 900, y, w: 820, rowH: 110, label: r.label, value: r.value, maxV: r.maxV, p: 1, t: 4000, tone: r.tone, suffix: '%', ...(r.tag ? { tag: r.tag, landT: 1200 } : {}) });
  y += 120;
}

fs.writeFileSync(path.join(OUT, `SYNTH_${TAG}_charts.png`), canvas.toBuffer('image/png'));
console.log('wrote', path.join(OUT, `SYNTH_${TAG}_charts.png`));
