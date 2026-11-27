/**
 * stage.ts — the MIDNIGHT VAULT stage world (dark-theme rewrite of the
 * light film's stage system, same three-plane contract):
 *
 *   1. THE FLOOR PLANE — a soft horizon band + the floor's tone shift +
 *      perspective floor lines. The presenter STANDS ON a ground; the
 *      frame gains a horizon lit by the key light's catch-line.
 *   2. THE ARCHITECTURE BAND — large vertical glass-mullion silhouettes in
 *      the upper field: the tower's windows behind every scene, faintly
 *      lit by the city.
 *   3. THE DESK EDGE — a soft foreground rail at the frame's foot.
 *
 * VALUE DISCIPLINE: every alpha is structure, never a competing mass —
 * the planes are lighter/darker steps of the navy room, not content.
 * Scrub-safe: pure functions of (W, H) and a family-seeded hash.
 */

import { rgba, PALETTE, mixHex } from './theme';
import { hash01 } from './easing';
import { frameContext, type FrameFamily } from './composition';

const STAGE_TABLE: Record<FrameFamily, {
  horizonY: number;
  mullions: number;
  mullionAlpha: number;
  floorAlpha: number;
  floorLines: number;
}> = {
  host:      { horizonY: 0.70, mullions: 4, mullionAlpha: 0.20, floorAlpha: 0.30, floorLines: 4 },
  data:      { horizonY: 0.72, mullions: 3, mullionAlpha: 0.16, floorAlpha: 0.26, floorLines: 3 },
  statement: { horizonY: 0.74, mullions: 2, mullionAlpha: 0.14, floorAlpha: 0.26, floorLines: 3 },
};

const STAGE_SCENE_OVERRIDES: Record<string, Partial<{ floorLines: number; floorAlpha: number; horizonY: number }>> = {
  aiDatacenter: { floorLines: 0, floorAlpha: 0.10 },
  gasPump: { floorLines: 0 },
  splitNumbers: { floorLines: 2, floorAlpha: 0.10 },
};

export function drawStageWorld(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  t: number
): void {
  const family = frameContext().family;
  const sceneType = frameContext().sceneType;
  const ov = STAGE_SCENE_OVERRIDES[sceneType] ?? {};
  const base = STAGE_TABLE[family];
  const st = {
    horizonY: ov.horizonY ?? base.horizonY,
    mullions: base.mullions,
    mullionAlpha: base.mullionAlpha,
    floorAlpha: ov.floorAlpha ?? base.floorAlpha,
    floorLines: ov.floorLines ?? base.floorLines,
  };
  const horizonY = H * st.horizonY;
  // the light ink on a dark room: the architecture reads as LIT glass
  const ink = '#FFFFFF';
  const warm = mixHex(PALETTE.gold, '#FFFFFF', 0.25);

  // ── 1. THE FLOOR PLANE ── the ground deepens below the horizon
  let g = ctx.createLinearGradient(0, horizonY - H * 0.02, 0, H);
  g.addColorStop(0, rgba(PALETTE.shadow, 0));
  g.addColorStop(0.28, rgba(PALETTE.shadow, st.floorAlpha * 0.55));
  g.addColorStop(1, rgba(PALETTE.shadow, st.floorAlpha));
  ctx.fillStyle = g;
  ctx.fillRect(0, horizonY - H * 0.02, W, H - horizonY + H * 0.02);
  // the horizon band — a soft crest of key light where wall meets floor
  g = ctx.createLinearGradient(0, horizonY - H * 0.016, 0, horizonY + H * 0.004);
  g.addColorStop(0, rgba(warm, 0));
  g.addColorStop(0.6, rgba(warm, 0.12));
  g.addColorStop(1, rgba(warm, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, horizonY - H * 0.016, W, H * 0.02);
  // perspective floor lines — soft, converging to the vanishing point
  const vpx = W * 0.5;
  const vpy = horizonY;
  ctx.strokeStyle = rgba(ink, st.floorAlpha * 0.28);
  ctx.lineWidth = Math.max(8, W * 0.005);
  for (let i = 0; i < st.floorLines; i++) {
    const spread = 0.28 + hash01(i * 7.3 + 11) * 0.9;
    const footX = W * (0.06 + spread * 0.88);
    ctx.beginPath();
    ctx.moveTo(vpx + (footX - vpx) * 0.18, vpy + H * 0.008);
    ctx.lineTo(footX, H);
    ctx.stroke();
  }

  // ── 2. THE ARCHITECTURE BAND ── lit glass mullions in the upper field
  const bandTop = H * 0.10;
  const bandBottom = horizonY - H * 0.03;
  for (let i = 0; i < st.mullions; i++) {
    const u = hash01(i * 13.7 + 3);
    const wBand = W * (0.05 + hash01(i * 5.1 + 29) * 0.035);
    const x = W * (0.10 + u * 0.80) - wBand / 2;
    const a = st.mullionAlpha * (0.75 + hash01(i * 3.3) * 0.5);
    const breathe = Math.sin(t / 7000 + i * 2.1) * 0.02;
    g = ctx.createLinearGradient(0, bandTop, 0, bandBottom);
    g.addColorStop(0, rgba(ink, 0));
    g.addColorStop(0.35, rgba(ink, Math.max(0, a + breathe)));
    g.addColorStop(0.85, rgba(ink, a * 0.5));
    g.addColorStop(1, rgba(ink, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x, bandTop, wBand, bandBottom - bandTop);
    // the mullion's lit edge — one hairline the key light catches
    ctx.strokeStyle = rgba(warm, Math.max(0, a * 0.5));
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, bandTop + H * 0.02);
    ctx.lineTo(x, bandBottom - H * 0.04);
    ctx.stroke();
  }

  // ── 3. THE DESK EDGE ── the frame's foot
  g = ctx.createLinearGradient(0, H - H * 0.075, 0, H);
  g.addColorStop(0, rgba(PALETTE.shadow, 0));
  g.addColorStop(1, rgba(PALETTE.shadow, st.floorAlpha * 1.3));
  ctx.fillStyle = g;
  ctx.fillRect(0, H - H * 0.075, W, H * 0.075);
}
