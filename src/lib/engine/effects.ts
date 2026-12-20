/**
 * MIDNIGHT VAULT effects: volumetric light, gold ember particles, defocused
 * lens fields, film grain, cinematic vignette, sparkle bursts, and the
 * channel's own brand mark — THE SPREAD ARROW (two spread bars with a
 * breakout diagonal through them — "Beyond the Spread").
 *
 * The exported names keep the light film's API contract (drawK/drawK3D/
 * kWipe are the brand-mark primitives every scene calls); their GEOMETRY is
 * the new mark. One-light rule throughout: key from the upper-right.
 */

import { clamp01, drift, easeOutCubic, hash01, hashRange, springTo } from './easing';
import { PALETTE, rgba, glowBlob, hexLerp, setFont } from './theme';
import { AMP, K3D } from './perception';

// ── parallax camera state ─────────────────────────────────────────────────────
export const camState = {
  dx: 0, dy: 0, scale: 1,
  /** the character-exit progress published by director.cameraV2 (0..1). */
  exitCharP: 0,
  /** UPGRADE P2 (visual review): published by director BEFORE scenes draw —
   *  when true, the chrome "transition headline floor" owns the headline for
   *  this frame (chapter entry window) and the scene header stands down, so
   *  the two never stack at full alpha ("The gate / The gate", 0:00.5). */
  headlineOwnedByChrome: false,
};
export const guardCamState = { dx: 0, dy: 0, scale: 1 };

/** Background planes move at this fraction of camera motion. */
export const BG_PARALLAX = 0.45;

/** Per-object parallax offset for a given depth factor. */
export function depthShift(depth: number): { dx: number; dy: number; scale: number } {
  const heroAmt = Math.min(1, Math.abs(camState.scale - 1) / 0.12 + Math.abs(camState.dx) / 90);
  const boost = 1 + 0.4 * heroAmt;
  const f = (depth - BG_PARALLAX) * boost;
  return {
    dx: camState.dx * f,
    dy: camState.dy * f,
    scale: 1 + (camState.scale - 1) * depth,
  };
}

// ── U3 (upgrade plan — CAMERA-AWARE TYPE FLOOR) ──────────────────────────────
// The design system's floors (LABEL_FLOOR 34 / SETFONT_FLOOR 26) are applied
// pre-camera: at the beat cameras' 0.93 base scale every sub-label lands
// ~7% under its floor and dies at the 320px feed twin. setFontEff divides by
// the LIVE camera scale so the SCREEN size always meets the floor, and only
// ever enlarges (a zoom-in camera never shrinks type).
export function setFontEff(
  ctx: CanvasRenderingContext2D,
  size: number,
  weight: 400 | 300 | 600 | 700,
  family: string,
  floor = 30
): void {
  const s = Math.abs(camState.scale || 1);
  const comp = s < 1 ? size / s : size;
  setFont(ctx, Math.round(Math.max(size, comp, floor)), weight, family);
}

// ── Grain (three pre-rendered tiles cycled on a quantized clock) ─────────────
const GRAIN_TILES: Array<HTMLCanvasElement | OffscreenCanvas> = [];
const GRAIN_TILE_N = 3;

function getGrainTiles(size = 192): Array<HTMLCanvasElement | OffscreenCanvas> {
  if (GRAIN_TILES.length) return GRAIN_TILES;
  for (let k = 0; k < GRAIN_TILE_N; k++) {
    const c =
      typeof document !== 'undefined'
        ? document.createElement('canvas')
        : new OffscreenCanvas(size, size);
    c.width = size;
    c.height = size;
    const g = c.getContext('2d') as CanvasRenderingContext2D;
    const img = g.createImageData(size, size);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 128 + (hash01(i / 4 + k * 9241) - 0.5) * 160;
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = 96;
    }
    g.putImageData(img, 0, 0);
    GRAIN_TILES.push(c);
  }
  return GRAIN_TILES;
}

export function drawGrain(ctx: CanvasRenderingContext2D, W: number, H: number, alpha = 0.5, t = 0): void {
  const tiles = getGrainTiles();
  const tile = tiles[Math.floor(t / 16.67) % GRAIN_TILE_N] ?? tiles[0];
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.globalCompositeOperation = 'soft-light'; // U5: overlay drifted the navy rooms toward neutral gray; soft-light keeps the hue
  const pat = ctx.createPattern(tile as CanvasImageSource, 'repeat');
  if (pat) {
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
}

// ── Bokeh / mote field (one band of defocused lens discs) ────────────────────
export function bokehField(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  t: number,
  opts: { intensity?: number; seed?: number; gold?: number } = {}
): void {
  const { intensity = 1, seed = 3 } = opts;
  const N = 12;
  const camX2 = camState.dx * (1 - BG_PARALLAX);
  const camY2 = camState.dy * (1 - BG_PARALLAX);
  for (let i = 0; i < N; i++) {
    const depth = 0.95;
    const speed = 16;
    const bx = (hash01(i * 3.7 + seed) * W + drift(t / 9000 + i * 3, i) * 40 * depth - camX2 * depth + W) % W;
    const by =
      (hash01(i * 7.1 + seed * 5) * H - (t / 1000) * speed - camY2 * depth + Math.sin(t / 5000 + i) * 20 + H * 4) % H;
    const r = (54 + hash01(i * 2.3) * 16) * camState.scale;
    // on the midnight room the field is carried by cool teal-white glass;
    // every fifth disc is a rare gold mote (a coin passing the lens)
    const isGold = i % 5 === 4;
    const discA = (isGold ? 0.10 : 0.075) * intensity;
    const col = isGold ? PALETTE.goldDisplay : PALETTE.bokehTeal;
    const g2 = ctx.createRadialGradient(bx, by, r * 0.15, bx, by, r);
    g2.addColorStop(0, rgba(col, discA));
    g2.addColorStop(0.75, rgba(col, discA * 0.6));
    g2.addColorStop(1, rgba(col, 0));
    ctx.save();
    ctx.translate(bx, by);
    ctx.globalAlpha = 1;
    ctx.fillStyle = g2;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// ── Foreground bokeh (the near lens plane) ───────────────────────────────────
export function fgBokeh(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  t: number,
  opts: { seed?: number; count?: number } = {}
): void {
  const { seed = 5, count = 14 } = opts;
  const camX = camState.dx * 1.35;
  const camY = camState.dy * 1.35;
  for (let i = 0; i < count; i++) {
    const depth = 0.75 + hash01(i * 3.1 + seed) * 0.5;
    const r = (62 + hash01(i * 7.7 + seed * 3) * 48) * depth * camState.scale;
    const bx = (hash01(i * 5.9 + seed) * (W + 240) + Math.sin(t / 6400 + i * 2.1) * 34 - camX * depth + W + 240) % (W + 240) - 120;
    const by = (hash01(i * 11.3 + seed * 2) * (H + 240) + Math.cos(t / 7100 + i * 1.7) * 26 - camY * depth + H + 240) % (H + 240) - 120;
    const a = 0.065 + hash01(i * 13.7 + seed) * 0.05;
    const isGold = hash01(i * 4.3 + seed * 5) < 0.3;
    const g = ctx.createRadialGradient(bx, by, r * 0.25, bx, by, r);
    if (isGold) {
      g.addColorStop(0, rgba(PALETTE.gold, a * 0.9));
      g.addColorStop(1, rgba(PALETTE.gold, 0));
    } else {
      g.addColorStop(0, rgba(PALETTE.bokehTeal, a));
      g.addColorStop(1, rgba(PALETTE.bokehTeal, 0));
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = isGold ? rgba(PALETTE.gold, a * 0.55) : rgba(PALETTE.bokehTeal, a * 0.55);
    ctx.lineWidth = Math.max(2, r * 0.10);
    ctx.beginPath();
    ctx.arc(bx, by, r * 0.92, 0, Math.PI * 2);
    ctx.stroke();
  }
}

// ── Volumetric light rays from the upper-right key ───────────────────────────
export function lightRays(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  t: number,
  opts: { alpha?: number; x?: number; hostX?: number; hostR?: number } = {}
): void {
  const { alpha = 0.5, x = W * 0.86, hostX = -1, hostR = 160 } = opts;
  // the crossing event: the room darkens on the far side when the host
  // walks through the beam (the shaft is an event, not wallpaper)
  const crossing = hostX >= 0 && Math.abs(hostX - x) < hostR + W * 0.09;
  if (crossing) {
    const shadowSide = x;
    const dir = hostX < x ? -1 : 1;
    const edge = dir < 0 ? 0 : W;
    const plate = ctx.createLinearGradient(x, 0, edge, 0);
    plate.addColorStop(0, rgba(PALETTE.shadow, 0.20 * (alpha / 0.5)));
    plate.addColorStop(1, rgba(PALETTE.shadow, 0));
    ctx.save();
    ctx.fillStyle = plate;
    ctx.beginPath();
    ctx.rect(Math.min(shadowSide, edge), 0, Math.abs(edge - shadowSide), H);
    ctx.fill();
    ctx.restore();
  }
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const rot = -0.5 + Math.sin(t / 8000) * 0.04;
  ctx.translate(x, -80);
  ctx.rotate(rot);
  for (let i = 0; i < 5; i++) {
    const wRay = 90 + i * 70;
    const a = (0.10 + hash01(i) * 0.05) * alpha;
    const g = ctx.createLinearGradient(0, 0, 0, H * 1.3);
    g.addColorStop(0, rgba('#FFEFC9', a));
    g.addColorStop(1, rgba('#FFEFC9', 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-wRay / 2, 0);
    ctx.lineTo(wRay / 2, 0);
    ctx.lineTo(wRay * 1.6 + 200, H * 1.3);
    ctx.lineTo(-wRay * 1.6 + 60, H * 1.3);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// ── Depth of field on reaction windows ───────────────────────────────────────
let DOF_BUF: HTMLCanvasElement | OffscreenCanvas | null = null;
function getDofBuf(): HTMLCanvasElement | OffscreenCanvas {
  if (DOF_BUF) return DOF_BUF;
  DOF_BUF =
    typeof document !== 'undefined'
      ? document.createElement('canvas')
      : new OffscreenCanvas(960, 540);
  DOF_BUF.width = 960;
  DOF_BUF.height = 540;
  return DOF_BUF;
}

export function dofPass(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  strength: number,
  subject: { x: number; y: number; r: number }
): void {
  const k = clamp01(strength);
  if (k < 0.02) return;
  const buf = getDofBuf();
  const g = buf.getContext('2d') as CanvasRenderingContext2D;
  g.clearRect(0, 0, 960, 540);
  g.imageSmoothingQuality = 'high';
  g.drawImage(ctx.canvas, 0, 0, W, H, 0, 0, 960, 540);
  g.drawImage(buf, 0, 0, 960, 540, 0, 0, 480, 270);
  g.drawImage(buf, 0, 0, 480, 270, 0, 0, 960, 540);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, H);
  ctx.arc(subject.x, subject.y, subject.r, 0, Math.PI * 2, true);
  ctx.clip('evenodd');
  ctx.globalAlpha = 0.85 * k;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(buf, 0, 0, 960, 540, 0, 0, W, H);
  const STEPS = 5;
  for (let i = 0; i < STEPS; i++) {
    const rInner = subject.r + (subject.r * 1.2) * (i / STEPS);
    const rOuter = subject.r + (subject.r * 1.2) * ((i + 1) / STEPS);
    ctx.globalAlpha = 0.85 * k * (1 - i / STEPS);
    ctx.save();
    ctx.beginPath();
    ctx.arc(subject.x, subject.y, rOuter, 0, Math.PI * 2);
    ctx.arc(subject.x, subject.y, rInner, 0, Math.PI * 2, true);
    ctx.clip();
    ctx.drawImage(buf, 0, 0, 960, 540, 0, 0, W, H);
    ctx.restore();
  }
  ctx.restore();
}

// ── The cinematic vignette (deep navy edges push attention inward) ───────────
export function lightVignette(ctx: CanvasRenderingContext2D, W: number, H: number, strength = 1): void {
  const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.30, W / 2, H / 2, Math.max(W, H) * 0.75);
  g.addColorStop(0, rgba(PALETTE.shadow, 0));
  g.addColorStop(0.5, rgba(PALETTE.shadow, 0.10 * strength));
  g.addColorStop(1, rgba(PALETTE.shadow, 0.52 * strength));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

// ── Sparkle burst (count-up completions) — mini brand marks ──────────────────
export function sparkles(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  t: number,
  t0: number,
  opts: { count?: number; radius?: number; gold?: boolean } = {}
): void {
  const { count = 14, radius = 120, gold = true } = opts;
  const n = Math.min(count, 10);
  const age = t - t0;
  if (age < 0 || age > 900) return;
  const p = age / 900;
  const cam = camState.scale;
  for (let i = 0; i < n; i++) {
    const ang = hash01(i * 12.9) * Math.PI * 2;
    const dist = radius * cam * (0.3 + hash01(i * 4.4) * 0.7) * easeOutCubic(p);
    const x = cx + Math.cos(ang) * dist;
    const y = cy + Math.sin(ang) * dist - p * 30 * cam;
    const a = (1 - p) * 0.8;
    const s = (5 + hash01(i * 7.7) * 6) * (1 - p * 0.6) * cam;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(x, y);
    ctx.rotate(hash01(i * 3.1) * Math.PI);
    drawK(ctx, 0, 0, s, 2.2, gold ? PALETTE.goldDisplay : PALETTE.upVivid, 1);
    ctx.restore();
  }
}

// ── The watermark brand mark (background layer) ──────────────────────────────
export function kMotifs(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  t: number,
  alpha = 0.18
): void {
  if (alpha <= 0.01) return;
  ctx.save();
  const x = Math.min(W - 300, W * 0.84 + Math.sin(t / 7000) * 8
    - camState.dx * (1 - BG_PARALLAX) * 0.6);
  const y = H * 0.17 + Math.cos(t / 6000) * 6;
  const s = 118 * camState.scale;
  ctx.globalAlpha = alpha;
  drawK3D(ctx, x, y, s * 0.92, 1, t, false);
  ctx.restore();
}

/** The chapter's complement accent object — U12 (Market Visual Review
 *  §4.2.2, defect #2): the accent used to float at a FIXED screen-space
 *  position (84% W / 72% H) with no frame, surface or perspective relation —
 *  "a random floating Z" that competed with content and was sometimes the
 *  host's only pointing target. It is now a REAL WALL ELEMENT: a thin
 *  champagne frame hung on the LEFT wall among the mullions, the chapter
 *  mark inside it, tilted to the room's one-point perspective, alpha under
 *  0.10. It can never again be the only object in the host's pointing
 *  hemisphere — it sits on architecture. */
export function chapterAccent(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  t: number,
  tone: 'up' | 'down' | 'gold' | 'neutral'
): void {
  ctx.save();
  // the left-wall hang: inside the mullion field, above the desk horizon
  const x = W * 0.125 + Math.sin(t / 9000) * 4 - camState.dx * (1 - BG_PARALLAX) * 0.6;
  const y = H * 0.315 + Math.cos(t / 8000) * 3;
  ctx.globalAlpha = 0.10;
  // the wall plane: a slight one-point-perspective skew (the wall recedes
  // toward the vanishing point on the right, so the frame leans)
  ctx.transform(1, -0.055, 0.16, 1, 0, 0);
  // the thin frame — the mark hangs INSIDE architecture now
  const fw = 150, fh = 170;
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 3;
  ctx.strokeRect(x - fw / 2, y - fh / 2, fw, fh);
  // the mat line — the inner hairline a framed plate carries
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x - fw / 2 + 10, y - fh / 2 + 10, fw - 20, fh - 20);
  if (tone === 'down') {
    // the crimson GAUGE — a small dial with a needle at the mood
    ctx.strokeStyle = PALETTE.down;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(x, y + 8, 42, 0, Math.PI * 2);
    ctx.stroke();
    const ang = Math.PI * 0.62 + Math.sin(t / 5000) * 0.06;
    ctx.beginPath();
    ctx.moveTo(x, y + 8);
    ctx.lineTo(x + Math.cos(ang) * 34, y + 8 + Math.sin(ang) * 34);
    ctx.stroke();
  } else if (tone === 'up') {
    // the teal BARS — three rising bars
    ctx.fillStyle = PALETTE.upVivid;
    for (let i = 0; i < 3; i++) {
      const bw = 20;
      const bh = 30 + i * 20;
      ctx.fillRect(x - 36 + i * (bw + 12), y + 40 - bh, bw, bh);
    }
  } else {
    // the brand mark (gold chapters) / soft ivory mark (neutral)
    drawK3D(ctx, x, y - 6, 50, 1, t, false);
  }
  ctx.restore();
}

/** The soft radial SUBJECT HALO — on the midnight room this is a warm glow
 *  that lifts the subject off the navy field (light, not a white veil). */
export function subjectHalo(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  strength = 0.5
): void {
  const g = ctx.createRadialGradient(cx, cy, r * 0.12, cx, cy, r);
  g.addColorStop(0, rgba(PALETTE.gold, 0.20 * strength));
  g.addColorStop(0.55, rgba(PALETTE.bokehTeal, 0.10 * strength));
  g.addColorStop(1, rgba(PALETTE.bokehTeal, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
}

// ── THE BRAND MARK — the spread arrow ────────────────────────────────────────
// Two horizontal bars (the spread — the bid/ask between lender and
// borrower) and one breakout diagonal with an arrowhead — the return that
// travels BEYOND the spread. Geometry grows in three stages: bars, shaft,
// head.
export function drawK(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  lineWidth: number,
  color = PALETTE.ink,
  grow = 1
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const bar1 = clamp01(grow * 2);
  const bar2 = clamp01(grow * 2 - 0.45);
  const shaft = clamp01(grow * 2 - 0.9);
  const head = clamp01(grow * 2.4 - 1.6);
  // the spread bars (top full, bottom shorter — the gap)
  if (bar1 > 0) {
    ctx.beginPath();
    ctx.moveTo(x - s * 0.95, y - s * 0.52);
    ctx.lineTo(x - s * 0.95 + s * 1.5 * bar1, y - s * 0.52);
    ctx.stroke();
  }
  if (bar2 > 0) {
    ctx.beginPath();
    ctx.moveTo(x - s * 0.95, y + s * 0.52);
    ctx.lineTo(x - s * 0.95 + s * 1.02 * bar2, y + s * 0.52);
    ctx.stroke();
  }
  // FLW-02 round 2 (independent reviewer — THE MARK STILL GESTALTS AS AN
  // ARROW): the junction leg alone did not make a K. The mark now draws its
  // STEM — a vertical stroke through both spread bars' left ends — so the
  // glyph reads stem + arms + arrow at every size (the report's "the
  // diagonal originates from the stem" law). Rides the bottom bar's clock.
  ctx.beginPath();
  ctx.moveTo(x - s * 0.95, y - s * 0.85);
  ctx.lineTo(x - s * 0.95, y + s * 0.85 * bar2);
  ctx.stroke();
  // the breakout diagonal — from below the spread to beyond it
  if (shaft > 0) {
    // FLW-02 round 3 (reviewer): the diagonal now SPRINGS FROM THE STEM's
    // foot — stem + diagonal + arrowhead form the true K-with-arrow.
    ctx.beginPath();
    ctx.moveTo(x - s * 0.95, y + s * 0.85);
    ctx.lineTo(x - s * 0.55 + s * 1.55 * shaft, y + s * 0.85 - s * 1.7 * shaft - s * 0.35 * shaft);
    ctx.stroke();
    // F-17/U-8 (verdict report — THE MARK READS AS A LETTER): a short leg
    // from the shaft's midpoint toward the lower-left gives the breakout
    // diagonal its K-junction — the logo reads as the channel initial, not
    // as a bare ≥/arrow. Gated to the shaft's own draw clock.
    // FLW-02 (Visual Systems Review — THE K MUST READ AT EVERY SIZE): the
    // leg was a 0.46s stub gated to s >= 110 — at the film's hero sizes it
    // still read as a 7-with-a-tick (verified frame 0). The leg is now
    // always-on and 35% longer/lower: the junction reads as the K's lower
    // arm at the watermark (s≈16) and at the frame-zero hero (s≈300).
    if (shaft > 0.45) {
      const legK = clamp01((shaft - 0.45) / 0.55);
      const mx = x - s * 0.55 + s * 1.55 * shaft * 0.46;
      const my = y + s * 0.85 - s * 1.7 * shaft * 0.46;
      ctx.beginPath();
      ctx.moveTo(mx, my);
      ctx.lineTo(mx - s * 0.62 * legK, my + s * 0.72 * legK);
      ctx.stroke();
    }
  }
  // the arrowhead
  if (head > 0) {
    const hx = x + s * 1.0, hy = y - s * 0.85;
    ctx.beginPath();
    ctx.moveTo(hx - s * 0.42 + s * 0.42 * head, hy + s * 0.10);
    ctx.lineTo(hx, hy);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(hx - s * 0.08 + s * 0.08 * head, hy + s * 0.44 * head);
    ctx.lineTo(hx, hy);
    ctx.stroke();
  }
  ctx.restore();
}

/** The oblique-extrusion wall for one mark segment. */
function extrudeStroke(
  ctx: CanvasRenderingContext2D,
  x0: number, y0: number, x1: number, y1: number,
  w: number, depth: number, colLit: string, colShadow: string,
  d: { x: number; y: number }
): void {
  const nx = -(y1 - y0), ny = x1 - x0;
  const L = Math.hypot(nx, ny) || 1;
  const ux = (nx / L) * (w / 2), uy = (ny / L) * (w / 2);
  const tx = ((x1 - x0) / L) * (w / 2), ty = ((y1 - y0) / L) * (w / 2);
  const ax = x0 + tx, ay = y0 + ty, bx = x1 - tx, by = y1 - ty;
  const dx = d.x, dy = d.y;
  const uxAxis = (x1 - x0) / L, uyAxis = (y1 - y0) / L;
  const dProj = dx * uxAxis + dy * uyAxis;
  const farInx = uxAxis * dProj, farIny = uyAxis * dProj;
  const bx2 = bx - farInx, by2 = by - farIny;
  const litP = ux * 0.7 + uy * -0.7 >= 0;
  const wall = (sx: number, sy: number, stops: [number, string][]): void => {
    const gx0 = ax + sx, gy0 = ay + sy;
    const g = ctx.createLinearGradient(gx0, gy0, gx0 + dx, gy0 + dy);
    for (const [o, c] of stops) g.addColorStop(o, c);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(ax + sx, ay + sy);
    ctx.lineTo(bx2 + sx, by2 + sy);
    ctx.lineTo(bx2 + sx + dx, by2 + sy + dy);
    ctx.lineTo(ax + sx + dx, ay + sy + dy);
    ctx.closePath();
    ctx.fill();
  };
  const SHADOW_WALL: Array<[number, string]> = [[0, '#241505'], [0.6, '#4A2F0A'], [1, colShadow]];
  wall(ux, uy, litP
    ? [[0, '#8F6E12'], [0.5, colLit], [1, '#FFE9A8']]
    : SHADOW_WALL);
  wall(-ux, -uy, litP
    ? SHADOW_WALL
    : [[0, '#8F6E12'], [0.5, colLit], [1, '#FFE9A8']]);
}

/** The 3D brand mark — the struck-gold extrusion of the spread arrow. */
export function drawK3D(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  grow: number,
  t: number,
  face = true,
  turn = 0
): void {
  ctx.save();
  void face;
  // the floor shadow — the one-light contact language
  const wPh = Math.sin(t / AMP.kWobblePeriodMs);
  if (grow > 0.15) {
    const shX = x - 4 + wPh * s * 0.05 - s * 0.12;
    const shY = y + 8 + s * 1.05;
    const a = 0.5 * clamp01(grow * 1.35);
    const g = ctx.createRadialGradient(shX, shY, 2, shX, shY, s * 0.85);
    g.addColorStop(0, rgba(PALETTE.shadow, a));
    g.addColorStop(0.45, rgba(PALETTE.shadow, a * 0.55));
    g.addColorStop(1, rgba(PALETTE.shadow, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(shX, shY, s * 1.0 * (0.88 + 0.12 * grow), s * 0.18 * (0.88 + 0.12 * grow), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(PALETTE.shadow, 0.5);
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(shX - s * 0.5, shY);
    ctx.lineTo(shX + s * 0.5, shY);
    ctx.stroke();
    const ao = ctx.createRadialGradient(shX, shY, 1, shX, shY, s * 0.38);
    ao.addColorStop(0, rgba(PALETTE.shadow, Math.min(0.66, a * 1.3)));
    ao.addColorStop(0.6, rgba(PALETTE.shadow, a * 0.7));
    ao.addColorStop(1, rgba(PALETTE.shadow, 0));
    ctx.fillStyle = ao;
    ctx.beginPath();
    ctx.ellipse(shX, shY, s * 0.42, s * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // the wobble — the object breathes
  const pivY = y + s * 0.05;
  ctx.translate(x, pivY);
  ctx.rotate(wPh * AMP.kWobbleDeg * Math.PI / 180);
  ctx.translate(-x, -pivY);
  const bar1 = Math.min(1, grow * 2);
  const bar2 = clamp01(grow * 2 - 0.45);
  const shaft = clamp01(grow * 2 - 0.9);
  const depth = s * K3D.depthFrac * (0.9 + 0.1 * clamp01(grow)) * (0.85 + 0.15 * camState.scale);
  const axis = (K3D.axisDeg + (80 - K3D.axisDeg) * easeOutCubic(clamp01(turn))) * Math.PI / 180;
  const dAll = { x: -Math.cos(axis) * depth, y: Math.sin(axis) * depth };
  const colLit = PALETTE.goldDisplay;
  const colShadow = PALETTE.goldDeep;
  const W_K = Math.max(14, s * 0.14);
  const turnE = easeOutCubic(clamp01(turn));
  if (turnE < 1) {
    ctx.save();
    ctx.globalAlpha *= 1 - turnE;
    // the one-light depth wall — one flat tone, one offset
    drawK(ctx, x - s * 0.055, y + s * 0.075, s, W_K, colShadow, grow);
    // the ink contour
    drawK(ctx, x, y, s, W_K + 7, PALETTE.shadow, grow);
    // the painted face — base gold
    drawK(ctx, x, y, s, W_K, colLit, grow);
    // the lit zone — clipped to the light's half-plane
    ctx.save();
    ctx.beginPath();
    const cxS = x + s * 0.15;
    const cyS = y + s * 0.02;
    const L = s * 4;
    const uxS = 0.7071, uyS = 0.7071;
    const nxS = 0.7071, nyS = -0.7071;
    ctx.moveTo(cxS - uxS * L, cyS - uyS * L);
    ctx.lineTo(cxS + uxS * L, cyS + uyS * L);
    ctx.lineTo(cxS + uxS * L + nxS * L * 3, cyS + uyS * L + nyS * L * 3);
    ctx.lineTo(cxS - uxS * L + nxS * L * 3, cyS - uyS * L + nyS * L * 3);
    ctx.closePath();
    ctx.clip();
    drawK(ctx, x, y, s, W_K, '#FFE9A8', grow);
    ctx.restore();
    ctx.restore();
  }
  if (turnE > 0) {
    ctx.save();
    ctx.globalAlpha *= turnE;
    if (bar1 > 0) {
      extrudeStroke(ctx, x - s * 0.95, y - s * 0.52, x - s * 0.95 + s * 1.5 * bar1, y - s * 0.52, W_K, depth, colLit, colShadow, dAll);
    }
    if (bar2 > 0) {
      extrudeStroke(ctx, x - s * 0.95, y + s * 0.52, x - s * 0.95 + s * 1.02 * bar2, y + s * 0.52, W_K, depth, colLit, colShadow, dAll);
    }
    if (shaft > 0) {
      extrudeStroke(ctx, x - s * 0.55, y + s * 0.85, x - s * 0.55 + s * 1.55 * shaft, y + s * 0.85 - s * 1.7 * shaft, W_K, depth, colLit, colShadow, dAll);
    }
    // the junction AO where the diagonal crosses the spread
    if (shaft > 0.35) {
      const jx = x - s * 0.18, jy = y + s * 0.05;
      const ao = ctx.createRadialGradient(jx, jy, 1, jx, jy, s * 0.40);
      ao.addColorStop(0, rgba(PALETTE.goldDeep, 0.5));
      ao.addColorStop(0.55, rgba(PALETTE.goldDeep, 0.2));
      ao.addColorStop(1, rgba(PALETTE.goldDeep, 0));
      ctx.fillStyle = ao;
      ctx.beginPath();
      ctx.arc(jx, jy, s * 0.40, 0, Math.PI * 2);
      ctx.fill();
    }
    // the gold rim under the face
    drawK(ctx, x, y, s, W_K + 10, rgba(PALETTE.gold, 0.5), grow);
    // the 7-tone PBR ramp face
    {
      const ramp = ctx.createLinearGradient(x, y - s, x, y + s);
      ramp.addColorStop(0,    '#FFF4D0');
      ramp.addColorStop(0.15, '#F5E6A8');
      ramp.addColorStop(0.40, '#E9C46A');
      ramp.addColorStop(0.65, '#D9A93C');
      ramp.addColorStop(0.82, '#9A742B');
      ramp.addColorStop(0.93, '#6E531F');
      ramp.addColorStop(1,    '#3A2B10');
      drawK(ctx, x, y, s, W_K * 0.8, ramp as unknown as string, grow);
      const cham = ctx.createLinearGradient(x + s * 0.9, y - s * 0.9, x - s * 0.7, y + s * 0.7);
      cham.addColorStop(0,    '#FFFAE8');
      cham.addColorStop(0.30, '#FFE9A8');
      cham.addColorStop(0.65, PALETTE.goldDisplay);
      cham.addColorStop(1,    rgba(PALETTE.goldDeep, 0.85));
      drawK(ctx, x, y, s, W_K * 0.34, cham as unknown as string, grow);
    }
    if (grow > 0.8) {
      ctx.save();
      ctx.globalAlpha *= clamp01((grow - 0.8) / 0.2);
      const gl = ctx.createRadialGradient(x - 4, y - s * 0.5, 0.5, x - 4, y - s * 0.5, 9);
      gl.addColorStop(0, 'rgba(255, 252, 235, 0.95)');
      gl.addColorStop(1, 'rgba(255, 252, 235, 0)');
      ctx.fillStyle = gl;
      ctx.beginPath();
      ctx.ellipse(x - 4, y - s * 0.5, 9, 6.5, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
  ctx.restore();
}

// ── Scene entry helpers ──────────────────────────────────────────────────────
export function slideUp(t: number, dur = 620, dist = 46): { dy: number; a: number } {
  const ANT = 250;
  const e = springTo(0, 1, Math.min(Math.max(t - ANT, 0), dur), 200, 18);
  const coil = t < ANT ? Math.sin((t / ANT) * Math.PI) * 8 : 0;
  const p = clamp01(t / (dur + ANT));
  return { dy: (1 - e) * dist + coil, a: Math.min(1, p * 2.4) };
}

export function popIn(t: number, dur = 560): { s: number; a: number } {
  const p = clamp01(t / dur);
  return { s: 0.86 + 0.14 * springTo(0, 1, Math.min(Math.max(p, 0) * dur, dur), 170, 21), a: Math.min(1, p * 2) };
}

/** @deprecated v1 strobe — use softBloom at new call sites. */
export function flash(ctx: CanvasRenderingContext2D, W: number, H: number, age: number, dur = 340): void {
  if (age < 0 || age > dur) return;
  const p = age / dur;
  ctx.save();
  ctx.globalAlpha = (1 - p) * 0.35;
  ctx.fillStyle = '#1A2440';
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

/** v2 soft bloom — a warm gold wash decaying over 180ms. */
export function softBloom(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  age: number,
  dur = 180
): void {
  if (age < 0 || age > dur) return;
  const p = age / dur;
  ctx.save();
  ctx.globalAlpha = (1 - p) * 0.14;
  ctx.fillStyle = '#F0C568';
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

/** v2 scale punch for hard cuts. */
export function scalePunch(age: number, dur = 200, amp = 0.035): number {
  if (age < 0 || age > dur) return 1;
  const p = age / dur;
  return 1 + amp * Math.sin(p * Math.PI) * (1 - p);
}

// ── the SPREAD WIPE — the brand-owned chapter transition ─────────────────────
// The breakout diagonal sweeps across the frame with a trailing gold edge —
// the audience learns "new act" by the second chapter.
export function kWipe(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  tMs: number,
  dur = 420
): void {
  if (tMs < 0 || tMs > dur) return;
  const p = tMs / dur;
  const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
  // F15a/U12 (V17 review): the brand's own sweep peaked at alpha 0.10 —
  // effectively invisible at feed scale. The peak rises to 0.22 so the
  // K-wipe registers as an owned transition, not a rumor.
  // F-ART-4/F-BG-3 (review round 1 — THE BEAM THROUGH THE BARS): the sweep
  // crossed the full frame at alpha 0.22 — mid-seam stills rendered a giant
  // gold diagonal through the chart, the host and the caption band. The
  // sweep now lives in the frame's UPPER band (above the data zone), shorter
  // and quieter: it reads as the brand's flourish on the cut, never as a
  // beam over the evidence.
  const a = Math.sin(p * Math.PI) * 0.10;
  const cx = -W * 0.35 + e * W * 1.7;
  ctx.save();
  ctx.globalAlpha = a;
  ctx.strokeStyle = PALETTE.goldDisplay;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const s = H * 0.26;
  // the spread bars trailing the diagonal
  // AD-3 (Visual Quality Review round 2 — THE SWEEP READS AS A SWEEP): the
  // two trailing spread bars printed as a giant ambiguous glyph behind live
  // content (the cap-waterfall exit sampled at 10:37 showed an unexplained
  // gold 'X/%' behind the presenter — a mark the viewer asks about, the same
  // defect class the chapter accent was retired for in B4). The sweep keeps
  // the brand diagonal + counter-stroke; the bars retire.
  // the breakout diagonal
  ctx.lineWidth = 40;
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.55, H * 0.34 + s * 0.85);
  ctx.lineTo(cx + s * 1.0, H * 0.34 - s * 0.85);
  ctx.stroke();
  // a warm counter-stroke a beat behind
  ctx.globalAlpha = a * 0.6;
  ctx.strokeStyle = PALETTE.gold;
  const cx2 = cx - W * 0.05;
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(cx2 - s * 0.55, H * 0.34 + s * 0.8);
  ctx.lineTo(cx2 + s * 0.9, H * 0.34 - s * 0.8);
  ctx.stroke();
  ctx.restore();
}

/** Deterministic floating gold coins. */
export function floatCoins(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  t: number,
  n = 5,
  spread = 90
): void {
  const cam = camState.scale;
  for (let i = 0; i < n; i++) {
    const ph = (t / 1600 + hash01(i * 3.3)) % 1;
    const a = Math.sin(ph * Math.PI) * 0.7;
    const x = cx + hashRange(i * 9.1, -spread, spread) * cam;
    const y = cy - ph * 130 * cam;
    const r = (10 + hash01(i * 4.7) * 8) * cam;
    const spin = Math.cos(t / 260 + i);
    const sx = Math.abs(spin) < 0.18 ? (spin < 0 ? -0.18 : 0.18) : spin;
    if (a > 0.18) {
      for (const [gsx, ga] of [[sx * 1.55, 0.20], [sx * 1.95, 0.10]] as Array<[number, number]>) {
        ctx.save();
        ctx.globalAlpha = a * ga;
        ctx.translate(x, y);
        ctx.scale(gsx, 1);
        ctx.strokeStyle = PALETTE.gold;
        ctx.lineWidth = Math.max(1.2, r * 0.10);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(x, y);
    ctx.scale(sx, 1);
    const face = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * 1.15);
    face.addColorStop(0, '#FFE9A8');
    face.addColorStop(0.55, PALETTE.gold);
    face.addColorStop(1, '#8F6E12');
    ctx.fillStyle = face;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 244, 204, 0.85)';
    ctx.lineWidth = Math.max(1.4, r * 0.14);
    ctx.beginPath();
    ctx.arc(0, 0, r - ctx.lineWidth * 0.55, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
    ctx.strokeStyle = PALETTE.goldDeep;
    ctx.lineWidth = Math.max(1.2, r * 0.12);
    ctx.beginPath();
    ctx.arc(0, 0, r - ctx.lineWidth * 0.5, 0, Math.PI * 2);
    ctx.stroke();
    if (r > 11) {
      ctx.strokeStyle = 'rgba(110, 83, 31, 0.7)';
      ctx.lineWidth = Math.max(1, r * 0.09);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(110, 83, 31, 0.6)';
      ctx.lineWidth = Math.max(1, r * 0.12);
      ctx.beginPath();
      ctx.moveTo(-r * 0.22, r * 0.28);
      ctx.lineTo(r * 0.22, r * 0.28);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255, 252, 235, 0.9)';
    ctx.lineWidth = Math.max(1, r * 0.13);
    ctx.beginPath();
    ctx.arc(-r * 0.18, -r * 0.16, r * 0.72, Math.PI * 1.08, Math.PI * 1.55);
    ctx.stroke();
    ctx.restore();
  }
}

// ── The impact grammar ───────────────────────────────────────────────────────
export function microShake(t: number, t0: number, amp?: number): { dx: number; dy: number } {
  const age = t - t0;
  // F-16: the gate was 60ms against an 80ms decay — every shake STOPPED at
  // 71% amplitude (a pop-out per landing). The gate now covers the decay.
  if (age < 0 || age > 80) return { dx: 0, dy: 0 };
  const decay = Math.sin((age / 80) * Math.PI);
  const f = Math.floor(t / 33.33);
  const a = amp ?? AMP.microShakePx;
  return {
    dx: (hash01(f * 13.7 + 0.5) - 0.5) * a * 2 * decay,
    dy: (hash01(f * 29.3 + 5.5) - 0.5) * a * 2 * decay,
  };
}

export function impactRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  t: number,
  t0: number,
  r = 150,
  scale = 1,
  col: string = PALETTE.gold
): void {
  const age = t - t0;
  if (age < 0 || age > 380) return;
  const p = age / 380;
  ctx.save();
  ctx.globalAlpha = (1 - p) * 0.85;
  ctx.strokeStyle = col;
  ctx.lineWidth = Math.max(2.5, 22 * (1 - p)) * (scale > 1 ? 1.4 : 1);
  ctx.beginPath();
  ctx.arc(cx, cy, r * scale * (0.22 + 0.78 * easeOutCubic(p)), 0, Math.PI * 2);
  ctx.stroke();
  if (scale > 1 && age > 130) {
    const p2 = (age - 130) / 380;
    ctx.globalAlpha = (1 - p2) * 0.45;
    ctx.lineWidth = Math.max(2, 14 * (1 - p2));
    ctx.beginPath();
    ctx.arc(cx, cy, r * scale * (0.22 + 0.78 * easeOutCubic(p2)) * 1.25, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/** Atmospheric perspective — order the planes with soft value bands. */
export function hazeBands(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  opts: { rearY?: number; midY?: number; tone?: string } = {}
): void {
  const { rearY = H * 0.3, midY = H * 0.52, tone = PALETTE.shadow } = opts;
  ctx.save();
  let g = ctx.createLinearGradient(0, rearY - H * 0.17, 0, rearY + H * 0.05);
  g.addColorStop(0, rgba(tone, 0));
  g.addColorStop(0.72, rgba(tone, 0.16));
  g.addColorStop(1, rgba(tone, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, rearY - H * 0.17, W, H * 0.22);
  g = ctx.createLinearGradient(0, midY - H * 0.075, 0, midY + H * 0.075);
  g.addColorStop(0, rgba(tone, 0));
  g.addColorStop(0.5, rgba(tone, 0.22));
  g.addColorStop(1, rgba(tone, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, midY - H * 0.075, W, H * 0.15);
  ctx.restore();
}

// VFX-R2 P20 (U7): impact FX where the film's beats peak — the stat-card
// slam gets a 3-frame white-gold flash underlay + a radial dust burst, and
// the caller adds a settle shake. Restrained by design: one flash, one
// burst, no lingering particles (the report's U7 spec).
export function drawSlamImpact(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  k: number,
): void {
  if (k <= 0.01 || k >= 0.99) return;
  // R2-v2: the flash reads OVER the card's own luminance (an underlay is
  // hidden behind the opaque panel) — rim glow + dust, 200ms decay.
  const flash = (1 - k) * 0.38;
  const g = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.18, cx, cy, Math.max(w, h) * 0.72);
  g.addColorStop(0, `rgba(255,243,214,${flash.toFixed(3)})`);
  g.addColorStop(1, 'rgba(255,243,214,0)');
  ctx.fillStyle = g;
  ctx.fillRect(cx - w, cy - h, w * 2, h * 2);
  const R = Math.max(w, h) * (0.62 + 0.28 * k);
  ctx.fillStyle = `rgba(212,165,72,${(0.7 * (1 - k)).toFixed(3)})`;
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + k * 1.3;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * R, cy + Math.sin(a) * R * 0.6, 3.6 * (1 - k) + 1.2, 0, Math.PI * 2);
    ctx.fill();
  }
}
