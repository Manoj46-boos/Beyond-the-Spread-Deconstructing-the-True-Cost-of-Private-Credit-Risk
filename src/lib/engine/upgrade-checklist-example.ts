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
      ['first-lien below 25%', '8/11', 'down'],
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
  // S10 (Premium Visual Audit — THE PANEL SCALES WITH ITS FLOORS): the
  // panel shipped 20-22px labels and a pinned 380x194 body — the beat's
  // own evidence printed under the film's 28px reading floor. The type
  // now rides the floors (28px labels, 36px figures, 28px title) and the
  // plate GROWS UPWARD from the caller's bottom edge to fit the measured
  // content, so the checklist card below is never plated.
  const TITLE_FS = 28, LABEL_FS = 28, VALUE_FS = 36, ROW_LEAD = 44;
  const compact = h < 240;
  const titleFs = compact ? 26 : TITLE_FS;
  const labelFs = compact ? 30 : LABEL_FS; // FLW-18: declare at the real 30px floor register
  const valueFs = compact ? 32 : VALUE_FS;
  const rowLead = compact ? 46 : ROW_LEAD; // FLW-18: carries the 30px label rows
  // F-MG-3 (review round 1 — THE ELLIPSIZED EVIDENCE): row labels were
  // squeezed to ONE line and ellipsized ("cov-lite …", "principal …") —
  // the evidence chips truncated their own data. Labels now wrap to TWO
  // lines at the same floors, and the plate grows to carry the extra row.
  setFont(ctx, valueFs, 700, FONT_DISPLAY);
  const rowValueW = ex.rows.map(([, value]) => ctx.measureText(value).width);
  const rowLines = ex.rows.map(([label], i) =>
    fitLines(ctx, label, w - 48 - rowValueW[i] - 18, 2, labelFs, 600, FONT_UI, 34));
  ctx.save();
  ctx.font = `700 ${titleFs}px Inter, sans-serif`;
  const titleLinesPre = (compact && ex.short ? ex.short : ex.title).split('\n');
  const neededH = 20 + titleLinesPre.length * (titleFs + 4) + 12
    + rowLines.reduce((a, ls, i) => a + rowLead + (ls.length - 1) * 34, 0)
    + (compact ? 14 : 40);
  const hEff = Math.max(h, neededH);
  const yEff = y + h - hEff; // grow UPWARD — the caller's bottom edge holds
  const yy = yEff, hh = hEff;
  ctx.save();
  ctx.globalAlpha = p;
  ctx.translate((1 - easeOutCubic(p)) * 40, 0);

  // the plate — the film's glass card, one scale down
  ctx.fillStyle = rgba(PALETTE.shadow, 0.5);
  roundRect(ctx, x - 5, yy + 9, w, hh, 16);
  ctx.fill();
  ctx.fillStyle = rgba(PALETTE.card, 0.97);
  roundRect(ctx, x, yy, w, hh, 16);
  ctx.fill();
  ctx.strokeStyle = rgba(PALETTE.cardBorder, 1);
  ctx.lineWidth = 2.5;
  roundRect(ctx, x, yy, w, hh, 16);
  ctx.stroke();

  // the header — the example's own name
  ctx.fillStyle = PALETTE.gold;
  roundRect(ctx, x + 22, yy + 20, 46, 6, 3);
  ctx.fill();
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.goldDisplay;
  // U06 iteration: the panel title is a MEASURED-FIT element — it shrinks
  // via direct ctx.font (below the global 30px reading floor) and wraps to
  // its line budget, so the compact panel keeps its full label instead of
  // ellipsizing ("RECOVERY …").
  const fitTitle = (text: string, maxW: number, maxLines: number): string[] => {
    for (let fs = titleFs; fs >= 26; fs -= 2) {
      ctx.font = `700 ${fs}px Inter, sans-serif`;
      const lines: string[] = [];
      let cur = '';
      for (const wd of text.split(' ')) {
        const cand = cur ? cur + ' ' + wd : wd;
        if (ctx.measureText(cand).width <= maxW) cur = cand;
        else { if (cur) lines.push(cur); cur = wd; }
      }
      if (cur) lines.push(cur);
      if (lines.length <= maxLines) return lines;
    }
    ctx.font = `700 26px Inter, sans-serif`;
    const lines: string[] = [];
    let cur = '';
    for (const wd of text.split(' ')) {
      const cand = cur ? cur + ' ' + wd : wd;
      if (ctx.measureText(cand).width <= maxW) cur = cand;
      else { if (cur) lines.push(cur); cur = wd; }
    }
    if (cur) lines.push(cur);
    return lines.slice(0, maxLines);
  };
  const titleLines = fitTitle((compact && ex.short) ? ex.short : ex.title, w - 44, compact ? 1 : 2);
  titleLines.forEach((ln, i) => ctx.fillText(ln, x + 22, yy + 64 + i * (titleFs + 4)));

  // the rows — label left, value right, tone-true, at the film's reading
  // floors (labels 26-28px, figures 32-36px). Labels wrap to ONE line with
  // a 24px shrink floor; the plate has already grown to fit them.
  let ry = yy + (compact ? 60 : 74) + titleLines.length * (titleFs + 4);
  ex.rows.forEach(([label, value, tone], i) => {
    const rp = springTo(0, 1, Math.min(Math.max(t - 700 - i * 220, 0), 420), SPRING_SOFT.settle, SPRING_SOFT.relax);
    ctx.save();
    ctx.globalAlpha = p * clamp01(rp);
    ctx.translate((1 - rp) * 18, 0);
    // PANEL FIX (THE LABEL/VALUE GAP): the label zone was a fixed w-130 —
    // with a wide value ("22/53" at 36px) the label's measured tail fused
    // into the value with no air. The zone now subtracts the VALUE's own
    // measured width + an 18px gap, so label and value can never touch.
    setFont(ctx, valueFs, 700, FONT_DISPLAY);
    setFont(ctx, labelFs, 600, FONT_UI);
    ctx.fillStyle = PALETTE.inkSoft;
    // F-MG-3: the precomputed two-line wrap (same measure the plate grew
    // with) — never a one-line ellipsis, never a mid-word slice.
    const lns = rowLines[i];
    lns.forEach((ln, li) => ctx.fillText(ln, x + 24, ry + 6 + li * 28));
    setFont(ctx, valueFs, 700, FONT_DISPLAY);
    ctx.textAlign = 'right';
    ctx.fillStyle =
      tone === 'gold' ? PALETTE.goldDisplay : tone === 'up' ? PALETTE.upVivid : PALETTE.downVivid;
    ctx.fillText(value, x + w - 24, ry + 8 + (lns.length - 1) * 28);
    ctx.textAlign = 'left';
    ctx.strokeStyle = rgba(PALETTE.grid, 0.7);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x + 22, ry + 26 + (lns.length - 1) * 28);
    ctx.lineTo(x + w - 22, ry + 26 + (lns.length - 1) * 28);
    ctx.stroke();
    ctx.restore();
    ry += rowLead + (lns.length - 1) * 28;
  });

  // the answer micro-line — the question's verdict, the panel's point
  // (skipped in compact mode; wrapped to the panel width so a narrow
  // staging can never print it past the plate)
  const k = clamp01((t - 1500) / 400);
  if (k > 0 && !compact) {
    ctx.globalAlpha = p * k;
    const scale = 0.8 + 0.2 * easeOutBack(k);
    ctx.save();
    ctx.translate(x + w - 24, ry + 8);
    ctx.scale(scale, scale);
    setFont(ctx, 24, 700, FONT_UI);
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.goldInk;
    const vLines = fitLines(ctx, 'the number behind the question', w - 40, 1, 24, 700, FONT_UI, 22);
    ctx.fillText(vLines[0] ?? '', 0, 0);
    ctx.restore();
  }
  ctx.restore();
  registerRect('worked-example', x, yEff, w, hEff, 'content');
}
