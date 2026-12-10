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
import { Stickman, POSES, blendPose, walkIn } from './stickman';
import { registerRect } from './collision';
import { hashStr, clamp01, easeOutCubic } from './easing';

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
 * The screen-height floor. A presenter who owns a beat draws ≥ 22% of the
 * frame (≈ 470px at the slot rigs, ≥ 340px at the supporting rigs); the
 * declared rig only ever RAISES the figure above the floor.
 */
export function slotRig(declared: number | undefined, H = 1080): number {
  const floor = H * 0.22 / 330; // 330 rig units ≈ the drawn figure height at rig 1
  return Math.max(declared ?? 1.5, floor, 1.42);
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
  const x = entrance.walking ? entrance.x : opts.hostX;
  // F-13 (THE GHOST ENTRANCE): the 260ms uniform-alpha fade drew the whole
  // figure as a translucent silhouette (the double-exposure read on paused
  // frames). Ink arrives instead: a 150ms ramp to full alpha plus a 2.5%
  // scale settle (0.975 → 1.0 over 220ms, easeOutCubic) — the figure
  // CONDENSES, never dissolves.
  const alpha = entrance.walking ? clamp01(gt / 150) : 1;
  const settle = entrance.walking ? 0.975 + 0.025 * clamp01(gt / 220) : 1;
  drawStickmanV2(ctx, x, groundY, rigF * settle, gt, {
    pose: entrance.walking ? entrance.pose : opts.pose,
    alpha,
    look: slot === 'left' ? 0.45 : -0.45,
    gazeY: 0.05,
    shadow: 0.85,
    hostBody: true,
    walkPhase: entrance.walking ? entrance.phase : undefined,
    briefcase: opts.briefcase || undefined,
    // PART-3 R1 (CONTACT IS MANDATORY): the near arm IK-solves onto the
    // scene's hero object as soon as the figure has planted — the walk
    // keeps the body's own arm grammar until then.
    ...(opts.hostTarget && !entrance.walking
      ? { contact: { x: opts.hostTarget[0], y: opts.hostTarget[1], hand: opts.hostHand ?? 'point' } }
      : {}),
  }, seed);
  // the guard envelope (the same rect the shipped block registered)
  registerRect('host-overlay', x - 80, groundY - 320, 160, 320, 'content');
  void bt; void sceneKey; void POSES; void blendPose; void easeOutCubic; void hashStr;
}
