#!/usr/bin/env node
/**
 * manifest-gate.mjs — F-25 (Visual Quality Review): the QA gates ran on a
 * synthetic estimator manifest, so the real voice pass (kaggle-voice.py)
 * could ship a broken manifest — every line 1000ms, zero word timings —
 * and pass every gate. This gate checks the REAL manifest:
 *   1. every line has words[] and a real durationMs (> 400ms);
 *   2. every mp3 exists and its ffprobe length agrees with the manifest
 *      duration within 15% (catches truncated audio vs stale metadata);
 *   3. total speech within 40% of the script's word count / 150 wpm —
 *      catches a globally collapsed timeline.
 * Usage: node tools/manifest-gate.mjs [--vo vo]   (exit 1 on failure)
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const VO = path.resolve(process.argv[process.argv.indexOf('--vo') + 1] || 'vo');
const REPO = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

const manifestPath = path.join(VO, 'manifest.json');
if (!fs.existsSync(manifestPath)) {
  console.error(`manifest-gate: ${manifestPath} not found — run scripts/kaggle-voice.py first`);
  process.exit(1);
}
const { lines } = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const entries = Object.entries(lines);
const errors = [];

for (const [key, line] of entries) {
  if (!Array.isArray(line.words) || line.words.length === 0) errors.push(`${key}: 0 word timings`);
  if (!line.durationMs || line.durationMs < 400) errors.push(`${key}: durationMs ${line.durationMs} (1s-fallback class)`);
  const mp3 = path.join(VO, `${key}.mp3`);
  if (!fs.existsSync(mp3)) { errors.push(`${key}: mp3 missing`); continue; }
  let probe = '';
  try {
    probe = execFileSync('ffprobe', ['-v', 'quiet', '-show_entries', 'format=duration', '-of', 'csv=p=0', mp3], { encoding: 'utf8' }).trim();
  } catch {
    errors.push(`${key}: ffprobe failed`); continue;
  }
  const real = Math.round(parseFloat(probe) * 1000);
  if (Number.isFinite(real) && Math.abs(real - line.durationMs) > Math.max(400, real * 0.15)) {
    errors.push(`${key}: manifest ${line.durationMs}ms vs audio ${real}ms (>15% drift)`);
  }
}

// speech-volume sanity: 3486-word script at ~150 wpm ≈ 23 min
const totalMs = entries.reduce((a, [, l]) => a + (l.durationMs || 0), 0);
const scriptWords = entries.reduce((a, [, l]) => a + (l.words || []).length, 0);
const expectMs = (scriptWords / 150) * 60 * 1000;
if (expectMs > 0 && Math.abs(totalMs - expectMs) > expectMs * 0.4) {
  errors.push(`total speech ${(totalMs / 60000).toFixed(1)} min vs expected ${(expectMs / 60000).toFixed(1)} min for ${scriptWords} words — collapsed timeline?`);
}

if (errors.length) {
  console.error(`manifest-gate: FAIL — ${errors.length} problem(s):`);
  for (const e of errors.slice(0, 20)) console.error('  ' + e);
  process.exit(1);
}
console.log(`manifest-gate: PASS — ${entries.length} lines, ${(totalMs / 60000).toFixed(2)} min speech, ${scriptWords} words timed`);
