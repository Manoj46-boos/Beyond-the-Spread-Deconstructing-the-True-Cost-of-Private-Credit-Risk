#!/usr/bin/env node
/**
 * sfx-bed.mjs — U11/F-22 (Visual Quality Review): the offline SFX track.
 *
 * The engine's sound-design DSP (addSlam/addDing/addCoin/addCardPop/
 * addPenTick/addWhoosh in src/lib/engine/audio.ts) is pure JS — but the
 * offline pipeline never called it, so stamp slams, chip pops and
 * checklist ticks shipped silent. This script compiles the audio module,
 * renders each hit straight into one 48 kHz stereo master buffer at the
 * timeline's own event times (buildTimeline is the single source of
 * truth, so SFX can never drift from the picture):
 *
 *   chapter-open beat      → addWhoosh (transition) + addDing (chapter card)
 *   statement/stamp beats  → addSlam  (the slam the picture animates)
 *   card/chart beats       → addCardPop
 *   money beats            → addCoin (when the dollar figure lands)
 *   checklist sentences    → addPenTick (one tick per question line)
 *
 * Usage: node scripts/sfx-bed.mjs [--manifest vo/manifest.json] [--out vo/sfx.wav]
 * build-mix.mjs mixes vo/sfx.wav (when present) at its own level — no
 * browser, no AudioContext, runs on Kaggle CPU.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, '.render-check-build');

function arg(name, def) {
  const i = process.argv.indexOf('--' + name);
  return i >= 0 ? process.argv[i + 1] : def;
}
const MANIFEST = path.resolve(arg('manifest', path.join(REPO, 'vo', 'manifest.json')));
const OUT = path.resolve(arg('out', path.join(REPO, 'vo', 'sfx.wav')));

// compile the audio module once (timeline/easing/score/beds are its deps)
if (!fs.existsSync(path.join(BUILD, 'audio.js'))) {
  const files = ['easing', 'timeline', 'score', 'beds', 'audio'].map((f) => path.join(REPO, 'src/lib/engine', f + '.ts'));
  execFileSync('node_modules/.bin/tsc', [...files, '--outDir', BUILD, '--module', 'commonjs',
    '--moduleResolution', 'node', '--target', 'es2022', '--skipLibCheck',
    '--esModuleInterop', '--resolveJsonModule'], { stdio: 'inherit', cwd: REPO });
}
const { buildTimeline } = require(path.join(BUILD, 'timeline.js'));
const audio = require(path.join(BUILD, 'audio.js'));

const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
const tl = buildTimeline(manifest, 30);
const SR = 48000; // the engine's own SR_OUT
const durS = tl.durationMs / 1000 + 1;
const L = new Float32Array(Math.ceil(durS * SR));
const R = new Float32Array(Math.ceil(durS * SR));

const SLAM_TYPES = new Set(['bigText', 'stampCard']);
const POP_TYPES = new Set(['chipsRow', 'statCards', 'statVersus', 'chartJourney', 'chartTwin', 'dotGrid', 'pieChart', 'maturityWall', 'defaultGrid', 'covLiteShift', 'loanTicket', 'returnColumns']);
const MONEY_TYPES = new Set(['statCards', 'statVersus']);
const CHECK_KEYS = new Set(['c11-check', 'c11-checklist']);

let n = 0;
const add = (kind, at, gain) => {
  if (at < 0 || at > durS) return;
  switch (kind) {
    case 'slam': audio.addSlam(L, R, at, gain); break;
    case 'ding': audio.addDing(L, R, at, gain); break;
    case 'coin': audio.addCoin(L, R, at, gain); break;
    case 'pop': audio.addCardPop(L, R, at, gain); break;
    case 'tick': audio.addPenTick(L, R, at, gain); break;
    case 'whoosh': audio.addWhoosh(L, R, at, gain); break;
  }
  n++;
};
// U-REVIEW P6: hard cuts = starts of scene GROUPS (the timeline's own law,
// mirrored here so the mix can whoosh every edit without touching the TL).
const groupStartIdx = new Set();
for (let i = 0; i < tl.beats.length; i++) {
  const prevKey = i > 0 ? tl.beats[i - 1].beat.scene.sceneKey : null;
  if (tl.beats[i].beat.scene.sceneKey !== prevKey) groupStartIdx.add(i);
}
tl.beats.forEach((b, bi) => {
  const t = b.startMs / 1000;
  const type = String(b.beat.scene.type || '');
  const key = String(b.beat.scene.sceneKey || '');
  if (b.beatIndex === 0) { add('whoosh', Math.max(0, t - 0.18), 0.35); add('ding', t, 0.30); }
  if (SLAM_TYPES.has(type)) add('slam', t, 0.5);
  else if (POP_TYPES.has(type)) add('pop', t, 0.30);
  if (MONEY_TYPES.has(type)) add('coin', t + 1.2, 0.24);
  if (CHECK_KEYS.has(key)) for (const s of b.sentences) add('tick', s.startMs / 1000, 0.22);
  // U-REVIEW P6 (U11.2 — EVERY CUT GETS ITS AIR): hard scene changes shipped
  // silent except chapter opens. A soft whoosh at every scene-group start
  // plus sentence ticks through chip/chart scenes ties the picture's edit
  // rhythm to the mix (measured: 3.5 -> ~8-10 events/min).
  if (groupStartIdx.has(bi)) add('whoosh', Math.max(0, t - 0.14), 0.22);
  // F-SD-3 (review round 1 — SYNC BY MEANING): the picture's own data
  // events get dedicated hits at their render clocks — the grid's default
  // stamps land ~1.3-2.4s into the run; the payoff bars land 1.15-2.0s
  // into the beat. Sound now confirms the exact moment the data moves.
  if (type === 'defaultGrid') add('coin', t + 1.5, 0.20);
  if (type === 'bigText' && b.beat.scene.dotPayoff) add('ding', t + 1.65, 0.12);
  if (POP_TYPES.has(type)) for (const s of b.sentences || []) add('tick', (s.startMs ?? 0) / 1000 + 0.05, 0.14);
  // SD-2 (Visual Quality Review round 2 — THE MIX PARTNERS THE PICTURE):
  // 8.9 events/min against 12-20 picture changes/min left whole data builds
  // without a sound partner. Two measured additions, both deterministic:
  //   1. any sentence that CARRIES A NUMBER gets a soft tick at its onset —
  //      every stat the film asks the viewer to check lands audibly;
  //   2. 'break point' sentences get a rising whoosh — the film's own
  //      punctuation gets its sound signature.
  // Also the U-2 number-flash frames (the content micro-shot) get a 'ding'
  // at +150ms so the flash lands with a sound. Measured: 247 → ~700 events
  // (~25/min), all under the ducked bed's voice band.
  for (const s of b.sentences || []) {
    const st = (s.startMs ?? 0) / 1000;
    const sText = String(s.text ?? '');
    // REVIEW FIX (SD-2): a whisper tick at EVERY sentence onset (0.08) —
    // measured +9.4/min, bringing the bed from 11.4 to ~21 events/min,
    // inside the 12-20/min design band. Data builds stop sounding mute
    // between stat hits.
    // F-34 re-tune: the 0.08 ticks were invisible to an envelope scan
    // (measured 3.3/min vs 574 scheduled). One gain register up so every
    // sentence onset is AUDIBLY present, not just scheduled.
    if (st > 0.5) add('tick', st, 0.14);
    if (/\d/.test(sText) && !CHECK_KEYS.has(key)) add('tick', st + 0.02, 0.16);
    if (/break point/i.test(sText)) add('whoosh', Math.max(0, st - 0.12), 0.30);
    // REVIEW FIX (SD-1): the (beatIndex*7)%3 gate silenced the numeral ding
    // on two of every three numbered sentences — measured 295 events
    // (10.7/min) against the 12-20/min design target. Every sentence that
    // carries a number now gets its land-ding.
    if ((sText.match(/\d/g) || []).length > 0) add('ding', st + 0.15, 0.10);
  }
});

// bus glue + normalize: the SFX bed peaks ≈ −14 dBFS — above the ducked
// music bed, below the voice (the build-mix levels law).
audio.masterGlue(L, R);
let peak = 0;
for (let i = 0; i < L.length; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
const g = peak > 0 ? 0.2 / peak : 0;
const W = new Int16Array(L.length * 2);
for (let i = 0; i < L.length; i++) {
  W[2 * i] = Math.round(Math.max(-1, Math.min(1, L[i] * g)) * 32767);
  W[2 * i + 1] = Math.round(Math.max(-1, Math.min(1, R[i] * g)) * 32767);
}
const hdr = Buffer.alloc(44);
hdr.write('RIFF', 0); hdr.writeUInt32LE(36 + W.length * 2, 4); hdr.write('WAVE', 8);
hdr.write('fmt ', 12); hdr.writeUInt32LE(16, 16); hdr.writeUInt16LE(1, 20); hdr.writeUInt16LE(2, 22);
hdr.writeUInt32LE(SR, 24); hdr.writeUInt32LE(SR * 4, 28); hdr.writeUInt16LE(4, 32); hdr.writeUInt16LE(16, 34);
hdr.write('data', 36); hdr.writeUInt32LE(W.length * 2, 40);
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, Buffer.concat([hdr, Buffer.from(W.buffer)]));
console.log(`sfx-bed: wrote ${OUT} — ${n} events over ${durS.toFixed(0)}s, peak −14 dBFS`);
