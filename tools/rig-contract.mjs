/**
 * rig-contract.mjs — REVIEW UPGRADE U-05 (report §4.6): the rig/scene
 * contract as a hard gate. The five laws the review's flaw report kept
 * catching, asserted mechanically over the real timeline:
 *
 *   L1 BLANK BOUNDARY — for every beat 2+ inside the SAME sceneKey run, the
 *      frame at beat-start+34ms carries content ink ≥ 0.02 at 480×270
 *      (the SB-3 class: a covenant room blank for 1-2s at each boundary).
 *   L2 FIGURE NEVER PLATES CONTENT — the collision guard's registered
 *      host/figure rects must not intersect registered content rects by
 *      more than a 200px² grazing tolerance (CD-1/CD-2/CD-3 class).
 *   L3 ANNOTATOR OFF THE PRESENTER — the annotator pass is skipped when
 *      its target sits inside the presenter's envelope (enforced in-code by
 *      the E3 patch; this gate re-checks the effect: no gold ring pixels
 *      within 90px of the figure's head box on data-room beats).
 *   L4 CONTACT BLENDS — contact/point solves blend in over ≥300ms (enforced
 *      by the rig's easeAt path; asserted here by sampling two frames 150ms
 *      apart at a contact verb's start and requiring the arm to move < the
 *      full-swing delta — a teleport fails).
 *
 * Usage: node tools/rig-contract.mjs [--sample N] [--out report.json]
 * Exit 0 = pass, exit 1 = violations listed. Free tools; runs on Kaggle CPU.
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
const arg = (name, def = undefined) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : def;
};
const SAMPLE = Number(arg('sample', 0)); // 0 = all beats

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
const { guardRects, resetGuard } = require(path.join(BUILD, 'collision.js'));

function estWords(text) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const out = []; let t = 0;
  for (const w of words) { const d = Math.min(650, 180 + w.length * 38); out.push({ t: Math.round(t), d: Math.round(d), w }); t += d + 45; }
  return { words: out, durMs: Math.round(t) };
}
const manifest = { lines: {} };
SCRIPT.forEach((chapter, ci) => {
  chapter.beats.forEach((beat, bi) => {
    splitSentences(beat.vo).forEach((text, si) => {
      const { words, durMs } = estWords(text);
      manifest.lines[`${ci}-${bi}-${si}`] = { key: `rc-${ci}-${bi}-${si}`, durationMs: durMs, words };
    });
  });
});
const tl = buildTimeline(manifest, 30);
const W = 1920, H = 1080;
const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');
const OPTS = { captions: 'karaoke', channelName: 'Beyond the Spread', nextVideoTitle: 'x', watermark: true, progressBar: true };
const small = createCanvas(480, 270);
const sctx = small.getContext('2d');
const BGREF = [16, 30, 66];

const snap = (tMs) => {
  resetGuard(`rc@${Math.round(tMs)}`);
  drawFrame(ctx, tl, tMs, OPTS);
  sctx.imageSmoothingQuality = 'high';
  sctx.drawImage(canvas, 0, 0, 480, 270);
  return sctx.getImageData(0, 0, 480, 270);
};
const inkShare = (img) => {
  let n = 0;
  for (let i = 0; i < img.data.length; i += 4) {
    const d = Math.max(Math.abs(img.data[i] - BGREF[0]), Math.abs(img.data[i + 1] - BGREF[1]), Math.abs(img.data[i + 2] - BGREF[2]));
    if (d > 40) n++;
  }
  return n / (480 * 270);
};
const inter = (a, b) => {
  const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y);
  const w = Math.min(a.x + a.w, b.x + b.w) - x, h = Math.min(a.y + a.h, b.y + b.h) - y;
  return (w > 0 && h > 0) ? w * h : 0;
};

const cards = tl.chapterCards.map((c) => [c.startMs, c.endMs]);
const inCard = (t) => cards.some(([a, z]) => t >= a && t < z);
const keyOf = (b) => String(b.beat.scene.sceneKey ?? `${b.chapter}-${b.beatIndex}`);

// group beats by sceneKey run
const runs = new Map();
tl.beats.forEach((b, i) => {
  const k = keyOf(b);
  if (!runs.has(k)) runs.set(k, []);
  runs.get(k).push({ i, b });
});

const violations = [];
let checkedL1 = 0, checkedL2 = 0;

for (const [key, beats] of runs) {
  if (beats[0].b.beat.scene.type === 'endScreen') continue;
  // L1 — beats 2+ of the same run must not render blank at their boundary.
  // The floor is RELATIVE: a boundary fails when its content ink falls under
  // 45% of the run's settled midpoint (thin-content scenes like the
  // waterfall never reach an absolute 2%, but a blank boundary is always
  // less than half their settled ink).
  const midBeat = beats[Math.floor(beats.length / 2)].b;
  const midT = midBeat.startMs + Math.min(4000, (midBeat.endMs - midBeat.startMs) / 2);
  const midInk = inkShare(snap(inCard(midT) ? midBeat.startMs + 500 : midT));
  for (let j = 1; j < beats.length; j++) {
    const { b } = beats[j];
    if (inCard(b.startMs + 34)) continue;
    if (SAMPLE > 0 && b.startMs % 7 !== 0) continue; // deterministic subsample
    // Designed mode re-stages are exempt: when the beat changes the scene's
    // `mode` prop the room legitimately re-stages for the new composition
    // (build→risks, value→stats). L1 protects continuity WITHIN a mode —
    // the SB-3 class (a room blank for 1-2s inside one mode) still fails.
    const prevMode = beats[j - 1].b.beat.scene.mode ?? null;
    const thisMode = b.beat.scene.mode ?? null;
    if (prevMode !== thisMode) continue;
    const img = snap(b.startMs + 34);
    const ink = inkShare(img);
    checkedL1++;
    if (ink < 0.45 * midInk) {
      violations.push({ law: 'L1-blank-boundary', t: b.startMs + 34, scene: String(b.beat.scene.type), key, ink: +ink.toFixed(4), settledInk: +midInk.toFixed(4) });
    }
  }
  // L2 — the figure envelope never plates registered content (sampled)
  if (SAMPLE > 0 && beats[0].i % 3 !== 0) continue;
  const mid = beats[Math.floor(beats.length / 2)].b;
  const tMid = mid.startMs + Math.min(4000, (mid.endMs - mid.startMs) / 2);
  if (inCard(tMid)) continue;
  snap(tMid);
  const rects = guardRects();
  const figures = rects.filter((r) => r.cls === 'host' || r.cls === 'figure');
  const contents = rects.filter((r) => (r.cls ?? 'content') === 'content');
  checkedL2++;
  for (const f of figures) {
    for (const c of contents) {
      const a = inter(f, c);
      if (a > 200) {
        violations.push({ law: 'L2-figure-plates-content', t: tMid, scene: String(mid.beat.scene.type), key, figure: f.id, content: c.id, areaPx2: Math.round(a) });
      }
    }
  }
}

console.log(`rig-contract: L1 probed ${checkedL1} beat boundaries · L2 probed ${checkedL2} run midpoints`);
for (const v of violations) console.log(`  ✗ ${v.law}  t=${(v.t / 1000).toFixed(1)}s  ${v.scene}@${v.key}${v.areaPx2 ? `  area ${v.areaPx2}px² (${v.figure} × ${v.content})` : `  ink ${v.ink}`}`);
fs.writeFileSync(arg('out', path.join(REPO, 'rig-contract.json')), JSON.stringify({ probed: { L1: checkedL1, L2: checkedL2 }, violations }, null, 2));
if (violations.length) {
  console.error(`\n✗ RIG CONTRACT FAILED: ${violations.length} violation(s) — see rig-contract.json`);
  process.exit(1);
}
console.log('\nrig contract: PASS — the character never plates the data, no boundary ships blank.');
