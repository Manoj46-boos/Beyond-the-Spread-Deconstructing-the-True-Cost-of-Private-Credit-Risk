import { settleSquash } from './easing';
import { litSurfaceStops } from './materials';
/**
 * Design system — "MIDNIGHT VAULT": a cinematic, dark-luxury financial
 * documentary look. NOT black — deep midnight navy with ambient gold light,
 * champagne accents, ice-ivory ink, teal for "supported", crimson for risk.
 * Built for "Beyond the Spread — the true cost of private credit risk":
 * the look of a glass tower boardroom at night, not a whiteboard.
 *
 * One-light rule (inherited from the house grammar): key light from the
 * UPPER-RIGHT (warm gold); every shadow falls LOWER-LEFT.
 */

import { registerRect, registerFixed, declareHostContact } from './collision';
import { drawStageWorld, stageState } from './stage';

export interface Palette {
  bgTop: string;
  bgBottom: string;
  bgSoft: string;
  ink: string;
  inkSoft: string;
  inkFaint: string;
  card: string;
  cardBorder: string;
  shadow: string;
  grid: string;
  track: string;
  sage: string;
  goldNumeral: string;
  gold: string;
  goldDeep: string;
  goldDisplay: string;
  goldInk: string;
  goldWash: string;
  up: string;
  upSoft: string;
  down: string;
  downSoft: string;
  upVivid: string;
  downVivid: string;
  inkDeep: string;
  muted: string;
  chipBg: string;
  white: string;
  captionUp: string;
  captionPlate: string;
  plateInk: string;
  duskCrest: string;
  bokehTeal: string;
  floorStop: string;
}

export const PALETTE: Palette = {
  // ── the room ──
  bgTop: '#0C1A3E',      // deep midnight navy (never black) — U5 grade: chroma raised so the composite keeps B-R >= 22 after plate+grain
  bgBottom: '#1A2F5F',   // the room lifts toward the floor light (U5 grade: bluer register)
  bgSoft: '#16223E',
  // ── ink on the dark room: warm ice ivory ──
  ink: '#F2EFE6',
  inkSoft: '#C7CDDD',
  // U22: the small description ink lifts one step (#8B93A9 → #9FA9C0) —
  // card descriptions, source tags and kickers read as soft ivory at the
  // feed instead of dissolving into grey mush.
  // U06 (review — THE FEED TRANSCODE): the smallest ink lifts one more
  // step (#AAB3CC → #B8C1DC) so 26-30px chips survive the 320px twin.
  inkFaint: '#B8C1DC',
  // ── glass furniture ──
  // U22 (Market Visual Review defect #11 — DARK-ON-DARK LIFTS ONE STEP):
  // the card fill and border sat one value step above the room — chain
  // cards, waterfall rows and fraud documents melted into the background
  // at 320px. Both tokens lift one step so every glass panel survives the
  // feed as a SHAPE, and the small description ink lifts to soft ivory.
  // U8 (audit R4 — ONE MORE VALUE STEP FOR THE FEED TWIN): the card family
  // lifts one step so every glass panel keeps TWO value steps over the room
  // at the 320px decision frame (the market rule: a shape must survive the
  // feed twin before it is premium at 1080p).
  card: '#2A3D6B',
  cardBorder: '#6F86BF',
  // ── the shadow family (deep navy-black, always lower-left) ──
  shadow: '#05091A',
  grid: '#2E4068',
  track: '#25345A',
  sage: '#5E7396',
  // ── champagne gold — the money accent ──
  goldNumeral: '#6E531F',
  gold: '#D9A93C',
  goldDeep: '#9A742B',
  goldDisplay: '#F0C568',
  goldInk: '#E9C46A',
  goldWash: '#31406B',
  // ── supported (teal) / risk (crimson) ──
  up: '#2FB8A6',
  upSoft: '#1D4054',
  down: '#E05B5B',
  downSoft: '#4A2840',
  upVivid: '#3BE2C9',
  downVivid: '#FF7B6B',
  inkDeep: '#FFFFFF',
  muted: '#5E6F94',
  chipBg: '#2A3D6B',
  // the figure's luminous ivory mass (the "marble" host)
  white: '#F5F2E9',
  // REVIEW FIX (D3 — THE PALETTE IS THE SINGLE SOURCE): the shipped frames
  // carried seven literals outside PALETTE (the retired pre-U22 caption ink,
  // the caption plate + its ink, the dusk crest, the bokeh teal, the floor
  // stop). They are now named tokens — same pixels, one source of truth.
  captionUp: '#AAB3CC',
  captionPlate: '#111B31',
  // D4 — THE TWO-INK RULE (now written down): room text is IVORY-on-navy
  // (ink/inkSoft/inkFaint); anything set on a WHITE KNOCKOUT PLATE (the
  // caption pill, the chapter label pill, the mid-roll CTA, stamp kickers)
  // uses plateInk #253356 — deep-navy ink ≈9:1 on the plate. Never ivory
  // on a white plate, never plateInk on the navy room. The tokens are the
  // enforcement: a new plate takes plateInk by construction.
  plateInk: '#253356',
  duskCrest: '#E8996A',
  bokehTeal: '#7FD8CE',
  floorStop: '#24365E',
};

// REVIEW-HARNESS UNBLOCK: scenes-credit.ts imports DANGER_ON_NAVY but theme.ts
// never exported it (repo does not compile as committed). Minimal stub using
// the palette's vivid danger tone, legible on navy.
export const DANGER_ON_NAVY = PALETTE.downVivid;

/** Minimum type size (design px, 1920×1080 grid).
 *  REVIEW FIX (D1/U5 — THE FLOOR IS ENFORCED WHERE IT WAS DECLARED): the
 *  declared TYPE_FLOOR/LABEL_FLOOR (40/34) coexisted with a 22px setFont
 *  clamp, so 18-22px text shipped. The hard clamp is now the LABEL floor —
 *  nothing below 26px can render at 1080p (26px ≈ 8.7px at the 320px feed
 *  twin, the readability bar long-form finance explainers are judged on). */
export const TYPE_FLOOR = 40;
/** The LABEL floor — legends, axis tags, kickers, source tags. */
export const LABEL_FLOOR = 34;
/** The hard setFont clamp (was 22). */
// U06 (review — THE FEED-SAFETY FLOOR): 26px chips (source tags, worked
// example rows, rail tags) land at 8-9px on the 320px feed twin —
// borderline. The floor rises to 30 so the smallest reading text survives
// the transcode at every staging.
export const SETFONT_FLOOR = 30;

export function typeFloorWarn(site: string, size: number): void {
  // L3 (this review — THE SILENT CLAMP): clamps used to fire once and stay
  // silent — a style deviation no report ever surfaced. The clamp counter
  // is now a registry: `typeFloorReport()` prints the per-site totals at
  // render end (wired into tools/preview.mjs + scripts/kaggle-render.mjs),
  // so the render log says exactly which text wanted how much and got
  // floored — auditable, not silent.
  const reg = ((globalThis as { __tfCounts?: Map<string, { n: number; min: number }> }).__tfCounts ??=
    new Map());
  const e = reg.get(site) ?? { n: 0, min: size };
  e.n += 1;
  e.min = Math.min(e.min, size);
  reg.set(site, e);
}

export function typeFloorReport(): string {
  const reg = (globalThis as { __tfCounts?: Map<string, { n: number; min: number }> }).__tfCounts;
  if (!reg || reg.size === 0) return 'TYPE_FLOOR report: no clamps fired — all text rendered at its designed size.';
  const lines = [...reg.entries()].map(([site, e]) => `  ${site}: ${e.n} clamp(s), smallest wanted ${e.min}px`);
  return `TYPE_FLOOR report: ${reg.size} site(s) clamped\n${lines.join('\n')}`;
}

// ── Typography (bundled OFL faces — Fraunces display serif, Inter UI) ───────
export const FONT_DISPLAY =
  '"Fraunces", Georgia, "Times New Roman", "Songti SC", serif';
export const FONT_UI =
  '"Inter", "Segoe UI Variable Text", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
export const FONT_UI_SEMI =
  '"Inter", "Segoe UI Variable Display", "Segoe UI Semibold", "Segoe UI", Roboto, sans-serif';

export const TONE = (tone?: string): { main: string; soft: string; vivid?: string } => {
  switch (tone) {
    case 'up':
      return { main: PALETTE.up, soft: PALETTE.upSoft, vivid: PALETTE.upVivid };
    case 'down':
      return { main: PALETTE.down, soft: PALETTE.downSoft, vivid: PALETTE.downVivid };
    case 'gold':
      return { main: PALETTE.goldDisplay, soft: PALETTE.goldWash, vivid: PALETTE.goldDisplay };
    case 'muted':
      return { main: PALETTE.sage, soft: rgba(PALETTE.sage, 0.16) };
    default:
      return { main: PALETTE.ink, soft: PALETTE.bgSoft };
  }
};

// ── Layout metrics (1920×1080 design grid) ───────────────────────────────────
export const M = {
  marginX: 110,
  marginTop: 96,
  titleY: 150,
  sourceY: 1012,
  captionY: 952,
  chapterLabelY: 74,
};

/** Everything below this Y belongs to the caption pill + progress bar. */
export const CAPTION_ZONE_TOP = 800;

/**
 * MARKET-VISUAL F-17: clamp any bottom-anchored callout/chip baseline above the
 * karaoke caption band. Callouts that would dip into the zone slide up to sit
 * clear of it (the caption pill never shares pixels with scene text).
 */
export function captionSafeY(y: number, h = 34): number {
  return y + h > CAPTION_ZONE_TOP ? CAPTION_ZONE_TOP - h - 8 : y;
}

/**
 * MARKET-VISUAL F-11: shrink-then-fit multi-line block. Replaces the silent
 * lines.slice(0, N) truncations — oversized copy shrinks to the floor first,
 * and only then clips with an ellipsis, so no fact ever vanishes quietly.
 */
export function fitLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxW: number,
  maxLines: number,
  size: number,
  weight: 300 | 400 | 600 | 700,
  family: string,
  leading: number,
): string[] {
  let s = size;
  // F51 (V17 review): the loop floored at 18px while setFont clamps at the
  // 22px TYPE_FLOOR — measured widths never matched drawn widths. The
  // measure floor now matches the render floor.
  // REVIEW FIX (D1/U5): the render floor rose to 26 — the measure loop and
  // the ellipsize fallback follow it, so measured widths always match.
  while (s >= SETFONT_FLOOR) {
    setFont(ctx, s, weight, family);
    const ls = wrapTextLocal(ctx, text, maxW);
    if (ls.length <= maxLines) return ls;
    s -= 2;
  }
  setFont(ctx, SETFONT_FLOOR, weight, family);
  const ls = wrapTextLocal(ctx, text, maxW);
  if (ls.length <= maxLines) return ls;
  const out = ls.slice(0, maxLines);
  // F09/U1 (V17 review): the fallback sliced mid-word — a statement frame
  // once rendered "what changed · what did the lender receive · ho…". The
  // break lands on the last whole WORD of the final line instead.
  const last = out[maxLines - 1];
  const cutAt = last.lastIndexOf(' ');
  out[maxLines - 1] = (cutAt > 4 ? last.slice(0, cutAt) : last).trimEnd() + ' …';
  return out;
}

/** word-wrap by measured width (local so theme.ts has no circular imports) */
function wrapTextLocal(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const cand = cur ? cur + ' ' + w : w;
    if (ctx.measureText(cand).width <= maxW || !cur) cur = cand;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines;
}

/** rgba() helper: pass a #rrggbb color and alpha. */
export function rgba(hex: string, a: number): string {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${a})`;
}

export function hexLerp(a: string, b: string, t: number): string {
  const pa = a.replace('#', '');
  const pb = b.replace('#', '');
  const ch = (i: number) =>
    Math.round(
      lerpH(parseInt(pa.slice(i, i + 2), 16), parseInt(pb.slice(i, i + 2), 16), t)
    );
  return `#${ch(0).toString(16).padStart(2, '0')}${ch(2).toString(16).padStart(2, '0')}${ch(4)
    .toString(16)
    .padStart(2, '0')}`;
}
const lerpH = (a: number, b: number, t: number): number => a + (b - a) * t;

// ── Canvas drawing helpers ───────────────────────────────────────────────────
export function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  if (w < 10 || h < 10) {
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.closePath();
    return;
  }
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/** Premium glass card on the midnight room: a lifted navy panel with a
 *  one-light layered shadow (lower-left), a hairline steel border and an
 *  optional gold glow. Same API/geometry contract as the light theme. */
export function card(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: { r?: number; alpha?: number; border?: boolean; glow?: string; tint?: string; register?: boolean; settle?: { t: number; landT: number } } = {}
): void {
  const { r = 26, alpha = 1, border = true, glow, tint, register = true } = opts;
  // U6: register=false for cards drawn under a transform — the scene
  // registers the SCREEN rect itself (a local rect is invisible to the
  // guard and lets four phantom twins through)
  if (register) registerRect(`card@${Math.round(x)},${Math.round(y)}`, x, y, w, h);
  ctx.save();
  ctx.globalAlpha = alpha;
  if (opts.settle) {
    const sq = settleSquash(opts.settle.t - opts.settle.landT);
    if (sq.sy !== 1) {
      ctx.translate(x + w / 2, y + h / 2);
      ctx.scale(sq.sx, sq.sy);
      ctx.translate(-(x + w / 2), -(y + h / 2));
    }
  }
  // layered one-light shadow — deep navy, lower-left, committed mass
  const sh = tint ?? PALETTE.shadow;
  ctx.fillStyle = rgba(sh, 0.42);
  roundRect(ctx, x - 7, y + 13, w, h, r);
  ctx.fill();
  ctx.fillStyle = rgba(sh, 0.30);
  roundRect(ctx, x - 5, y + 8, w, h, r);
  ctx.fill();
  if (glow) {
    ctx.fillStyle = glow;
    roundRect(ctx, x - 3, y - 3, w + 6, h + 6, r + 3);
    ctx.fill();
  }
  // the glass panel — PREMIUM-10 U4 (LIGHT EVERY SURFACE): the sheen was a
  // vertical wash with no direction; the panel now shades along the
  // one-light diagonal (key-facing upper-right corner +9% white, lower-left
  // −8%) so cards answer the same sun as the figure's lit limbs.
  const litStops = litSurfaceStops(PALETTE.card);
  const g = ctx.createLinearGradient(x + w * 0.85, y, x + w * 0.12, y + h);
  g.addColorStop(0, litStops[0]);
  g.addColorStop(0.55, litStops[1]);
  g.addColorStop(1, litStops[2]);
  ctx.fillStyle = g;
  roundRect(ctx, x, y, w, h, r);
  ctx.fill();
  // top edge catch-light — the glass rim the key light kisses
  ctx.strokeStyle = rgba('#FFFFFF', 0.14);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + 10, y + 1.5);
  ctx.lineTo(x + w - 10, y + 1.5);
  ctx.stroke();
  if (border) {
    ctx.lineWidth = 2;
    ctx.strokeStyle = PALETTE.cardBorder;
    roundRect(ctx, x, y, w, h, r);
    ctx.stroke();
  }
  ctx.restore();
}

export function setFont(
  ctx: CanvasRenderingContext2D,
  size: number,
  weight: 300 | 400 | 600 | 700 = 400,
  family = FONT_UI
): void {
  const s = Math.max(size, SETFONT_FLOOR);
  if (s !== size) {
    // F-08 (THE AUDIT LAW — NAME THE SITE): every clamp was lumped into one
    // 'setFont' bucket. The site tag derives from the caller's stack frame,
    // captured ONLY on the clamp path (cold branch — hot path unchanged).
    let site = 'setFont';
    try {
      const st = new Error().stack ?? '';
      const lines = st.split('\n');
      const caller = (lines[2] ?? '').trim();
      const m = caller.match(/at\s+([^\s(]+)\s*\(([^)]*)\)/) ?? caller.match(/at\s+([^\s(]+)/);
      if (m) {
        const fn = (m[1] ?? '').replace(/^at /, '');
        const rest = (m[2] ?? '').trim();
        const loc = (rest || fn).replace(/^.*engine\//, '').replace(/:\d+:\d+$/, '');
        site = rest ? `${loc}#${fn}` : `${fn}`;
      }
    } catch { /* stack unavailable — keep the generic tag */ }
    typeFloorWarn(site, size);
  }
  ctx.font = `${weight} ${s}px ${family}`;
}

export function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxW: number,
  size: number,
  weight: 300 | 400 | 600 | 700 = 400,
  family = FONT_UI,
  fill = PALETTE.ink,
  // U6: the registration gate — a title fading in through a chapter-dive
  // transition must not pair against fixed furniture while barely visible
  registerIf = true,
): number {
  let s = size;
  setFont(ctx, s, weight, family);
  while (ctx.measureText(text).width > maxW && s > TYPE_FLOOR) {
    s -= 2;
    setFont(ctx, s, weight, family);
  }
  if (ctx.measureText(text).width > maxW && s <= TYPE_FLOOR) {
    typeFloorWarn(`fitText("${text.slice(0, 24)}…")`, s);
  }
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
  if (registerIf) registerRect(`fitText:${text.slice(0, 18)}`, x, y - s * 0.8, ctx.measureText(text).width, s * 1.05);
  return s;
}

/** Draws a small pill chip; returns total width. Dark glass variant. */
export function chip(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  opts: {
    size?: number;
    padX?: number;
    padY?: number;
    bg?: string;
    fg?: string;
    border?: string;
    weight?: 300 | 400 | 600 | 700;
    alpha?: number;
    iconDot?: string;
    settle?: { t: number; landT: number };
  } = {}
): number {
  const {
    size = 32,
    padX = 22,
    padY = 13,
    bg = PALETTE.chipBg,
    fg = PALETTE.inkSoft,
    border = PALETTE.cardBorder,
    weight = 600,
    alpha = 1,
    iconDot,
  } = opts;
  ctx.save();
  ctx.globalAlpha = alpha;
  setFont(ctx, size, weight);
  const tw = ctx.measureText(text).width;
  const dotW = iconDot ? size * 0.9 + 10 : 0;
  const w = tw + padX * 2 + dotW;
  const h = size + padY * 2;
  registerRect(`chip:${text.slice(0, 14)}`, x, y, w, h);
  if (opts.settle) {
    const sq = settleSquash(opts.settle.t - opts.settle.landT);
    if (sq.sy !== 1) {
      ctx.translate(x + w / 2, y + h / 2);
      ctx.scale(sq.sx, sq.sy);
      ctx.translate(-(x + w / 2), -(y + h / 2));
    }
  }
  ctx.fillStyle = rgba(PALETTE.shadow, 0.5);
  roundRect(ctx, x - 5, y + 7, w, h, h / 2);
  ctx.fill();
  ctx.fillStyle = bg;
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = border;
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.stroke();
  if (iconDot) {
    ctx.fillStyle = iconDot;
    ctx.beginPath();
    ctx.arc(x + padX + size * 0.45, y + h / 2, size * 0.32, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = fg;
  ctx.fillText(text, x + padX + dotW, y + h / 2 + size * 0.36);
  ctx.restore();
  return w;
}

export function chipWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  opts: { size?: number; padX?: number; iconDot?: boolean } = {}
): number {
  const { size = 28, padX = 22, iconDot } = opts;
  setFont(ctx, size, 600);
  return ctx.measureText(text).width + padX * 2 + (iconDot ? size * 0.9 + 10 : 0);
}

// ── Value planes ─────────────────────────────────────────────────────────────
export type ValuePlane = 'card' | 'room' | 'desk';

export function valuePlaneFor(chapterIdx: number): ValuePlane {
  const rot: ValuePlane[] = ['card', 'room', 'desk'];
  return rot[((chapterIdx % 3) + 3) % 3];
}

export function roomFill(tone: string): string {
  const tn = TONE(tone);
  return tone === 'gold'
    ? mixHex(PALETTE.goldWash, PALETTE.goldDeep, 0.48)
    : mixHex(tn.soft, tn.main, 0.48);
}

/** The ROOM plane slab — a full tone field, architecturally sharp. */
export function toneRoom(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  tone: string,
  opts: { ruleX?: number; ruleY?: number; ruleW?: number; ruleH?: number; grow?: number; alpha?: number;
          heroMaterial?: boolean } = {}
): void {
  const { ruleX = x + 34, ruleY = y + 26, ruleW = 64, ruleH = 8, grow = 1, alpha = 1,
          heroMaterial = false } = opts;
  registerRect(`toneRoom@${Math.round(x)},${Math.round(y)}`, x, y, w, h);
  ctx.save();
  ctx.globalAlpha = alpha;
  if (heroMaterial) {
    ctx.fillStyle = rgba(PALETTE.shadow, 0.45);
    roundRect(ctx, x - 6, y + 12, w, h, 10);
    ctx.fill();
  }
  ctx.fillStyle = roomFill(tone);
  roundRect(ctx, x, y, w, h, heroMaterial ? 10 : 4);
  ctx.fill();
  if (heroMaterial) {
    ctx.strokeStyle = rgba(PALETTE.ink, 0.35);
    ctx.lineWidth = 2.5;
    roundRect(ctx, x, y, w, h, 10);
    ctx.stroke();
  }
  ctx.fillStyle = tone === 'gold' ? PALETTE.goldInk : PALETTE.gold;
  if (grow > 0) roundRect(ctx, ruleX, ruleY, Math.max(2, ruleW * grow), ruleH, ruleH / 2);
  ctx.fill();
  ctx.restore();
}

/** The DESK plane rule — one horizontal ink hairline, ledger-style. */
export function deskRule(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  grow = 1,
  alpha = 1
): void {
  if (grow <= 0) return;
  registerRect(`deskRule@${Math.round(x)},${Math.round(y)}`, x, y, Math.max(2, w * grow), 4);
  declareHostContact(`deskRule@${Math.round(x)},${Math.round(y)}`);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = roomLookNow() === 'lab' ? rgba(PALETTE.goldInk, 0.5) : rgba(PALETTE.ink, 0.4);
  ctx.lineWidth = LINE_WEIGHTS.rule;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w * grow, y);
  ctx.stroke();
  ctx.restore();
}

/** Soft radial glow blob. */
export function glowBlob(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  alpha: number
): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(color, alpha));
  g.addColorStop(0.6, rgba(color, alpha * 0.35));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

export function mixHex(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (sa: number, sb: number) => Math.round(sa + (sb - sa) * t);
  const r = ch((pa >> 16) & 255, (pb >> 16) & 255);
  const g = ch((pa >> 8) & 255, (pb >> 8) & 255);
  const bl = ch(pa & 255, pb & 255);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1);
}

// ── REVIEW UPGRADE U-04 (THE CONTRAST GUARD — report §4.5) ───────────────────
// WCAG relative-luminance contrast check for "number on a fill" surfaces
// (pillar heads, bar caps, badges, chips). `inkOn(bg, prefer, fallback)`
// returns `prefer` when it clears the 4.5:1 bar against `bg`, else the
// fallback (inkDeep white or shadow navy). Every headline value draws
// THROUGH this guard so a tone-on-tone number fails at render review, not
// at market review (the DV-1 class: "9.46%" teal-on-teal).
export function inkOn(bgHex: string, prefer: string, fallback: string): string {
  const lum = (h: string): number => {
    const n = parseInt(h.replace('#', ''), 16);
    const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const L1 = lum(prefer), L2 = lum(bgHex);
  const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
  return ratio >= 4.5 ? prefer : fallback;
}

// ── Room looks: the navy STUDIO vs the deep-vault DATA LAB ───────────────────
export type RoomLook = 'studio' | 'lab';
let roomLook: RoomLook = 'studio';
export function setRoomLook(look: RoomLook): void { roomLook = look; }
export function roomLookNow(): RoomLook { return roomLook; }
/** The LAB plate — the deep-vault register: data rooms drop several steps
 *  below the navy studio (near-black navy, still blue, never pure black). */
export const LAB_PLATE = '#0A1226';
export const LAB_PLATE_STRENGTH = 0.72;
export function roomInk(): { ink: string; inkSoft: string; inkFaint: string } {
  if (roomLook !== 'lab') {
    return { ink: PALETTE.ink, inkSoft: PALETTE.inkSoft, inkFaint: PALETTE.inkFaint };
  }
  return { ink: '#F2EFE6', inkSoft: 'rgba(242, 239, 230, 0.82)', inkFaint: 'rgba(242, 239, 230, 0.55)' };
}

// ── Line weights ─────────────────────────────────────────────────────────────
export const LINE_WEIGHTS = {
  hairline: 1.5,
  rule: 3,
  chart: 8,
  headContour: 4.5
} as const;

/** The editorial scene plate — the dark room's tonal field. Navy studio by
 *  default; the DATA LAB drops the room several values deeper so charts and
 *  the gold/teal data ramp read at feed scale. */
export function scenePlate(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  tone: 'up' | 'down' | 'gold' | 'neutral' = 'neutral',
  strength = 0.95,
  family: string | null = null,
  opts: { furniture?: boolean; mullions?: boolean } = {}
): void {
  const softBase =
    tone === 'up' ? PALETTE.upSoft
    : tone === 'down' ? PALETTE.downSoft
    : tone === 'gold' ? PALETTE.goldWash
    : '#182647';
  let soft = mixHex(
    softBase,
    tone === 'down' ? PALETTE.down
    : tone === 'gold' ? PALETTE.gold
    : PALETTE.up,
    0.14
  );
  ctx.save();
  // F13 (Visual Quality Review — NAVY DEPTH, root cause): the multiply
  // plate (0.30) + the warm gold room veil (0.075 over EVERY pixel) were
  // the two layers that graded the midnight rooms to warm charcoal — the
  // probe measured paintBg alone at B-R=29 but +plate at B-R=11. The
  // multiply steps down a register and the gold chapter veil cools toward
  // the navy family (the gold identity stays on the chapter's ELEMENTS:
  // cards, numerals, the quiet rail's tag).
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = rgba(soft, strength * 0.22);
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'source-over';
  // the vivid chapter wash — perceptible chroma, still the navy register
  const vividBase = mixHex(PALETTE.upVivid, PALETTE.upSoft, 0.35);
  const goldRoomWash = mixHex(PALETTE.gold, '#2A3A62', 0.60); // U5: cooler room veil
  const vividWash =
    tone === 'down' ? rgba(PALETTE.down, 0.10 * (strength / 0.95))
    : tone === 'gold' ? rgba(goldRoomWash, 0.085 * (strength / 0.95))
    : rgba(vividBase, 0.10 * (strength / 0.95));
  ctx.fillStyle = vividWash;
  ctx.fillRect(0, 0, W, H);
  // the DATA LAB — the room drops into the vault
  if (roomLook === 'lab') {
    ctx.fillStyle = rgba(LAB_PLATE, LAB_PLATE_STRENGTH);
    ctx.fillRect(0, 0, W, H);
  }
  // the FLOOR BAND — the stage plane under the figures (deeper, with a
  // thin horizon catch-light the key light paints)
  // F22 (review — THE LOWER-THIRD MUD): this plate band stacked with the
  // stage world's own floor plane (paintBg → drawStageWorld) — the lower
  // third carried stacked whisper gradients and read as mud at the feed
  // twin. When the stage world drew this frame, the plate band SKIPS
  // entirely: one ground plane owns the lower third.
  if (!stageState.worldDrawn) {
    const bandTop = H * 0.66;
    const fg = ctx.createLinearGradient(0, bandTop, 0, H);
    fg.addColorStop(0, rgba(PALETTE.shadow, 0));
    fg.addColorStop(0.4, rgba(PALETTE.shadow, 0.10));
    fg.addColorStop(1, rgba(PALETTE.shadow, 0.17));
    ctx.fillStyle = fg;
    ctx.fillRect(0, bandTop, W, H - bandTop);
    // the horizon catch-light — one warm line where the wall meets the floor
    const hl = ctx.createLinearGradient(0, bandTop - 12, 0, bandTop + 8);
    hl.addColorStop(0, rgba(PALETTE.gold, 0));
    hl.addColorStop(0.6, rgba(PALETTE.gold, 0.14));
    hl.addColorStop(1, rgba(PALETTE.gold, 0));
    ctx.fillStyle = hl;
    ctx.fillRect(0, bandTop - 12, W, 20);
  }
  // ── furniture per room family (dark architecture) ──
  // REVIEW FIX (F-24/F-25 — THE ARCHITECTURE WAS DEAD CODE): the room
  // families' mullion/floor table lived in stage.ts and nothing on the
  // 16:9 path consumed it. The live set now draws mullions + floor for
  // data rooms, and a mullions-only mode serves the statement beats whose
  // PHASE-0 audit disabled full furniture (typography stays the hero).
  if (H > W) {
    // portrait rooms are architecture-free
  } else if (opts.furniture !== false || opts.mullions === true) {
    // F-24: the lab (data) rooms previously skipped the set entirely —
    // they now draw the same architecture, one register deeper.
    const archOnly = opts.furniture === false && opts.mullions === true;
    const lab = roomLook === 'lab';
    drawMullions(ctx, W, H, archOnly ? 0.12 : lab ? 0.26 : 0.30, archOnly ? 0.74 : lab ? 0.70 : 0.72, archOnly ? 3 : 5);
    if (!archOnly) {
    ctx.lineCap = 'round';
    if (tone === 'up' || tone === 'down') {
      // F-ART-1 (review round 1 — THE UNEXPLAINED WINDOW): the floating
      // 3x3 gold "terminal pane" repeated identically in every data
      // chapter, carried no narrative meaning, and read as an unfinished
      // asset. RETIRED from the room: the architecture band, the mullion
      // light and the desk edge carry the scene depth instead. (The
      // chapter cards keep their own composed identity system.)
      // THE DESK EDGE — bottom-right
      const dy2 = H * 0.905;
      ctx.save();
      ctx.fillStyle = rgba(PALETTE.shadow, 0.4);
      roundRect(ctx, W * 0.60, dy2 - 10, W * 0.37, 12, 6);
      ctx.fill();
      ctx.strokeStyle = rgba('#FFFFFF', 0.16);
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(W * 0.60, dy2);
      ctx.lineTo(W * 0.97, dy2);
      ctx.stroke();
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(W * 0.855, dy2);
      ctx.lineTo(W * 0.855, dy2 + H * 0.045);
      ctx.stroke();
      ctx.restore();
    } else if (tone === 'gold') {
      // MARKET VISUAL REVIEW B4: the ARCHIVE SHELF is RETIRED — the spine
      // bars + shelf hairlines read as "a gold scribble at the top-left"
      // (the panel's words: an artifact, not a set). The room's warm glow
      // stays (it is light, not furniture); the B3 set rotation carries
      // the gold rooms' identity now.
      glowBlob(ctx, W * 0.105, H * 0.11, W * 0.09, PALETTE.gold, 0.22);
    } else {
      glowBlob(ctx, W * 0.885, H * 0.155, W * 0.11, PALETTE.gold, 0.16);
    }
    }
  }
  setRoomFamily(family ?? null);
  ctx.restore();
}

/** B9 RE-SPEC: the chapter room-rail draws in SCREEN space (fixed). */
export function drawRoomRail(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  family: string,
  channelName?: string
): void {
  ctx.save();
  ctx.lineCap = 'round';
  let startX = W * 0.17;
  if (channelName) {
    ctx.font = '600 ' + TYPE_FLOOR + 'px Inter, sans-serif';
    startX = Math.min(W * 0.62, Math.max(startX, 82 + ctx.measureText(channelName.toUpperCase()).width + 74));
  }
  const span0 = W * 0.94 - W * 0.17;
  const span1 = W - 56 - startX;
  ctx.translate(startX - W * 0.17, 0);
  ctx.scale(span1 / span0, 1);
  const fy = 34;

  if (family === 'market') {
    // THE TAPE — dark chips with gold/teal marks
    ctx.strokeStyle = rgba('#FFFFFF', 0.14);
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(W * 0.17, fy + 16);
    ctx.lineTo(W * 0.94, fy + 16);
    ctx.stroke();
    const tags: [number, string, string][] = [
      [0.17, '+10%', PALETTE.down], [0.36, '5.0%', PALETTE.gold],
      [0.56, '9.2%', PALETTE.gold], [0.76, '2.4%', PALETTE.up],
    ];
    tags.forEach(([fx, label, col]) => {
      const tx = W * fx;
      // F-24 (V18): the rail chips rendered as empty dark pills — 24px text
      // on a 76×30 chip at 0.75-alpha borders. 30px type on 88×36 chips at
      // 0.95 borders; the label reads at the feed twin.
      ctx.fillStyle = rgba(PALETTE.chipBg, 0.94);
      roundRect(ctx, tx, fy - 12, 88, 36, 9);
      ctx.fill();
      ctx.strokeStyle = rgba(col, 0.95);
      ctx.lineWidth = 3;
      roundRect(ctx, tx, fy - 12, 88, 36, 9);
      ctx.stroke();
      ctx.fillStyle = col;
      setFont(ctx, 30, 700, FONT_UI);
      ctx.textAlign = 'center';
      ctx.fillText(label, tx + 44, fy + 18);
    });
    ctx.fillStyle = rgba(PALETTE.down, 0.7);
    ctx.beginPath();
    ctx.arc(W * 0.905, fy + 16, 6, 0, Math.PI * 2);
    ctx.fill();
  } else if (family === 'charts') {
    // THE INSTRUMENT RAIL — brass ruler + pencil silhouettes
    ctx.fillStyle = rgba('#FFFFFF', 0.13);
    for (let i = 0; i < 12; i++) {
      ctx.beginPath();
      ctx.arc(W * 0.175 + i * (W * 0.022), fy + 8, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = rgba(PALETTE.gold, 0.5);
    roundRect(ctx, W * 0.180, fy + 14, 150, 26, 5);
    ctx.fill();
    ctx.strokeStyle = rgba(PALETTE.shadow, 0.6);
    ctx.lineWidth = 2.5;
    for (let i = 1; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(W * 0.180 + i * 24, fy + 14);
      ctx.lineTo(W * 0.180 + i * 24, fy + 22);
      ctx.stroke();
    }
    ctx.fillStyle = rgba(PALETTE.ink, 0.55);
    ctx.beginPath();
    ctx.moveTo(W * 0.360, fy + 16);
    ctx.lineTo(W * 0.360 + 118, fy + 16);
    ctx.lineTo(W * 0.360 + 130, fy + 27);
    ctx.lineTo(W * 0.360 + 118, fy + 38);
    ctx.lineTo(W * 0.360, fy + 38);
    ctx.closePath();
    ctx.fill();
  } else if (family === 'survey') {
    // THE POLL RAIL
    const polls: [number, number, string][] = [
      [0.17, 34, PALETTE.gold], [0.28, 22, PALETTE.up],
      [0.39, 30, PALETTE.down], [0.50, 16, PALETTE.ink],
    ];
    polls.forEach(([fx, bh, col]) => {
      const bx = W * fx;
      ctx.fillStyle = rgba(col, 0.55);
      roundRect(ctx, bx, fy + 30 - bh, 26, bh, 5);
      ctx.fill();
      ctx.strokeStyle = rgba('#FFFFFF', 0.14);
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(bx - 6, fy + 30);
      ctx.lineTo(bx + 32, fy + 30);
      ctx.stroke();
    });
  } else if (family === 'machines') {
    // THE PIPE RAIL — a dark conduit with a gold valve
    ctx.strokeStyle = rgba('#FFFFFF', 0.16);
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(W * 0.175, fy + 16);
    ctx.lineTo(W * 0.90, fy + 16);
    ctx.stroke();
    ctx.strokeStyle = rgba(PALETTE.shadow, 0.7);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(W * 0.175, fy + 12);
    ctx.lineTo(W * 0.90, fy + 12);
    ctx.stroke();
    const vx = W * 0.30;
    ctx.strokeStyle = rgba(PALETTE.gold, 0.7);
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(vx, fy - 6, 16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 3.5;
    for (const a of [0, Math.PI / 3, (2 * Math.PI) / 3]) {
      ctx.beginPath();
      ctx.moveTo(vx - Math.cos(a) * 14, fy - 6 - Math.sin(a) * 14);
      ctx.lineTo(vx + Math.cos(a) * 14, fy - 6 + Math.sin(a) * 14);
      ctx.stroke();
    }
    ctx.fillStyle = rgba('#FFFFFF', 0.2);
    roundRect(ctx, W * 0.895, fy + 6, 14, 20, 4);
    ctx.fill();
  } else if (family === 'data') {
    // THE RACK RAIL — six cells with glowing LEDs
    for (let i = 0; i < 6; i++) {
      const rx = W * 0.175 + i * (W * 0.046);
      ctx.fillStyle = rgba('#FFFFFF', 0.10);
      roundRect(ctx, rx, fy - 6, 40, 46, 5);
      ctx.fill();
      ctx.fillStyle = rgba(PALETTE.upVivid, 0.85);
      ctx.beginPath();
      ctx.arc(rx + 10, fy + 4, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = rgba(PALETTE.gold, 0.85);
      ctx.beginPath();
      ctx.arc(rx + 22, fy + 12, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba('#FFFFFF', 0.16);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(rx + 6, fy + 24);
      ctx.lineTo(rx + 34, fy + 24);
      ctx.moveTo(rx + 6, fy + 32);
      ctx.lineTo(rx + 34, fy + 32);
      ctx.stroke();
    }
  } else if (family === 'debt') {
    // THE COIN-STACK RAIL — glowing gold stacks
    const stacks: [number, number][] = [[0.17, 5], [0.26, 4], [0.35, 3], [0.44, 2], [0.53, 1]];
    stacks.forEach(([fx, n]) => {
      const bx = W * fx;
      for (let k = 0; k < n; k++) {
        ctx.fillStyle = rgba(PALETTE.gold, 0.6);
        roundRect(ctx, bx, fy + 24 - k * 12, 44, 10, 4);
        ctx.fill();
        ctx.strokeStyle = rgba('#FFFFFF', 0.2);
        ctx.lineWidth = 2;
        roundRect(ctx, bx, fy + 24 - k * 12, 44, 10, 4);
        ctx.stroke();
      }
    });
  } else if (family === 'odds') {
    // THE ODDS BOARD RAIL
    const chips: [number, string, string][] = [
      [0.17, '6.2%', PALETTE.down], [0.34, '2.41%', PALETTE.up],
      [0.52, '49%', PALETTE.gold], [0.68, '37%', PALETTE.gold],
    ];
    chips.forEach(([fx, label, col]) => {
      const tx = W * fx;
      // F10 (V17 review): 22px numerals in the odds rail — below the film's
      // own floors and dead at the feed twin. 28px in a wider chip.
      ctx.fillStyle = rgba(PALETTE.chipBg, 0.9);
      roundRect(ctx, tx, fy - 13, 138, 42, 10);
      ctx.fill();
      ctx.strokeStyle = rgba(col, 0.7);
      ctx.lineWidth = 2.5;
      roundRect(ctx, tx, fy - 13, 138, 42, 10);
      ctx.stroke();
      ctx.fillStyle = col;
      setFont(ctx, 28, 700, FONT_UI);
      ctx.textAlign = 'center';
      ctx.fillText(label, tx + 69, fy + 18);
    });
  }

  registerFixed('roomrail', Math.round(startX), 12, Math.max(120, Math.round(W * 0.94) - Math.round(startX)), 46);
  ctx.restore();
}

let roomFamily: string | null = null;
export function setRoomFamily(f: string | null): void { roomFamily = f; }
export function getRoomFamily(): string | null { return roomFamily; }

let washChapter = -1;
export function setWashChapter(i: number): void { washChapter = i; }

/** The film's 11 chapters → room-architecture families. */
export function chapterFamily(chapterIdx: number): string | null {
  return ([
    'market',   // c1 — the yield and the gate
    'survey',   // c2 — why family offices want it
    'machines', // c3 — follow one interest payment
    'odds',     // c4 — default is not loss
    'debt',     // c5 — senior secured
    'charts',   // c6 — covenants
    'data',     // c7 — when the statements are the risk
    'machines', // c8 — the maturity wall
    'market',   // c9 — value vs liquidity
    'charts',   // c10 — return evidence
    null,       // c11 — checklist / close: clean stage
  ] as (string | null)[])[chapterIdx] ?? null;
}


/** F-BG-2 (review round 1 — THE ONE-OFF DOODLE SYSTEMATIZED): the fraud
 *  chapter's radar doodle was the only bespoke background illustration in
 *  27 minutes. Every chapter family now carries its own faint hairline
 *  motif on the left wall — the setting is illustrated per chapter, in one
 *  ink register (0.07 alpha), never competing with content. */
export function drawFamilyMotif(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  family: string,
  t: number
): void {
  if (!family || family === 'null') return;
  const mx = W * 0.095, my = H * 0.30, r = Math.min(W, H) * 0.085;
  ctx.save();
  ctx.globalAlpha = 0.075;
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const drift = Math.sin(t / 3000) * r * 0.04;
  ctx.beginPath();
  if (family === 'market') {
    // the tape — a rising zigzag with a step
    ctx.moveTo(mx - r, my + r * 0.5);
    ctx.lineTo(mx - r * 0.4, my - r * 0.1);
    ctx.lineTo(mx + r * 0.1, my + r * 0.25 + drift);
    ctx.lineTo(mx + r, my - r * 0.6);
  } else if (family === 'machines') {
    // the gear — a circle with teeth
    ctx.arc(mx, my, r * 0.72, 0, Math.PI * 2);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + drift * 0.02;
      ctx.moveTo(mx + Math.cos(a) * r * 0.72, my + Math.sin(a) * r * 0.72);
      ctx.lineTo(mx + Math.cos(a) * r * 0.95, my + Math.sin(a) * r * 0.95);
    }
  } else if (family === 'odds') {
    // the dice — a rounded square with pips
    ctx.roundRect ? ctx.roundRect(mx - r * 0.7, my - r * 0.7, r * 1.4, r * 1.4, r * 0.22)
      : ctx.rect(mx - r * 0.7, my - r * 0.7, r * 1.4, r * 1.4);
    for (const [px, py] of [[-0.35, -0.35], [0, 0], [0.35, 0.35]]) {
      ctx.moveTo(mx + px * r + 2, my + py * r);
      ctx.arc(mx + px * r, my + py * r, 3, 0, Math.PI * 2);
    }
  } else if (family === 'charts') {
    // the ascending bars
    for (let i = 0; i < 4; i++) {
      const bh = r * (0.35 + i * 0.22);
      ctx.moveTo(mx - r * 0.7 + i * r * 0.44, my + r * 0.7);
      ctx.lineTo(mx - r * 0.7 + i * r * 0.44, my + r * 0.7 - bh - drift);
    }
  } else if (family === 'data') {
    // the document — a sheet with ruled lines
    ctx.rect(mx - r * 0.5, my - r * 0.8, r, r * 1.6);
    for (let i = 0; i < 4; i++) {
      ctx.moveTo(mx - r * 0.3, my - r * 0.5 + i * r * 0.32);
      ctx.lineTo(mx + r * 0.3, my - r * 0.5 + i * r * 0.32);
    }
  } else if (family === 'survey') {
    // the pie — a circle with one slice pulled
    ctx.arc(mx, my, r * 0.75, 0, Math.PI * 1.6);
    ctx.moveTo(mx, my);
    ctx.lineTo(mx + r * 0.75, my);
  } else if (family === 'debt') {
    // the stack — three coin discs
    for (let i = 0; i < 3; i++) {
      ctx.ellipse(mx, my + r * 0.5 - i * r * 0.3 + drift, r * 0.8, r * 0.22, 0, 0, Math.PI * 2);
    }
  }
  ctx.stroke();
  ctx.restore();
}

/** Paints the standard scene background: the midnight room. */
/** F-24/F-25 — THE DRAWN ROOM SET: vertical mullions + floor lines under
 *  the horizon. The stage.ts family table was dead code on the 16:9 path;
 *  this helper draws the architecture where scenes actually render. */
export function drawMullions(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  alpha: number,
  horizonY: number,
  floorLines: number
): void {
  ctx.save();
  ctx.strokeStyle = rgba('#FFFFFF', alpha * 0.55);
  ctx.lineWidth = 2.5;
  const horizon = H * horizonY;
  for (const fx of [0.16, 0.38, 0.62, 0.845]) {
    const x = W * fx;
    ctx.beginPath();
    ctx.moveTo(x, H * 0.10);
    ctx.lineTo(x, horizon);
    ctx.stroke();
  }
  ctx.strokeStyle = rgba('#FFFFFF', alpha * 0.5);
  for (let i = 0; i < floorLines; i++) {
    const u = (i + 1) / (floorLines + 1);
    const y = horizon + (H - horizon) * u * 0.72;
    const inset = W * 0.5 * (1 - u * 0.55);
    ctx.beginPath();
    ctx.moveTo(W / 2 - inset, y);
    ctx.lineTo(W / 2 + inset, y);
    ctx.stroke();
  }
  ctx.strokeStyle = rgba(PALETTE.gold, alpha * 0.35);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, horizon);
  ctx.lineTo(W, horizon);
  ctx.stroke();
  ctx.restore();
}

export function paintBg(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  t = 0,
  chapterTone: 'up' | 'down' | 'gold' | 'neutral' = 'neutral',
  opts: { stage?: boolean; furniture?: boolean; mullions?: boolean } = {}
): void {
  // the base — a vertical navy gradient, never black
  const base = ctx.createLinearGradient(0, 0, 0, H);
  base.addColorStop(0, PALETTE.bgTop);
  base.addColorStop(0.62, mixHex(PALETTE.bgTop, PALETTE.bgBottom, 0.55));
  // F13 (Visual Quality Review — NAVY DEPTH): the floor band lifts one step
  // toward the card navy (#22335B family) so the room reads blue-black, not
  // charcoal, after the plate multiply + vignette + grain post stack.
  base.addColorStop(1, PALETTE.floorStop);
  ctx.fillStyle = base;
  ctx.fillRect(-96, -96, W + 192, H + 192);
  const pulse = 0.5 + 0.5 * Math.sin(t / 6000);
  let wash =
    chapterTone === 'up' ? PALETTE.up
    : chapterTone === 'down' ? PALETTE.down
    : chapterTone === 'gold' ? PALETTE.gold
    : PALETTE.up;
  // the per-chapter hue drift on the up/neutral family
  {
    const tint: Record<number, [string, number]> = {
      0: [PALETTE.gold, 0.4],
      2: [PALETTE.gold, 0.3],
      7: [PALETTE.gold, 0.34],
      10: [PALETTE.gold, 0.3],
    };
    const t2 = tint[washChapter];
    if (t2 && t2[1] > 0) wash = mixHex(wash, t2[0], t2[1]);
  }
  // F-BG-1 (review round 1 — THE INVISIBLE CHAPTER JOURNEY): the per-chapter
  // wash ran under the perception threshold — sampled rooms differed by ≤3
  // RGB points. Each chapter family now carries its own ambient tint at a
  // deliberately perceptible ~4%: chapters read as different rooms of one
  // building (measured ΔRGB ≥ 6 between families) while the navy identity
  // holds.
  {
    const famTint: Record<string, [string, number]> = {
      market: [PALETTE.gold, 0.045],
      survey: [PALETTE.up, 0.03],
      machines: ['#5FA8D3', 0.04],
      odds: [PALETTE.down, 0.04],
      debt: [PALETTE.gold, 0.03],
      charts: [PALETTE.up, 0.035],
      data: ['#C7CDDD', 0.03],
    };
    const fam = chapterFamily(washChapter);
    const ft = fam ? famTint[fam] : null;
    if (ft) {
      ctx.fillStyle = rgba(ft[0], ft[1]);
      ctx.fillRect(-96, -96, W + 192, H + 192);
    }
  }
  // F-BG-2: the chapter family's own faint motif — set dressing UNDER the
  // content (the radar doodle's one-off, systematized into a per-chapter
  // kit; see drawFamilyMotif).
  drawFamilyMotif(ctx, W, H, chapterFamily(washChapter) ?? '', t);
  // the ambient light blobs — the room breathes (deep, moody pools)
  // U13 (Market Visual Review defect #10 — THE WASH STAYS IN THE NAVY BAND):
  // the per-chapter wash ran at 17-22% blob alpha over the base navy — the
  // teal 'up' chapters drifted the midnight vault to murky green by 26:00.
  // The tint now clamps at 8% blob alpha (the report's number): the eye
  // still registers "new room" at every chapter card, and the brand's navy
  // identity holds across all 11 chapters.
  const strength =
    chapterTone === 'neutral' ? 0.080
    : chapterTone === 'gold' ? 0.080
    : chapterTone === 'down' ? 0.072
    : 0.080;
  glowBlob(ctx, W * 0.82, H * 0.16 + driftY(t), W * 0.5, wash, strength + 0.012 * pulse);
  glowBlob(ctx, W * 0.1, H * 0.9, W * 0.42, wash, strength * 0.7 + 0.010 * (1 - pulse));
  // THE KEY LIGHT — a warm gold shaft from the upper-right
  // F-ART-4/F-BG-3 (review round 1 — THE BANDS THROUGH THE CHART): the
  // diagonal gradient banded into two crisp gold bars that crossed the
  // bar chart, the host and the caption band (rendered 8:25). The wash
  // halves its alpha, shortens its run so it lives in the upper-right
  // corner, and the film grain now dithers the remainder — light, not bars.
  {
    const key = ctx.createLinearGradient(W, 0, W * 0.62, H * 0.42);
    key.addColorStop(0, rgba(PALETTE.gold, 0.038));
    key.addColorStop(0.6, rgba(PALETTE.gold, 0.02));
    key.addColorStop(1, rgba(PALETTE.gold, 0));
    ctx.fillStyle = key;
    ctx.fillRect(-96, -96, W + 192, H + 192);
  }
  stageState.worldDrawn = false;
  if (opts.stage !== false) drawStageWorld(ctx, W, H, t);
}

const driftY = (t: number): number => Math.sin(t / 5200) * 26;

export function inkStroke(
  ctx: CanvasRenderingContext2D,
  color: string,
  width: number
): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
}

/** P2 U12 — one designed room per chapter family, drawn in SCREEN space. */
export function drawChapterRoom(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  family: string
): void {
  const ivory = rgba('#F2EFE6', 0.34);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // ── the desk surface (drawn first) ──
  {
    const hy = H * 0.640;
    const fy = H * 0.785;
    const g = ctx.createLinearGradient(0, hy, 0, fy);
    g.addColorStop(0, rgba(PALETTE.shadow, 0.10));
    g.addColorStop(1, rgba(PALETTE.shadow, 0.26));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(W * 0.03, fy);
    ctx.lineTo(W * 0.115, hy);
    ctx.lineTo(W * 0.885, hy);
    ctx.lineTo(W * 0.97, fy);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = rgba('#FFFFFF', 0.05);
    ctx.lineWidth = 2;
    for (const u of [0.28, 0.58, 0.84]) {
      const y0 = hy + (fy - hy) * u;
      const half = W * (0.425 - 0.085 * u);
      ctx.beginPath();
      ctx.moveTo(W * 0.5 - half, y0);
      ctx.lineTo(W * 0.5 + half, y0);
      ctx.stroke();
    }
    // the front edge catch-light
    ctx.strokeStyle = rgba('#FFFFFF', 0.12);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(W * 0.03, fy);
    ctx.lineTo(W * 0.97, fy);
    ctx.stroke();
  }
  void ivory; void family;
  // MARKET VISUAL REVIEW B4: the horizon prop — the console table with the
  // box-and-dial silhouette — is RETIRED. The panel read it as "a faint
  // camera icon bolted to the lower-left of most data frames that never
  // means anything": prop decoration with no narrative job. The desk
  // surface (above) stays — it is architecture the content stands on; the
  // prop that merely decorated it does not.
  ctx.restore();
}
