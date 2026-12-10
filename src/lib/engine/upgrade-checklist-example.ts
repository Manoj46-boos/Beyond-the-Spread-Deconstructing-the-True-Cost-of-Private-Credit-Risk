/**
 * UPGRADE U4 — THE WORKED EXAMPLE (the checklist run's second content mass).
 *
 * What the viewer saw (frames 24:05-25:20): the checklist chapter holds
 * ONE 1240×526 navy card whose rows are GHOST SLOTS until each question
 * lands — 1-2 filled rows + 3-4 dashed placeholders for ~80 seconds. The
 * reserved-slot design removed the empty-CARD defect but not the
 * empty-FRAME read: the card is mostly hairlines, and the beat's own data
 * (the numbers the narration quotes) appears nowhere.
 *
 * The fix follows the film's own U-12 doctrine ("the statement carries the
 * evidence it describes"): each question beat gets a WORKED EXAMPLE panel
 * seated left of the checklist card — the question's own numbers from the
 * film's data, as one compact evidence chip the host can grip. The panel
 * is content-true (each figure is a number the script already states), so
 * the checklist beats stop being a list read aloud.
 *
 * Integration (scenes-credit.ts checklistScene): after the ghost rows,
 *     if (items.length >= 1 && items.length <= 5) {
 *       drawWorkedExample(ctx, g, cx + cw + 46, cy + 84, 420, 360, items.length - 1);
 *     }
 */

import { PALETTE, rgba, roundRect, setFont, FONT_UI, FONT_DISPLAY, fitLines } from './theme';
import { clamp01, easeOutCubic, easeOutBack, springTo, SPRING_SOFT } from './easing';
import { registerRect } from './collision';

export interface SceneCtxLite {
  ctx: CanvasRenderingContext2D;
  t: number;
  W: number;
  H: number;
}

/** One worked example per checklist question — every figure is stated in
 *  the film's own narration (script-data.ts), never invented. */
const EXAMPLES: Array<{ title: string; short?: string; rows: Array<[string, string, 'gold' | 'up' | 'down']> }> = [
  {
    title: 'CASH vs PIK — Fitch TTM Oct 2026',
    short: 'CASH vs PIK · Fitch 2026',
    rows: [
      ['deferrals + new PIK', '49%', 'gold'],
      ['stressed extensions', '38%', 'up'],
      ['uncured payment default', '8%', 'down'],
    ],
  },
  {
    title: 'COVENANT HEADROOM — Proskauer 2025',
    short: 'COVENANT HEADROOM · 2025',
    rows: [
      ['cov-lite share, >$50m EBITDA', '48%', 'gold'],
      ['same sample, 2023', '10%', 'up'],
    ],
  },
  {
    title: 'RECOVERY DISPERSION — Fitch 2024',
    short: 'RECOVERY DISPERSION · 2024',
    rows: [
      ['near-par recoveries', '22/53', 'up'],
      ['first-lien < 25% (bankruptcy)', '8/11', 'down'],
    ],
  },
  {
    title: 'THE WALL — Moody\'s Mar 2026',
    short: 'THE WALL · Moody\'s 2026',
    rows: [
      ['principal maturing 2026-2028', '37%', 'gold'],
      ['matures later', '63%', 'up'],
    ],
  },
  {
    title: 'THE GATE — BCRED Q2→Q3 2026',
    short: 'THE GATE · BCRED 2026',
    rows: [
      ['requested → repurchased', '10%→5%', 'gold'],
      ['fulfilled within ~90 days', '75%', 'up'],
    ],
  },
];

export function drawWorkedExample(
  g: SceneCtxLite,
  x: number,
  y: number,
  w: number,
  h: number,
  qIdx: number
): void {
  const { ctx, t } = g;
  const ex = EXAMPLES[Math.min(Math.max(0, qIdx), EXAMPLES.length - 1)];
  const p = clamp01((t - 450) / 600);
  if (p <= 0) return;
  ctx.save();
  ctx.globalAlpha = p;
  ctx.translate((1 - easeOutCubic(p)) * 40, 0);

  // the plate — the film's glass card, one scale down
  ctx.fillStyle = rgba(PALETTE.shadow, 0.5);
  roundRect(ctx, x - 5, y + 9, w, h, 16);
  ctx.fill();
  ctx.fillStyle = rgba(PALETTE.card, 0.97);
  roundRect(ctx, x, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = rgba(PALETTE.cardBorder, 1);
  ctx.lineWidth = 2.5;
  roundRect(ctx, x, y, w, h, 16);
  ctx.stroke();

  // the header — the example's own name
  ctx.fillStyle = PALETTE.gold;
  roundRect(ctx, x + 22, y + 20, 46, 6, 3);
  ctx.fill();
  setFont(ctx, 22, 700, FONT_UI);
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.goldDisplay;
  const titleLines = fitLines(ctx, (h < 240 && ex.short) ? ex.short : ex.title, w - 44, h < 240 ? 1 : 2, 22, 700, FONT_UI, 27);
  titleLines.forEach((ln, i) => ctx.fillText(ln, x + 22, y + 58 + i * 27));

  // the rows — label left, value right, tone-true. COMPACT mode (h < 240,
  // the top-band staging): tighter leading and no verdict micro-line.
  const compact = h < 240;
  const rowLead = compact ? 26 : 34;
  let ry = y + (compact ? 64 : 78) + titleLines.length * (compact ? 24 : 27);
  ex.rows.forEach(([label, value, tone], i) => {
    const rp = springTo(0, 1, Math.min(Math.max(t - 700 - i * 220, 0), 420), SPRING_SOFT.settle, SPRING_SOFT.relax);
    ctx.save();
    ctx.globalAlpha = p * clamp01(rp);
    ctx.translate((1 - rp) * 18, 0);
    setFont(ctx, 20, 600, FONT_UI);
    ctx.fillStyle = PALETTE.inkSoft;
    // F04 (panel hold): compact rows wrap to ONE shrunk line (floor 15) so
    // three rows always fit the 194px plate — the 2-line wrap pushed the
    // last row past the plate's bottom border.
    // the row measures at the 22px type floor (setFont clamps), so the
    // column gives it 280px — 'uncured payment default' fits one line.
    const lns = fitLines(ctx, label, w - 100, 1, 20, 600, FONT_UI, 15);
    lns.forEach((ln, li) => ctx.fillText(ln, x + 24, ry + 4 + li * 24));
    setFont(ctx, 30, 700, FONT_DISPLAY);
    ctx.textAlign = 'right';
    ctx.fillStyle =
      tone === 'gold' ? PALETTE.goldDisplay : tone === 'up' ? PALETTE.upVivid : PALETTE.downVivid;
    ctx.fillText(value, x + w - 24, ry + 6 + (lns.length - 1) * 24);
    ctx.textAlign = 'left';
    ctx.strokeStyle = rgba(PALETTE.grid, 0.7);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x + 22, ry + 22 + (lns.length - 1) * 24);
    ctx.lineTo(x + w - 22, ry + 22 + (lns.length - 1) * 24);
    ctx.stroke();
    ctx.restore();
    // F04 (panel hold): the advance counts (lines-1) extra rows — with
    // 1-line compact rows the pitch is exactly rowLead, so three rows fit
    // the plate with ~45px of spare instead of landing on its border.
    ry += rowLead + (lns.length - 1) * 24;
  });

  // the answer micro-line — the question's verdict, the panel's point
  // (skipped in compact mode; wrapped to the panel width so a narrow
  // staging can never print it past the plate)
  const k = clamp01((t - 1500) / 400);
  if (k > 0 && !compact) {
    ctx.globalAlpha = p * k;
    const scale = 0.8 + 0.2 * easeOutBack(k);
    ctx.save();
    ctx.translate(x + w - 24, ry + 6);
    ctx.scale(scale, scale);
    setFont(ctx, 19, 700, FONT_UI);
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.goldInk;
    const vLines = fitLines(ctx, 'the number behind the question', w - 40, 1, 19, 700, FONT_UI, 22);
    ctx.fillText(vLines[0] ?? '', 0, 0);
    ctx.restore();
  }
  ctx.restore();
  registerRect('worked-example', x, y, w, h, 'content');
}
