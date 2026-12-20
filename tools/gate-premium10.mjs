/**
 * gate-premium10.mjs — PREMIUM-10 U2/F05: the collision guard grows TEETH.
 *
 * Renders the review's sampled timestamp set through the real engine with
 * the collision guard live and FAILS (exit 1) when any violation survives
 * that is not a by-design walk-in edge entry. This is the missing loop
 * closer: the shipped pipeline logged violations report-only, so the hook
 * collision at 0:04 shipped with its own evidence in the log.
 *
 * By-design allowance: 'edge' violations within 1.5s of a beat start are
 * walk-in entrances (the figure legally enters from off-frame).
 *
 * Usage: node tools/gate-premium10.mjs [--at m:ss.f ...]  (default: the
 * PREMIUM-10 review sample set). Prints GATE_PASS / GATE_FAIL.
 */
import path from 'node:path';
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createCanvas, registerFont } from 'canvas';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, '.render-check-build');
const require = createRequire(import.meta.url);

// same one-time engine compile as tools/preview.mjs
if (!fs.existsSync(path.join(BUILD, 'director.js'))) {
  const files = [
    'theme', 'easing', 'collision', 'composition', 'stage', 'effects', 'particles',
    'perception', 'stickman', 'stickman-v2', 'materials', 'charts', 'textfx', 'scene-context',
    'scene-props', 'scale-law', 'pivots', 'analytics', 'script-data', 'timeline',
    'scenes-credit', 'scenes-text', 'director',
  ].map((f) => path.join(REPO, 'src', 'lib', 'engine', f + '.ts'));
  execSync(
    ['node_modules/.bin/tsc', ...files,
      '--outDir', BUILD, '--module', 'commonjs', '--moduleResolution', 'node',
      '--target', 'es2022', '--skipLibCheck', '--esModuleInterop', '--resolveJsonModule'].join(' '),
    { stdio: 'inherit', cwd: REPO },
  );
}

for (const [f, family, weight] of [
  ['Inter-400.ttf', 'Inter', 400], ['Inter-600.ttf', 'Inter', 600], ['Inter-700.ttf', 'Inter', 700],
  ['Fraunces-400.ttf', 'Fraunces', 400], ['Fraunces-600.ttf', 'Fraunces', 600], ['Fraunces-700.ttf', 'Fraunces', 700],
]) registerFont(path.join(REPO, 'public', 'fonts', f), { family, weight: String(weight) });

globalThis.document = { createElement: (tag) => createCanvas(192, 192) };
globalThis.OffscreenCanvas = class { constructor(w, h) { return createCanvas(w, h); } };

const guard = require(path.join(BUILD, 'collision.js'));
guard.collisionGuard.enabled = true;
const { SCRIPT } = require(path.join(BUILD, 'script-data.js'));
const { splitSentences } = require(path.join(BUILD, 'easing.js'));
const { buildTimeline } = require(path.join(BUILD, 'timeline.js'));
const { drawFrame } = require(path.join(BUILD, 'director.js'));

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

function parseTime(str) {
  const m = String(str).match(/^(?:(\d+):)?(\d+(?:\.\d+)?)$/);
  if (!m) throw new Error(`bad time ${str}`);
  return ((m[1] ? Number(m[1]) : 0) * 60 + Number(m[2])) * 1000;
}

const DEFAULT_ATS = [
  '0:01', '0:04', '0:06.5', '2:46', '4:45', '5:10', '9:20', '10:40', '12:05',
  '12:45', '17:20', '19:50', '21:50', '22:25', '24:20', '25:05', '25:40',
  '26:45', '27:07', '27:30',
];
const args = process.argv.slice(2);
const ats = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--at') ats.push(parseTime(args[i + 1]));
}
const times = ats.length ? ats : DEFAULT_ATS.map(parseTime);

// beat starts for the walk-in allowance
const beatStarts = tl.beats.map((b) => b.startMs);

const canvas = createCanvas(1920, 1080);
const ctx = canvas.getContext('2d');
ctx.imageSmoothingQuality = 'high';

const OPTS = {
  captions: 'karaoke',
  channelName: 'Beyond the Spread',
  nextVideoTitle: 'The Five Questions Behind Every Yield',
  watermark: true,
  progressBar: true,
};
let failures = 0;
const rows = [];
for (const tMs of times) {
  drawFrame(ctx, tl, Math.round(tMs), OPTS);
  const vs = guard.collectViolations();
  for (const v of vs) {
    // by-design walk-in: an edge entry within 1.5s of a beat start
    const nearBeatStart = beatStarts.some((b) => tMs >= b && tMs - b < 1500);
    const byDesign = v.kind === 'edge' && nearBeatStart;
    rows.push({
      t: Math.round(tMs), kind: v.kind, id: v.id, depth: v.depth,
      obstacle: v.pill ? (v.pill.id ?? '') + '@' + [v.pill.x, v.pill.y, v.pill.w, v.pill.h].map(Math.round).join(',') : '',
      detail: v.kind === 'edge' ? JSON.stringify({ rect: v.rect, cam: guard.collisionGuard.camera }) : (v.kind ? '' : JSON.stringify(v)),
      byDesign,
    });
    if (!byDesign) failures++;
  }
}
console.log('t,kind,id,depth_px,obstacle,detail,by_design');
for (const r of rows) console.log(`${r.t},${r.kind},${r.id},${r.depth},${r.obstacle},${r.detail ?? ''},${r.byDesign}`);
if (failures > 0) {
  console.log(`GATE_FAIL — ${failures} guard violation(s) outside the walk-in allowance`);
  process.exit(1);
} else {
  console.log(`GATE_PASS — ${times.length} frames sampled, 0 disqualifying violations`);
}
