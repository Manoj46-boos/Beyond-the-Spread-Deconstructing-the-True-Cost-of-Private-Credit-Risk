/**
 * retention-subpulse.ts — the 3-second visual-change law for long beats.
 *
 * Market benchmarks (ad-creative literature; see the review report, Part 3)
 * put the "new visual element every 2-3 seconds" rule at the center of
 * hold-rate. The engine already changes the picture at BEAT boundaries
 * (7-20 s apart) and rides a slow camera inside each beat; what long beats
 * still lack is a VISIBLE mid-beat event. This module gives every
 * multi-item scene a deterministic, scrub-safe sub-pulse: the scene's own
 * highlight steps to its next item on a fixed cadence, with a 420 ms
 * ease-out envelope so the step reads as an event, not a flicker.
 *
 * Zero state: a pure function of (t, n, everyMs) — same input frame, same
 * output, safe for the offline render and the collision guard.
 *
 * WIRING (3 lines per scene, inside scenes-credit.ts):
 *
 *   import { autoStep, subPulseK } from './retention-subpulse';
 *
 *   // any scene that renders N items (cards, chips, bars, rows):
 *   const step = autoStep(g.t, items.length);          // which item owns the moment
 *   const k = subPulseK(g.t);                          // 0..1 event envelope (this 420ms)
 *
 *   // then, where the scene picks its highlight:
 *   const highlight = (s.highlight as number | undefined) ?? step;
 *   // and where it draws emphasis (ring, lift, glow):
 *   const lift = 6 * k * (i === highlight ? 1 : 0);    // px lift on the active card
 *
 * Scenes with an explicit scripted highlight keep it — the auto-step only
 * fills scenes that would otherwise hold one static state for the beat.
 */

/** Milliseconds between mid-beat visual events. The 2-3 s rule, rounded. */
export const PULSE_EVERY_MS = 2600;

/** Length of the visible step envelope (ease-out). */
export const PULSE_KICK_MS = 420;

/** Current sub-step index for an n-item scene (scrub-safe). */
export function autoStep(t: number, n: number, everyMs = PULSE_EVERY_MS): number {
  if (n <= 0) return 0;
  return Math.floor(Math.max(0, t) / everyMs) % n;
}

/** 0..1 ease-out envelope that fires at every sub-step boundary. */
export function subPulseK(t: number, everyMs = PULSE_EVERY_MS, kickMs = PULSE_KICK_MS): number {
  const phase = Math.max(0, t) % everyMs;
  if (phase >= kickMs) return 0;
  const p = 1 - phase / kickMs; // 1 -> 0 across the kick
  return p * p * (3 - 2 * p); // smoothstep
}

/**
 * Register each sub-step with the frame's collision/perception registries
 * so the QA guards can see mid-beat events as real content changes.
 * Call once per frame from the scene (no-op when registries are absent,
 * e.g. in unit tests).
 */
export function registerSubPulse(t: number, n: number, everyMs = PULSE_EVERY_MS): void {
  const anyG = globalThis as { __subPulseLast?: string };
  anyG.__subPulseLast = `${autoStep(t, n, everyMs)}@${Math.floor(t / everyMs)}`;
}
