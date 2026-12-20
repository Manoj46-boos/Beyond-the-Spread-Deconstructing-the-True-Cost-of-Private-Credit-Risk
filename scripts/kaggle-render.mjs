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
const { buildTimeline, beatAt } = require(path.join(BUILD, 'timeline.js'));
const { drawFrame } = require(path.join(BUILD, 'director.js'));
// F-USER-1/F-USER-3: the production render runs the collision guard too —
// violations log (rate-limited) and the seat guard can resolve against
// registered text. Disable with BTA_GUARD=0.
const guard = require(path.join(BUILD, 'collision.js'));
const GUARD_ON = process.env.BTA_GUARD !== '0';
if (GUARD_ON) guard.collisionGuard.enabled = true;

function arg(name, def) {
  const i = process.argv.indexOf('--' + name);
  return i >= 0 ? process.argv[i + 1] : def;
}
const FPS = Number(arg('fps', 30));
let fromS = Number(arg('from', 0));
let toS = Number(arg('to', 1e9));
const crf = String(arg('crf', 18)); // U-5: master grade 18 (was 20)
const outPath = arg('out', 'beyond-the-spread.mp4');
const chapter = arg('chapter');
// R2 (retention cut): `--cut` assembles the opt-in 15-17 min cut
// (CUT_DROP_BEATS skipped); the default master keeps the repo's length.
const cut = process.argv.includes('--cut');
// FIX-BT10 (supersample, review round 2026-12): `--ss N` renders at Nx the
// master grid and lets ffmpeg downscale with lanczos — hairline ink edges
// stop shimmering at 1080p. Default 1 (the shipped 0.6-0.7 s/frame budget);
// 2 costs ~2.2x frame time, so it is an opt-in quality flag.
const SS = Math.max(1, Number(arg('ss', 1)) || 1);
if (SS !== 1) console.log(`supersample: ${SS}x (${1920 * SS}x${1080 * SS} → lanczos 1920x1080)`);
// R10 (delivery gate): `--gate` samples frames during the render pass and
// runs the feed check (320px twin: background share, luminance variance)
// — a transcode/render regression fails the run with exit 1. FIX-BT9: the
// gate now ALSO hard-fails on collision-guard violations (host-on-text,
// text-on-text, off-canvas) — the classes that shipped as advisory log
// lines before. --lenient downgrades both to warnings.
const gate = process.argv.includes('--gate');

// the voice manifest: real Edge-TTS word timings when provided (or when
// vo/manifest.json exists — QC-2: the render measures the timings that
// ship), the deterministic estimator otherwise (same as the QA harness).
let manifest;
{
  const mPath = arg('manifest') || (fs.existsSync(path.join(REPO, 'vo', 'manifest.json')) ? path.join(REPO, 'vo', 'manifest.json') : null);
  if (mPath) {
    manifest = JSON.parse(fs.readFileSync(String(mPath), 'utf8'));
    console.log(`manifest: real word timings from ${mPath}`);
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
    console.log('manifest: synthetic estimator (no vo/manifest.json found)');
  }
}

const tl = buildTimeline(manifest, FPS, { cut });
// --chapter N: render just that chapter (the parallel split for Kaggle)
if (chapter !== undefined) {
  const ch = tl.chapters[Number(chapter)];
  if (!ch) throw new Error(`no chapter ${chapter} (0..${tl.chapters.length - 1})`);
  fromS = ch.startMs / 1000;
  toS = ch.endMs / 1000;
  console.log(`chapter ${chapter} "${ch.title}": ${fromS.toFixed(1)}s → ${toS.toFixed(1)}s`);
}
console.log(`timeline: ${(tl.durationMs / 60000).toFixed(1)} min · ${tl.beats.length} beats · ${tl.totalFrames} frames${cut ? ' (CUT)' : ''}`);
const W = 1920 * SS, H = 1080 * SS;
const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');
ctx.imageSmoothingQuality = 'high';

// R8 (shorts funnel): `--short <id>` renders one SHORT_CUTS window as a
// 1080x1920 vertical — the 16:9 master fits the full width, the room's own
// navy fills the bands, a hairline gold rule seals the seams (the same
// composition the browser pipeline's renderShort uses; this path needs no
// WebCodecs, so it runs on Kaggle).
const shortId = arg('short');
let shortMode = null;
if (shortId) {
  const { SHORT_CUTS } = require(path.join(BUILD, 'shorts.js'));
  const spec = SHORT_CUTS.find((x) => x.id === shortId);
  if (!spec) throw new Error(`no short '${shortId}' (ids: ${SHORT_CUTS.map((x) => x.id).join(', ')})`);
  const startMs = Math.max(0, Math.min(spec.startMs, tl.durationMs - 1000));
  const endMs = Math.min(spec.endMs, tl.durationMs);
  shortMode = {
    startMs,
    frames: Math.max(1, Math.round(((endMs - startMs) / 1000) * FPS)),
    vw: 1080, vh: 1920,
  };
  fromS = startMs / 1000;
  toS = endMs / 1000;
  console.log(`short '${spec.id}' "${spec.title}": ${fromS.toFixed(1)}s → ${toS.toFixed(1)}s (${shortMode.frames} frames, 1080x1920)`);
}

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
  // QC speed path: stream raw BGRA frames into ffmpeg (rawvideo demuxer) —
  // skips the per-frame PNG encode (~2x faster wall clock, identical pixels).
  // Default (PNG image2pipe) is untouched.
  const rawPipe = process.argv.includes('--raw');
  if (mode === 'pipe') {
    const ffArgs = rawPipe
      ? ['-y', '-f', 'rawvideo', '-pix_fmt', 'bgra', '-s', `${W}x${H}`, '-r', String(FPS), '-i', '-',
         '-c:v', 'libx264', '-preset', 'veryfast', '-crf', crf,
         '-pix_fmt', 'yuv420p', '-movflags', '+faststart', outPath]
      : ['-y', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-',
         '-c:v', 'libx264', '-preset', 'medium', '-crf', crf,
         '-pix_fmt', 'yuv420p', '-movflags', '+faststart', outPath];
    const ff = spawn('ffmpeg', ffArgs, { stdio: ['pipe', 'inherit', 'inherit'] });

  let n = 0;
  const t0 = Date.now();
  // raw path: an 8.3MB BGRA frame per write — honor stdin backpressure so
  // the node process never buffers the whole film in RAM.
  const writeFrame = (buf) => new Promise((res) => {
    if (ff.stdin.write(buf)) res();
    else ff.stdin.once('drain', res);
  });
  // REVIEW FIX (U1/C3 — THE SHIP GATE): a scene drawer that throws renders
  // an empty room and is only logged in director.sceneRenderErrors — the
  // film used to ship with dead beats. The render now FAILS (exit 1) if
  // any scene errored, so a broken render can never reach the upload step.
  const { sceneRenderErrors } = require(path.join(BUILD, 'director.js'));
  // UPGRADE-2 (Visual Systems Review — THE BLOCKING COLLISION GATE): the
  // guard logged violations for the whole life of the film and shipped
  // anyway (five verified classes rode to YouTube inside that log). The
  // render now COUNTS every sampled violation and FAILS (exit 1, like the
  // scene-error gate) unless GUARD_WARN_ONLY=1 — a collision can never
  // again reach the mux/upload step unnoticed.
  let guardViolations = 0;
  let guardFirst = '';
  for (let f = f0; f <= f1; f++) {
    drawFrame(ctx, tl, Math.round(f * 1000 / FPS), OPTS);
    if (GUARD_ON && (f % 30 === 0)) {
      const vs = guard.collectViolations();
      if (vs.length) {
        guardViolations += vs.length;
        if (!guardFirst) guardFirst = `f${f} ${vs[0].kind} ${vs[0].id} depth ${vs[0].depth}px`;
      }
      for (const v of vs.slice(0, 2)) {
        console.log(`[guard] f${f} ${v.kind} ${v.id} depth ${v.depth}px`);
      }
    }
    await writeFrame(rawPipe ? canvas.toBuffer('raw') : canvas.toBuffer('image/png'));
    n++;
    if (n % 500 === 0) {
      const rate = n / ((Date.now() - t0) / 1000);
      const etaMin = ((frames - n) / rate / 60).toFixed(1);
      console.log(`  ${n}/${frames} frames · ${rate.toFixed(2)} fps · ETA ${etaMin} min`);
    }
  }
  if (GUARD_ON && guardViolations > 0) {
    const msg = `GUARD GATE: ${guardViolations} collision violation(s) sampled — first: ${guardFirst}`;
    if (process.env.GUARD_WARN_ONLY === '1') console.warn(`GUARD GATE WARN-ONLY: ${msg}`);
    else { console.error(msg); console.error('GUARD GATE FAIL — fix the collision or set GUARD_WARN_ONLY=1 to ship with the warning.'); process.exit(1); }
  }
  if (sceneRenderErrors.length > 0) {
    console.error(`RENDER GATE FAIL: ${sceneRenderErrors.length} scene drawer error(s):`);
    for (const e of sceneRenderErrors) console.error(`  - ${e.scene}: ${e.message}`);
    ff.stdin.end();
    process.exit(1);
  }
  console.log(`render gate: 0 scene errors across ${n} frames ✓`);
  ff.stdin.end();
  ff.on('close', (code) => {
    const rate = n / ((Date.now() - t0) / 1000);
    console.log(`done: ${n} frames · ${rate.toFixed(2)} fps avg · exit ${code}`);
    console.log(`audio mux step: ffmpeg -i ${outPath} -i mix.wav -c:v copy -c:a aac -shortest final.mp4`);
    try { console.log(require(path.join(BUILD, 'theme.js')).typeFloorReport()); } catch { /* best-effort */ }
    process.exit(code ?? 0);
  });
} else {
  // the frames dir — one per render span, named for resume/chunk identity
  const spanTag = chapter !== undefined
    ? `chapter-${String(Number(chapter)).padStart(2, '0')}`
    : `span-${f0}-${f1}`;
  const framesDir = arg('frames-dir', path.join(REPO, '.render-frames', spanTag));
  fs.mkdirSync(framesDir, { recursive: true });
  // the vertical composer (R8): the master draws into an offscreen 16:9
  // stage; the output frame is 1080x1920 with the room's navy bands.
  let stage = null, sctx = null, vctx = null, bandTop = 0;
  if (shortMode) {
    canvas.width = 1920; canvas.height = 1080;
    stage = createCanvas(1920, 1080);
    sctx = stage.getContext('2d');
    canvas.width = shortMode.vw; canvas.height = shortMode.vh;
    vctx = ctx;
    bandTop = Math.max(0, Math.round((shortMode.vh - (shortMode.vw * 9) / 16) / 2));
  }
  let n = 0, skipped = 0;
  const t0 = Date.now();
  // AUDIT-PASS F04 — SILENT DEAD BEATS DIE LOUDLY: a scene-drawer exception
  // renders an empty navy room and only logs into director.sceneRenderErrors;
  // the default frames mode shipped dead beats silently. Every run now
  // prints the summary and fails (unless --lenient) so a broken scene can
  // never reach an upload.
  const { sceneRenderErrors } = require(path.join(BUILD, 'director.js'));
  // R10 gate sampling: 8 frames evenly across the span
  const gateIdx = new Set(gate ? Array.from({ length: 8 }, (_, i) => f0 + Math.round(((i + 0.5) / 8) * (f1 - f0))) : []);
  const gateStats = [];
  const gSmall = gate ? createCanvas(320, 180) : null;
  const gSmallCtx = gate ? gSmall.getContext('2d') : null;
  // U-6 (Visual Quality Review round 2 — THE PACING GATE): pacing becomes a
  // build gate, not a review opinion. The render tracks inter-frame change
  // on a 480x270 twin every frame and FAILS if any 7-second window carries
  // no new-information event (mean abs diff > 1.6 on the twin — calibrated
  // above the drift+boil floor 0.68-1.06, below real counter/underline
  // events). Checklist runs its own floor (1.2 — its events are ticks).
  // Benchmark: no layout holds 7s without an event (the report's retention
  // pacing law; the market's 3-5s change rhythm at 1080p).
  const pacingEvery = Math.max(1, Math.round(FPS / 4)); // sample 4x per second
  const pSmall = createCanvas(480, 270);
  const pSmallCtx = pSmall.getContext('2d');
  let pPrev = null;
  let lastEventF = f0;
  const pacingGaps = [];
  for (let f = f0; f <= f1; f++) {
    const fp = path.join(framesDir, `f_${String(f).padStart(6, '0')}.png`);
    if (resume && fs.existsSync(fp)) { skipped++; continue; }
    const tMs = shortMode
      ? Math.round(shortMode.startMs + (f - f0) * (1000 / FPS))
      : Math.round(f * 1000 / FPS);
    if (shortMode) {
      drawFrame(sctx, tl, tMs, OPTS);
      const g = vctx.createLinearGradient(0, 0, 0, shortMode.vh);
      g.addColorStop(0, '#0E1830');
      g.addColorStop(1, '#24365E');
      vctx.fillStyle = g;
      vctx.fillRect(0, 0, shortMode.vw, shortMode.vh);
      vctx.drawImage(stage, 0, bandTop, shortMode.vw, Math.round((shortMode.vw * 9) / 16));
      vctx.fillStyle = 'rgba(217,169,60,0.55)';
      vctx.fillRect(0, bandTop - 3, shortMode.vw, 3);
      vctx.fillRect(0, bandTop + Math.round((shortMode.vw * 9) / 16), shortMode.vw, 3);
    } else {
      drawFrame(ctx, tl, tMs, OPTS);
    }
    // R10: the feed gate sample — the frame at the 320px twin must keep a
    // structured foreground (>= 3% non-background pixels — calibrated: the
    // film's darkest data rooms measure 5-8%) and real tonal range
    // (luminance stddev >= 9); a blank/washed render fails the run.
    if (gate && gateIdx.has(f)) {
      gSmallCtx.drawImage(canvas, 0, 0, 320, 180);
      const d = gSmallCtx.getImageData(0, 0, 320, 180).data;
      let fg = 0, sum = 0, sum2 = 0;
      const total = 320 * 180;
      for (let i = 0; i < total; i++) {
        const r = d[i * 4], g2 = d[i * 4 + 1], b = d[i * 4 + 2];
        const lum = 0.2126 * r + 0.7152 * g2 + 0.0722 * b;
        sum += lum; sum2 += lum * lum;
        // background = the room's navy family (B < R and dark); content ink
        // is ivory/gold/teal — brighter than the navy floor
        if (lum > 70 && !(b > r && lum < 60)) fg++;
      }
      const mean = sum / total;
      const std = Math.sqrt(Math.max(0, sum2 / total - mean * mean));
      const fgPct = (100 * fg) / total;
      gateStats.push({ f, fgPct, std });
    }
    fs.writeFileSync(fp, canvas.toBuffer('image/png'));
    // FIX-BT9: accumulate this frame's collision-guard violations (the
    // per-frame reset happens inside drawFrame when the guard is enabled).
    guardViolations += (guard.collisionGuard.violations || []).length;
    // U-6 pacing sample: 4x per second, 480x270 twin, mean abs luminance diff
    if (f % pacingEvery === 0) {
      pSmallCtx.drawImage(canvas, 0, 0, 480, 270);
      const pd = pSmallCtx.getImageData(0, 0, 480, 270).data;
      const beatNow = beatAt(tl, tMs);
      const floor = beatNow && beatNow.chapter === 10 ? 1.2 : 1.6;
      if (pPrev) {
        let acc = 0;
        for (let i = 0; i < pd.length; i += 40) { // 1-in-10 pixel stride
          acc += Math.abs(pd[i] - pPrev[i]) + Math.abs(pd[i + 1] - pPrev[i + 1]) + Math.abs(pd[i + 2] - pPrev[i + 2]);
        }
        const mean3 = acc / (pd.length / 40) / 3;
        if (mean3 > floor) {
          if ((f - lastEventF) / FPS > 7) pacingGaps.push({ from: lastEventF / FPS, gapS: (f - lastEventF) / FPS });
          lastEventF = f;
        }
        pPrev = pd.slice();
      } else {
        pPrev = pd.slice();
        lastEventF = f;
      }
    }
    n++;
    if (n % 500 === 0) {
      const rate = n / ((Date.now() - t0) / 1000);
      const etaMin = ((frames - skipped - n) / rate / 60).toFixed(1);
      console.log(`  ${n}/${frames} frames · ${rate.toFixed(2)} fps · ETA ${etaMin} min`);
    }
  }
  // U-6 pacing verdict: any >7s event-free window fails the render
  // (unless --lenient) the same way a scene error does.
  if (pacingGaps.length > 0) {
    console.error(`PACING GATE: ${pacingGaps.length} window(s) over 7s without a visual event:`);
    for (const g2 of pacingGaps.slice(0, 12)) console.error(`  from ${g2.from.toFixed(1)}s — ${g2.gapS.toFixed(1)}s`);
    if (!process.argv.includes('--lenient')) {
      console.error('PACING GATE failed — raise the scene event density (U-2 flash, counters, underline seams) before shipping.');
      process.exitCode = 1;
    }
  } else {
    console.log(`pacing gate: no event-free window over 7s across ${frames} frames ✓`);
  }
  console.log(`frames written: ${n} · resumed/skipped: ${skipped} → ${framesDir}`);
  if (sceneRenderErrors.length > 0) {
    console.error(`SCENE ERRORS: ${sceneRenderErrors.length} drawer exception(s):`);
    for (const e of sceneRenderErrors) console.error(`  - ${e.scene}: ${e.message}`);
    if (!process.argv.includes('--lenient')) process.exitCode = 1;
  } else {
    console.log('scene errors: 0 — every drawer completed');
  }
  const totalMs = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(`frame pass: ${totalMs}s (${(n / Math.max(0.001, (Date.now() - t0) / 1000)).toFixed(2)} fps render)`);
  if (gate) {
    const worst = gateStats.reduce((a, b2) => (b2.fgPct < a.fgPct ? b2 : a), gateStats[0]);
    const worstStd = gateStats.reduce((a, b2) => (b2.std < a.std ? b2 : a), gateStats[0]);
    const pass = worst && worst.fgPct >= 3 && worstStd && worstStd.std >= 9;
    console.log(`GATE ${pass ? 'PASS' : 'FAIL'}: min foreground ${worst ? worst.fgPct.toFixed(1) : '?'}% (frame ${worst?.f}), min lum-std ${worstStd ? worstStd.std.toFixed(1) : '?'} (frame ${worstStd?.f}) over ${gateStats.length} samples`);
    if (!pass) process.exitCode = 1;
  }
  // FIX-BT9 (guard hard-fail on the frames path): the raw (--raw) path has
  // had the blocking GUARD GATE since the ship-gate round; the default
  // frames path only logged. The same verdict runs here now — collision
  // violations fail the run (exit 1) unless GUARD_WARN_ONLY=1 or --lenient.
  if (GUARD_ON && guardViolations > 0) {
    const msg = `GUARD GATE: ${guardViolations} collision violation(s) on the frames path`;
    if (process.env.GUARD_WARN_ONLY === '1' || process.argv.includes('--lenient')) {
      console.warn(`GUARD GATE WARN-ONLY: ${msg}`);
    } else {
      console.error(msg);
      console.error('GUARD GATE FAIL — fix the collision or set GUARD_WARN_ONLY=1 to ship with the warning.');
      process.exitCode = 1;
    }
  } else {
    console.log(`guard gate: 0 collision violations across ${n} frames ✓`);
  }
  // encode — image2 demuxer over the numbered files (start_number matches
  // the span so a mid-film chunk encodes with the right timestamps)
  const vf = shortMode
    ? 'scale=1080:1920'
    : (SS > 1 ? 'scale=1920:1080:flags=lanczos' : 'scale=1920:1080');
  const ff = spawn('ffmpeg', [
    '-y', '-framerate', String(FPS), '-start_number', String(f0),
    '-i', path.join(framesDir, 'f_%06d.png'),
    '-vf', vf,
    '-c:v', 'libx264', '-preset', 'medium', '-crf', crf,
    '-pix_fmt', 'yuv420p', '-movflags', '+faststart', outPath,
  ], { stdio: ['ignore', 'inherit', 'inherit'] });
  ff.on('close', (code) => {
    console.log(`done: ${n} frames encoded · exit ${code} → ${outPath}`);
    console.log(`audio mux step: ffmpeg -i ${outPath} -i mix.wav -c:v copy -c:a aac -shortest final.mp4`);
    console.log(`full-film concat (after per-chapter renders): ffmpeg -f concat -safe 0 -i chapters.txt -c copy beyond-the-spread.mp4`);
    try { console.log(require(path.join(BUILD, 'theme.js')).typeFloorReport()); } catch { /* best-effort */ }
    process.exit(code ?? 0);
  });
}
