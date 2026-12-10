/**
 * U1 — THE PAYOFF FIELD FIX (drop-in for bigTextScene's dotPayoff + sub).
 *
 * What the viewer saw (rendered frame 557.2s, 9:17 and 19:01):
 *   1. the payoff label clipped mid-word at the LEFT frame edge
 *      ("…ry 100 loans — the default the question asks about");
 *   2. the bigText sub-line clipped mid-word at the same edge
 *      ("…chan|ged · what did the lender receive…");
 *   3. the label printed ON TOP of the dot field (dots between glyph
 *      strokes) because the label baseline sat INSIDE the field band.
 *
 * Iteration-2 lesson: the statement camera is a real push (measured at
 * scale 1.29 / dx −423 on the c4 beat) and the upgraded host's reaching
 * arm sweeps the whole lower band — design-space clamps and mid-band
 * anchors cannot survive it. The final law:
 *   L1 — the supporting TEXT (sub, payoff label) is PINNED TO THE FRAME:
 *        drawn under the inverse of the live ctx transform, in screen
 *        pixels, exactly like the caption pill. Frame edges and the host's
 *        screen envelope are then plain arithmetic — nothing can clip.
 *   L2 — the label row lives BELOW the dot band (screen y), never inside it.
 *   L3 — the field geometry adapts to the total (the 5-dot c11 payoff
 *        renders as a compact count strip, not a corner smudge in a
 *        500-grid); the host screen envelope caps every text row.
 *
 * Integration: replace the `if (payoff) { … }` block in bigTextScene with
 *     drawDotPayoffFixed(ctx, W, H, t, payoff, hostX2 - 110);
 * and the `s.sub` block with
 *     drawStatementSubFixed(ctx, W, H, t, sub, hostX2 - 110, !!payoff);
 */

import { PALETTE, rgba, roundRect, setFont, FONT_UI, captionSafeY, fitLines } from './theme';
import { clamp01 } from './easing';
import { registerFixed } from './collision';

export interface DotPayoff {
  gold?: number;
  total?: number;
  label?: string;
}

/** The live camera off the ctx itself — never stale, no shared state. */
function camOf(ctx: CanvasRenderingContext2D): { s: number; tx: number; ty: number } {
  const m = ctx.getTransform();
  return { s: m.a, tx: m.e, ty: m.f };
}
const toScreenX = (dx: number, cam: { s: number; tx: number }): number => dx * cam.s + cam.tx;

export function drawDotPayoffFixed(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  t: number,
  payoff: DotPayoff,
  hostBodyLeft = 1490,
  /** S13: the statement's own descriptor, rendered in this same proven
   *  screen-space block (right-aligned, clear of field/statement/host). */
  sub = ''
): void {
  const totalDots = payoff.total ?? 500;
  const goldN = Math.min(payoff.gold ?? 7, totalDots);
  const label = payoff.label ?? '';

  // ── the dot field: scene-space texture (rides the camera like the room) ──
  // L3: pitch floors keep dots legible at every total; the field spans the
  // left 55% of the stage under the statement (design x 190..1140).
  const bandTop = H * 0.585 + 34;
  const bandH = Math.max(72, captionSafeY(H * 0.80, 34) - 64 - bandTop);
  const bandX0 = 190, bandX1 = 1140;
  const cols = Math.min(50, Math.max(10, Math.round((bandX1 - bandX0) / 19)));
  const rows = Math.ceil(totalDots / cols);
  const pitchX = (bandX1 - bandX0) / cols;
  const pitchY = Math.min(26, bandH / rows);
  const fieldH = pitchY * rows;
  const fieldY = bandTop;
  const appear = clamp01((t - 1100) / 700);

  ctx.save();
  ctx.globalAlpha = 0.9 * appear;
  for (let i = 0; i < totalDots; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const ap = clamp01(appear * totalDots * 1.35 - i) / 12;
    if (ap <= 0) break;
    const cx = bandX0 + col * pitchX + 7;
    const cy = fieldY + row * pitchY + 7;
    ctx.fillStyle = i < goldN ? PALETTE.gold : rgba(PALETTE.inkSoft, 0.95);
    ctx.beginPath();
    ctx.arc(cx, cy, i < goldN ? 8 : 6.4, 0, Math.PI * 2);
    ctx.fill();
  }
  if (goldN > 0) {
    const brW = Math.min(cols, goldN) * pitchX + 20;
    ctx.strokeStyle = rgba(PALETTE.goldDeep, 0.85);
    ctx.lineWidth = 3;
    roundRect(ctx, bandX0 - 14, fieldY - 10, brW, fieldH + 20, 12);
    ctx.stroke();
  }
  ctx.restore();

  // ── L1/L2: the label row — PINNED to the frame, below the dot band,
  // wrapped inside the host's screen envelope ──
  if (label) {
    const cam = camOf(ctx);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0); // screen space
    const hostScreen = toScreenX(hostBodyLeft, cam);
    // R0/F-01: the host's REACHING ARM extends ~150·camS screen px past his
    // body core (the +40 gap covered the core only). The label wraps short
    // of the ARM envelope, not just the body.
    const right = Math.max(620, Math.min(1850, hostScreen - 40 - 150 * cam.s));
    ctx.font = '700 34px Inter, sans-serif';
    // F-16: the count reads as an intentional "N of M" register, never a
    // stray leading numeral ("5 of 10 — BCRED June 2026…").
    const prefix = totalDots <= 100 ? `${goldN} of ${totalDots}` : String(goldN);
    const numW = ctx.measureText(prefix).width + 12;
    ctx.font = '700 34px Inter, sans-serif';
    const lines = fitLines(ctx, label, right - 70 - numW, 2, 34, 700, FONT_UI, 40);
    ctx.textAlign = 'left';
    const y0 = H - 312;
    ctx.fillStyle = PALETTE.goldDeep;
    ctx.fillText(prefix, 70, y0);
    ctx.fillStyle = PALETTE.inkSoft;
    lines.forEach((ln, i) => ctx.fillText(ln, 70 + numW, y0 + i * 40));
    ctx.restore();
    registerFixed('payoff-label', 62, y0 - 34, Math.min(right - 70, numW + 900) + 16, 44 + (lines.length - 1) * 40);
  }
  // S13: the statement descriptor rides the field's proven screen-space
  // block, in the VERTICAL GAP between the dot band's right edge (x 1140)
  // and the host's screen envelope — a right-aligned column that cannot
  // touch the field's dots, its label row (x <= 1000) or the caption pill.
  if (sub) {
    const ssp = clamp01((t - 1000) / 600);
    if (ssp > 0) {
      const hostScreen = toScreenX(hostBodyLeft, camOf(ctx));
      // F-01: reserve the reaching-arm envelope (150·camS), not just the body.
      // R1 fix (panel review): the old 1340 FLOOR re-introduced the collision
      // under the statement camera's push — at camS 1.29 the margin math
      // computed ~1037 but the floor forced the tail back under the host's
      // legs. The floor drops to 620 (the label's own floor): the margin
      // always wins.
      const right = Math.max(620, Math.min(1850, hostScreen - 40 - 150 * camOf(ctx).s));
      // the column floor is 200px — under the statement camera's full push
      // the host's screen envelope squeezes the gap, so the type drops to
      // the 22px floor across 4 rows rather than ellipsizing mid-word.
      const colW = Math.max(200, Math.min(330, right - 1170));
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 0.9 * ssp;
      ctx.font = '600 26px Inter, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillStyle = PALETTE.inkSoft;
      const sLines = fitLines(ctx, sub, colW, 4, 26, 600, FONT_UI, 22);
      const sy0 = H * 0.585 + 40;
      sLines.forEach((ln, li) => ctx.fillText(ln, right, sy0 + li * 26));
      const sw = Math.max(...sLines.map((ln) => ctx.measureText(ln).width));
      ctx.fillStyle = rgba(PALETTE.gold, 0.75);
      roundRect(ctx, right - sw, sy0 + sLines.length * 26 + 4, Math.min(72, sw), 5, 2.5);
      ctx.fill();
      registerFixed('bigText:sub', right - sw - 8, sy0 - 30, sw + 16, 40 + (sLines.length - 1) * 26);
      ctx.restore();
    }
  }

}

/**
 * U1b — THE STATEMENT SUB, CLIP-PROOF. Pinned to the frame (L1); the host's
 * screen envelope caps the row. With a payoff present the sub sits LEFT of
 * the host's reaching arm (the clear zone), wrapped short; without one it
 * right-aligns into the lower-right band under the rule.
 */
export function drawStatementSubFixed(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  t: number,
  sub: string,
  hostBodyLeft: number,
  hasPayoff: boolean
): void {
  const sp = clamp01((t - 1000) / 600);
  if (sp <= 0 || !sub) return;
  const cam = camOf(ctx);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0); // screen space
  ctx.globalAlpha = sp;
  const hostScreen = toScreenX(hostBodyLeft, cam);
  // F-01: the arm envelope (150·camS) is reserved — the sub's right edge
  // clears the host's full reach, so the gesture can never plate the text.
  const right = Math.max(620, Math.min(1850, hostScreen - 40 - 150 * cam.s));
  // S13 (audit R4 — ONE CERTIFIED SUB SLOT): payoff and non-payoff beats
  // share one placement — right-aligned in the gap between the statement
  // block (line 2 ≈ 0.50H) and the caption band, clear of the dot field
  // (which ends at x 1140) and the host's screen envelope. The left-margin
  // block the first fix used collided with 2-line statements whose second
  // line sits at 0.50H (BREAK POINT 2, PATIENCE NEEDS — rendered proof).
  // Type rises 30 -> 34px so the descriptor reads at feed scale.
  ctx.font = '600 34px Inter, sans-serif';
  // F06b regression fix: the merged block dropped the fillStyle — the text
  // filled with the previous drawer's transparent ink (dash visible, text
  // not). Ink restored before the fit pass.
  ctx.fillStyle = PALETTE.inkSoft;
  const lines = fitLines(ctx, sub, right - 70, 2, 34, 600, FONT_UI, 42);
  ctx.textAlign = 'right';
  const y0 = captionSafeY(H * 0.645, 34);
  lines.forEach((ln, i) => ctx.fillText(ln, right, y0 + i * 42));
  const widest = Math.max(...lines.map((ln) => ctx.measureText(ln).width));
  ctx.fillStyle = rgba(PALETTE.gold, 0.75);
  roundRect(ctx, right - widest, y0 + lines.length * 42 + 6, Math.min(88, widest), 5, 2.5);
  ctx.fill();
  registerFixed('bigText:sub', right - widest - 8, y0 - 38, widest + 16, 50 + (lines.length - 1) * 42);
  ctx.restore();
}
void setFont;
