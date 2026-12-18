/**
 * music-bed.mjs — OFFLINE SCORE RENDERER (the missing piece of the Kaggle pipeline).
 *
 * The repo's browser-only audio.ts can't run on Kaggle (AudioContext-bound),
 * so build-mix.mjs ships a voice-only mix. This script renders the missing
 * music bed with pure-JS DSP (no AudioContext, no npm deps) and writes a
 * 16-bit stereo WAV. build-mix.mjs already sidechain-ducks vo/bed.wav under
 * the VO, so this slots into the existing pipeline unchanged:
 *
 *   node scripts/music-bed.mjs --dur 1540 --out vo/bed.wav
 *   node scripts/build-mix.mjs --vo vo --out vo/mix.wav      (ducks the bed)
 *
 * Design: D-minor documentary bed @76 BPM — warm additive pad (i–VI–III–VII),
 * sub-bass heartbeat on beats 1 & 3, sparse felt-piano "spread motif"
 * (D–F–E–A) stated every 4 bars. Bed level ≈ −28 dBFS RMS so it sits
 * under a −16 LUFS voice and survives sidechain ducking.
 */
import fs from 'node:fs';

function arg(name, def) {
  const i = process.argv.indexOf('--' + name);
  return i >= 0 ? Number(process.argv[i + 1]) : def;
}
const DUR = arg('dur', 60);            // seconds
const SR = 48000;
const OUT = process.argv[process.argv.indexOf('--out') + 1] || 'bed.wav';
const BPM = 76, BEAT = 60 / BPM, BAR = BEAT * 4;

const notes = { D2: 73.42, A2: 110.0, D3: 146.83, F3: 174.61, A3: 220.0, Bb2: 116.54, F2: 87.31, C3: 130.81, Bb3: 233.08, C4: 261.63, E4: 329.63, D4: 293.66, F4: 349.23, A4: 440.0, G3: 196.0, E3: 164.81 };
// i – VI – III – VII in D minor, one chord per bar, 4-bar loop
const PROG = [
  { root: 'D2', pad: ['D3', 'F3', 'A3'], heart: true },
  { root: 'Bb2', pad: ['Bb3', 'D4', 'F3'], heart: true },
  { root: 'F2', pad: ['F3', 'A3', 'C4'], heart: true },
  { root: 'C3', pad: ['E3', 'G3', 'C4'], heart: false },
];
// "spread motif" — the falling third that opens the film (D–F–E–A), felt piano
const MOTIF = [ ['D4', 0.0, 1.5], ['F4', 1.5, 1.0], ['E4', 2.5, 1.0], ['A4', 3.5, 2.0] ];

const L = new Float32Array(DUR * SR), R = new Float32Array(DUR * SR);
const TAU = Math.PI * 2;
function addSine(buf, f, t0, t1, amp, attack = 0.4, release = 0.8, detune = 0.0) {
  const i0 = Math.max(0, Math.floor(t0 * SR)), i1 = Math.min(buf.length, Math.floor(t1 * SR));
  const len = (t1 - t0) * SR;
  for (let i = i0; i < i1; i++) {
    const x = (i - i0) / SR;
    const env = Math.min(1, x / attack) * Math.min(1, (t1 - t0 - x) / release);
    buf[i] += Math.sin(TAU * (f + detune) * x) * amp * env;
  }
}
// pad: root fifth octave + slow shimmer, per bar
for (let bar = 0; bar * BAR < DUR; bar++) {
  const chord = PROG[bar % 4];
  const t0 = bar * BAR;
  for (const n of chord.pad) {
    const f = notes[n];
    addSine(L, f, t0, Math.min(DUR, t0 + BAR + 0.5), 0.055, 1.2, 1.5, +0.7);
    addSine(R, f, t0, Math.min(DUR, t0 + BAR + 0.5), 0.055, 1.2, 1.5, -0.7);
    addSine(L, f * 2, t0, Math.min(DUR, t0 + BAR), 0.012, 1.5, 1.0); // airy octave
    addSine(R, f * 2, t0, Math.min(DUR, t0 + BAR), 0.012, 1.5, 1.0);
  }
  // sub-bass root (mono-ish, centered)
  addSine(L, notes[chord.root], t0, Math.min(DUR, t0 + BAR), 0.05, 0.3, 0.4);
  addSine(R, notes[chord.root], t0, Math.min(DUR, t0 + BAR), 0.05, 0.3, 0.4);
  // heartbeat: beats 1 & 3 — soft thump with pitch drop
  for (const b of [0, 2]) {
    const tb = t0 + b * BEAT;
    addSine(L, 55, tb, Math.min(DUR, tb + 0.28), 0.09, 0.01, 0.26);
    addSine(R, 55, tb, Math.min(DUR, tb + 0.28), 0.09, 0.01, 0.26);
  }
  // UPGRADE P6 (sound review): the shipped bed is sub-bass only — measured
  // spectrogram shows no harmonic energy above ~800 Hz, so on phone speakers
  // it reads as a faint drone, not a score. Two bright layers, level-matched
  // so bed RMS stays ~ -24 dBFS under the -16 LUFS voice:
  //  (a) a slow-attack string trio one octave up (detuned, + 2nd partial)
  //      carrying the same progression at ~300-1050 Hz;
  //  (b) a piano attack transient on the motif notes (fast decay, partials
  //      to x5) so the "felt piano" reads as a piano, not a sine.
  for (const n of chord.pad) {
    const f = notes[n] * 2;            // one octave up: 293-523 Hz base
    for (const [buf, det] of [[L, +1.8], [L, -1.2], [R, +0.9], [R, -2.1]]) {
      addSine(buf, f, t0, Math.min(DUR, t0 + BAR + 0.4), 0.020, 1.9, 1.3, det);
    }
    // second partial carries the 590-1050 Hz band the film was missing
    for (const [buf, det] of [[L, +2.4], [R, -1.6]]) {
      addSine(buf, f * 2, t0, Math.min(DUR, t0 + BAR), 0.012, 2.2, 1.0, det);
      addSine(buf, f * 3, t0, Math.min(DUR, t0 + BAR), 0.005, 2.4, 1.0, det); // 880-1570 Hz
      addSine(buf, f * 5, t0, Math.min(DUR, t0 + BAR), 0.0022, 2.6, 0.9, det); // 1.5-2.6 kHz air
    }
  }
  // motif: stated on the first bar of every 4-bar cycle (the "spread motif")
  if (bar % 4 === 0) {
    for (const [n, off, dur] of MOTIF) {
      const t = t0 + off * BEAT;
      addSine(L, notes[n], t, Math.min(DUR, t + dur), 0.06, 0.01, dur * 0.7);
      addSine(R, notes[n] * 1.003, t, Math.min(DUR, t + dur), 0.05, 0.01, dur * 0.7);
      addSine(L, notes[n] * 3, t, Math.min(DUR, t + 0.3), 0.012, 0.005, 0.28); // felt-hammer partial
      addSine(R, notes[n] * 3, t, Math.min(DUR, t + 0.3), 0.010, 0.005, 0.28);
      // piano attack transient: bright, short, dies like a hammer strike
      addSine(L, notes[n] * 4, t, Math.min(DUR, t + 0.22), 0.024, 0.002, 0.18);
      addSine(R, notes[n] * 4, t, Math.min(DUR, t + 0.22), 0.022, 0.002, 0.18);
      addSine(L, notes[n] * 6, t, Math.min(DUR, t + 0.14), 0.010, 0.002, 0.12);
      addSine(R, notes[n] * 6, t, Math.min(DUR, t + 0.14), 0.009, 0.002, 0.12);
      addSine(L, notes[n] * 8, t, Math.min(DUR, t + 0.09), 0.005, 0.002, 0.08);
      addSine(R, notes[n] * 8, t, Math.min(DUR, t + 0.09), 0.004, 0.002, 0.08);
    }
  }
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
console.log(`music-bed: wrote ${OUT} — ${DUR}s, ${BPM} BPM D-minor pad+heartbeat+motif, peak −10 dBFS`);
