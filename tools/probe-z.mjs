/**
 * Probe harness for the "Beyond the Spread" repo.
 * 1) compiles the engine (same file list as tools/preview.mjs)
 * 2) builds the timeline with the synthetic ~150wpm TTS manifest
 * 3) dumps the full beat table (start/end/chapter/scene/key/mode) to beats.tsv
 * 4) renders frames at requested times (m:ss.f) into /tmp/render_frames
 * 5) optionally renders short ranges into /tmp/render_clip
 */
import path from 'node:path';
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createCanvas, registerFont } from 'canvas';

const REPO = '/home/z/my-project/repo_review/Beyond-the-Spread-Deconstructing-the-True-Cost-of-Private-Credit-Risk';
const BUILD = path.join(REPO, '.render-check-build');
const OUTDIR = '/home/z/my-project/repo_render';
fs.mkdirSync(OUTDIR, { recursive: true });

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

const require = createRequire(import.meta.url);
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
console.log(`timeline: ${(tl.durationMs / 60000).toFixed(1)} min · ${tl.beats.length} beats · ${tl.totalFrames} frames · ${tl.chapters.length} chapters · ${tl.durationMs} ms total`);

// ---- beat table dump ----
const rows = ['beatIdx\tstartMs\tendMs\tdurMs\tchapterIdx\tsceneType\tsceneKey\tmode\tprops'];
tl.beats.forEach((b, i) => {
  const beat = b.beat || {};
  rows.push([i, b.startMs, b.endMs, b.endMs - b.startMs,
    b.chapter, beat.scene || '', beat.sceneKey || '', JSON.stringify(beat.mode || beat.scene?.mode || ''),
    Object.keys(beat.scene || {}).join('|')].join('\t'));
});
fs.writeFileSync('/home/z/my-project/repo_render/beats.tsv', rows.join('\n'));
const chRows = ['chapterIdx\ttitle\tstartMs\tendMs\tbeats'];
tl.chapters.forEach((c, i) => chRows.push([i, c.title || '', c.startMs, c.endMs, (c.beats || []).length].join('\t')));
fs.writeFileSync('/home/z/my-project/repo_render/chapters.tsv', chRows.join('\n'));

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

function parseTime(str) {
  const m = String(str).match(/^(?:(\d+):)?(\d+(?:\.\d+)?)$/);
  if (!m) throw new Error(`bad time ${str}`);
  return ((m[1] ? Number(m[1]) : 0) * 60 + Number(m[2])) * 1000;
}

const args = process.argv.slice(2);
const atIdx = [];
for (let i = 0; i < args.length; i++) if (args[i] === '--at') atIdx.push(parseTime(args[i + 1]));
const range = args.includes('--range') ? args[args.indexOf('--range') + 1] : null;

for (const t of atIdx) {
  drawFrame(ctx, tl, Math.round(t), OPTS);
  const p = path.join(OUTDIR, `at${String(Math.round(t)).padStart(8, '0')}.png`);
  fs.writeFileSync(p, canvas.toBuffer('image/png'));
  console.log('rendered', p);
}

if (range) {
  const [a, b] = range.split('-').map(parseTime);
  const step = 1000 / FPS;
  const total = Math.max(1, Math.round((b - a) / step));
  const dir = `/tmp/render_clip_${a}_${b}`;
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  for (let i = 0; i < total; i++) {
    drawFrame(ctx, tl, Math.round(a + i * step), OPTS);
    fs.writeFileSync(path.join(dir, `f${String(i).padStart(5, '0')}.png`), canvas.toBuffer('image/png'));
    if (i % 60 === 0) console.log(`  clip ${i}/${total}`);
  }
  console.log(`clip ${range}: ${total} frames -> ${dir}`);
}
