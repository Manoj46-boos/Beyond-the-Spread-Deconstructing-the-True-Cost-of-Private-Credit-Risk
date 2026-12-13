/**
 * thumbnail.ts — the studio's six Test & Compare poster variants.
 * (F19, Visual Quality Review: the studio page imported this module and it
 * did not exist — the studio UI could not compile. The renderer follows the
 * film's own brand grammar: midnight navy room, champagne gold hook numerals,
 * the bowler-and-browline host at feed-legible scale. Each variant pairs a
 * different hook number with a different host attitude so the A/B race tests
 * EMOTION, not layout noise.)
 */

import { PALETTE, rgba, roundRect, FONT_DISPLAY, FONT_UI } from './theme';
import { drawStickmanV2 } from './stickman-v2';
import { Stickman, POSES } from './stickman';

export function drawThumbnail(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  variant: 0 | 1 | 2 | 3 | 4 | 5 = 0
): void {
  // the room — the film's navy gradient (never black)
  const base = ctx.createLinearGradient(0, 0, 0, H);
  base.addColorStop(0, PALETTE.bgTop);
  base.addColorStop(1, PALETTE.floorStop);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, W, H);
  // the key light from the upper right
  const key = ctx.createLinearGradient(W, 0, W * 0.4, H);
  key.addColorStop(0, rgba(PALETTE.gold, 0.14));
  key.addColorStop(1, rgba(PALETTE.gold, 0));
  ctx.fillStyle = key;
  ctx.fillRect(0, 0, W, H);

  const hooks: Array<{ big: string; small: string; kicker: string }> = [
    { big: '10%', small: 'vs 9.2%', kicker: 'THE TWO NUMBERS' },
    { big: '5%', small: 'of 10%', kicker: 'THE GATE' },
    { big: '37%', small: 'by 2028', kicker: 'THE WALL' },
    { big: '48%', small: 'cov-lite', kicker: 'THE LABEL FADES' },
    { big: '9.2%', small: 'paid', kicker: 'NOT CASH YET' },
    { big: '6.2%', small: 'defaults', kicker: 'THE PAPER' },
  ];
  const hk = hooks[variant % hooks.length];
  const poses = ['shock', 'wry', 'pointR', 'think', 'present', 'count1'] as const;
  const poseName = poses[variant % poses.length];

  // the gold hook numeral — left column
  ctx.textAlign = 'left';
  setF(ctx, 210, 700, FONT_DISPLAY);
  ctx.fillStyle = PALETTE.goldDisplay;
  ctx.fillText(hk.big, 66, 300);
  setF(ctx, 64, 600, FONT_UI);
  ctx.fillStyle = PALETTE.inkSoft;
  ctx.fillText(hk.small, 74, 386);
  // the kicker plate
  setF(ctx, 44, 700, FONT_UI);
  const kw = ctx.measureText(hk.kicker).width;
  ctx.fillStyle = rgba(PALETTE.shadow, 0.55);
  roundRect(ctx, 66, 428, kw + 64, 78, 16);
  ctx.fill();
  ctx.strokeStyle = rgba(PALETTE.gold, 0.8);
  ctx.lineWidth = 4;
  roundRect(ctx, 66, 428, kw + 64, 78, 16);
  ctx.stroke();
  ctx.fillStyle = PALETTE.goldInk;
  ctx.fillText(hk.kicker, 98, 482);
  // the title — two lines, ink ivory
  setF(ctx, 76, 700, FONT_DISPLAY);
  ctx.fillStyle = PALETTE.white;
  ctx.fillText('BEYOND', 66, 614);
  ctx.fillText('THE SPREAD', 66, 692);

  // the host — feed-legible scale (≥ 40% of frame height), right third.
  // R7 (Premium Visual Audit — THE THUMBNAIL FORMULA): the mascot IS the
  // channel's patent — the face register rises 1.35 -> 1.6 so the bowler-
  // and-glasses head reads in a 168px feed cell; the numeral pair (one
  // number vs one number), the <= 4-word kicker and the single gold accent
  // rule stay as shipped (they already pass the formula).
  const pose =
    (POSES as unknown as Record<string, typeof POSES.idle | undefined>)[poseName] ?? POSES.idle;
  drawStickmanV2(ctx, W * 0.76, H * 0.94, 3.4, 900, {
    pose,
    alpha: 1,
    look: -0.55,
    faceScale: 1.6,
    hostBody: false,
  }, 12);

  // the bottom verdict bar — the film's gold rule
  ctx.fillStyle = PALETTE.gold;
  ctx.fillRect(0, H - 18, W, 18);
}

function setF(ctx: CanvasRenderingContext2D, size: number, weight: number, family: string): void {
  ctx.font = `${weight} ${size}px ${family}`;
}

// re-export for the studio's pose preview (kept tiny on purpose)
export const THUMBNAIL_POSE_SEED = 12;
void Stickman;
