/**
 * UPGRADE A — THE ANNOTATOR PASS (Part 5, impact #1).
 *
 * The film's data rooms idle after their build completes: the motion harness
 * measured 2.2 s of near-zero frame delta inside a 6 s statCards hold
 * (36–42 s), and 0.65 mean inter-frame luminance diff on data rooms vs 1.5–1.9
 * on character beats. Premium stick-man finance explainers keep the
 * character's hands ON the data during holds — the presenter circles the
 * number, underlines the bar, taps the tick he is talking about.
 *
 * This pass gives the slot host exactly that, generically: on any data-family
 * scene whose group holds ≥ 4 s, the host's hand DRAWS a gold annotation on
 * the scene's hero object (the declared hostTarget). Two alternating marks,
 * deterministic in (gt, sceneKey, seamIdx) so scrubbing is exact:
 *   even seams — the PEN CIRCLE: a gold ellipse sweeps around the target
 *                (0→360° over 900 ms), a small pen tip rides the leading
 *                edge, then the ring settles and breathes.
 *   odd seams  — THE UNDERLINE: a gold rule draws under the target and a
 *                count-up re-accent tick lands at its end.
 *
 * The mark draws in DESIGN space at the host target, BEHIND the captions and
 * chrome (it is called inside the scene transform block, right after
 * drawSlotHost). One annotation per ~4 s of hold — the market's visible-event
 * cadence — and it never fires during the build (first 2.6 s) or the last
 * 600 ms (the exit owns that window).
 */

import { PALETTE, rgba } from './theme';
import { clamp01, easeOutCubic, hashStr } from './easing';
import { guardRects, type GuardRect } from './collision';

/** Plate scenes: a gold RULE across a glass plate reads as UI debris (the
 *  panel's F-08 follow-up note) — those scenes always get the pen-circle. */
const PLATE_TYPES = new Set(['loanTicket', 'upstreamFlow']);

/** F-CMP-1 (review round 1 — THE MARK THAT CROSSED THE CONTENT): the pass
 *  drew its ellipse/rule at the DECLARED target with the rig's default
 *  half-extents, so rings landed on empty card corners and rules crossed
 *  body text. The mark now SNAPS to the scene's own registered content
 *  rect nearest the declared target (the scenes register their cards,
 *  rows and pills in collision.ts), so the circle circles the object and
 *  the underline runs UNDER the object — never through a glyph. */
function snapToContent(x: number, y: number): GuardRect & { id: string } | null {
  const rects = guardRects().filter((r) => {
    if (r.cls === 'host' || r.cls === 'contact') return false;
    if (r.id === 'host-overlay' || r.id === 'slot-carry') return false;
    if (r.w > 900 || r.h > 420) return false; // full-width bands are not hero objects
    // footnote chips / source tags / note cards are never the hero object —
    // circling a footnote read as annotating the fine print (8:25)
    if (/(note|foot|source|chip-lane|disclosure)/i.test(r.id)) return false;
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2;
    return Math.hypot(cx - x, cy - y) < 340;
  });
  if (!rects.length) return null;
  let best = rects[0];
  let bd = Infinity;
  for (const r of rects) {
    const d = Math.hypot(r.x + r.w / 2 - x, r.y + r.h / 2 - y);
    if (d < bd) { bd = d; best = r; }
  }
  return best;
}

export interface AnnotatorSpec {
  /** the owning scene's type (plate scenes force the circle mark). */
  sceneType?: string;
  /** the hero object's centre in design space (the declared hostTarget). */
  x: number;
  y: number;
  /** the hero object's rough half-extents (defaults from the rig's reach). */
  rx?: number;
  ry?: number;
  /** scene-group local ms (the run clock). */
  gt: number;
  /** the group's duration ms (optional; the director gates the exit window). */
  d?: number;
  /** stable scene identity so the mark's phase never pops on re-split. */
  sceneKey: string;
  /** this group's index within its sceneKey run (seam parity). */
  seamIdx: number;
}

/** Data families the pass serves (matches composition.familyOf's 'data'). */
const DATA_TYPES = new Set([
  'statCards', 'statVersus', 'defaultGrid', 'defaultMix', 'capWaterfall',
  'covenantClock', 'covLiteShift', 'leverageMath', 'pikToggle', 'maturityWall',
  'valueLiquidity', 'returnColumns', 'loanTicket', 'upstreamFlow',
  // FIX-BT7 (repetitive-hold round 2026-12): the fraud document chain and
  // the chip rows were the two data families with no hold event of their
  // own — their 8s windows measured the film's lowest frame-diff means.
  'fraudDocs', 'chipsRow',
  // chainFlow is served by its own contact verbs (grip + node zoom + coins);
  // a second annotation stroke crossed the 04 card (panel round-2).
]);

export function annotatorWants(
  sceneType: string,
  gt: number
): boolean {
  // F-CMP-1 round 3 (reviewer): dimmed ellipses still read as debris on
  // plate scenes and leverage math — the pass stands down entirely there.
  if (sceneType === 'covLiteShift' || sceneType === 'loanTicket'
    || sceneType === 'upstreamFlow' || sceneType === 'leverageMath') return false; // VFX-R2 P11 (F08): the scene already carries the Δ bracket + idle pulse — a third device stacks the hero zone
  if (!DATA_TYPES.has(sceneType)) return false;
  if (gt < 2000) return false;           // never during the build
  return true;
}

/**
 * Draws one annotation event for the current hold. Fires on a fixed 4.2 s
 * cadence keyed to the scene run (gt since the RUN start — the caller passes
 * the run clock so 12 s-cap re-splits never replay the draw), alternating
 * circle / underline by seam parity.
 */
export function drawAnnotatorPass(ctx: CanvasRenderingContext2D, spec: AnnotatorSpec): void {
  const { gt, sceneKey, seamIdx } = spec;
  // F-CMP-1: snap to the scene's registered hero rect when one sits near
  // the declared target; the mark's geometry then derives from the rect.
  const snap = snapToContent(spec.x, spec.y);
  // F-CMP-1 round 2 (reviewer): on plate scenes a circle around the WHOLE
  // card is clutter (the ring crossed the ticket borders). When the nearest
  // rect is a full card plate (>520px wide), the annotation stands down.
  if (snap && snap.w > 520) return;
  const x = snap ? snap.x + snap.w / 2 : spec.x;
  const y = snap ? snap.y + snap.h / 2 : spec.y;
  const rx = snap ? Math.min(300, snap.w / 2 + 22) : (spec.rx ?? 150);
  const ry = snap ? Math.min(150, snap.h / 2 + 18) : (spec.ry ?? 96);
  // the underline baseline: the snapped rect's BOTTOM edge (+12px) — the
  // rule lives under the object, never through its text rows.
  const underY = snap ? snap.y + snap.h + 12 : y + ry + 26;
  const underHalfW = snap ? Math.min(300, snap.w / 2) : rx;
  // the event window: one 1400 ms annotation every 4200 ms of hold, first at 2.6 s
  // F-AD-1/U-1 (review round 1 — THE 2.5s MOTION FLOOR): the annotation
  // cadence was one event per 4.2s of hold; the market bar (and the
  // rubric's motion-floor check) wants a visible event at least every
  // 2.5s. The hold now annotates on the floor cadence.
  // FIX-BT7b: HOLD_START 2600 → 2000 — the first annotation lands inside the
  // market's first-3s window instead of after it (the 2.5s event cadence
  // measured on the 8s hold windows: pik/checklist means were 6.5/6.9).
  const HOLD_START = 2000;
  const PERIOD = 2500;
  const DUR = 1200;
  const local = gt - HOLD_START;
  if (local < 0) return;
  const slot = Math.floor(local / PERIOD);
  const et = local - slot * PERIOD;      // 0..PERIOD inside this event slot
  const kind = PLATE_TYPES.has(String(spec.sceneType ?? ''))
    ? 0 // plate scenes: the circle only — a rule across a plate reads as debris
    : (seamIdx + slot + Math.floor(hashStr(sceneKey) * 2)) % 2; // circle | underline
  // the settled mark LINGERS on the data between events with a slow breathe
  // (alpha 0.20-0.34, radius ±3%) — the annotation stays ON the hero object
  // instead of vanishing, so the hold never returns to a parked frame (the
  // motion-floor law).
  const linger = et > DUR;
  const br = linger ? (et - DUR) / 420 : 0;
  const breatheA = linger ? 0.27 + 0.07 * Math.sin(br) : 1;
  const breatheR = linger ? 1 + 0.03 * Math.sin(br + 1.1) : 1;
  const p = easeOutCubic(clamp01(Math.min(et, DUR) / DUR));
  ctx.save();
  ctx.globalAlpha = linger ? breatheA : 1;
  if (kind === 0) {
    // ── THE PEN CIRCLE ── the ellipse sweeps 0→360°, pen tip on the leading edge
    const sweep = p * Math.PI * 2;
    ctx.strokeStyle = rgba(PALETTE.gold, linger ? 0.9 : 0.85);
    ctx.lineWidth = linger ? 3 : 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (linger) {
      ctx.ellipse(x, y, rx * breatheR, ry * breatheR, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      return;
    }
    ctx.ellipse(x, y, rx, ry, 0, -Math.PI * 0.5, -Math.PI * 0.5 + sweep);
    ctx.stroke();
    if (p < 0.999) {
      // the pen tip — a small gold nib with an ivory core riding the edge
      const tx = x + Math.cos(-Math.PI * 0.5 + sweep) * rx;
      const ty = y + Math.sin(-Math.PI * 0.5 + sweep) * ry;
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.arc(tx, ty, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(tx, ty, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // ── THE UNDERLINE + TICK ── a gold rule draws under the hero, a tick pops at its end
    if (linger) {
      ctx.strokeStyle = rgba(PALETTE.gold, 0.9);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x - underHalfW * breatheR, underY);
      ctx.lineTo(x + underHalfW * breatheR, underY);
      ctx.stroke();
      ctx.restore();
      return;
    }
    const w = (underHalfW * 2) * p;
    const uy = underY;
    ctx.strokeStyle = rgba(PALETTE.gold, 0.85);
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - rx, uy);
    ctx.lineTo(x - rx + w, uy);
    ctx.stroke();
    if (p > 0.85) {
      const tp = clamp01((p - 0.85) / 0.15);
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.arc(x + underHalfW, uy, 4 + 3 * tp, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}
