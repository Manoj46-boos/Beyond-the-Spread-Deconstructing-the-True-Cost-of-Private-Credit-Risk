/** Animation math: easing, interpolation, springs, seeded randomness, noise. */

export const clamp = (v: number, min: number, max: number): number =>
  v < min ? min : v > max ? max : v;

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

export const invLerp = (a: number, b: number, v: number): number =>
  b === a ? 0 : clamp((v - a) / (b - a), 0, 1);

export const clamp01 = (v: number): number => clamp(v, 0, 1);

/**
 * Deterministic LCG stream (v6, audit P2-1): moved here from audio.ts so the
 * score module and the DSP bed share one canonical seeded generator.
 */
export function seededRandom(seed: number): () => number {
  let s = (seed * 2654435761) >>> 0 || 42;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Normalized progress of `t` inside [start, end]. */
export const rng01 = (t: number, start: number, end: number): number =>
  end <= start ? 1 : clamp01((t - start) / (end - start));

// ── Easing ───────────────────────────────────────────────────────────────────
export const easeLinear = (t: number): number => t;
export const easeInQuad = (t: number): number => t * t;
export const easeOutQuad = (t: number): number => t * (2 - t);
export const easeInOutQuad = (t: number): number =>
  t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;
export const easeInCubic = (t: number): number => t * t * t;
export const easeOutCubic = (t: number): number => {
  const f = 1 - t;
  return 1 - f * f * f;
};
export const easeInOutCubic = (t: number): number =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
export const easeOutQuart = (t: number): number => {
  const f = 1 - t;
  return 1 - f * f * f * f;
};
export const easeInOutQuart = (t: number): number =>
  t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;
export const easeOutBack = (t: number): number => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const f = 1 - t;
  return 1 + c3 * f * f * f + c1 * f * f;
};
export const easeOutElastic = (t: number): number => {
  const c4 = (2 * Math.PI) / 3;
  return t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1;
};
export const easeOutExpo = (t: number): number =>
  t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
export const easeInOutSine = (t: number): number => -(Math.cos(Math.PI * t) - 1) / 2;

/** Smooth window that rises 0→1 over [a,b], holds, falls over [c,d]. */
export function window4(t: number, a: number, b: number, c: number, d: number): number {
  if (t < a || t > d) return 0;
  if (t >= b && t <= c) return 1;
  if (t < b) return easeInOutSine(clamp01((t - a) / Math.max(1, b - a)));
  return 1 - easeInOutSine(clamp01((t - c) / Math.max(1, d - c)));
}

/**
 * U10 — THE EASED GHOST-FLOOR ENTRANCE. The pop-in sites (bigText /
 * stampCard / fraudDocs / pikToggle / letterReveal hosts) jumped from
 * invisible to the 0.85 ghost floor in ONE frame; at 30fps that reads as a
 * dropped frame. The entrance now ramps 0 → 0.85 → 1 over `ms` from its
 * first visible frame — the ghost-frame law keeps its floor from frame
 * one, the eye gets an ease. Pure function of (t, t0) — scrub-safe.
 */
export function fadeFloor(t: number, t0: number, ms = 220): number {
  // phase 1 — ease IN to the floor over [t0-ms, t0]: the first drawn frame
  // sits near the floor, so the 0 -> 0.85 single-frame pop is gone.
  if (t < t0 - ms) return 0;
  if (t < t0) return 0.85 * easeOutCubic(clamp01((t - (t0 - ms)) / ms));
  // phase 2 — the ghost floor eases the last 15% to full presence
  return 0.85 + 0.15 * easeOutCubic(clamp01((t - t0) / ms));
}

/**
 * PANEL-12 / P1-2 (report §13.2) — the closed-form analytic spring.
 *
 * Under-damped spring step from `from` to `to` over tMs, with zero state:
 * a pure function of its arguments, so scrub-determinism is preserved
 * EXACTLY (the constraint that rules the whole engine). One term buys the
 * three things pose transitions were missing — anticipation (the slow
 * wind-up start), overshoot past the target, and the settle — without an
 * iterative integrator that would break frame-accurate scrubbing.
 *
 * stiffness ~170 / damping ~21 is a "confident presenter" tune: a fast
 * settle (~600ms) with a small (~4%) overshoot. Raising damping kills the
 * overshoot; lowering stiffness reads as underwater.
 */
export function springTo(
  from: number,
  to: number,
  tMs: number,
  stiffness = 170,
  damping = 21
): number {
  const w0 = Math.sqrt(stiffness); // rad/s
  const zeta = damping / (2 * w0);
  const t = tMs / 1000;
  if (zeta < 1) {
    const wd = w0 * Math.sqrt(1 - zeta * zeta);
    const decay = Math.exp(-zeta * w0 * t);
    return (
      to +
      (from - to) *
        decay *
        (Math.cos(wd * t) + ((zeta * w0) / wd) * Math.sin(wd * t))
    );
  }
  const decay = Math.exp(-w0 * t);
  return to + (from - to) * (1 + w0 * t) * decay;
}

/** Staggered index reveal helper: returns 0..1 for item i entering at time t. */
export function stagger(
  t: number,
  i: number,
  per = 90,
  dur = 520,
  start = 0,
  fn: (x: number) => number = easeOutCubic
): number {
  return fn(clamp01((t - (start + i * per)) / dur));
}

// ── Deterministic pseudo-random (same frame → same visuals when scrubbing) ────
export function hash01(n: number): number {
  let x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  x -= Math.floor(x);
  return x;
}

/**
 * P7 (100-judge audit §12 — THE 50% SEAM SECOND ARRIVAL): the group-local ms
 * at which a scene's DEMOTED element reveals. Long holds (≥9.5s groups — the
 * long-stage register the camera's own reframe uses) earn one extra content
 * arrival at ~half the hold (±3% jitter keyed to the scene, scrub-stable);
 * shorter groups keep their original timing unchanged. `demoteMs` is the
 * element's legacy fixed arrival — the fallback that keeps every short group
 * exactly as certified. Reveal, never a new layout: the element uses its
 * existing entrance machinery, just later.
 */
export function seamArrival(sceneKey: string, groupDur: number, demoteMs: number): number {
  if (!(groupDur >= 9500)) return demoteMs;
  let h = 0;
  for (let i = 0; i < sceneKey.length; i++) h += sceneKey.charCodeAt(i) * (i + 7);
  return (0.5 + 0.06 * hash01(h)) * groupDur;
}

export function hashRange(n: number, min: number, max: number): number {
  return min + hash01(n) * (max - min);
}

export function hashPick<T>(n: number, arr: T[]): T {
  return arr[Math.floor(hash01(n) * arr.length) % arr.length];
}

/** P1-6 (report §12.6): deterministic STRING hash → 0..1 (FNV-1a). Lets
 *  callers key pseudo-random choices to stable string ids — e.g. picking a
 *  talk gesture from the sentence's line id — the way hash01 keys by number.
 *  Same string → same pick, every render, every scrub. */
export function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

/** Smooth value noise in 1D — organic drift without a noise library. */
export function noise1(x: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return lerp(hash01(i), hash01(i + 1), u) * 2 - 1;
}

/** Layered drift: sum of sines at incommensurate frequencies. */
export function drift(t: number, seed = 0): number {
  return (
    Math.sin(t * 0.9 + seed * 12.9) * 0.5 +
    Math.sin(t * 0.31 + seed * 7.1 + 1.7) * 0.3 +
    Math.sin(t * 1.7 + seed * 3.3 + 4.2) * 0.2
  );
}

// ── Number formatting ────────────────────────────────────────────────────────
export function fmtCountUp(
  target: number | string,
  p: number,
  opts: { decimals?: number; prefix?: string; suffix?: string } = {}
): string {
  if (typeof target === 'string') return target;
  const { decimals = 0, prefix = '', suffix = '' } = opts;
  const eased = easeOutCubic(clamp01(p));
  const v = target * eased;
  const formatted = v.toFixed(decimals);
  return `${prefix}${formatted}${suffix}`;
}

/** Formats seconds as m:ss or h:mm:ss (for chapter timestamps). */
export function fmtTimestamp(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m);
  const ss = String(sec).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${m}:${ss}`;
}

/** Split a beat's VO into sentence-level chunks for TTS. */
const ABBREV = [
  'U.S.', 'Mr.', 'Ms.', 'Dr.', 'St.', 'vs.', 'e.g.', 'i.e.', 'a.m.', 'p.m.',
  'No.', 'Co.', 'Inc.', 'Ltd.', 'J.P.',
];

export function splitSentences(text: string): string[] {
  let guarded = text;
  for (let i = 0; i < ABBREV.length; i++) {
    guarded = guarded.split(ABBREV[i]).join(`⟦A${i}⟧`);
  }
  const parts = guarded
    .split(/(?<=[.!?])\s+(?=[“"A-Z0-9])/)
    .map((s) => s.trim())
    .filter(Boolean);
  const restored = parts.map((p) => {
    let r = p;
    for (let i = 0; i < ABBREV.length; i++) {
      r = r.split(`⟦A${i}⟧`).join(ABBREV[i]);
    }
    return r;
  });
  // merge tiny fragments (like “Right.”) with neighbors < 4 words
  const out: string[] = [];
  for (const s of restored) {
    if (out.length > 0 && s.split(/\s+/).length < 3 && out[out.length - 1].length < 90) {
      out[out.length - 1] += ' ' + s;
    } else {
      out.push(s);
    }
  }
  return out.length ? out : [text];
}


/**
 * P2 U9 (Visual Quality Audit §4.3 — SQUASH WHERE THE AUDIENCE LOOKS):
 * the 2-frame land settle shared by every scene-event squash — cards,
 * the K brace, prop arrivals. Pure f(dt): instant full compress on the
 * impact frame (dt=0), release over ~160ms with the spring-back the
 * eye reads as weight. The v2's squash transform consumes the value;
 * callers pass scene-ms so it is scrub-safe.
 */
/** D2 (100-Judge report Track D — THE 2-FRAME SETTLE SQUASH, GENERALIZED):
 *  statCard landings owned the land squash; every card(), chip() and plate
 *  now shares it. Returns a volume-preserving pair for a draw at (t-landT)
 *  ms after its landing: the plate compresses 6% tall / widens 5% for about
 *  two frames, then settles. Neutral (1, 1) outside the window. */
export function settleSquash(dt: number): { sy: number; sx: number } {
  const p = dt >= 0 && dt < 226 ? landPulse(dt) : 0;
  return { sy: 1 - 0.06 * p, sx: 1 + 0.05 * p };
}

export function landPulse(dt: number, riseMs = 66, decayMs = 160): number {
  if (dt < 0 || dt > riseMs + decayMs) return 0;
  if (dt <= riseMs) return 1 - easeOutCubic(dt / riseMs) * 0.25; // the held impact
  return (1 - easeInOutSine((dt - riseMs) / decayMs)) * 0.75;
}

/**
 * U2a — THE ANTICIPATION ENVELOPE: a 0..1..0 wind-up that peaks `lead` ms
 * before the strike at `atMs`. The audience reads the pull-back as intent —
 * the classic anticipation principle (wind up BEFORE the action) applied as
 * a pure, scrub-safe function of t. Consume it as a pose/offset blend
 * weight in the frames leading into a strike or landing.
 */
export function anticipate(t: number, atMs: number, lead = 140): number {
  const a = clamp01((t - (atMs - lead)) / lead);
  return Math.sin(a * Math.PI);
}

/** U6.1 (Visual Quality Review F15 — ONE EASE SIGNATURE EVERYWHERE): the
 *  film's arrivals ran one house spring (170-190/15-21) on every element,
 *  so arrival rhythm read as templated. Three named registers now exist:
 *  SNAPPY for stamps/slams (~2x faster settle), SOFT for evidence rows
 *  (long settle, low overshoot), HOUSE unchanged as the default. */
export const SPRING_SNAPPY = { settle: 120, relax: 18 } as const;
export const SPRING_SOFT = { settle: 320, relax: 12 } as const;
export const SPRING_HOUSE = { settle: 180, relax: 20 } as const;
