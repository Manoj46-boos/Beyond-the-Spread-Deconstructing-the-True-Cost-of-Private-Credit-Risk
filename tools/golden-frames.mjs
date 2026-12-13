/**
 * golden-frames.mjs — U-9 (verdict report): the regression gate for the
 * fixed visual defects. Renders the defect timestamps with the engine's own
 * drawFrame (MILLISECONDS clock, same call the Kaggle renderer makes) and
 * runs PIXEL-level pass/fail checks on each zone:
 *
 *   F-1  20s   distribution numeral  — zero ivory (body-mass) pixels on the
 *                                     right half; the gold numeral drawn
 *   F-2  4s    gate stamp           — label bbox ⊆ plate border bbox
 *   F-2b 15:00 ALLEGED stamp         — no crimson outside the border's span
 *   F-5  21:00 valueLiquidity cap    — no long horizontal panel-border row
 *                                     inside the caption's row band
 *   F-7  25:30 checklist five        — ≥4 gold check clusters; no ivory
 *                                     (the arm) inside any cluster's bbox
 *
 * Exit 1 on any failure. Same compile + canvas path as tools/preview.mjs,
 * so it runs offline and on Kaggle (free tools only).
 */
import path from 'node:path';
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createCanvas, registerFont } from 'canvas';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, '.render-check-build');
const OUT = path.join(REPO, 'harness-frames');
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });

// one-time engine compile — the same file set the offline QA harness uses
if (!fs.existsSync(path.join(BUILD, 'director.js'))) {
  const files = [
    'theme', 'easing', 'collision', 'composition', 'stage', 'effects', 'particles',
    'perception', 'stickman', 'stickman-v2', 'charts', 'textfx', 'scene-context',
    'scene-props', 'scale-law', 'pivots', 'analytics', 'script-data', 'timeline',
    'scenes-credit', 'scenes-text', 'director',
  ].map((f) => path.join(REPO, 'src', 'lib', 'engine', f + '.ts'));
  execSync(
    ['node_modules/.bin/tsc', ...files,
     '--outDir', BUILD, '--module', 'commonjs', '--moduleResolution', 'node',
     '--target', 'es2022', '--skipLibCheck', '--esModuleInterop', '--resolveJsonModule'].join(' '),
    { stdio: 'inherit', cwd: REPO }
  );
}

const FONTS = [
  ['Inter-400.ttf', 'Inter', 400], ['Inter-600.ttf', 'Inter', 600], ['Inter-700.ttf', 'Inter', 700],
  ['Fraunces-400.ttf', 'Fraunces', 400], ['Fraunces-600.ttf', 'Fraunces', 600], ['Fraunces-700.ttf', 'Fraunces', 700],
];
for (const [f, family, weight] of FONTS) {
  registerFont(path.join(REPO, 'public', 'fonts', f), { family, weight: String(weight) });
}

globalThis.document = { createElement: (tag) => createCanvas(192, 192) };
globalThis.OffscreenCanvas = class { constructor(w, h) { return createCanvas(w, h); } };

const { SCRIPT } = require(path.join(BUILD, 'script-data.js'));
const { splitSentences } = require(path.join(BUILD, 'easing.js'));
const { buildTimeline } = require(path.join(BUILD, 'timeline.js'));
const { drawFrame } = require(path.join(BUILD, 'director.js'));

// synthetic TTS manifest — identical to tools/preview.mjs (deterministic)
function estWords(text) {
  const words = text.split(/\s+/).filter(Boolean);
  const out = [];
  let t = 0;
  for (const w of words) {
    const d = Math.min(650, 180 + w.length * 38);
    out.push({ t: Math.round(t), d: Math.round(d), w });
    t += d + 45;
  }
  return { words: out, durMs: Math.round(t) };
}
const manifest = { lines: {} };
SCRIPT.forEach((chapter, ci) => {
  chapter.beats.forEach((beat, bi) => {
    splitSentences(beat.vo).forEach((text, si) => {
      const { words, durMs } = estWords(text);
      manifest.lines[`${ci}-${bi}-${si}`] = { key: `syn-${ci}-${bi}-${si}`, durationMs: durMs, words };
    });
  });
});

const FPS = 30;
const tl = buildTimeline(manifest, FPS);
const W = 1920, H = 1080;
const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');
ctx.imageSmoothingQuality = 'high';

const OPTS = {
  captions: 'karaoke',
  channelName: 'Beyond the Spread',
  nextVideoTitle: 'The Five Questions Behind Every Yield',
  watermark: true,
  progressBar: true,
};

function renderAt(sec) {
  // drawFrame takes MILLISECONDS — the same contract as kaggle-render.mjs
  drawFrame(ctx, tl, Math.round(sec * 1000), OPTS);
  return ctx.getImageData(0, 0, W, H).data;
}

// ── pixel classifiers ─────────────────────────────────────────────────────────
const px = (d, x, y) => {
  const i = (y * W + x) * 4;
  return [d[i], d[i + 1], d[i + 2]];
};
const isIvory = ([r, g, b]) => r > 225 && g > 218 && b > 200 && Math.abs(r - b) < 28;
const isGold = ([r, g, b]) => r > 130 && g > 90 && b < 170 && r >= g + 8 && g >= b;
const isCrimson = ([r, g, b]) => r > 160 && g < 130 && b < 130 && r > g + 60;
const isPanelColor = ([r, g, b]) =>
  (Math.abs(r - 42) < 7 && Math.abs(g - 61) < 8 && Math.abs(b - 107) < 9) ||
  (Math.abs(r - 111) < 13 && Math.abs(g - 134) < 13 && Math.abs(b - 191) < 15);
const isStampLabel = ([r, g, b]) => r > 165 && r < 232 && g > 140 && g < 215 && b > 185;

function bboxOf(d, x0, y0, x1, y1, pred) {
  let n = 0, minX = 1e9, maxX = -1, minY = 1e9, maxY = -1;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (pred(px(d, x, y))) {
        n++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  return { n, minX, maxX, minY, maxY };
}

function goldClusters(d, x0, y0, x1, y1, minPx) {
  // connected components on the gold mask (1px cells, 8-neighbour flood)
  const cells = new Map();
  let key = 0;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (isGold(px(d, x, y))) cells.set(`${x},${y}`, key++);
    }
  }
  const seen = new Set();
  const clusters = [];
  for (const k of cells.keys()) {
    if (seen.has(k)) continue;
    const stack = [k];
    const pts = [];
    seen.add(k);
    while (stack.length) {
      const cur = stack.pop();
      const [cx, cy] = cur.split(',').map(Number);
      pts.push([cx, cy]);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nk = `${cx + dx},${cy + dy}`;
          if (cells.has(nk) && !seen.has(nk)) { seen.add(nk); stack.push(nk); }
        }
      }
    }
    if (pts.length >= minPx) {
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      clusters.push({ n: pts.length, minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) });
    }
  }
  return clusters;
}

const CHECKS = [];
function check(id, ok, detail) {
  CHECKS.push({ id, ok, detail });
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${id}  ${detail}`);
}

console.log('golden-frames — U-9 regression gate (ms clock)');

// ── F-1 @20s: the distribution numeral owns its zone ──────────────────────────
{
  const d = renderAt(20);
  // right of the letter's measured edge (x≈1200): gold glyphs live here;
  // a presenter body would print ivory straight over them
  const ivory = bboxOf(d, 1210, 300, 1640, 580, isIvory);
  check('F-1 numeral-ivory-free', ivory.n < 40, `ivory px in numeral zone = ${ivory.n}`);
  const gold = bboxOf(d, 1210, 300, 1640, 580, isGold);
  check('F-1 numeral-drawn', gold.n > 300, `gold px in numeral zone = ${gold.n}`);
}

// ── F-2 @4s: the gate stamp plate is widened to its label and the label's
//    tail stays inside the plate's right border ────────────────────────────────
{
  const d = renderAt(4);
  const plate = bboxOf(d, 100, 560, 660, 840, isGold);
  const pw = plate.maxX - plate.minX;
  check('F-2 plate-widened', plate.n > 250 && pw >= 400,
    `plate px=${plate.n} bbox=[${plate.minX},${plate.minY},${plate.maxX},${plate.maxY}] w=${pw}`);
  if (plate.n > 250) {
    // the label's row band just above the plate's bottom edge; x clamped so
    // the letter's paper (x≥652) and the note chip (x≤400) stay out
    const label = bboxOf(d, plate.minX - 24, plate.maxY - 72, Math.min(plate.maxX + 24, 648), plate.maxY - 6, isStampLabel);
    check('F-2 stamp-label-inside', label.n > 100 && label.maxX <= plate.maxX + 8,
      `label bbox=[${label.minX},${label.minY},${label.maxX},${label.maxY}] plate maxX=${plate.maxX}`);
  } else {
    check('F-2 stamp-label-inside', false, 'plate not found');
  }
}

// ── F-2b @15:00: the stamp's crimson union (border+ALLEGED+label) stays the
//    size of the widened plate — the pristine defect measured w=491 ────────────
{
  const d = renderAt(900);
  // x capped at 700: the LENDER doc's crimson markup ticks (x≥710) are
  // legitimate content, not stamp ink
  const crim = bboxOf(d, 260, 580, 700, 810, isCrimson);
  const w = crim.maxX - crim.minX, h = crim.maxY - crim.minY;
  check('F-2b alleged-inside', crim.n > 400 && w <= 410 && h <= 175,
    `crimson n=${crim.n} bbox=[${crim.minX},${crim.minY},${crim.maxX},${crim.maxY}] w=${w} h=${h}`);
}

// ── F-5 @21:00: the caption's text rows sit BELOW the panels' border rows ──────
{
  const d = renderAt(1260);
  const isBorder = ([r, g, b]) => Math.abs(r - 111) < 13 && Math.abs(g - 134) < 13 && Math.abs(b - 191) < 15;
  const borderRows = [];
  const textRows = [];
  for (let y = 700; y <= 800; y++) {
    let nb = 0, nt = 0;
    for (let x = 300; x <= 1650; x++) if (isBorder(px(d, x, y))) nb++;
    for (let x = 500; x <= 1400; x++) if (isIvory(px(d, x, y))) nt++;
    if (nb >= 200) borderRows.push(y);
    if (nt >= 60) textRows.push(y);
  }
  const ok = borderRows.length === 0 || textRows.length === 0
    || Math.max(...borderRows) < Math.min(...textRows) - 4;
  check('F-5 caption-band-clear', ok,
    `border rows ${borderRows.length ? borderRows[0] + '-' + borderRows[borderRows.length - 1] : 'none'} vs text rows ${textRows.length ? textRows[0] + '-' + textRows[textRows.length - 1] : 'none'}`);
}

// ── F-7 @25:30: gold checks present; the arm never sits on a check ────────────
{
  const d = renderAt(1530);
  const clusters = goldClusters(d, 1100, 300, 1520, 760, 50);
  check('F-7 checks-present', clusters.length >= 4, `gold check clusters = ${clusters.length}`);
  let plated = 0;
  for (const c of clusters) {
    const ivory = bboxOf(d, c.minX - 6, c.minY - 6, c.maxX + 6, c.maxY + 6, isIvory);
    if (ivory.n > 10) plated++;
  }
  check('F-7 checks-arm-free', plated === 0, `clusters with ivory overlap = ${plated}`);
}

// ── report ────────────────────────────────────────────────────────────────────
const failed = CHECKS.filter((c) => !c.ok);
console.log(`\n${CHECKS.length - failed.length}/${CHECKS.length} checks pass`);
if (failed.length) {
  console.log('FAILED: ' + failed.map((f) => f.id).join(', '));
  process.exit(1);
}
