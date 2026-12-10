#!/usr/bin/env node
/**
 * retention-report.mjs — R9 (Premium Visual Audit): THE RETENTION LOOP.
 *
 * The film is a living build: publish the cut, feed YouTube Studio's
 * audience-retention export back, and re-stage the worst-retention beats.
 * This tool closes that loop offline:
 *
 *   node scripts/retention-report.mjs --csv retention.csv [--cut]
 *
 * CSV format (either works):
 *   - YouTube Studio export rows: "0:05,72.1%" style (time, % watched)
 *   - plain rows: seconds,percent  ("12.5,68.4")
 * Output: the retention at every beat's midpoint, the 10 worst beats
 * (the re-stage queue — exactly what beatRetention() rides back into the
 * timeline for the next build) and per-chapter averages.
 */
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, '.render-check-build');

if (!fs.existsSync(path.join(BUILD, 'director.js'))) {
  console.error('engine build missing — run any kaggle-render.mjs pass once (it compiles .render-check-build)');
  process.exit(2);
}

const arg = (name, def) => {
  const i = process.argv.indexOf('--' + name);
  return i >= 0 ? process.argv[i + 1] : def;
};
const csvPath = arg('csv');
const cut = process.argv.includes('--cut');
if (!csvPath || !fs.existsSync(csvPath)) {
  console.error('usage: node scripts/retention-report.mjs --csv <retention.csv> [--cut]');
  process.exit(2);
}

// parse the CSV → [{ s: seconds, pct: percent-watched }]
const rows = fs.readFileSync(csvPath, 'utf8').split(/\r?\n/).filter(Boolean);
const pts = [];
for (const r of rows) {
  const m = r.match(/^(?:(\d+):)?(\d+(?:\.\d+)?)[,;\t ]+(\d+(?:\.\d+)?)\s*%?$/);
  if (!m) continue;
  const s = (m[1] ? Number(m[1]) * 60 : 0) + Number(m[2]);
  const pct = Number(m[3]);
  pts.push({ s, pct });
}
if (pts.length < 2) {
  console.error('could not parse retention rows (need "time,percent" pairs)');
  process.exit(2);
}

// the timeline — same estimator the offline render path uses when no TTS
// manifest exists (identical to kaggle-render.mjs)
const { SCRIPT } = require(path.join(BUILD, 'script-data.js'));
const { splitSentences } = require(path.join(BUILD, 'easing.js'));
const { buildTimeline } = require(path.join(BUILD, 'timeline.js'));
const manifest = { lines: {} };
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
const tl = buildTimeline(manifest, 30, { cut });
const pctAt = (sec) => {
  const a = pts.reduce((best, p) => (Math.abs(p.s - sec) < Math.abs(best.s - sec) ? p : best), pts[0]);
  return a.pct;
};

const perBeat = tl.beats.map((b) => {
  const mid = (b.startMs + (b.endMs - b.startMs) * 0.5) / 1000;
  return {
    id: `${b.chapter}-${b.beatIndex}`,
    chapter: b.chapter,
    type: b.beat.scene.type,
    startS: b.startMs / 1000,
    pct: pctAt(mid),
  };
});
const worst = [...perBeat].sort((a, b) => a.pct - b.pct).slice(0, 10);
console.log(`retention: ${pts.length} rows · film ${(tl.durationMs / 60000).toFixed(1)} min${cut ? ' (CUT)' : ''}`);
console.log('\nWORST 10 (the re-stage queue — fix these first):');
worst.forEach((b) => console.log(`  beat ${b.id.padStart(5)}  ${String(b.type).padEnd(15)} @ ${b.startS.toFixed(0)}s  ${b.pct.toFixed(1)}%`));
console.log('\nPER CHAPTER:');
for (const c of tl.chapters) {
  const bs = perBeat.filter((b) => b.chapter === c.index);
  const avg = bs.reduce((a, b) => a + b.pct, 0) / Math.max(1, bs.length);
  console.log(`  ch${String(c.index).padStart(2)} "${c.title}"  avg ${avg.toFixed(1)}%  (${bs.length} beats)`);
}
// the machine-readable tail: beatRetention() rows for the next build
fs.mkdirSync(path.join(REPO, '.render-assets'), { recursive: true });
fs.writeFileSync(path.join(REPO, '.render-assets', 'retention-worst.json'),
  JSON.stringify({ generatedAt: new Date().toISOString(), cut, worst }, null, 2));
console.log('\nwrote .render-assets/retention-worst.json');
