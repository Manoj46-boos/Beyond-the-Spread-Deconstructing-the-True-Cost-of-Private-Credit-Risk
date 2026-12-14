/**
 * UPGRADE U5 — THE STATEMENT HOST (presence on the film's loudest beats).
 *
 * What the viewer saw (frames 0:26, 2:28, 3:42, 5:36, 6:32, 23:54…): on
 * every bigText statement the host draws at rig 1.17 — a ~230px figure
 * holding the underline's end-cap. The words own the frame (correct), but
 * the human reads as a cursor. Premium statement frames (the market's
 * hard-cut register) keep the presenter ≥ 30% of frame height during the
 * reaction window and let the body ACT the verdict.
 *
 * Drop-in changes to bigTextScene's host block (scenes-text.ts ~line 368):
 *   1. rig 1.17 → 1.55 (the quoteCard presence band the film already
 *      certified at ground H*0.72);
 *   2. the grip target follows the underline's rendered end (the shipped
 *      hard-coded 1300 misses the knob when the dolly moves — the solved
 *      fist landed beside it on wide statements);
 *   3. on the reaction window the pose blends to 'aha' AND the jaw drops
 *      (jaw2x) — the take is performed by the face, not only the camera.
 */

import { drawStickmanV2 } from './stickman-v2';
import { Stickman, POSES, blendPose } from './stickman';
import { clamp01 } from './easing';
import { reactionAt } from './scene-context';

export function drawStatementHostUpgraded(
  ctx: CanvasRenderingContext2D,
  opts: {
    W: number; H: number;
    t: number;                 // scene ms
    beatT: number;             // beat ms (the alpha/reaction clock)
    d: number;                 // group duration (reactionAt)
    sceneKey: string;
    /** the underline's rendered end in scene space (recompute per frame). */
    capX: number;
    capY: number;
    sag: number;
    /** UPGRADE A (headline clearance): the measured line-2 text rect — the
     *  fingertip must never enter it. Enforce-mode pointAt parks the
     *  gesture hand on the rect's expanded boundary (40-60px clearance)
     *  ONLY when the pose's own hand would cross it; the gesture stays
     *  free otherwise. Pass undefined to keep the legacy free arm. */
    textRect?: { x: number; y: number; w: number; h: number };
  }
): void {
  const { W, H, t, beatT, d, sceneKey, capX, capY, sag, textRect } = opts;
  // A1/U1: `t` now carries the GROUP clock (bigTextScene passes g.sceneT),
  // so presence survives the beat boundary the reaction camera is already
  // crossing — the hostless pushed frame is gone. The landing squash keeps
  // the per-beat slam via beatT.
  // AUDIT-PASS F08/U03 — THE PRESENCE FLOOR ON STATEMENTS: the verified
  // statement frames shipped a ~260px figure (rig 1.55, 24% of frame
  // height) parked at the edge — below the film's own 30% presence law.
  // The statement host rises to the slotRig floor (1.93) and ARRIVES on a
  // real 700ms walk (the slot-host grammar) instead of fading up standing;
  // the ghost-frame floor (0.85) covers the walk. Benchmark: the presence
  // law the engine itself enforces on slot hosts (H·0.30/168 → 1.93).
  const WALK_MS = 700;
  const walkFrom = capX + 320;
  const wp_ = clamp01((t - 200) / WALK_MS);
  const walking = wp_ > 0 && wp_ < 0.995;
  const hp = t < 200 ? 0 : walking ? Math.max(0.85, 0.85 + 0.15 * wp_) : 1;
  if (hp <= 0) return;
  const rP = reactionAt(sceneKey, t, d);

  // the landing squash (kept from the shipped block)
  const sinceLand = beatT - 900;
  const squash = sinceLand >= 0 && sinceLand < 300 ? Math.sin((sinceLand / 300) * Math.PI) : 0;

  // the pose: count2 base; the reaction blends toward aha (the shipped mix)
  let pose = Stickman.poseAt(t, { gesture: 'count2', speaking: false });
  if (rP > 0.02) pose = blendPose(pose, POSES.aha, Math.min(1, rP * 1.25) * 0.85);
  // R5 (Premium Visual Audit — CLOSE-UP CRAFT AT THE PEAKS): one body
  // action beat per window — the hero take fires AT the reaction window's
  // start (rP 0.05..0.6): brow, shoulders and a visible lean, so the take
  // is performed by the body, not only by the camera.
  if (rP > 0.05 && rP < 0.6) {
    const takeW = 1 - Math.abs(rP - 0.3) / 0.3; // 0..1..0 across the window start
    const hero = Stickman.poseAt(t, { gesture: 'count2', speaking: false });
    const taken = blendPose(hero, POSES.aha, 1);
    pose = blendPose(pose, taken, 0.55 * Math.max(0, takeW));
  }
  // UPGRADE A (headline clearance — the far arm): the near arm is owned by
  // the fist grip on the underline's end-cap, so the offending hand on the
  // punchline is the FAR arm's gesture excursion. While a statement text
  // rect is present, the far arm eases 75% toward its tucked rest angles —
  // the fingertip can no longer reach the letters (the gesture keep-alive
  // rides the near arm's accent strikes), and the body still breathes.
  if (textRect) {
    pose = {
      ...pose,
      lAU: 16 + (pose.lAU - 16) * 0.25,
      lAL: -8 + (pose.lAL + 8) * 0.25,
    };
  }

  // the presence band: 1.72 rig (28.7% of frame height — the presence law's
  // 30% minus the clearance the statement block needs) on a LOWERED ground
  // (0.76H): the panel review caught the 1.93 rig plating the serif line's
  // tail (the hat over the final 'S.' of 'TWO NUMBERS.'). At 1.72/0.76H the
  // head band (y 354-465) sits BETWEEN the line-1 band (238-324) and the
  // line-2 band (443-529) — no head-over-type collision at any camera state,
  // and the grip lands ON the underline near its end (the ≤20px clamp reads
  // as holding the line, not hovering).
  const hostX = Math.max(W * 0.72, capX + 130);
  const walkE = walking
    ? (() => {
        const x = walkFrom + (hostX - walkFrom) * (0.5 - 0.5 * Math.cos(Math.PI * wp_));
        const ph = ((hostX - x) / 152) * (hostX > walkFrom ? -1 : 1);
        return { x, phase: ph };
      })()
    : null;
  drawStickmanV2(ctx, walkE ? walkE.x : hostX, H * 0.76, 1.72, t, {
    pose: walking
      ? Stickman.walkPose(Math.abs((walkE as { phase: number }).phase), 1.15, 1.72)
      : pose,
    alpha: hp,
    look: -0.6,
    gazeY: -0.6,
    squash,
    walkPhase: walking ? Math.abs((walkE as { phase: number }).phase) : undefined,
    // R5: the face carries the close-up — 1.5 -> 1.8 during the reaction
    // window (the audit register), so the gasp reads at feed scale.
    faceScale: rP > 0.1 ? 1.8 : undefined,
    jaw2x: rP > 0.3 ? 1.25 : undefined,   // the gasp register (capped by the rig)
    hostBody: true,
    parallax: true,
    contact: { x: capX, y: capY + 1 + sag, hand: 'fist', easeAt: 1100 },
    // UPGRADE A: the gesture hand never enters the punchline's letters —
    // enforce-mode pointAt flattens the hand against the expanded text
    // rect's boundary only when it would cross (the engine's own
    // 40-60px clearance band). Off-statement callers stay unchanged.
    ...(textRect
      ? { pointAt: { x: textRect.x - 60, y: textRect.y - 36, w: textRect.w + 120, h: textRect.h + 72, hand: 'point' as const, enforce: true } }
      : {}),
  }, 31);
}
