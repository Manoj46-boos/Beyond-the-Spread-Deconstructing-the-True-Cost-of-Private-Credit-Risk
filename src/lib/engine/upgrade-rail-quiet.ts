/**
 * UPGRADE U3 — THE QUIET RAIL (drop-in replacement for drawRoomRail).
 *
 * What the viewer saw in every frame: a row of 4-6 tiny colored pills
 * across the top-right (the tape/instrument/poll/pipe/rack chips at
 * 30px type on 88×36 plates). At 1080p they read as browser tabs; at the
 * 320px feed they are unreadable colored noise that repeats for 27.6
 * minutes. Market standard (Bloomberg-style broadcast chrome): the top
 * rail carries ONE readable identity element, not a furniture row.
 *
 * The replacement keeps the fixed-screen-space contract (drawn outside
 * the camera, above the watermark) and renders:
 *   a hairline tape rule + the chapter's OWN label in readable type +
 *   a live tick that walks the rule (the only motion — the tape breathes
 *   without a chip row).
 *
 * Integration (director.ts, the drawRoomRail call site):
 *     drawRoomRailQuiet(ctx, 1920, 1080, rf, opts.channelName, chapterIdx);
 */

import { PALETTE, rgba, roundRect, TYPE_FLOOR } from './theme';
import { hash01 } from './easing';

const CHAPTER_TAGS = [
  'THE GATE', 'THE DEMAND', 'THE PAYMENT', 'THE MODEL', 'THE STRUCTURE',
  'THE COVENANTS', 'THE PAPER', 'THE WALL', 'THE EXIT', 'THE EVIDENCE', 'THE CHECKLIST',
];

// AUDIT-PASS F25/U12 — THE ONE-TAG LAW: the rail's chapter tag and the
// chapter-label pill printed the SAME chapter title in the top band for the
// first 4.2s of every chapter (the verified 114.9s/699.4s stacking). The
// flag below publishes whether the rail tag drew this frame; the chapter
// label reads it and stands down. Reset per frame by the director.
let railTagDrawn = false;
export function resetRailTag(): void { railTagDrawn = false; }
export function railTagLive(): boolean { return railTagDrawn; }

export function drawRoomRailQuiet(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  family: string,
  channelName?: string,
  chapterIdx = 0,
  /** absolute film ms — the tick is a pure function of t (scrub-safe). */
  t = 0,
  /** F15 (review — THE TRIPLE LOCKUP): data scenes draw their own serif
   *  headline at the top-left — watermark + rail tag + headline stacked
   *  three text systems in one corner. When the scene carries a headline
   *  the caller passes false: the rail keeps its hairline + tick, the tag
   *  stands down, and the top band reads as ONE identity system. */
  showTag = true
): void {
  void family;
  railTagDrawn = false;
  const fy = 44;
  ctx.save();
  ctx.lineCap = 'round';

  // 1. the channel wordmark — the watermark already carries the brand;
  //    the rail starts AFTER it (same x rule as the shipped rail)
  let x0 = W * 0.17;
  if (channelName) {
    ctx.font = '600 ' + TYPE_FLOOR + 'px Inter, sans-serif';
    x0 = Math.min(W * 0.62, Math.max(x0, 82 + ctx.measureText(channelName.toUpperCase()).width + 74));
  }

  // 2. the tape rule — one hairline to the right margin
  const x1 = W - 56;
  ctx.strokeStyle = rgba('#FFFFFF', 0.16);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x0, fy);
  ctx.lineTo(x1, fy);
  ctx.stroke();

  // 3. the chapter tag — the ONE readable element, at the rail's left end
  //    (F15: skipped on scenes that already carry the serif headline)
  const tag = CHAPTER_TAGS[Math.min(chapterIdx, CHAPTER_TAGS.length - 1)] ?? '';
  if (showTag && tag) {
    ctx.font = '700 ' + Math.round(TYPE_FLOOR * 0.72) + 'px Inter, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const tagW = ctx.measureText(tag).width;
    ctx.fillStyle = rgba(PALETTE.gold, 0.92);
    ctx.fillText(tag, x0 + 4, fy);
    railTagDrawn = true;
    // the tag's gold tick — the brand accent
    ctx.strokeStyle = rgba(PALETTE.gold, 0.55);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x0 + tagW + 18, fy - 8);
    ctx.lineTo(x0 + tagW + 18, fy + 8);
    ctx.stroke();
  }

  // 4. the walking tick — a gold tick travels the rule on a ~6s clock.
  //    Pure function of t — scrub-safe like every other engine clock.
  const tickP = (t % 6000) / 6000;
  const tx = x0 + 34 + (x1 - x0 - 40) * tickP;
  ctx.fillStyle = rgba(PALETTE.goldDisplay, 0.5);
  roundRect(ctx, tx, fy - 4, 14, 8, 4);
  ctx.fill();
  // F15 iteration: the chapter-label pill reads railTagLive() to stand
  // down — it must stand down whether or not the TAG drew (on headline
  // scenes the tag yields to the serif headline, but the pill must NOT
  // reappear in the freed band, or the lockup count never drops).
  railTagDrawn = true;
  ctx.restore();
}
