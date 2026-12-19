/**
 * U-1 / F-AD-1 / F-USER-2 — THE MOTION FLOOR SCHEDULER (review round 1).
 *
 * What the review measured: 4-6s pose-locked holds inside data scenes and
 * caption-only stretches — adjacent 1s frames with near-zero pixel delta,
 * the retention defect the market panel weighs first. The market bar (the
 * Part 3 research: pacing cadence is the most controllable retention
 * variable) is ONE VISIBLE STATE CHANGE every ~2.5 seconds.
 *
 * This scheduler keys those state changes to the beat's REAL sentence
 * onsets (already measured audio — no estimator), and fills any gap
 * longer than HOLD_CAP_MS with intermediate steps. Scene drawers consume
 * the step index through SceneCtx.revealStep / revealFrac:
 *   - defaultGrid pops one defaulted cell per step and rolls its stats;
 *   - statCards reveals cards/values across steps;
 *   - chainFlow cycles its node highlight per step after the build;
 *   - checklist rings the current question per step.
 * Pure functions of (beat, ms) — scrub-safe, no state.
 */

export interface RevealStep {
  /** ms, beat-local */
  atMs: number;
  /** one-line label for debugging / future SFX keying */
  label: string;
}

/** Any composition may hold this long unchanged (the motion floor). */
export const HOLD_CAP_MS = 2500;

/**
 * The step schedule for one beat: one step per sentence onset, plus
 * hold-fill steps wherever two events would sit more than HOLD_CAP_MS
 * apart. The first step anchors at 400ms (after the entrance owns the
 * opening frame); steps never fire inside the last 500ms (the exit owns
 * that window).
 */
export function revealStepsFor(
  sentences: Array<{ startMs: number; text: string }>,
  beatDurMs: number
): RevealStep[] {
  const out: RevealStep[] = [];
  let prev = 400;
  const events = sentences
    .map((s) => ({ atMs: Math.max(prev + 250, s.startMs), label: s.text.slice(0, 28) }))
    .filter((e) => e.atMs < beatDurMs - 500);
  for (const e of events) {
    const gap = e.atMs - prev;
    if (gap > HOLD_CAP_MS) {
      const n = Math.ceil(gap / HOLD_CAP_MS);
      for (let i = 1; i < n; i++) {
        out.push({ atMs: prev + (gap * i) / n, label: 'hold-step' });
      }
    }
    out.push(e);
    prev = e.atMs;
  }
  return out;
}

/**
 * The consumed state for a given beat-local ms: how many steps have fully
 * passed, the eased progress inside the CURRENT step (0..1), and the total.
 * The eased fraction is what drawers should drive their stage changes with
 * (they add their own easing curves on top when they want character).
 */
export function revealStateAt(
  steps: RevealStep[],
  ms: number
): { step: number; frac: number; total: number } {
  let step = 0;
  for (let i = 0; i < steps.length; i++) {
    if (ms >= steps[i].atMs) step = i + 1;
  }
  const cur = steps[step];
  const prevAt = step === 0 ? 400 : steps[step - 1].atMs;
  const endAt = cur ? cur.atMs : (prevAt + HOLD_CAP_MS);
  const frac = cur ? Math.max(0, Math.min(1, (ms - prevAt) / Math.max(1, endAt - prevAt))) : 1;
  return { step, frac, total: steps.length };
}
