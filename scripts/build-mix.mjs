#!/usr/bin/env node
/**
 * build-mix.mjs — AUDIT-PASS F02/U08: the OFFLINE AUDIO MIX BUILDER.
 *
 * The repo's render-full.sh required vo/mix.wav, but the only mixer lived
 * in the browser (audio.ts renderMix() is AudioContext-bound) — on Kaggle
 * the pipeline shipped a silent film or halted at step 3. This script
 * builds the mix with node + ffmpeg only:
 *
 *   1. builds the frame-accurate timeline from the repo's own
 *      buildTimeline() with the Edge-TTS manifest (word-accurate offsets),
 *   2. emits ONE ffmpeg invocation that delays every sentence clip to its
 *      absolute sentence start (adelay) and mixes them (amix, normalize=0),
 *   3. if vo/bed.wav exists (a pre-rendered music bed), sidechain-duck it
 *      under the VO and mix both; else the VO track IS the mix.
 *
 * Usage: node scripts/build-mix.mjs [--vo vo] [--out vo/mix.wav]
 * Free tools only; runs on Kaggle CPU. No browser, no Web Audio.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, '.render-check-build');

function arg(name, def) {
  const i = process.argv.indexOf('--' + name);
  return i >= 0 ? process.argv[i + 1] : def;
}
const VO = path.resolve(REPO, arg('vo', 'vo'));
const OUT = path.resolve(REPO, arg('out', path.join('vo', 'mix.wav')));

if (!fs.existsSync(BUILD + '/timeline.js')) {
  console.error('build-mix: the engine build is missing — run the compile step first (scripts/kaggle-render.mjs does it automatically).');
  process.exit(1);
}
const manifestPath = path.join(VO, 'manifest.json');
if (!fs.existsSync(manifestPath)) {
  console.error(`build-mix: ${manifestPath} not found — run scripts/kaggle-voice.py first.`);
  process.exit(1);
}
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

globalThis.document = { createElement: () => require('canvas').createCanvas(192, 192) };
globalThis.OffscreenCanvas = class { constructor(w, h) { return require('canvas').createCanvas(w, h); } };

const { SCRIPT } = require(path.join(BUILD, 'script-data.js'));
const { buildTimeline } = require(path.join(BUILD, 'timeline.js'));
const tl = buildTimeline(manifest, 30);

// every sentence clip + its absolute offset
const items = [];
for (const b of tl.beats) {
  for (const s of b.sentences) {
    const key = s.lineId;
    const entry = manifest.lines[key];
    if (!entry) { console.error(`build-mix: manifest is missing "${key}" — regenerate the manifest with scripts/kaggle-voice.py`); process.exit(1); }
    const clip = path.join(VO, `${key}.mp3`);
    if (!fs.existsSync(clip)) { console.error(`build-mix: missing voice clip ${clip}`); process.exit(1); }
    items.push({ clip, startMs: Math.max(0, Math.round(s.startMs)) });
  }
}
if (!items.length) { console.error('build-mix: no sentence clips resolved'); process.exit(1); }
console.log(`build-mix: ${items.length} sentence clips · film ${ (tl.durationMs / 60000).toFixed(2) } min`);

// one ffmpeg graph: N inputs → per-input adelay → amix (no normalization;
// the clips do not overlap in the timeline), loudnorm-safe output level
const args = ['-y'];
for (const it of items) args.push('-i', it.clip);
const filters = [];
let idx = 0;
for (const it of items) {
  filters.push(`[${idx}:a]aresample=44100,aformat=channel_layouts=mono,adelay=${it.startMs}|${it.startMs}[d${idx}]`);
  idx++;
}
const mixIn = items.map((_, i) => `[d${i}]`).join('');
filters.push(`${mixIn}amix=inputs=${items.length}:normalize=0:dropout_transition=0[vocal]`);
const bedPath = path.join(VO, 'bed.wav');
const sfxPath = path.join(VO, 'sfx.wav');
let trackIdx = items.length; // next free ffmpeg input index
if (fs.existsSync(bedPath)) {
  // the bed ducks under the vocals (sidechaincompress) — the shipped mix law.
  // F-22 fix: [vocal] is consumed by BOTH the sidechain and the final mix —
  // a filter label may only feed one consumer, so it splits here (asplit);
  // the un-split graph truncated the whole mix to the first clip's length.
  filters.push(`[vocal]asplit=2[vc][vs]`);
  args.push('-i', bedPath);
  const bIdx = trackIdx++;
  filters.push(`[${bIdx}:a]aresample=44100,aformat=channel_layouts=stereo[bed]`);
  filters.push(`[bed][vc]sidechaincompress=threshold=0.03:ratio=8:attack=120:release=600[bedduck]`);
  // U11/F-22: the SFX bed (vo/sfx.wav, from scripts/sfx-bed.mjs) mixes at
  // its own level between the ducked music and the voice.
  if (fs.existsSync(sfxPath)) {
    args.push('-i', sfxPath);
    const sIdx = trackIdx++;
    filters.push(`[${sIdx}:a]aresample=44100,aformat=channel_layouts=stereo[sfx]`);
    filters.push(`[vs][bedduck][sfx]amix=inputs=3:normalize=0:duration=first[out]`);
  } else {
    filters.push(`[vs][bedduck]amix=inputs=2:normalize=0:duration=first[out]`);
  }
} else {
  if (fs.existsSync(sfxPath)) {
    args.push('-i', sfxPath);
    const sIdx = trackIdx++;
    filters.push(`[${sIdx}:a]aresample=44100,aformat=channel_layouts=stereo[sfx]`);
    filters.push(`[vocal][sfx]amix=inputs=2:normalize=0:duration=first[out]`);
    console.log('build-mix: vo/sfx.wav mixed; no vo/bed.wav — run scripts/music-bed.mjs for the score');
  } else {
    filters.push(`[vocal]anull[out]`);
    console.log('build-mix: no vo/bed.wav / vo/sfx.wav — the mix is the voice track (run scripts/music-bed.mjs and scripts/sfx-bed.mjs)');
  }
}
args.push('-filter_complex', filters.join(';'), '-map', '[out]', '-t', String(Math.ceil(tl.durationMs / 1000) + 1),
  '-ar', '44100', '-ac', '2', OUT);

fs.mkdirSync(path.dirname(OUT), { recursive: true });
const ff = spawn('ffmpeg', args, { stdio: ['ignore', 'inherit', 'inherit'] });
ff.on('close', (code) => {
  if (code === 0) console.log(`build-mix: wrote ${OUT} — the offline mix is ready (render-full.sh muxes it)`);
  process.exit(code ?? 0);
});
