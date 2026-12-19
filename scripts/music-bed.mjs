/**
 * music-bed.mjs — OFFLINE SCORE RENDERER (the missing piece of the Kaggle pipeline).
 *
 * The repo's browser-only audio.ts can't run on Kaggle (AudioContext-bound),
 * so build-mix.mjs ships a voice-only mix. This script renders the missing
 * music bed with pure-JS DSP (no AudioContext, no npm deps) and writes a
 * 16-bit stereo WAV. build-mix.mjs already sidechain-ducks vo/bed.wav under
 * the VO, so this slots into the existing pipeline unchanged:
 *
 *   node scripts/music-bed.mjs --dur 1540 --out vo/bed.wav [--manifest vo/manifest.json]
 *   node scripts/build-mix.mjs --vo vo --out vo/mix.wav      (ducks the bed)
 *
 * Design: D-minor documentary bed @76 BPM. U-3/SD-1/SD-3 (Visual Quality
 * Review round 2 — THE SCORE HAS AN ARRANGEMENT): the shipped bed looped
 * ONE four-bar progression ~131 times for 27.6 minutes — by minute 4 it was
 * furniture, by minute 15 irritation. The bed is now a SECTION MAP keyed to
 * the film's own chapters (read from the voice manifest's timeline — the
 * same buildTimeline the picture uses, so score and picture agree):
 *   - four progressions: main (i–VI–III–VII), sub (i–VI–iv–V), tense
 *     (i–iv–VI–V with a minor-2nd shimmer), finale (i–VI–VII–i, one octave
 *     lifted on the last 2 bars of every 8, resolved in the outro);
 *   - per-chapter energy (0.7–1.0) so acts breathe at different dynamics;
 *   - a 2.4s noise+gliss RISER into every chapter start (mixed under the
 *     picture's own whoosh);
 *   - chapter 10 (the checklist) runs a PULSE bed: heartbeat on every beat,
 *     intensity ramping across the chapter — the recap builds;
 *   - the outro restates harmony over a D-major tierce.
 * Benchmark: an arrangement arc to the finale ("use sound design to amplify
 * key moments" — the explainer-sound guidance; SD-3's no-arc defect).
 * Without a manifest the sections fall back to equal-time segments of the
 * same map (still an arrangement, just not chapter-locked).
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

function argStr(name, def) {
  const i = process.argv.indexOf('--' + name);
  return i >= 0 ? process.argv[i + 1] : def;
}
const DUR = Number(argStr('dur', 60));   // seconds
const SR = 48000;
const OUT = argStr('out', 'bed.wav');
const MANIFEST = argStr('manifest', null);
const BPM = 76, BEAT = 60 / BPM, BAR = BEAT * 4;

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, '.render-check-build');

const notes = { D2: 73.42, A2: 110.0, D3: 146.83, F3: 174.61, A3: 220.0, Bb2: 116.54, F2: 87.31, C3: 130.81, Bb3: 233.08, C4: 261.63, E4: 329.63, D4: 293.66, F4: 349.23, A4: 440.0, G3: 196.0, E3: 164.81, G2: 98.0, Eb3: 155.56, Fs3: 185.0 };
// U-3: four progressions, one chord per bar
const PROGS = {
  main: [   // i–VI–III–VII (the shipped progression)
    { root: 'D2', pad: ['D3', 'F3', 'A3'] },
    { root: 'Bb2', pad: ['Bb3', 'D4', 'F3'] },
    { root: 'F2', pad: ['F3', 'A3', 'C4'] },
    { root: 'C3', pad: ['E3', 'G3', 'C4'] },
  ],
  sub: [    // i–VI–iv–V (the Bb-color answer rooms)
    { root: 'D2', pad: ['D3', 'F3', 'A3'] },
    { root: 'Bb2', pad: ['Bb3', 'D4', 'F3'] },
    { root: 'G2', pad: ['G3', 'Bb3', 'D4'] },
    { root: 'A2', pad: ['A3', 'C4', 'E4'] },
  ],
  tense: [  // i–iv–VI–V + minor-2nd shimmer (the covenant/fraud rooms)
    { root: 'D2', pad: ['D3', 'F3', 'A3'], clash: 'Eb3' },
    { root: 'G2', pad: ['G3', 'Bb3', 'D4'] },
    { root: 'Bb2', pad: ['Bb3', 'D4', 'F3'] },
    { root: 'A2', pad: ['A3', 'C4', 'E4'] },
  ],
  finale: [ // i–VI–VII–i rising (the checklist + outro)
    { root: 'D2', pad: ['D3', 'F3', 'A3'] },
    { root: 'Bb2', pad: ['Bb3', 'D4', 'F3'] },
    { root: 'C3', pad: ['E3', 'G3', 'C4'] },
    { root: 'D3', pad: ['D4', 'F3', 'A3'] },
  ],
};
// the spread motif — D–F–E–A, felt piano
const MOTIF = [['D4', 0.0, 1.5], ['F4', 1.5, 1.0], ['E4', 2.5, 1.0], ['A4', 3.5, 2.0]];

// the section map (U-3) — keyed by CHAPTER index
const SECTIONS = [
  { prog: 'main', energy: 0.9, motifEvery: 4 },    // 0 hook — the motif states
  { prog: 'main', energy: 0.8, motifEvery: 8 },    // 1 the buyers
  { prog: 'main', energy: 0.75, motifEvery: 8 },   // 2 the payment
  { prog: 'sub', energy: 0.8, motifEvery: 8 },     // 3 defaults
  { prog: 'sub', energy: 0.7, motifEvery: 12 },    // 4 senior secured
  { prog: 'tense', energy: 0.85, motifEvery: 12 }, // 5 covenants
  { prog: 'tense', energy: 0.9, motifEvery: 8 },   // 6 fraud
  { prog: 'main', energy: 0.75, motifEvery: 12 },  // 7 maturity wall
  { prog: 'sub', energy: 0.7, motifEvery: 12 },    // 8 value vs access
  { prog: 'main', energy: 0.8, motifEvery: 8 },    // 9 return evidence
  { prog: 'finale', energy: 1.0, motifEvery: 4, pulse: true }, // 10 checklist
];

// chapter starts (seconds): from the voice manifest's timeline when present
function chapterStarts() {
  if (MANIFEST && fs.existsSync(MANIFEST)) {
    try {
      if (!fs.existsSync(path.join(BUILD, 'timeline.js'))) {
        const files = [
          'theme', 'easing', 'collision', 'composition', 'stage', 'effects', 'particles',
          'perception', 'stickman', 'stickman-v2', 'charts', 'textfx', 'scene-context',
          'scene-props', 'scale-law', 'pivots', 'analytics', 'script-data', 'timeline',
          'scenes-credit', 'scenes-text', 'director',
        ].map((f) => path.join(REPO, 'src', 'lib', 'engine', f + '.ts'));
        execFileSync('node_modules/.bin/tsc', [...files,
          '--outDir', BUILD, '--module', 'commonjs', '--moduleResolution', 'node',
          '--target', 'es2022', '--skipLibCheck', '--esModuleInterop', '--resolveJsonModule'],
          { stdio: 'inherit', cwd: REPO });
      }
      const req = createRequire(path.join(REPO, 'package.json'));
      const { buildTimeline } = req(path.join(BUILD, 'timeline.js'));
      const tl = buildTimeline(JSON.parse(fs.readFileSync(MANIFEST, 'utf8')), 30);
      TL_SILENCE = tl.silenceWindows ?? [];
      const starts = tl.chapters.map((c) => c.startMs / 1000);
      console.log(`music-bed: sections keyed to ${starts.length} chapters from ${MANIFEST}`);
      return starts;
    } catch (e) {
      console.log(`music-bed: manifest present but timeline build failed (${String(e && e.message || e).slice(0, 80)}) — uniform sections`);
      return null;
    }
  }
  return null;
}
// F-SD-1: the timeline's dramatic-silence windows (dropOut beats), captured
// during the chapter map build; null when no manifest was available.
let TL_SILENCE = null;
const CH_STARTS = chapterStarts();

function sectionAt(tS) {
  if (!CH_STARTS || CH_STARTS.length === 0) {
    const seg = DUR / SECTIONS.length;
    const idx = Math.min(SECTIONS.length - 1, Math.floor(tS / seg));
    return { ...SECTIONS[idx], start: idx * seg };
  }
  let ci = 0;
  for (let i = 0; i < CH_STARTS.length; i++) if (tS >= CH_STARTS[i]) ci = i;
  return { ...SECTIONS[Math.min(ci, SECTIONS.length - 1)], start: CH_STARTS[ci] };
}
function riserP(tS) {
  if (!CH_STARTS || CH_STARTS.length < 2) return 0;
  for (const s0 of CH_STARTS) {
    if (s0 > 2 && tS < s0 && tS > s0 - 2.4) return (tS - (s0 - 2.4)) / 2.4; // 0..1
  }
  return 0;
}

const L = new Float32Array(DUR * SR), R = new Float32Array(DUR * SR);
const TAU = Math.PI * 2;
function addSine(buf, f, t0, t1, amp, attack = 0.4, release = 0.8, detune = 0.0) {
  const i0 = Math.max(0, Math.floor(t0 * SR)), i1 = Math.min(buf.length, Math.floor(t1 * SR));
  for (let i = i0; i < i1; i++) {
    const x = (i - i0) / SR;
    const env = Math.min(1, x / attack) * Math.min(1, (t1 - t0 - x) / release);
    buf[i] += Math.sin(TAU * (f + detune) * x) * amp * env;
  }
}
// U-3: the riser — noise swell + a rising gliss under each chapter start
{
  const rnd = (i) => (Math.sin(i * 12.9898) * 43758.5453) % 1;
  for (let i = 0; i < L.length; i++) {
    const tS = i / SR;
    const p = riserP(tS);
    if (p > 0) {
      const env = p * p * 0.14;
      const hp = (rnd(i) * 2 - 1) - (rnd(i - 40) * 2 - 1);
      L[i] += hp * env; R[i] += hp * env * 0.94;
      const gl = Math.sin(TAU * (110 + 130 * p) * tS) * env * 0.5;
      L[i] += gl; R[i] += gl;
    }
  }
}
// the pad/heartbeat/motif loop — section-aware
for (let bar = 0; bar * BAR < DUR; bar++) {
  const t0 = bar * BAR;
  const sec = sectionAt(t0);
  const prog = PROGS[sec.prog];
  const chord = prog[bar % 4];
  const E = sec.energy;
  // the checklist pulse: intensity ramps 0.55→1.0 across the chapter window
  let pulse = 1;
  if (sec.pulse && CH_STARTS) {
    const ci = CH_STARTS.indexOf(sec.start);
    const nextStart = CH_STARTS[ci + 1] ?? DUR;
    pulse = 0.55 + 0.45 * Math.min(1, (t0 - sec.start) / Math.max(60, nextStart - sec.start));
  }
  const lift = sec.prog === 'finale' && (bar % 8) >= 6 ? 2 : 1; // the octave lift
  for (const n of chord.pad) {
    const f = notes[n] * lift;
    addSine(L, f, t0, Math.min(DUR, t0 + BAR + 0.5), 0.055 * E * pulse, 1.2, 1.5, +0.7);
    addSine(R, f, t0, Math.min(DUR, t0 + BAR + 0.5), 0.055 * E * pulse, 1.2, 1.5, -0.7);
    addSine(L, f * 2, t0, Math.min(DUR, t0 + BAR), 0.012 * E * pulse, 1.5, 1.0);
    addSine(R, f * 2, t0, Math.min(DUR, t0 + BAR), 0.012 * E * pulse, 1.5, 1.0);
  }
  if (chord.clash) {
    addSine(L, notes[chord.clash], t0, Math.min(DUR, t0 + BAR), 0.014 * E, 1.6, 1.2, +0.4);
    addSine(R, notes[chord.clash], t0, Math.min(DUR, t0 + BAR), 0.014 * E, 1.6, 1.2, -0.4);
  }
  addSine(L, notes[chord.root], t0, Math.min(DUR, t0 + BAR), 0.05 * E * pulse, 0.3, 0.4);
  addSine(R, notes[chord.root], t0, Math.min(DUR, t0 + BAR), 0.05 * E * pulse, 0.3, 0.4);
  // heartbeat: beats 1 & 3 (every beat in the checklist pulse)
  const beats = sec.pulse ? [0, 1, 2, 3] : [0, 2];
  for (const b of beats) {
    const tb = t0 + b * BEAT;
    addSine(L, 55, tb, Math.min(DUR, tb + 0.28), 0.09 * E * pulse, 0.01, 0.26);
    addSine(R, 55, tb, Math.min(DUR, tb + 0.28), 0.09 * E * pulse, 0.01, 0.26);
  }
  // the string trio + piano partials (level-matched, phone-audible)
  for (const n of chord.pad) {
    const f = notes[n] * 2 * lift;
    for (const [buf, det] of [[L, +1.8], [L, -1.2], [R, +0.9], [R, -2.1]]) {
      addSine(buf, f, t0, Math.min(DUR, t0 + BAR + 0.4), 0.020 * E * pulse, 1.9, 1.3, det);
    }
    for (const [buf, det] of [[L, +2.4], [R, -1.6]]) {
      addSine(buf, f * 2, t0, Math.min(DUR, t0 + BAR), 0.012 * E * pulse, 2.2, 1.0, det);
      addSine(buf, f * 3, t0, Math.min(DUR, t0 + BAR), 0.005 * E * pulse, 2.4, 1.0, det);
      addSine(buf, f * 5, t0, Math.min(DUR, t0 + BAR), 0.0022 * E * pulse, 2.6, 0.9, det);
    }
  }
  // motif: stated on the first bar of every motifEvery-bar cycle
  if (bar % sec.motifEvery === 0) {
    for (const [n, off, dur] of MOTIF) {
      const t = t0 + off * BEAT;
      addSine(L, notes[n], t, Math.min(DUR, t + dur), 0.06, 0.01, dur * 0.7);
      addSine(R, notes[n] * 1.003, t, Math.min(DUR, t + dur), 0.05, 0.01, dur * 0.7);
      addSine(L, notes[n] * 3, t, Math.min(DUR, t + 0.3), 0.012, 0.005, 0.28);
      addSine(R, notes[n] * 3, t, Math.min(DUR, t + 0.3), 0.010, 0.005, 0.28);
      addSine(L, notes[n] * 4, t, Math.min(DUR, t + 0.22), 0.024, 0.002, 0.18);
      addSine(R, notes[n] * 4, t, Math.min(DUR, t + 0.22), 0.022, 0.002, 0.18);
      addSine(L, notes[n] * 6, t, Math.min(DUR, t + 0.14), 0.010, 0.002, 0.12);
      addSine(R, notes[n] * 6, t, Math.min(DUR, t + 0.14), 0.009, 0.002, 0.12);
      addSine(L, notes[n] * 8, t, Math.min(DUR, t + 0.09), 0.005, 0.002, 0.08);
      addSine(R, notes[n] * 8, t, Math.min(DUR, t + 0.09), 0.004, 0.002, 0.08);
    }
  }
}
// the outro resolve (U-3): the last 22s sits on a D-major tierce
{
  const tEnd = Math.max(0, DUR - 22);
  for (const n of ['D4', 'Fs3', 'A4']) {
    addSine(L, notes[n] ?? 185, tEnd, Math.min(DUR, tEnd + 20), 0.035, 2.4, 2.0);
    addSine(R, (notes[n] ?? 185) * 1.003, tEnd, Math.min(DUR, tEnd + 20), 0.032, 2.4, 2.0);
  }
}
// F-SD-1 (review round 1 — THE DRAMATIC-SILENCE PARITY): the browser mixer
// ducks the bed to ~4% inside tl.silenceWindows (the dropOut beats' payoff
// windows); the offline mix never applied them, so the shipped film played
// the full bed through every dramatic landing. The envelope rides the SAME
// timeline the picture uses, with fast 180ms ramps so the duck is a breath,
// not a mute.
if (TL_SILENCE && TL_SILENCE.length) {
  const fade = Math.floor(0.18 * SR);
  for (const sw of TL_SILENCE) {
    const a = Math.max(0, Math.floor((sw.start / 1000) * SR));
    const b = Math.min(L.length, Math.ceil((sw.end / 1000) * SR));
    for (let i = a; i < b; i++) {
      let k = 0.06;
      if (i - a < fade) k = 0.06 + 0.94 * ((i - a) / fade);
      if (b - i < fade) k = Math.min(k, 0.06 + 0.94 * ((b - i) / fade));
      L[i] *= k; R[i] *= k;
    }
  }
  console.log(`music-bed: ${TL_SILENCE.length} dramatic-silence windows rendered`);
}
// master: soft clip + normalize to ≈ −10 dBFS peak (bed stays well under VO)
let peak = 0;
for (let i = 0; i < L.length; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
const g = 0.316 / peak; // −10 dBFS
const W = new Int16Array(L.length * 2);
for (let i = 0; i < L.length; i++) {
  W[2 * i] = Math.round(Math.tanh(L[i] * g) * 32767 * 0.98);
  W[2 * i + 1] = Math.round(Math.tanh(R[i] * g) * 32767 * 0.98);
}
const hdr = Buffer.alloc(44);
hdr.write('RIFF', 0); hdr.writeUInt32LE(36 + W.length * 2, 4); hdr.write('WAVE', 8);
hdr.write('fmt ', 12); hdr.writeUInt32LE(16, 16); hdr.writeUInt16LE(1, 20); hdr.writeUInt16LE(2, 22);
hdr.writeUInt32LE(SR, 24); hdr.writeUInt32LE(SR * 4, 28); hdr.writeUInt16LE(4, 32); hdr.writeUInt16LE(16, 34);
hdr.write('data', 36); hdr.writeUInt32LE(W.length * 2, 40);
fs.writeFileSync(OUT, Buffer.concat([hdr, Buffer.from(W.buffer)]));
console.log(`music-bed: wrote ${OUT} — ${DUR}s, ${BPM} BPM D-minor, ${CH_STARTS ? `${CH_STARTS.length}-chapter section map` : 'uniform sections'} + risers, peak −10 dBFS`);
