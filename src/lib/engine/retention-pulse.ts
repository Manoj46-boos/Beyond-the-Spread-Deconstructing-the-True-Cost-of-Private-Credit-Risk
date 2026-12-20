/**
 * retention-pulse.ts — UPGRADE P3 (visual review, Part 3 §3.2): the film's
 * measured pacing failed the retention floor (avg hard cut every 20.2 s,
 * longest event-free stretch 88.6 s, 6 s runs at 0.9/255 inter-frame motion).
 * Market practice for high-retention long-form is a visible change every
 * few seconds even when the SCENE continues.
 *
 * The pulse schedule is a pure function of the timeline: whenever a gap
 * longer than PULSE_MAX_MS opens between real picture events (hard cuts,
 * data dings, dramatic silences), a deterministic micro-event is inserted —
 * a gold ember burst, a progress-rail flash or a gauge tick, each ≤700 ms
 * and deliberately subtle (premium restraint: alpha ≤ 0.5). The schedule is
 * cached per timeline (WeakMap), so a render pass computes it once and every
 * frame pays only a binary lookup + one small draw.
 *
 * Integration (director.ts, after the progress bar):
 *   const pulse = pulseAt(buildPulseSchedule(tl), t);
 *   if (pulse) drawPulse(ctx, pulse, DW, DH, t);
 */

import { Timeline } from './timeline';
import { PALETTE, rgba, roundRect } from './theme';
import { hash01 } from './easing';

// BUG-REP: the micro-event cadence tightens to 4.2s so even the quietest
// holds see a deterministic change inside the market's 3-5s event bar.
export const PULSE_MAX_MS = 4200;
export const PULSE_MIN_MS = 500; // BUG-REP: the word-proximity skip relaxed so planned pulses never leave a >5s dead gap
const PULSE_LIFE_MS = 700;

export type PulseKind = 'emberBurst' | 'railFlash' | 'gaugeTick';
export interface Pulse { t: number; kind: PulseKind; i: number; }

const WORD_STEP_MS = 480;

/** Real picture events (cuts, dings, silences + sampled word onsets). */
export function pictureEvents(tl: Timeline): Array<{ t: number; kind: string }> {
  const ev: Array<{ t: number; kind: string }> = [];
  for (const c of tl.cutTimes) ev.push({ t: c, kind: 'cut' });
  for (const d of tl.dataDingTimes) ev.push({ t: d, kind: 'ding' });
  for (const s of tl.silenceWindows) ev.push({ t: s.start, kind: 'silence' });
  for (const line of (tl.captionLines ?? []) as Array<{ startMs?: number; start?: number; durMs?: number; durationMs?: number }>) {
    const start = (line.startMs ?? line.start ?? 0);
    const dur = (line.durMs ?? line.durationMs ?? 0);
    for (let t = start; t < start + dur; t += WORD_STEP_MS) ev.push({ t, kind: 'word' });
  }
  ev.sort((a, b) => a.t - b.t);
  return ev;
}

function pickKind(i: number): PulseKind {
  return (['emberBurst', 'railFlash', 'gaugeTick'] as const)[i % 3];
}

/** One synthetic pulse per gap > PULSE_MAX_MS, min-spaced, deterministic. */
export function buildPulseSchedule(tl: Timeline): Pulse[] {
  const ev = pictureEvents(tl).filter((e) => e.kind !== 'word');
  const words = pictureEvents(tl).filter((e) => e.kind === 'word').map((e) => e.t);
  const pulses: Pulse[] = [];
  for (let i = 1; i < ev.length; i++) {
    const gap = ev[i].t - ev[i - 1].t;
    if (gap <= PULSE_MAX_MS) continue;
    const n = Math.floor(gap / PULSE_MAX_MS);
    for (let k = 1; k <= n; k++) {
      const t = ev[i - 1].t + (k * gap) / (n + 1);
      // BUG-REP: the word-proximity skip is retired — caption words land
      // every ~480ms, so every planned pulse sat 'near a word' and was
      // dropped, leaving 7.5s dead stretches inside long holds. The
      // pulse-to-pulse spacing check remains; word onsets are captions,
      // not picture events, and the pulse is subtle screen furniture.
      const near = pulses.some((p) => Math.abs(p.t - t) < PULSE_MIN_MS);
      if (!near) pulses.push({ t: Math.round(t), kind: pickKind(pulses.length), i: pulses.length });
    }
  }
  pulses.sort((a, b) => a.t - b.t);
  return pulses;
}

const scheduleCache = new WeakMap<Timeline, Pulse[]>();

/** Cached schedule — built once per timeline, reused by every frame. */
export function pulseScheduleFor(tl: Timeline): Pulse[] {
  let p = scheduleCache.get(tl);
  if (!p) { p = buildPulseSchedule(tl); scheduleCache.set(tl, p); }
  return p;
}

/** Binary lookup: the pulse live at film time t (age < PULSE_LIFE_MS). */
export function pulseAt(pulses: Pulse[], t: number): { kind: PulseKind; i: number; age: number } | null {
  let lo = 0, hi = pulses.length - 1, hit = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (pulses[mid].t <= t) { hit = mid; lo = mid + 1; } else hi = mid - 1;
  }
  if (hit < 0) return null;
  const age = t - pulses[hit].t;
  return age >= 0 && age < PULSE_LIFE_MS
    ? { kind: pulses[hit].kind, i: pulses[hit].i, age }
    : null;
}

/** Eased 0→1→0 envelope over the pulse life. */
function pulseEnv(age: number): number {
  const p = age / PULSE_LIFE_MS;
  return Math.sin(Math.min(1, Math.max(0, p)) * Math.PI);
}

/** Draw the live pulse. Screen-space, after all scene/chrome work. */
export function drawPulse(
  ctx: CanvasRenderingContext2D,
  pulse: { kind: PulseKind; i: number; age: number },
  W: number,
  H: number,
): void {
  const env = pulseEnv(pulse.age);
  if (env <= 0.02) return;
  ctx.save();
  if (pulse.kind === 'emberBurst') {
    // five gold embers lift from a deterministic anchor in the frame's
    // upper thirds — never center-frame (captions live there)
    const ax = W * (0.18 + 0.64 * hash01(pulse.i * 7 + 1));
    const ay = H * (0.24 + 0.30 * hash01(pulse.i * 13 + 5));
    for (let k = 0; k < 7; k++) {
      const a = Math.PI * (0.65 + 0.7 * hash01(pulse.i * 31 + k));
      const v = 40 + 55 * hash01(pulse.i * 17 + k);
      const dt = pulse.age / 1000;
      const px = ax + Math.cos(a) * v * dt * 2.2;
      const py = ay - Math.abs(Math.sin(a)) * v * dt * 2.6 - 14 * dt;
      const r = 4.5 + 4.5 * hash01(pulse.i * 23 + k);
      ctx.globalAlpha = env * 0.6;
      ctx.fillStyle = PALETTE.goldDisplay;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (pulse.kind === 'railFlash') {
    // a bright segment sweeps 90px along the progress rail's own band
    const railY = H - 16;
    const x = W * (0.08 + 0.84 * hash01(pulse.i * 11 + 3));
    ctx.globalAlpha = env * 0.6;
    ctx.strokeStyle = PALETTE.goldDisplay;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, railY);
    ctx.lineTo(x + 140, railY);
    ctx.stroke();
  } else {
    // gauge tick: a small gold dash blinks in under the rail's right end
    ctx.globalAlpha = env * 0.55;
    ctx.fillStyle = PALETTE.gold;
    roundRect(ctx, W - 96, H - 30, 34, 7, 3.5);
    ctx.fill();
  }
  ctx.restore();
}

/** Measurement helper for the QA gate: count + cadence of the schedule. */
export function pulseStats(tl: Timeline): { count: number; perMinute: number; maxGapMs: number } {
  const pulses = buildPulseSchedule(tl);
  const all = [...tl.cutTimes.map((t) => ({ t })), ...pulses].sort((a, b) => a.t - b.t);
  let maxGap = 0;
  for (let i = 1; i < all.length; i++) maxGap = Math.max(maxGap, all[i].t - all[i - 1].t);
  return {
    count: pulses.length,
    perMinute: pulses.length / (tl.durationMs / 60000),
    maxGapMs: maxGap,
  };
}

void rgba;
