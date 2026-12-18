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

import { rgba, PALETTE, mixHex, roundRect } from './theme';
import { hash01 } from './easing';
import { frameContext, type FrameFamily } from './composition';

const STAGE_TABLE: Record<FrameFamily, {
  horizonY: number;
  mullions: number;
  mullionAlpha: number;
  floorAlpha: number;
  floorLines: number;
}> = {
  // F14 (Visual Quality Review — ROOM VARIETY): the three families sat
  // within 0.14-0.20 mullion alpha — at sheet scale the rooms differed
  // mainly in darkness and the "we moved" promise landed as a whisper.
  // The set rotation now carries STRUCTURE: the host room keeps its full
  // glass tower, data rooms read as a shallower hall, statement rooms
  // open to a near-bare wall — three distinct architectures per the B3
  // set-rotation doctrine.
  host:      { horizonY: 0.70, mullions: 4, mullionAlpha: 0.28, floorAlpha: 0.30, floorLines: 4 },
  // U-REVIEW F8.1 (DATA ROOMS GET A REAL HALL): the data family shipped at
  // 0.15 alpha with 3 mullions — at sheet scale the room read as a flat
  // gradient behind the one card. The data hall now carries a full but
  // quieter architecture (4 mullions @ 0.22, 4 floor lines) — every scene
  // keeps depth cues while the host room stays the deepest set.
  data:      { horizonY: 0.72, mullions: 4, mullionAlpha: 0.22, floorAlpha: 0.28, floorLines: 4 },
  statement: { horizonY: 0.74, mullions: 2, mullionAlpha: 0.09, floorAlpha: 0.22, floorLines: 2 },
};

const STAGE_SCENE_OVERRIDES: Record<string, Partial<{ floorLines: number; floorAlpha: number; horizonY: number }>> = {
  aiDatacenter: { floorLines: 0, floorAlpha: 0.10 },
  gasPump: { floorLines: 0 },
  splitNumbers: { floorLines: 2, floorAlpha: 0.10 },
};

/** F22: per-frame "the stage floor already drew" flag — reset by paintBg
 *  before it calls drawStageWorld, read by scenePlate's floor band. */
export const stageState = { worldDrawn: false };

export function drawStageWorld(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  t: number
): void {
  // F22 (review — THE LOWER-THIRD MUD): the plate's floor band stacked on
  // this stage floor. The flag below lets scenePlate skip its band when
  // the stage world already drew this frame — one ground plane, not two.
  stageState.worldDrawn = true;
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

  // ── 2. THE ARCHITECTURE BAND ── MARKET REVIEW B3 (THE SET ROTATION):
  // one stage read 27 minutes as "a slide deck with a mascot" — the same
  // four mullion bands at 0:53, 15:45 and 25:00. The tower's wall now
  // ROTATES through four sets keyed by the chapter index — the boardroom's
  // glass mullions, the trading floor's pane grid, the vault door, and the
  // night-city skyline — so "we moved" lands without moving the camera.
  // Value discipline holds: every variant stays STRUCTURE (alpha ≤ 0.2),
  // drawn inside the architecture band, a pure function of chapterIdx —
  // scrub-safe by construction.
  const bandTop = H * 0.10;
  const bandBottom = horizonY - H * 0.03;
  const setVariant = (frameContext().chapterIdx ?? 0) % 4;
  // PART-3 R2 (F-13 — THE GHOST TILES): the trading-floor pane grid drew at
  // 0.055-0.105 alpha with 0.10 strokes — committed enough to be read as
  // "unloaded UI panels" behind the content (and directly behind statement
  // type). Value discipline: the panes halve into a true whisper
  // (≤0.05 fill, 0.06 strokes) and the variant SKIPS statement frames
  // entirely — typography carries its own room.
  const isStatement = frameContext().family === 'statement';
  // VFX-R2 P10 (F08): the trading-floor pane wall reads as "unloaded UI
  // panels" behind live data — the statement doctrine (typography carries
  // its own room) extends to the data family: data frames skip it too.
  const isData = frameContext().family === 'data';
  // F-16 (Visual Quality Review — THE DEPTH SEPARATION): the architecture
  // band rides a slow parallax sway (±14px, 18s period) against the static
  // floor lines and desk edge — the back wall and the ground no longer move
  // as one plane, which is the 2.5-D depth cue the flat-card staging lacked.
  // Pure function of t (scrub-safe), sub-perceptual per frame at the feed,
  // and the band is background-only (alpha ≤ 0.2) so no content ever rides
  // the offset.
  const stageParallax = Math.sin(t / 9000) * 14;
  ctx.save();
  ctx.translate(-stageParallax, 0);
  if (isStatement || isData) {
    // no architecture on statement or data frames (P10)
  } else if (setVariant === 1) {
    // THE TRADING FLOOR — a pane-grid wall: 3 × 6 window panes, one lit
    const cols = 6, rows = 3;
    const gx0 = W * 0.13, gx1 = W * 0.87;
    const gy0 = H * 0.15, gy1 = H * 0.50;
    const pw = (gx1 - gx0) / cols, ph = (gy1 - gy0) / rows;
    const litPane = 2 * cols + 4; // hash-stable: the lit pane on row 2, col 4
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const px = gx0 + c * pw, py = gy0 + r * ph;
        const u = hash01(r * 17.3 + c * 7.7 + 5);
        // F16 (review — THE INVISIBLE SET ROTATION): the variants sat at
        // 0.028-0.05 fill / 0.055 stroke — below the perception floor, so
        // the four sets rendered as one room. They rise to a VISIBLE but
        // still-structural register (fills ≤ 0.16, strokes 0.13): the set
        // rotation lands as architecture, never as competing mass.
        const a = 0.09 + u * 0.055;
        ctx.fillStyle = c * rows + r === litPane
          ? rgba(warm, 0.16)
          : rgba(ink, a);
        roundRect(ctx, px + 5, py + 5, pw - 10, ph - 10, 6);
        ctx.fill();
        ctx.strokeStyle = rgba(ink, 0.13);
        ctx.lineWidth = 2;
        roundRect(ctx, px + 5, py + 5, pw - 10, ph - 10, 6);
        ctx.stroke();
      }
    }
  } else if (setVariant === 2) {
    // THE VAULT — the door arc on the right wall + two mullions left
    for (let i = 0; i < 2; i++) {
      const u = hash01(i * 13.7 + 3);
      const wBand = W * (0.05 + hash01(i * 5.1 + 29) * 0.035);
      const x = W * (0.10 + u * 0.28) - wBand / 2;
      const a = st.mullionAlpha * (0.75 + hash01(i * 3.3) * 0.5);
      g = ctx.createLinearGradient(0, bandTop, 0, bandBottom);
      g.addColorStop(0, rgba(ink, 0));
      g.addColorStop(0.35, rgba(ink, a));
      g.addColorStop(0.85, rgba(ink, a * 0.5));
      g.addColorStop(1, rgba(ink, 0));
      ctx.fillStyle = g;
      ctx.fillRect(x, bandTop, wBand, bandBottom - bandTop);
    }
    const dcx = W * 0.845, dR = W * 0.115;
    // F16: the vault arc lifts to the visible-structural register too.
    ctx.strokeStyle = rgba(warm, 0.24);
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(dcx, horizonY, dR, Math.PI * 1.02, Math.PI * 1.98);
    ctx.stroke();
    ctx.strokeStyle = rgba(warm, 0.16);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(dcx, horizonY, dR * 0.86, Math.PI * 1.02, Math.PI * 1.98);
    ctx.stroke();
    // the dial — the vault's wheel, spokes + hub
    const dcy = horizonY - dR * 0.52;
    ctx.strokeStyle = rgba(warm, 0.20);
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(dcx, dcy, dR * 0.26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 3;
    for (let s = 0; s < 4; s++) {
      const ang = (s / 4) * Math.PI * 2 + 0.4;
      ctx.beginPath();
      ctx.moveTo(dcx + Math.cos(ang) * dR * 0.06, dcy + Math.sin(ang) * dR * 0.06);
      ctx.lineTo(dcx + Math.cos(ang) * dR * 0.26, dcy + Math.sin(ang) * dR * 0.26);
      ctx.stroke();
    }
    ctx.fillStyle = rgba(warm, 0.26);
    ctx.beginPath();
    ctx.arc(dcx, dcy, dR * 0.06, 0, Math.PI * 2);
    ctx.fill();
  } else if (setVariant === 3) {
    // NIGHT CITY — the skyline stands on the horizon, windows lit
    const nB = 8;
    for (let b = 0; b < nB; b++) {
      const u = hash01(b * 11.3 + 41);
      const bw = W * (0.055 + hash01(b * 5.9 + 13) * 0.045);
      const bh = H * (0.16 + u * 0.22);
      const bx = W * (0.06 + (b / (nB - 1)) * 0.84) - bw / 2;
      // U-10 (F-15 — STRUCTURE, NOT MASS): the skyline bars sat at 0.10-0.15
      // alpha and read as unloaded UI panels behind content. They halve into
      // a whisper (0.05-0.08) and every building gains a key-light edge
      // stroke — architecture by line, not by mass.
      // F16 (review): the whisper overcorrected — at 0.05-0.08 the skyline
      // vanished and the four sets read as one room. One visible-but-
      // structural register (0.10-0.15 fill, 0.12 stroke, lit windows 0.16).
      ctx.fillStyle = rgba(ink, 0.10 + hash01(b * 3.1) * 0.05);
      ctx.fillRect(bx, horizonY - bh, bw, bh + H * 0.01);
      ctx.strokeStyle = rgba(warm, 0.12);
      ctx.lineWidth = 2;
      ctx.strokeRect(bx, horizonY - bh, bw, bh + H * 0.01);
      // the lit windows — two per building, the city awake
      ctx.fillStyle = rgba(warm, 0.16);
      for (let wd = 0; wd < 2; wd++) {
        const wu = hash01(b * 23.7 + wd * 9.1);
        const wx = bx + bw * (0.18 + wu * 0.55);
        const wy = horizonY - bh + bh * (0.2 + hash01(b * 7.7 + wd) * 0.55);
        ctx.fillRect(wx, wy, 6, 9);
      }
    }
    // the dusk crest — the horizon catch warms toward coral
    g = ctx.createLinearGradient(0, horizonY - H * 0.016, 0, horizonY + H * 0.004);
    g.addColorStop(0, rgba(PALETTE.gold, 0));
    g.addColorStop(0.6, rgba(PALETTE.duskCrest, 0.14));
    g.addColorStop(1, rgba(PALETTE.gold, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, horizonY - H * 0.016, W, H * 0.02);
  } else {
    // THE BOARDROOM — the shipped mullion field (chapter set 0)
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
  }  // F-16: end of the parallax-wrapped architecture band
  ctx.restore();

  // ── 3. THE DESK EDGE ── the frame's foot
  g = ctx.createLinearGradient(0, H - H * 0.075, 0, H);
  g.addColorStop(0, rgba(PALETTE.shadow, 0));
  g.addColorStop(1, rgba(PALETTE.shadow, st.floorAlpha * 1.3));
  ctx.fillStyle = g;
  ctx.fillRect(0, H - H * 0.075, W, H * 0.075);
}
