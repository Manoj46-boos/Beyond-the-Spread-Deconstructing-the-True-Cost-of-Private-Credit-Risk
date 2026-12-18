/**
 * The score, as DATA — MIDNIGHT VAULT edition.
 *
 * A cinematic documentary underscore in D MINOR at 76 BPM: deep minor pads,
 * a felt-piano motif that questions and answers, a sub-bass heartbeat, and
 * a soft ticking clock. Deliberately DIFFERENT from the light film's
 * major-key corporate bed — this score holds tension under the analysis
 * and releases it only at the resolutions. Same contract as before: one
 * source of truth for the DSP fallback (audio.ts), the MIDI exporter and
 * the soundfont bed render.
 */

import { seededRandom } from './easing';

// K2 (this review — THE 24 kHz CEILING): the score DSP rendered at 24 kHz,
// capping every harmonic at 12 kHz — the bed measured audibly dark on
// consumer speakers/TVs (measured: all six loop WAVs sr=24000, centroid
// ≤2 kHz). 48 kHz matches the YouTube delivery rate (audio.ts SR_OUT is
// already 48000) and lets the pad overtones and tick transients carry.
// All DSP timing in audio.ts derives from SR_BGM, so the change propagates
// cleanly; the offline bed render is CPU-bound, not realtime, so the 2x
// sample cost is free. Benchmark: review Part 3 U5, flaw K2.
export const SR_BGM = 48000;
export const BPM = 76;
export const BEAT = 60 / BPM;
export const BAR = BEAT * 4;
export const LOOP_BARS = 4;
export const LOOP_DUR = BAR * LOOP_BARS; // ≈ 12.63 s
export const LOOP_LEN = Math.round(LOOP_DUR * SR_BGM);

// ── Note vocabulary ──────────────────────────────────────────────────────────

const NOTE_VALUES: Record<string, number> = {
  C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5,
  'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11,
};

export function midiOf(note: string): number {
  const m = note.match(/^([A-G]#?)(-?\d)$/);
  if (!m) return 60;
  return NOTE_VALUES[m[1]] + (Number(m[2]) + 1) * 12;
}

/** D-minor chord vocabulary — the vault's harmonic language. */
export const CHORDS: Record<string, { root: string; notes: string[] }> = {
  Dm9:   { root: 'D2', notes: ['D3', 'A3', 'F4', 'E4'] },
  Bbmaj7:{ root: 'A#1', notes: ['A#2', 'F3', 'A3', 'D4'] },
  Fmaj9: { root: 'F2', notes: ['F2', 'C3', 'E4', 'G4'] },
  Gm7:   { root: 'G2', notes: ['G2', 'D3', 'F3', 'A#3'] },
  Asus:  { root: 'A2', notes: ['A2', 'E3', 'D4', 'G4'] },
  Cadd9: { root: 'C2', notes: ['C3', 'G3', 'E4', 'D4'] },
  Dm:    { root: 'D2', notes: ['D3', 'A3', 'D4', 'F4'] },
  Bb:    { root: 'A#1', notes: ['A#2', 'F3', 'A#3', 'D4'] },
  Gm6:   { root: 'G2', notes: ['G2', 'E3', 'A#3', 'D4'] },
};

export type Mood = 'veil' | 'pulse' | 'glint' | 'drift' | 'crest' | 'resolve';

export const PROGRESSIONS: Record<Mood, string[]> = {
  veil:    ['Dm9', 'Bbmaj7', 'Fmaj9', 'Gm7'],
  pulse:   ['Dm9', 'Gm7', 'Bbmaj7', 'Asus'],
  glint:   ['Fmaj9', 'Cadd9', 'Dm9', 'Bbmaj7'],
  drift:   ['Bbmaj7', 'Gm6', 'Dm9', 'Asus'],
  crest:   ['Bb', 'Fmaj9', 'Gm7', 'Cadd9'],
  resolve: ['Bbmaj7', 'Fmaj9', 'Cadd9', 'Dm9'],
};

export const MOODS: Mood[] = ['veil', 'pulse', 'glint', 'drift', 'crest', 'resolve'];

/** The 11-chapter mood journey: tension under the analysis, release at
 *  the resolutions, the deepest register under the fraud chapter. */
export const CHAPTER_MOODS: Mood[] = [
  'veil',    // c1 — the yield and the gate
  'glint',   // c2 — why family offices want it
  'pulse',   // c3 — follow one interest payment
  'pulse',   // c4 — default is not loss
  'drift',   // c5 — senior secured
  'glint',   // c6 — covenants
  'veil',    // c7 — when the statements are the risk (the deepest room)
  'drift',   // c8 — the maturity wall
  'pulse',   // c9 — value vs liquidity
  'glint',   // c10 — return evidence
  'resolve', // c11 — the checklist / the close
];

export function levelFor(mood: Mood, vol: number): number {
  const base = 0.5 * vol;
  switch (mood) {
    case 'veil': return base * 0.58;
    case 'drift': return base * 0.82;
    case 'glint': return base * 0.92;
    case 'pulse': return base;
    case 'crest': return base * 1.08;
    case 'resolve': return base * 0.95;
  }
}

// ── The score ────────────────────────────────────────────────────────────────

export type VoiceName = 'pad' | 'piano' | 'bass' | 'shaker' | 'kick';

export interface ScoreNote {
  voice: VoiceName;
  midi: number;
  startSec: number;
  durSec: number;
  vel: number;
  pan: number;
}

/** General MIDI mapping for the soundfont render. */
export const GM_MAP: Record<VoiceName, { bank: number; program: number; drum: boolean }> = {
  pad:   { bank: 0,   program: 48, drum: false }, // String Ensemble 1
  piano: { bank: 0,   program: 0,  drum: false }, // Acoustic Grand
  bass:  { bank: 0,   program: 33, drum: false }, // Electric Bass (finger)
  shaker:{ bank: 128, program: 0,  drum: true  }, // GM kit · closed hi-hat
  kick:  { bank: 128, program: 0,  drum: true  }, // GM kit · bass drum 1
};

export const DRUM_KEYS: Record<'shaker' | 'kick', number> = {
  shaker: 42,
  kick: 36,
};

export function midiVelocityFor(n: ScoreNote): number {
  let v: number;
  switch (n.voice) {
    case 'pad':    v = 30 + n.vel * 90;  break;
    case 'piano':  v = 40 + n.vel * 260; break;
    case 'bass':   v = 45 + n.vel * 180; break;
    case 'shaker': v = 25 + n.vel * 350; break;
    case 'kick':   v = 50 + n.vel * 200; break;
  }
  return Math.max(1, Math.min(127, Math.round(v)));
}

export function moodScore(mood: Mood, variant: number): ScoreNote[] {
  const notes: ScoreNote[] = [];
  const rng = seededRandom(variant * 6151 + mood.length * 257 + 91);
  const prog = PROGRESSIONS[mood];
  const eighth = BEAT * 0.5;

  const NOISE_DRAWS_PER_HIT = Math.round(0.12 * SR_BGM);
  const burnShakerNoise = (hits: number) => {
    for (let h = 0; h < hits; h++) for (let i = 0; i < NOISE_DRAWS_PER_HIT; i++) rng();
  };

  for (let bar = 0; bar < LOOP_BARS; bar++) {
    const barT = bar * BAR;
    const chordName = prog[bar % 4];
    const chord = CHORDS[chordName];

    // pad — full bar, every chord tone (the deep string bed)
    chord.notes.forEach((n) => {
      notes.push({ voice: 'pad', midi: midiOf(n), startSec: barT, durSec: BAR * 1.02, vel: 0.34, pan: 0 });
    });
    // bass — the root, held (the sub heartbeat)
    notes.push({ voice: 'bass', midi: midiOf(chord.root), startSec: barT, durSec: BAR * 0.94, vel: 0.44, pan: 0 });

    // drum bed per mood: pulse/crest carry a slow heartbeat + soft ticks;
    // glint carries one off-beat tick per bar; veil/drift stay bare
    if (mood === 'pulse' || mood === 'crest') {
      notes.push({ voice: 'kick', midi: DRUM_KEYS.kick, startSec: barT, durSec: 0.3, vel: 0.36, pan: 0 });
      notes.push({ voice: 'kick', midi: DRUM_KEYS.kick, startSec: barT + BEAT * 2.5, durSec: 0.3, vel: 0.26, pan: 0 });
      for (let e = 0; e < 8; e++) {
        const accent = e % 2 === 0 ? 0.8 : 0.42;
        notes.push({ voice: 'shaker', midi: DRUM_KEYS.shaker, startSec: barT + e * eighth, durSec: 0.12, vel: 0.28 * accent, pan: 0 });
      }
      burnShakerNoise(8);
    } else if (mood === 'glint') {
      notes.push({ voice: 'shaker', midi: DRUM_KEYS.shaker, startSec: barT + BEAT * 2, durSec: 0.12, vel: 0.22, pan: 0 });
      burnShakerNoise(1);
    }

    // felt-piano motif — the question-and-answer voice
    const arpNotes = [...chord.notes.slice(1), chord.notes[1]];
    const density = mood === 'veil' ? 0.34 : mood === 'drift' ? 0.55 : 0.8;
    for (let step = 0; step < 8; step++) {
      if (rng() < density) {
        const ni = (step + bar + variant) % arpNotes.length;
        let note = arpNotes[ni];
        if (rng() < 0.15) {
          note = note.replace(/(\d)$/, (d) => String(Number(d) + 1));
        }
        const swing = (rng() - 0.5) * 0.03;
        const vel = 0.40 + rng() * 0.26;
        const pan = (rng() - 0.5) * 1.2;
        const startSec = Math.max(0, barT + step * eighth + swing);
        notes.push({ voice: 'piano', midi: midiOf(note), startSec, durSec: 2.2, vel, pan });
      }
    }
  }

  return notes;
}

export function scaledScore(mood: Mood, variant: number, vol: number): ScoreNote[] {
  const lv = levelFor(mood, vol);
  return moodScore(mood, variant).map((n) => ({ ...n, vel: n.vel * lv }));
}

// ── THE SHOW THEME — the SPREAD MOTIF ────────────────────────────────────────
// An 8-bar D-minor theme stated at the cold open, the gate beat, and the
// end screen. Opening gesture: A4 → D5 (the spread OPENING), answering
// with a falling resolution through F4-E4-D4 — the return that survives
// the spread. Fully deterministic — pure data, no rng.

export const THEME_BARS = 8;
export const THEME_DUR = BAR * THEME_BARS; // ≈ 25.3 s

const THEME_PROGRESSION = ['Dm9', 'Bbmaj7', 'Fmaj9', 'Gm7', 'Dm9', 'Bbmaj7', 'Cadd9', 'Dm9'];

/** [midi, bar, beat, durBeats, vel, pan] — the spread motif, phrase by phrase. */
const THEME_MELODY: Array<[number, number, number, number, number, number]> = [
  // phrase 1 — the spread opens: A4 … D5
  [69, 0, 0, 2, 0.46, -0.15],
  [74, 0, 2, 2, 0.44, 0.20],
  // phrase 1 answer — C5 A4 over Bbmaj7
  [72, 1, 0, 1.5, 0.44, 0.10],
  [69, 1, 1.5, 0.5, 0.36, -0.20],
  [65, 1, 2, 2, 0.42, 0.15],
  // phrase 2 — the question descends: G4 F4 E4
  [67, 2, 0, 1, 0.40, -0.10],
  [65, 2, 1, 1, 0.38, 0.20],
  [64, 2, 2, 2, 0.42, 0.00],
  // lift into the second half: D4 F4 G4
  [62, 3, 0, 2, 0.40, -0.20],
  [65, 3, 2, 1, 0.38, 0.10],
  [67, 3, 3, 1, 0.40, 0.20],
  // phrase 3 — the question returns higher: A4 D5 C5
  [69, 4, 0, 2, 0.46, -0.10],
  [74, 4, 2, 1, 0.40, 0.20],
  [72, 4, 3, 1, 0.38, -0.15],
  // settles: A4 G4
  [69, 5, 0, 2, 0.44, 0.10],
  [67, 5, 2, 2, 0.38, -0.20],
  // phrase 4 — the walk home: F4 … G4 A4
  [65, 6, 0, 2, 0.42, 0.00],
  [67, 6, 2, 0.5, 0.36, 0.20],
  [69, 6, 2.5, 0.5, 0.38, 0.25],
  // resolution — D5 held over Dm9
  [74, 7, 0, 4, 0.50, 0.00],
];

export function themeScore(bars: number = THEME_BARS): ScoreNote[] {
  const notes: ScoreNote[] = [];
  const nBars = Math.max(1, Math.min(THEME_BARS, bars));
  for (let bar = 0; bar < nBars; bar++) {
    const barT = bar * BAR;
    const chord = CHORDS[THEME_PROGRESSION[bar]];
    chord.notes.forEach((n) => {
      notes.push({ voice: 'pad', midi: midiOf(n), startSec: barT, durSec: BAR * 1.02, vel: 0.10, pan: 0 });
    });
    notes.push({ voice: 'bass', midi: midiOf(chord.root), startSec: barT, durSec: BAR * 0.94, vel: 0.18, pan: 0 });
    if (bar >= 4) {
      notes.push({ voice: 'shaker', midi: DRUM_KEYS.shaker, startSec: barT + BEAT * 1.5, durSec: 0.12, vel: 0.16, pan: 0 });
      notes.push({ voice: 'shaker', midi: DRUM_KEYS.shaker, startSec: barT + BEAT * 3.5, durSec: 0.12, vel: 0.12, pan: 0 });
    }
  }
  for (const [midi, bar, beat, durBeats, vel, pan] of THEME_MELODY) {
    const startSec = bar * BAR + beat * BEAT;
    if (startSec >= nBars * BAR - 0.05) continue;
    notes.push({ voice: 'piano', midi, startSec, durSec: durBeats * BEAT, vel, pan });
  }
  return notes;
}

/** The coda — bar 8 alone (the held D5 over Dm9). */
export function themeCoda(): ScoreNote[] {
  return themeScore(THEME_BARS).filter((n) => n.startSec >= 7 * BAR - 0.05)
    .map((n) => ({ ...n, startSec: n.startSec - 7 * BAR }));
}
