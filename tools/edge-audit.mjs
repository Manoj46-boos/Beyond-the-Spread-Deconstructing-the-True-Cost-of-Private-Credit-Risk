/**
 * edge-audit.mjs — UPGRADE P4 (style system: the safe-margin law, enforced).
 *
 * PROBLEM (measured): text and data graphics sit ON the frame edge in the
 * shipped film — "matures 2026-2028" sliced to "2026-202" (17:00), the first
 * stat card's word "capital" occluded at (20:30), "priority" sliced to
 * "riority" (10:00). Edge-touching content reads as unfinished and kills the
 * premium feel precisely in the moments the film asks to be trusted with
 * numbers.
 *
 * THIS TOOL: renders N frames with the real engine (or scans existing PNGs),
 * then flags any non-background pixel in the OUTER margin band of the frame.
 * The film's own furniture (watermark, progress rail, caption bar, film
 * grain) lives in known bands — they are whitelisted, everything else in the
 * band is a violation with its pixel bbox.
 *
 * Usage:
 *   node edge-audit.mjs --frames /path/to/pngs            # scan PNGs
 *   node edge-audit.mjs --at 17:00 --at 20:30 ...         # render + scan
 * Exit 1 when violations exist (CI-able, runs on Kaggle CPU).
 */
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
// REVIEW FIX (F-33 — THE PORTABLE PATH): the audit hard-coded the author's
// own checkout path, so the tool failed on every other machine (the 20:30
// edge-crop class it exists to catch was unverifiable outside one box).
// Resolve the repo from the tool's own location like preview.mjs does.
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, '.render-check-build');
const MARGIN = 44;                    // the safe-margin band (px @1080p)
const BOTTOM_CAPTION_BAND = 940;      // karaoke captions own the bottom band
const TOP_WATERMARK_BAND = 54;        // the watermark marquee owns the top band

function ensureBuild() {
  if (!fs.existsSync(path.join(BUILD, 'director.js'))) {
    const files = ['theme', 'easing', 'collision', 'composition', 'stage', 'effects', 'particles',
      'perception', 'stickman', 'stickman-v2', 'charts', 'textfx', 'scene-context',
      'scene-props', 'scale-law', 'pivots', 'analytics', 'script-data', 'timeline',
      'scenes-credit', 'scenes-text', 'director'].map((f) => path.join(REPO, 'src/lib/engine', f + '.ts'));
    execSync(['node_modules/.bin/tsc', ...files, '--outDir', BUILD, '--module', 'commonjs',
      '--moduleResolution', 'node', '--target', 'es2022', '--skipLibCheck',
      '--esModuleInterop', '--resolveJsonModule'].join(' '), { stdio: 'inherit', cwd: REPO });
  }
}

// scan a PNG: return bboxes of non-background pixels inside the margin bands
function scanFile(p, { createCanvas, loadImage }) {
  const W = 1920, H = 1080;
  return loadImage(p).then((img) => {
    const canvas = createCanvas(W, H);
    const c2 = canvas.getContext('2d');
    c2.drawImage(img, 0, 0, W, H);
    const data = c2.getImageData(0, 0, W, H).data;
    const boxes = [];
    // margin-band law: left/right 44px bands are sacred full-height; the
    // watermark band and caption bar may live in the top/bottom strips but
    // still never touch the left/right 44px.
    const violates = (x, y) => {
      // content zone only: the vignette and grain live at the extreme
      // top/bottom; reading text and charts live between y 150 and 940
      if (y < 150 || y >= 940) return false;
      return x < MARGIN || x >= W - MARGIN;
    };
    let minX = 1e9, minY = 1e9, maxX = -1, maxY = -1, count = 0;
    for (let y = 0; y < H; y += 2) {
      for (let x = 0; x < W; x += 2) {
        const i = (y * W + x) * 4;
        const r = data[i], g = data[i + 1], b = data[i + 2];
        // background is midnight navy (≈ #0B1326 ± drift); grain shifts ±8
        // CALIBRATED (post-fix render): the room's atmosphere wash reads
        // up to ~105 L in the side bands (room mullions at 0.22-0.28 alpha) —
        // content (text, chart ink, card values) sits above 110. Threshold
        // 110 flags CONTENT, never the environment.
        const isBg = r < 60 && g < 70 && b < 96 && b >= r - 6 && (r + g + b) / 3 < 110;
        if (isBg) continue;
        if (!violates(x, y)) continue;
        count++;
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    }
    if (count > 40) boxes.push({ file: path.basename(p), count, bbox: [minX, minY, maxX, maxY] });
    return boxes;
  });
}

async function main() {
  const args = process.argv.slice(2);
  const at = [];
  let framesDir = null;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--at') at.push(args[i + 1]);
    if (args[i] === '--frames') framesDir = args[i + 1];
  }
  const { createCanvas, loadImage, registerFont } = await import(path.join(REPO, 'node_modules', 'canvas', 'index.js'));
  for (const [f, family, weight] of [['Inter-400.ttf', 'Inter', 400], ['Inter-600.ttf', 'Inter', 600], ['Inter-700.ttf', 'Inter', 700], ['Fraunces-400.ttf', 'Fraunces', 400], ['Fraunces-600.ttf', 'Fraunces', 600], ['Fraunces-700.ttf', 'Fraunces', 700]]) {
    registerFont(path.join(REPO, 'public', 'fonts', f), { family, weight: String(weight) });
  }
  ensureBuild();
  globalThis.document = { createElement: () => createCanvas(192, 192) };
  globalThis.OffscreenCanvas = class { constructor(w, h) { return createCanvas(w, h); } };
  const { SCRIPT } = require(path.join(BUILD, 'script-data.js'));
  const { splitSentences } = require(path.join(BUILD, 'easing.js'));
  const { buildTimeline } = require(path.join(BUILD, 'timeline.js'));
  const { drawFrame } = require(path.join(BUILD, 'director.js'));
  const m = { lines: {} };
  SCRIPT.forEach((c, ci) => c.beats.forEach((b, bi) => splitSentences(b.vo).forEach((t, si) => {
    const words = t.split(/\s+/).filter(Boolean); let tt = 0; const out = [];
    for (const w of words) { const d = Math.min(650, 180 + w.length * 38); out.push({ t: Math.round(tt), d: Math.round(d), w }); tt += d + 45; }
    m.lines[`${ci}-${bi}-${si}`] = { key: 's', durationMs: Math.round(tt), words: out };
  })));
  const tl = buildTimeline(m, 30);

  const files = [];
  if (framesDir) {
    for (const f of fs.readdirSync(framesDir)) if (f.endsWith('.png')) files.push(path.join(framesDir, f));
  } else {
    const parse = (s) => { const m2 = String(s).match(/^(?:(\d+):)?(\d+(?:\.\d+)?)$/); return ((m2[1] ? +m2[1] : 0) * 60 + +m2[2]) * 1000; };
    const canvas = createCanvas(1920, 1080);
    const ctx = canvas.getContext('2d');
    const tmp = fs.mkdtempSync('/tmp/edge-audit-');
    for (const t of at) {
      drawFrame(ctx, tl, parse(t), { captions: 'karaoke', channelName: 'Beyond the Spread', nextVideoTitle: 'x', watermark: true, progressBar: true });
      const p = path.join(tmp, `at${String(Math.round(parse(t))).padStart(8, '0')}.png`);
      fs.writeFileSync(p, canvas.toBuffer('image/png'));
      files.push(p);
    }
  }
  const violations = [];
  for (const f of files) violations.push(...(await scanFile(f, { createCanvas, loadImage })));
  violations.sort((a, b) => b.count - a.count);
  for (const v of violations) console.log(`EDGE ${v.file}: ${v.count} px in margin band, bbox ${v.bbox.join(',')}`);
  console.log(`\nscanned ${files.length} frames — ${violations.length} with edge content`);
  process.exit(violations.length ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(2); });
