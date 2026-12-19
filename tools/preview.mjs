/**
 * Preview harness — renders real engine frames offline with node-canvas.
 * Usage:
 *   node tools/preview.mjs --at 0:02.5 --at 0:06 --at ...       (frame picks)
 *   node tools/preview.mjs --range 0:00-0:08 --fps 30 --dir out  (seconds clip)
 * Times are m:ss.f from the film's start. Output PNGs to harness-frames/.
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

// one-time engine compile (the visual/render modules only)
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

// fonts
const FONTS = [
  ['Inter-400.ttf', 'Inter', 400], ['Inter-600.ttf', 'Inter', 600], ['Inter-700.ttf', 'Inter', 700],
  ['Fraunces-400.ttf', 'Fraunces', 400], ['Fraunces-600.ttf', 'Fraunces', 600], ['Fraunces-700.ttf', 'Fraunces', 700],
];
for (const [f, family, weight] of FONTS) {
  registerFont(path.join(REPO, 'public', 'fonts', f), { family, weight: String(weight) });
}

globalThis.document = { createElement: (tag) => createCanvas(192, 192) };
globalThis.OffscreenCanvas = class { constructor(w, h) { return createCanvas(w, h); } };

// F-USER-1/F-USER-3 (review round 1): the collision guard now runs in the
// offline harness — every sampled frame's registered rects are checked and
// violations (host-on-text, text-on-text, off-canvas) print as measurable
// evidence. Env-gated off with BTA_GUARD=0.
const guard = require(path.join(BUILD, 'collision.js'));
const GUARD_ON = process.env.BTA_GUARD !== '0';
if (GUARD_ON) guard.collisionGuard.enabled = true;
const { SCRIPT } = require(path.join(BUILD, 'script-data.js'));
const { splitSentences } = require(path.join(BUILD, 'easing.js'));
const { buildTimeline } = require(path.join(BUILD, 'timeline.js'));
const { drawFrame } = require(path.join(BUILD, 'director.js'));

// synthetic TTS manifest (~150 wpm, word timings)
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
console.log(`timeline: ${(tl.durationMs / 60000).toFixed(1)} min · ${tl.beats.length} beats · ${tl.totalFrames} frames · ${tl.chapters.length} chapters`);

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

// parse m:ss.f
function parseTime(str) {
  const m = String(str).match(/^(?:(\d+):)?(\d+(?:\.\d+)?)$/);
  if (!m) throw new Error(`bad time ${str}`);
  return ((m[1] ? Number(m[1]) : 0) * 60 + Number(m[2])) * 1000;
}

const args = process.argv.slice(2);
function argVal(name) {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : null;
}

const ats = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--at') ats.push(parseTime(args[i + 1]));
}
const range = argVal('--range');
const fps = Number(argVal('--fps') ?? FPS);
const dir = argVal('--dir') ?? OUT;
if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

let n = 0;
function renderAt(tMs, name) {
  drawFrame(ctx, tl, Math.round(tMs), OPTS);
  if (GUARD_ON) {
    const vs = guard.collectViolations();
    if (vs.length) {
      for (const v of vs.slice(0, 4)) {
        console.log(`[guard] ${Math.round(tMs)}ms ${v.kind} ${v.id} depth ${v.depth}px`);
      }
    }
  }
  const p = path.join(dir, name);
  fs.writeFileSync(p, canvas.toBuffer('image/png'));
  return p;
}

if (range) {
  const [a, b] = range.split('-').map(parseTime);
  const step = 1000 / fps;
  const total = Math.max(1, Math.round((b - a) / step));
  const t0 = Date.now();
  for (let i = 0; i < total; i++) {
    const tMs = a + i * step;
    renderAt(tMs, `f${String(i).padStart(5, '0')}.png`);
    n++;
    if (i % 60 === 0) console.log(`  rendered ${i}/${total} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
  }
  console.log(`range ${range}: ${n} frames @${fps}fps in ${((Date.now() - t0) / 1000).toFixed(1)}s → ${dir}`);
  console.log(`duration: ${((b - a) / 1000).toFixed(1)}s`);
  fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ a, b, fps }, null, 2));
} else if (ats.length) {
  const t0 = Date.now();
  for (const t of ats) {
    const p = renderAt(t, `at${String(Math.round(t)).padStart(8, '0')}.png`);
    console.log(`rendered ${p} @ ${(t / 1000).toFixed(1)}s`);
    n++;
  }
  console.log(`${n} frames in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  // L3 (review): the clamp registry prints at render end — silent style
  // deviations become an auditable report.
  try { console.log(require(path.join(BUILD, 'theme.js')).typeFloorReport()); } catch { /* report is best-effort */ }
} else {
  console.log('nothing to render — pass --at m:ss.f or --range m:ss.f-m:ss.f');
}
