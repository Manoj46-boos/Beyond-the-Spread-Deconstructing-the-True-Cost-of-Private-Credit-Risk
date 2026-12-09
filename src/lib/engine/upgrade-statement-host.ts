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
  }
): void {
  const { W, H, t, beatT, d, sceneKey, capX, capY, sag } = opts;
  const hp = beatT < 900 ? 0 : 0.85 + 0.15 * Math.min(1, (beatT - 900) / 180);
  if (hp <= 0) return;
  const rP = reactionAt(sceneKey, t, d);

  // the landing squash (kept from the shipped block)
  const sinceLand = beatT - 900;
  const squash = sinceLand >= 0 && sinceLand < 300 ? Math.sin((sinceLand / 300) * Math.PI) : 0;

  // the pose: count2 base; the reaction blends toward aha (the shipped mix)
  let pose = Stickman.poseAt(t, { gesture: 'count2', speaking: false });
  if (rP > 0.02) pose = blendPose(pose, POSES.aha, Math.min(1, rP * 1.25) * 0.85);

  // the presence band: 1.55 rig on the quoteCard-certified ground
  const hostX = Math.max(W * 0.72, capX + 150);
  drawStickmanV2(ctx, hostX, H * 0.72, 1.55, t, {
    pose,
    alpha: hp,
    look: -0.6,
    gazeY: -0.6,
    squash,
    faceScale: rP > 0.1 ? 1.5 : undefined,
    jaw2x: rP > 0.3 ? 1.25 : undefined,   // the gasp register (capped by the rig)
    hostBody: true,
    parallax: true,
    contact: { x: capX, y: capY + 1 + sag, hand: 'fist', easeAt: 1100 },
  }, 31);
}
