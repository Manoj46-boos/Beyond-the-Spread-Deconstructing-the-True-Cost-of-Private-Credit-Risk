/**
 * materials.ts — PREMIUM-10 U3/U4: one shared light for every surface.
 *
 * The film's one-light law (key upper-right, shadow lower-left) was applied
 * to shadows but not to FILLS: limbs, torso and cards drew flat hexes, so
 * nothing on screen received the light the shadows claimed (the review's
 * Lighting verdict). This module is the single source of the lit-fill
 * primitives: every gradient derives from the same key vector, so the
 * character, the props and the cards all answer one sun.
 *
 * Pure functions, zero imports, scrub-safe — gradients are deterministic
 * given their geometry, so frame-scrubbing stays exact.
 */

/** Key-light direction, unit vector in screen space (upper-right, −38°). */
export const KEY_DX = 0.79;
export const KEY_DY = -0.62;

type Col = [number, number, number, number];

function parseCol(col: string): Col {
  const s = col.trim();
  if (s[0] === '#') {
    const h = s.length === 4
      ? [1, 2, 3].map((i) => parseInt(s[i] + s[i], 16))
      : [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
    return [h[0], h[1], h[2], 1];
  }
  const m = /rgba?\(([^)]+)\)/.exec(s);
  if (m) {
    const p = m[1].split(',').map((v) => parseFloat(v));
    return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
  }
  return [200, 200, 200, 1];
}

function fmt(c: Col): string {
  return `rgba(${Math.round(Math.max(0, Math.min(255, c[0])))},${Math.round(Math.max(0, Math.min(255, c[1])))},${Math.round(Math.max(0, Math.min(255, c[2])))},${c[3].toFixed(3)})`;
}

/** Multiply a parsed colour's RGB by `mul` (alpha preserved). */
function mulCol(col: string, mul: number): string {
  const c = parseCol(col);
  return fmt([c[0] * mul, c[1] * mul, c[2] * mul, c[3]]);
}

/**
 * limbLitFill — a linear gradient ACROSS a bone's chord, oriented so the
 * key-facing edge reads lit (+16%) and the far edge falls to shadow (−22%).
 * `dir` carries the figure's flip (local +x = screen right when dir = 1):
 * the module-level FLIP state in stickman-v2 feeds it, so a mirrored host
 * is still lit from the screen's upper-right.
 */
export function limbLitFill(
  ctx: CanvasRenderingContext2D,
  x0: number, y0: number, x1: number, y1: number,
  halfW: number, col: string, dir = 1,
): CanvasGradient {
  const dx = x1 - x0, dy = y1 - y0;
  const L = Math.hypot(dx, dy) || 1;
  let nx = -dy / L, ny = dx / L;
  if ((nx * KEY_DX + ny * KEY_DY) * dir < 0) { nx = -nx; ny = -ny; }
  const hw = Math.max(3, halfW);
  const g = ctx.createLinearGradient(
    (x0 + x1) / 2 + nx * hw, (y0 + y1) / 2 + ny * hw,
    (x0 + x1) / 2 - nx * hw, (y0 + y1) / 2 - ny * hw,
  );
  g.addColorStop(0, mulCol(col, 1.16));
  g.addColorStop(0.48, col);
  g.addColorStop(1, mulCol(col, 0.78));
  return g;
}

/**
 * litSurfaceStops — the card/panel gradient stops: one diagonal wash keyed
 * from the upper-right corner (+9% white mix) falling to the lower-left
 * (−8%), replacing the old vertical sheen. The caller (theme.ts owns the
 * palette helpers) builds the gradient from these three stops.
 */
export function litSurfaceStops(baseHex: string): [string, string, string] {
  return [
    mixWhite(baseHex, 0.09),
    baseHex,
    mulCol(baseHex, 0.92),
  ];
}

function mixWhite(hex: string, k: number): string {
  const c = parseCol(hex);
  return fmt([
    c[0] + (255 - c[0]) * k,
    c[1] + (255 - c[1]) * k,
    c[2] + (255 - c[2]) * k,
    c[3],
  ]);
}
