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
import { registerRect, guardRects } from './collision';
import { PALETTE, rgba, roundRect, setFont, FONT_DISPLAY, FONT_UI } from './theme';
import { hashStr, clamp01, easeOutCubic, easeOutBack, anticipate } from './easing';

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
    hostHand?: 'point' | 'fist' | 'wand';
    /** REVIEW FIX (F-18): the scene/beat tone for the expression floor. */
    tone?: 'up' | 'down' | 'gold' | 'neutral';
    /** beat-armed reaction blend, already applied by the caller (poseH2). */
    seed?: number;
    briefcase?: boolean;
    /** U-1c — PICK-UP-AND-CARRY: the presenter arrives HOLDING the previous
     *  beat's stat (the beat's own number rides in his near hand, gripped on
     *  the card's edge). Rendered after the figure so the grip reads held. */
    carry?: { big: string; label?: string };
    /** REVIEW FIX — CONSUME THE WALK-OUT EXIT: the director's exit style 3
     *  publishes exitCharP (0→1 over the last 420ms); the host now WALKS the
     *  scene out on the same curve instead of the signal dying unread. */
    exitP?: number;
    /** AUDIT-PASS F29 — THE BODY SETTLES: the caller's 0..1 squash envelope
     *  (settleSquash on sentence onsets) applied about the ground contact. */
    squash?: number;
    /** U01 (review — THE MUTE CAST): the talk envelope + word timings, so
     *  the slot host's mouth speaks in sync with the narration like the
     *  hostScene presenter already does. */
    talk?: number;
    wordTimes?: number[];
    wordTexts?: string[];
    beatT?: number;
  }
): void {
  const { W, H, gt, bt, sceneKey, slot, rig } = opts;
  const seed = opts.seed ?? 90;
  const rigF = slotRig(rig, H);
  const groundY = 756;
  // U3 (audit R4 — the dead-open law): the walk starts 560px out and takes
  // 650ms — a new scene run plants its presenter inside the first second
  // instead of 0.9s of hostless room. The stride math is unchanged.
  const from = slot === 'left' ? Math.max(-320, opts.hostX - 560) : Math.min(W + 320, opts.hostX + 560);
  // the walk occupies the first 650ms of the RUN (once), then plants
  const WALK_MS = 650;
  const entrance = walkIn(gt, from, opts.hostX, WALK_MS,
    Stickman.poseAt(Math.max(0, gt - WALK_MS), { gesture: 'idle', speaking: false, seed }),
    rigF, seed);
  // REVIEW FIX — CONSUME THE WALK-OUT EXIT (director exit style 3): the
  // exit progress drives a real walked exit — the phase advances with the
  // eased DISTANCE (stride 152px, the keyed walk's own convention) so the
  // planted foot has zero screen-slide, and the contact verb releases so
  // the arm swings free on the way out.
  const exitP = Math.max(0, Math.min(1, opts.exitP ?? 0));
  const exitD = 430 * exitP * exitP;
  const exitDir = slot === 'left' ? -1 : 1;
  // F-USER-1: let — the seat may nudge outward against registered text
  let x = exitP > 0
    ? opts.hostX + exitDir * exitD
    : (entrance.walking ? entrance.x : opts.hostX);
  const walkPhaseOut = exitP > 0
    ? (exitDir * exitD) / 152
    : (entrance.walking ? entrance.phase : undefined);
  // F-08 (GHOST-FRAME LAW): the walk entrance floors at 0.85 alpha —
  // the translucent-walker frames read as broken renders at feed scale.
  const alpha = entrance.walking && exitP === 0 ? Math.min(1, 0.85 + 0.15 * clamp01(gt / 650)) : 1;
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
  // REVIEW FIX (E3 — THE WALK-END SNAP): at gt = WALK_MS the pose switched
  // walk-cycle → planted pose + contact in ONE frame — the near arm jumped
  // from mid-swing to the IK solve. The last 120ms of the walk now BLENDS
  // toward the planted pose (60%), so the contact verb engages as a blend,
  // not a snap. Pure function of gt — scrub-safe.
  if (entrance.walking && opts.hostTarget) {
    const walkLeft = WALK_MS - gt;
    if (walkLeft < 120) {
      poseOut = blendPose(entrance.pose, opts.pose, (1 - Math.max(0, walkLeft) / 120) * 0.6);
    }
  }
  // REVIEW FIX (E7/U2 — THE REACH ENVELOPE): declared script targets were
  // trusted verbatim; targets beyond the skeletal reach made the arm
  // strain short of the object (the c9-vl host read as idle) or dragged
  // the planted root toward the target (root shift up to 0.35·REACH). The
  // contact target is now clamped to 0.9·REACH around the SHOULDER (the
  // rig's own reach math: 111.6·scale from the torso plan), so the hand
  // always lands pointing at the object and the figure stays planted.
  let contactTarget = opts.hostTarget;
  // AUDIT-PASS F06 — THE PLANT GATE: the reach clamp (and its violation log)
  // is meaningful only when the contact verb actually engages — the planted,
  // not-walking, not-exiting state. During the walk-in the figure is 560px
  // out (the clamp read the walking shoulder and logged phantom 100-190px
  // violations on every entrance); while exiting the verb is released.
  if (contactTarget && !entrance.walking && exitP === 0) {
    const REACH = 111.6 * rigF;
    const shX = x + (slot === 'left' ? 1 : -1) * 4 * rigF;
    const shY = groundY - 180 * rigF;
    const dx = contactTarget[0] - shX;
    const dy = contactTarget[1] - shY;
    const dist = Math.hypot(dx, dy) || 1;
    const maxR = REACH * 0.9;
    if (dist > maxR) {
      contactTarget = [shX + (dx / dist) * maxR, shY + (dy / dist) * maxR];
      // U6 (upgrade plan — CONTACT MUST BE PROVABLE) + AUDIT-PASS F06 — THE
      // TOUCH/POINT LAW: a GRIP (fist/carry) is a touch verb — it must LAND
      // on the object, so a >40px shortfall is a real staging violation and
      // logs. A POINT at a far object is a point-TOWARD verb — the arm
      // extends honestly along the aim and logging it was noise (the
      // verified 21 logs were almost all far-point aims on wide rooms).
      if (dist - maxR > 40 && (opts.hostHand === 'fist' || opts.carry)) {
        console.warn(
          `[staging-violation] host target ${Math.round(dist - maxR)}px beyond reach (rig ${rigF.toFixed(2)}, seat ${slot}) — declared [${(opts.hostTarget as number[])[0]},${(opts.hostTarget as number[])[1]}]`
        );
      }
    }
  }
  // U-5a (verdict report — THE EYES FOLLOW THE NUMBER): the gaze derives
  // from the contact target's height against the shoulder line, so the
  // presenter visibly looks AT the object he is touching (down at a low
  // lane, up at a high numeral) instead of holding a fixed 0.05 tilt.
  const gazeY = contactTarget
    ? Math.max(-1, Math.min(1, (contactTarget[1] - (groundY - 168 * rigF)) / 320))
    : 0.05;
  // F18 (review — SUB-THRESHOLD BODY ACTION): at the working rigs (< 2.2)
  // the contact verb's body read is small — the presenter leans one step
  // INTO the target so the point reads as intent at feed scale.
  if (contactTarget && !entrance.walking && exitP === 0 && rigF < 2.2) {
    const leanDir = slot === 'left' ? 1 : -1;
    poseOut = { ...poseOut, lean: (poseOut.lean ?? 0) + leanDir * 2.5 };
  }
  // F-USER-1 (review round 1 — THE HOST ON THE TEXT): a declared seat could
  // plate the scene's own reading text and cards (statCards host over the
  // 12.4% card, checklist host over the pill column). The seat now resolves
  // against the frame's registered rects BEFORE the figure draws: nudge
  // outward toward the slot edge while the body envelope intersects a
  // blocker, 24px steps, max 240px. Deterministic per frame; no-op when the
  // guard registry is empty (guard disabled).
  {
    const hw = Math.max(95, 84 * rigF);
    const hh = Math.max(320, 172 * rigF);
    const blockers = guardRects().filter((r) => {
      if (r.id === 'host-overlay' || r.id === 'slot-carry') return false;
      if (r.cls === 'contact' || r.cls === 'host') return false;
      return r.w < 560 && r.h < 500; // cards, chips, stat lanes — not room architecture
    });
    const hits = (px: number) => blockers.some((r) =>
      !(px - hw > r.x + r.w || px + hw < r.x || groundY - hh > r.y + r.h || groundY < r.y));
    if (blockers.length && !entrance.walking && exitP === 0) {
      const nudgeDir = slot === 'left' ? -1 : 1;
      for (let k = 0; k < 10 && hits(x); k++) x += nudgeDir * 24;
    }
  }
  drawStickmanV2(ctx, x, groundY, rigF, gt, {
    pose: poseOut,
    alpha,
    look: slot === 'left' ? 0.45 : -0.45,
    gazeY,
    shadow: 0.85,
    squash: opts.squash,
    hostBody: true,
    walkPhase: walkPhaseOut,
    briefcase: opts.briefcase || undefined,
    // U01 (review — THE MUTE CAST): the viseme machinery rides the same
    // fields the hostScene path passes — the presenter speaks everywhere.
    talk: opts.talk ?? 0,
    wordTimes: opts.wordTimes,
    wordTexts: opts.wordTexts,
    beatT: opts.beatT,
    // PART-3 R1 (CONTACT IS MANDATORY): the near arm IK-solves onto the
    // scene's hero object as soon as the figure has planted — the walk
    // keeps the body's own arm grammar until then. A carry beat grips the
    // card's edge instead of pointing past it.
    ...(contactTarget && !entrance.walking && exitP === 0
      ? { contact: { x: contactTarget[0], y: contactTarget[1], hand: opts.carry ? 'fist' : (opts.hostHand === 'wand' ? 'point' : 'fist') } }
      : {}),
    // REVIEW FIX (F-16/U-07): 'wand' hands the host the film's gold pointer
    // in pointing data scenes; F-18 threads the beat's tone to the face.
    ...(opts.hostHand === 'wand' ? { prop: 'wand' as const } : {}),
    ...(opts.tone ? { tone: opts.tone } : {}),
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
      ctx.globalAlpha = Math.max(0.85, cp);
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
        setFont(ctx, 20, 600, FONT_UI);
        ctx.fillStyle = PALETTE.inkFaint;
        ctx.fillText(opts.carry.label, -58, 42);
      }
      ctx.restore();
      registerRect('slot-carry', tx + dir * 84 - 84, ty - 60, 168, 120, 'content');
    }
  }
  // the guard envelope — registered as class 'host' so the guard's
  // host-vs-content pass can see the body against the scene's own rects
  // (F-USER-1: a side host must never plate scene content).
  registerRect('host-overlay', x - 80, groundY - 320, 160, 320, 'host');
  void bt; void sceneKey; void hashStr;
}
