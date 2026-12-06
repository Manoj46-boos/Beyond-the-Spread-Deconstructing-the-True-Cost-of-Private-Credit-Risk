/**
 * kaggle-render.mjs — the Kaggle/offline render path (audit U-18).
 *
 * Renders the film frame-by-frame with the engine's own drawFrame() on
 * node-canvas and streams the PNGs straight into ffmpeg's image2pipe —
 * no browser, no WebCodecs, no 50k PNG files on disk. Free tools only;
 * runs on Kaggle CPU (~0.7s/frame → ~10h for the full 49.7k frames;
 * chunk the timeline per chapter across processes and concat, or use a
 * GPU instance for the same CPU-bound step with more cores).
 *
 * Usage:
 *   node scripts/kaggle-render.mjs --from 0 --to 1656 --out out.mp4
 *        [--fps 30] [--manifest /path/to/manifest.json] [--crf 20]
 *
 * `--from/--to` are seconds of film time (default: the whole timeline).
 * `--manifest` points at the JSON produced by scripts/kaggle-voice.py
 * (the Edge-TTS word-boundary manifest); without it the same synthetic
 * word-timing estimator as tools/preview.mjs is used, so the render is
 * fully deterministic offline.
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
const OUT = path.join(REPO, 'harness-frames');

// one-time engine compile (the visual/render modules only) — same file set
// the offline QA harness uses, so the browser path and this path render
// the identical drawFrame.
if (!fs.existsSync(path.join(BUILD, 'director.js'))) {
  const { execSync } = await import('node:child_process');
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

function arg(name, def) {
  const i = process.argv.indexOf('--' + name);
  return i >= 0 ? process.argv[i + 1] : def;
}
const FPS = Number(arg('fps', 30));
let fromS = Number(arg('from', 0));
let toS = Number(arg('to', 1e9));
const crf = String(arg('crf', 20));
const outPath = arg('out', 'beyond-the-spread.mp4');
const chapter = arg('chapter');

// the voice manifest: real Edge-TTS word timings when provided, the
// deterministic estimator otherwise (same as the QA harness).
let manifest;
if (arg('manifest')) {
  manifest = JSON.parse(fs.readFileSync(String(arg('manifest')), 'utf8'));
} else {
  manifest = { lines: {} };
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
}

const tl = buildTimeline(manifest, FPS);
// --chapter N: render just that chapter (the parallel split for Kaggle)
if (chapter !== undefined) {
  const ch = tl.chapters[Number(chapter)];
  if (!ch) throw new Error(`no chapter ${chapter} (0..${tl.chapters.length - 1})`);
  fromS = ch.startMs / 1000;
  toS = ch.endMs / 1000;
  console.log(`chapter ${chapter} "${ch.title}": ${fromS.toFixed(1)}s → ${toS.toFixed(1)}s`);
}
console.log(`timeline: ${(tl.durationMs / 60000).toFixed(1)} min · ${tl.beats.length} beats · ${tl.totalFrames} frames`);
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

const f0 = Math.max(0, Math.round(fromS * FPS));
const f1 = Math.min(tl.totalFrames - 1, Math.round(toS * FPS));
const frames = f1 - f0 + 1;
console.log(`rendering frames ${f0}..${f1} (${frames}) @ ${FPS}fps → ${outPath}`);

// ── PART-3 R9 / F-14: THE RENDER HARDENING ──────────────────────────────────
// The image2pipe loop streams ~50k PNGs through an unchecked stdin pipe —
// one interrupted write corrupts the stream and ffmpeg silently truncates
// the film mid-render (reproduced: a decode error swallowed 587 of 600
// frames). The default path now writes NUMBERED frame files to a temp dir
// and encodes with ffmpeg's image2 demuxer:
//   • resumable — `--resume` skips frames already on disk (a died Kaggle
//     notebook re-runs the same cell and continues);
//   • chunk-friendly — `--chapter N` names the dir per chapter, and the
//     chapter MP4s concat losslessly into the full film;
//   • same output — identical frames, same duration, same encode settings.
// `--mode pipe` keeps the old streaming path for small test renders.
const mode = arg('mode', 'frames');
const resume = process.argv.includes('--resume');
if (mode === 'pipe') {
  const ff = spawn('ffmpeg', [
    '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', crf,
    '-pix_fmt', 'yuv420p', outPath,
  ], { stdio: ['pipe', 'inherit', 'inherit'] });

  let n = 0;
  const t0 = Date.now();
  for (let f = f0; f <= f1; f++) {
    drawFrame(ctx, tl, Math.round(f * 1000 / FPS), OPTS);
    ff.stdin.write(canvas.toBuffer('image/png'));
    n++;
    if (n % 500 === 0) {
      const rate = n / ((Date.now() - t0) / 1000);
      const etaMin = ((frames - n) / rate / 60).toFixed(1);
      console.log(`  ${n}/${frames} frames · ${rate.toFixed(2)} fps · ETA ${etaMin} min`);
    }
  }
  ff.stdin.end();
  ff.on('close', (code) => {
    const rate = n / ((Date.now() - t0) / 1000);
    console.log(`done: ${n} frames · ${rate.toFixed(2)} fps avg · exit ${code}`);
    console.log(`audio mux step: ffmpeg -i ${outPath} -i mix.wav -c:v copy -c:a aac -shortest final.mp4`);
    process.exit(code ?? 0);
  });
} else {
  // the frames dir — one per render span, named for resume/chunk identity
  const spanTag = chapter !== undefined
    ? `chapter-${String(Number(chapter)).padStart(2, '0')}`
    : `span-${f0}-${f1}`;
  const framesDir = arg('frames-dir', path.join(REPO, '.render-frames', spanTag));
  fs.mkdirSync(framesDir, { recursive: true });
  let n = 0, skipped = 0;
  const t0 = Date.now();
  for (let f = f0; f <= f1; f++) {
    const fp = path.join(framesDir, `f_${String(f).padStart(6, '0')}.png`);
    if (resume && fs.existsSync(fp)) { skipped++; continue; }
    drawFrame(ctx, tl, Math.round(f * 1000 / FPS), OPTS);
    fs.writeFileSync(fp, canvas.toBuffer('image/png'));
    n++;
    if (n % 500 === 0) {
      const rate = n / ((Date.now() - t0) / 1000);
      const etaMin = ((frames - skipped - n) / rate / 60).toFixed(1);
      console.log(`  ${n}/${frames} frames · ${rate.toFixed(2)} fps · ETA ${etaMin} min`);
    }
  }
  console.log(`frames written: ${n} · resumed/skipped: ${skipped} → ${framesDir}`);
  const totalMs = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(`frame pass: ${totalMs}s (${(n / Math.max(0.001, (Date.now() - t0) / 1000)).toFixed(2)} fps render)`);
  // encode — image2 demuxer over the numbered files (start_number matches
  // the span so a mid-film chunk encodes with the right timestamps)
  const ff = spawn('ffmpeg', [
    '-y', '-framerate', String(FPS), '-start_number', String(f0),
    '-i', path.join(framesDir, 'f_%06d.png'),
    '-c:v', 'libx264', '-preset', 'medium', '-crf', crf,
    '-pix_fmt', 'yuv420p', outPath,
  ], { stdio: ['ignore', 'inherit', 'inherit'] });
  ff.on('close', (code) => {
    console.log(`done: ${n} frames encoded · exit ${code} → ${outPath}`);
    console.log(`audio mux step: ffmpeg -i ${outPath} -i mix.wav -c:v copy -c:a aac -shortest final.mp4`);
    console.log(`full-film concat (after per-chapter renders): ffmpeg -f concat -safe 0 -i chapters.txt -c copy beyond-the-spread.mp4`);
    process.exit(code ?? 0);
  });
}
