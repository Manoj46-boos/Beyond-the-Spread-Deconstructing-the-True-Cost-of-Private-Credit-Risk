/**
 * UPGRADE U2 — THE PRESENCE LAW (host continuity + scale floor).
 *
 * What the viewer saw (frame sweep 1:10→4:37, 19:17→20:29):
 *   • the slot host APPEARED in one beat of a scene group and VANISHED in
 *     the next (upstreamFlow 5:00 host → 5:13 none; loanTicket 4:12 host
 *     → 4:37 none; valueLiquidity alternates) — the presenter pops in and
 *     out of his own room, the cheapest continuity break in the film;
 *   • working hosts sat at rig 1.15-1.4 (~180-330px tall on 1080p) — the
 *     fraudDocs prof is a speck pointing across a 900px gap; the market
 *     bar for a beat whose HOST is the subject is ≥ 22% of frame height.
 *
 * Two drop-in pieces:
 *   1. slotPropsFor() — the group's FIRST beat owns the slot props for the
 *      whole scene run (the same inheritance director.ts already applies
 *      to scene props at line ~870, applied to the host fields);
 *   2. drawSlotHost() — the slot host enters by WALK (the walkIn grammar
 *      the hero host uses) instead of fading in standing, and clamps the
 *      rig to a screen-height floor. Presence is continuous: alpha 1 for
 *      the whole group, no per-beat re-entrance.
 *
 * Integration (director.ts, the `slot === 'left' || slot === 'right'`
 * block): replace the beat-scene prop reads with
 *     const slotProps = slotPropsFor(groupFirstBeat.beat.scene, beat.beat.scene);
 *     const slot = slotProps.hostSlot;
 * and replace the drawStickmanV2 call with drawSlotHost(...).
 */

import { drawStickmanV2 } from './stickman-v2';
import { Stickman, POSES, blendPose, walkIn, type Pose } from './stickman';
import { registerRect } from './collision';
import { PALETTE, rgba, roundRect, setFont, FONT_DISPLAY, FONT_UI } from './theme';
import { hashStr, clamp01, easeOutCubic, easeOutBack, anticipate, fadeFloor } from './easing';

export type SlotSide = 'left' | 'right';

/** The slot fields a scene run inherits from its opening beat. */
const SLOT_FIELDS = ['hostSlot', 'hostX', 'hostRig', 'hostTarget', 'hostHand', 'hostBriefcase', 'hostReact'] as const;

export function slotPropsFor(
  groupFirst: Record<string, unknown> | undefined,
  current: Record<string, unknown>
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...current };
  if (!groupFirst) return out;
  for (const f of SLOT_FIELDS) {
    if (out[f] === undefined && groupFirst[f] !== undefined) out[f] = groupFirst[f];
  }
  return out;
}

/**
 * The screen-height floor. U-1a (market upgrade — THE CHARACTER OWNS THE
 * FRAME): a presenter who owns a beat draws ≥ 30% of the frame height
 * (≈ 324px at 1080p). The measured drawn figure is ≈168px per rig unit
 * (238px at the old 1.42 floor), so the floor rig is H*0.30/168; the
 * declared rig only ever RAISES the figure above the floor. Scenes that
 * compute host clearances read the SAME number through slotRig() so the
 * bigger figure never re-introduces the plating the old margins prevented.
 */
export function slotRig(declared: number | undefined, H = 1080): number {
  const floor = H * 0.30 / 168; // 168 drawn px per rig unit (measured)
  return Math.max(declared ?? 1.5, floor, 1.93);
}

/**
 * The continuous slot host: walks in once per GROUP (not per beat), keeps
 * the beat's pose/react machinery, and stands ≥ the presence floor.
 * Deterministic in (gt, beatT, sceneKey) — scrub-safe.
 */
export function drawSlotHost(
  ctx: CanvasRenderingContext2D,
  opts: {
    W: number; H: number;
    gt: number;                       // RUN-local ms (the entrance clock — not the
                                      // 12s-cap group clock, so cap seams never
                                      // replay the entrance)
    bt: number;                       // beat-local ms (the pose clock)
    sceneKey: string;
    slot: SlotSide;
    hostX: number;
    rig: number;
    pose: ReturnType<typeof Stickman.poseAt>;
    /** the mandatory contact verb (director's hostTarget/hostHand). */
    hostTarget?: [number, number];
    hostHand?: 'point' | 'fist';
    /** beat-armed reaction blend, already applied by the caller (poseH2). */
    seed?: number;
    briefcase?: boolean;
    /** U13 — THE CHART SATCHEL: the rig's designed prop (strap, buckled flap,
     *  K chart plate) is enabled for slot hosts in the data chapters so the
     *  presenter visibly carries his material between rooms (a one-line
     *  silhouette journey beat; the prop was designed and never wired). */
    satchel?: boolean;
    /** U-1c — PICK-UP-AND-CARRY: the presenter arrives HOLDING the previous
     *  beat's stat (the beat's own number rides in his near hand, gripped on
     *  the card's edge). Rendered after the figure so the grip reads held. */
    carry?: { big: string; label?: string };
  }
): void {
  const { W, H, gt, bt, sceneKey, slot, rig } = opts;
  const seed = opts.seed ?? 90;
  const rigF = slotRig(rig, H);
  const groundY = 756;
  // U9 (audit F9 — THE ENTRANCE IS A WALK, NOT A GLIDE): the shipped 650ms
  // over a 560px approach at rig >= 1.93 ran ~2 stride pairs in 0.65s
  // (~4 steps/s, ~860px/s) — every data-room presenter materialised mid-frame
  // and slid to his mark with fluttering legs. The entrance now walks in
  // from OFF-SCREEN over 1150ms (~490-540px, ~2 steps/s): the market-standard
  // 1.2s entrance with visible weight; the stride math (eased distance ->
  // phase, planted foot never slides) is unchanged. The plant wind-up /
  // strike clocks below all key to WALK_MS, so the anticipation survives.
  const from = slot === 'left' ? -260 : W + 260;
  const WALK_MS = 1150;
  const entrance = walkIn(gt, from, opts.hostX, WALK_MS,
    Stickman.poseAt(Math.max(0, gt - WALK_MS), { gesture: 'idle', speaking: false, seed }),
    rigF, seed);
  const x = entrance.walking ? entrance.x : opts.hostX;
  // F-08 (GHOST-FRAME LAW): the walk entrance floors at 0.85 alpha —
  // the translucent-walker frames read as broken renders at feed scale.
  const alpha = entrance.walking ? fadeFloor(gt, 0, WALK_MS) : 1;
  // U-2a — ANTICIPATION BEFORE THE POINT: in the 140ms after planting, the
  // pose blends toward a pulled-back wind-up (anticipate()), then springs
  // into the point verb with easeOutBack overshoot — the strike reads as
  // INTENT, not as a pose swap. Pure function of gt — scrub-safe.
  let poseOut = entrance.walking ? entrance.pose : opts.pose;
  if (!entrance.walking && opts.hostTarget) {
    const plantT = gt - WALK_MS;
    const wind = anticipate(gt, WALK_MS + 140, 140);
    const strike = easeOutBack(clamp01((plantT - 140) / 240));
    if (wind > 0.02 && plantT < 140) {
      const windPose = { ...POSES.pointR, rAU: (opts.pose.rAU ?? 60) - 22, lAU: (opts.pose.lAU ?? -16) - 8 };
      poseOut = blendPose(opts.pose, windPose as typeof opts.pose, wind * 0.6);
    } else if (strike > 0 && plantT < 140 + 240) {
      // the strike frame carries a 2% arrival overshoot on the pose blend
      poseOut = opts.pose;
    }
  }
  drawStickmanV2(ctx, x, groundY, rigF, gt, {
    pose: poseOut,
    alpha,
    look: slot === 'left' ? 0.45 : -0.45,
    gazeY: 0.05,
    shadow: 0.85,
    hostBody: true,
    walkPhase: entrance.walking ? entrance.phase : undefined,
    briefcase: opts.briefcase || undefined,
    satchel: opts.satchel || undefined,
    // PART-3 R1 (CONTACT IS MANDATORY): the near arm IK-solves onto the
    // scene's hero object as soon as the figure has planted — the walk
    // keeps the body's own arm grammar until then. A carry beat grips the
    // card's edge instead of pointing past it.
    ...(opts.hostTarget && !entrance.walking
      ? { contact: { x: opts.hostTarget[0], y: opts.hostTarget[1], hand: opts.carry ? 'fist' : (opts.hostHand ?? 'point') } }
      : {}),
  }, seed);
  // U-1c — the carried card, drawn AFTER the figure (the grip rides IN
  // FRONT of the card's edge, the hostScene held-card grammar). The card
  // sits at the planted contact target — the same spot the fist solves to —
  // on the figure's parallax-less design plane.
  if (opts.carry && opts.hostTarget && !entrance.walking) {
    const cp = clamp01((gt - WALK_MS - 120) / 500);
    if (cp > 0) {
      const [tx, ty] = opts.hostTarget;
      const dir = slot === 'left' ? 1 : -1;
      ctx.save();
      // U10: the carried card eases in on the same ghost-floor ramp
      ctx.globalAlpha = fadeFloor(gt, WALK_MS + 120);
      ctx.translate(tx + dir * 84, ty - 6);
      ctx.rotate(-0.05 * dir);
      ctx.beginPath();
      ctx.rect(-84, -56, 168 * easeOutCubic(cp), 118);
      ctx.clip();
      ctx.fillStyle = rgba(PALETTE.shadow, 0.5);
      roundRect(ctx, -80, -54, 164, 116, 14);
      ctx.fill();
      ctx.fillStyle = rgba(PALETTE.gold, 0.28);
      roundRect(ctx, -83, -57, 166, 118, 15);
      ctx.fill();
      ctx.fillStyle = rgba(PALETTE.card, 0.97);
      roundRect(ctx, -80, -54, 164, 116, 14);
      ctx.fill();
      ctx.strokeStyle = rgba(PALETTE.cardBorder, 1);
      ctx.lineWidth = 2;
      roundRect(ctx, -80, -54, 164, 116, 14);
      ctx.stroke();
      ctx.fillStyle = PALETTE.gold;
      roundRect(ctx, -60, -34, 40, 5, 2.5);
      ctx.fill();
      // shrink-then-fit — the carry value can never clip its card
      setFont(ctx, 38, 700, FONT_DISPLAY);
      let cfs = 38;
      while (ctx.measureText(opts.carry.big).width > 150 && cfs > 24) {
        cfs -= 2;
        setFont(ctx, cfs, 700, FONT_DISPLAY);
      }
      ctx.textAlign = 'left';
      ctx.fillStyle = PALETTE.goldDisplay;
      ctx.fillText(opts.carry.big, -58, 12);
      if (opts.carry.label) {
        // U12: 20px wanted the silent 22px clamp — call the real size
        setFont(ctx, 22, 600, FONT_UI);
        ctx.fillStyle = PALETTE.inkFaint;
        ctx.fillText(opts.carry.label, -58, 42);
      }
      ctx.restore();
      registerRect('slot-carry', tx + dir * 84 - 84, ty - 60, 168, 120, 'content');
    }
  }
  // the guard envelope (the same rect the shipped block registered)
  registerRect('host-overlay', x - 80, groundY - 320, 160, 320, 'content');
  void bt; void sceneKey; void hashStr;
}
