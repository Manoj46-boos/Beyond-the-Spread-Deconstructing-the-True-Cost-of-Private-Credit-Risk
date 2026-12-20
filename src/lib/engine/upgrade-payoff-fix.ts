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

import { PALETTE, rgba, roundRect, setFont, FONT_UI, FONT_DISPLAY, captionSafeY, fitLines } from './theme';
import { clamp01 } from './easing';
import { registerFixed } from './collision';
import { sceneIdlePulse } from './scenes-credit';

export interface DotPayoff {
  gold?: number;
  total?: number;
  label?: string;
  /** F-MG-2: display override for the derived gold bar's badge (e.g. '≈0'). */
  goldDisp?: string;
  /** Reviewer round 2: the bracket label may carry its unit. */
  totalDisp?: string;
  /** U-3 — THE STATEMENT MICRO-VIZ: a payoff may render as a labeled BAR
   *  pair or a single SEGMENTED stack instead of the dot field, when the
   *  beat's own numbers read better as magnitudes (10% vs 5%, 63/37) than
   *  as a dot population. Values are the beat's verbatim figures. */
  kind?: 'dots' | 'bars' | 'stack';
  bars?: Array<{ label: string; v: number; disp?: string }>;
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
  // F-QC-1 (review round 1 — THE 500 DEFAULT LEAKED ONTO SCREEN): the
  // bracket total fell back to a bare 500 when a beat declared bars but no
  // total, so the $9bn+$1.9bn fraud evidence printed "in total 500"
  // (16:50). The total now derives from the beat's own bars when the total
  // is not declared — the bracket can only print data the beat carries.
  const propBars = payoff.kind === 'bars' && payoff.bars ? payoff.bars : null;
  const totalDots = payoff.total
    ?? (propBars ? Math.round(propBars.reduce((a, b) => a + b.v, 0)) : 100);
  const goldN = Math.min(payoff.gold ?? 7, totalDots);
  const label = payoff.label ?? '';
  // F-06 (independent audit — THE DOT STRIP READ AS DECORATION): the default
  // N-of-M payoff rendered ~100 tiny dots in one thin strip with a 26px
  // label — at the feed twin it reads as a dotted rule, not data. Beats that
  // declare no kind now render the DESIGNED segmented stack (two segments,
  // values printed inside their own fills); the dot field survives only for
  // beats that explicitly ask for kind 'dots'.
  // FLW-03 (Visual Systems Review — ONE FACT, ONE ENCODING): the default
  // conversion built a second "in total" bar even when the payoff says
  // ALL of the total (the 26:40 frame printed "5 of 5" + "5" + a tick
  // reading "in total 5" — three encodings of one fact). When gold equals
  // the total, the payoff renders as ONE bar whose badge reads the
  // part-whole fraction; the "in total" bar and the tick's duplicate text
  // retire. The tick mark + drop line survive (the rule stays connected to
  // the chart); its text prints only when totalDisp adds a real unit.
  const allOfTotal = goldN === totalDots && goldN > 0;
  if (!payoff.kind && payoff.bars == null) {
    payoff = {
      ...payoff,
      kind: 'bars',
      bars: allOfTotal
        ? [
            { label: label || 'the few that matter', v: Math.max(1, goldN), disp: payoff.goldDisp },
          ]
        : [
            // F12 (review — THE SLICED EVIDENCE LINE): the default conversion
            // truncated the label at 18 chars — "of 53 defaulting i…" was a
            // hard slice, not a clip. The full label carries; the bar-row
            // draw wraps it (below).
            // F-MG-2: the derived gold bar may carry a display override
            // ('≈0' — a zero-value bar must not print a phantom '1').
            { label: label || 'the few that matter', v: Math.max(1, goldN), disp: payoff.goldDisp },
            // F-QC-2 (review round 1 — THE INFLATED TOTAL): `Math.max(totalDots,
            // goldN + 1)` silently rewrote a declared total upward — the
            // five-question payoff (total 5, gold 5) rendered "5 of 6" / "6" /
            // "in total 5" on the recap statement (26:38). The total bar now
            // prints the DECLARED total, and never less than the gold value.
            { label: 'in total', v: Math.max(totalDots, goldN) },
          ],
    };
  }

  // ── the dot field: scene-space texture (rides the camera like the room) ──
  // L3: pitch floors keep dots legible at every total; the field spans the
  // left 55% of the stage under the statement (design x 190..1140).
  const bandTop = H * 0.585 + 34;
  const bandH = Math.max(72, captionSafeY(H * 0.80, 34) - 64 - bandTop);
  const bandX0 = 190, bandX1 = 1240; // P6: the payoff band widens past the old 1140
  const cols = Math.min(50, Math.max(10, Math.round((bandX1 - bandX0) / 19)));
  const rows = Math.ceil(totalDots / cols);
  const pitchX = (bandX1 - bandX0) / cols;
  const pitchY = Math.min(26, bandH / rows);
  const fieldH = pitchY * rows;
  const fieldY = bandTop;
  const appear = clamp01((t - 1100) / 700);

  if (payoff.kind === 'bars' && payoff.bars && payoff.bars.length > 0) {
    // U-3 — the micro-bar chart: labeled magnitudes on one baseline, the
    // film's own glass-and-gold grammar, rising with the house spring.
    // The bars own the whole payoff band (652..788) — the dot field's label
    // row stands down for chart kinds (the bars carry the figures).
    // UPGRADE-PACK P6 — THE PAYOFF OWNS ITS BAND: the shipped 92px/190px
    // bars rendered as a footnote under a 118px serif statement — the
    // "evidence" the beat exists to show was the frame's weakest mass. The
    // bars now rise to 148px on a 256px column and span the full payoff
    // band (190..1240): the statement's evidence reads as a first-class
    // chart, not a caption decoration.
    const bars = payoff.bars.slice(0, 3);
    const maxV = Math.max(...bars.map((b) => b.v), 1);
    const span = bandX1 - bandX0;
    const slotW = span / bars.length;
    // U-REVIEW F3.2/F9.2 (THE DATA CARRIES THE SCENE): the payoff bars
    // shipped at 256x148 — under 14% of frame height, so the statement's
    // own evidence read as a footnote at feed scale (6:40/14:36/16:50).
    // The bars grow to 356x208 (tops at y536, still clear of the statement
    // sub band) and the value badge prints inside the cap — the data is now
    // the frame's second hero, not a caption ornament.
    // REVIEW FIX (F-28 — THE RULE CROSSES THE BARS): at 208px the bar tops
    // reached y536 — ABOVE the statement's supportive underline rule
    // (y 0.560H = 605), so the gold rule cut through both bar bodies and
    // the "53" badge printed ON the line (rendered 11:30 / 24:00). The
    // bar mass is capped at 119px: tops at y625 clear the rule by 20px,
    // every badge clears it too, and the film's own "the rule lands on
    // the total bar" staging survives intact.
    const barW = Math.min(356, slotW * 0.78);
    const baseYb = 744;
    const barMax = 119;
    ctx.save();
    ctx.strokeStyle = rgba(PALETTE.inkSoft, 0.35);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(bandX0, baseYb);
    ctx.lineTo(bandX1, baseYb);
    ctx.stroke();
    bars.forEach((b, i) => {
      const e = clamp01((t - 1150 - i * 220) / 620);
      if (e <= 0) return;
      const cx = bandX0 + slotW * (i + 0.5);
      const bh0 = Math.max(8, (barMax * b.v) / maxV);
      // U-REVIEW F7.2 (SQUASH + STRETCH ON THE LANDING): the bar grew to
      // height and stopped — no material response. As it reaches full
      // height it now overshoots +12% tall / −8% wide and settles with a
      // squash, the classic land-and-settle the motion grammar uses on
      // every other element. Pure function of e; scrub-safe.
      const land = clamp01((e - 0.7) / 0.3);
      const squash = Math.sin(land * Math.PI);
      const bh = Math.max(8, bh0 * (1 + 0.12 * squash - 0.04 * land)) * e;
      const barWsq = barW * (1 - 0.08 * squash);
      const toneCol = i === 0 ? PALETTE.gold : i === 1 ? PALETTE.up : PALETTE.down;
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = rgba(PALETTE.shadow, 0.35);
      roundRect(ctx, cx - barWsq / 2 - 3, baseYb - bh + 6, barWsq + 6, bh, 8);
      ctx.fill();
      ctx.fillStyle = toneCol;
      roundRect(ctx, cx - barWsq / 2, baseYb - bh, barWsq, bh, 8);
      ctx.fill();
      // the value — on the bar's head for short bars, INSIDE the cap for
      // tall ones (a label above a 148px bar would graze the statement's
      // own underline band at y 632).
      // I3 (this review — BARS THAT DON'T SELF-EXPLAIN): a lone numeral on
      // the gold bar ("5") against a caption quoting percent ("10% requested
      // — 75% fulfilled") mixes units on screen. When the pair is value-vs-
      // total the gold bar prints "5 of 10" — the fraction reads as a
      // fraction, the caption stays the only percentage. (Review Part 2 §9.)
      // UPGRADE P1: "X of Y" is a part-whole statement only when both
      // values are whole counts and X <= Y. Otherwise the badge prints a
      // unit mismatch — "10 of 5" (c1, 0:31) or "9 of 1.9" (c7, 14:36)
      // pairs a count with a $bn figure and reads as a wrong number.
      const whole = (v: number) => Number.isInteger(v) && v >= 1;
      // FLW-03: the part-whole badge also serves the single all-of-total bar
      // ("5 of 5" on one bar — no second bar, no duplicate tick text).
      const partWhole = i === 0 && whole(b.v) && whole(totalDots) && b.v <= totalDots
        && (bars.length === 1 || (bars.length === 2 && bars[1].label === 'in total'));
      // F-MG-2 (review round 1 — UNIT-LESS BADGES): a bare "9" / "1.9" on a
      // bar whose unit story lives only in a sub-label reads as decoration
      // at feed scale. A bar may now declare `disp` — the verbatim figure
      // with its unit ($9bn+, 1.9, 5) — and the badge prints it verbatim.
      const vText = b.disp ?? (partWhole ? `${b.v} of ${bars.length === 2 ? bars[1].v : totalDots}` : String(b.v));
      setFont(ctx, i === 0 && bars.length === 2 ? 30 : 36, 700, FONT_UI);
      ctx.textAlign = 'center';
      if (bh > 110) {
        ctx.fillStyle = i === 0 ? '#1F1600' : '#FFFFFF';
        ctx.fillText(vText, cx, baseYb - bh + 44);
      } else {
        ctx.fillStyle = i === 0 ? PALETTE.goldDisplay : PALETTE.inkSoft;
        ctx.fillText(vText, cx, baseYb - bh - 14);
      }
      // the label — at the reading floor under the baseline
      // F12 (review): long labels centered on the bar's cx ran past the
      // band/frame edges. The label wraps (2 rows max, shrink-then-fit)
      // inside a width clamped to the band's edges — never a slice, never
      // a clip: the evidence line reads IN FULL at the payoff moment.
      // REVIEW FIX (F-06 — THE LABEL ROW RAN INTO THE CAPTION PILL): the
      // 560px wrap cap force-wrapped 40+ char labels to two rows, and the
      // second row (806..836) sat UNDER the 2-row caption pill's top edge
      // (y812) — the pill cut the citation (rendered 24:00). The wrap
      // width opens to 900px (the band's own clearance math still clamps
      // at the frame edges) so these labels hold one row (776..806), and
      // the whole label band is yield-registered below.
      setFont(ctx, 30, 600, FONT_UI);
      ctx.fillStyle = PALETTE.inkFaint;
      const labMaxW = Math.max(160, Math.min(900, (1856 - cx) * 2, (cx - (bandX0 - 24)) * 2));
      fitLines(ctx, String(b.label), labMaxW, 2, 26, 600, FONT_UI, 26).forEach((ln, li) => {
        ctx.fillText(ln, cx, baseYb + 32 + li * 30);
      });
    });
    ctx.restore();
    // BUG-REP (Visual Systems Review — THE HOLD NEVER FREEZES): statement
    // payoff bars landed once and sat still for the rest of a 10-14s hold
    // (the film's most repetitive class — 60-80% of frames measured
    // near-static). The film's own U2 idle-pulse grammar now breathes a
    // hairline gold frame around the payoff band on a 5.2s loop, so every
    // statement hold shows a visible change well inside the market's 3-5s
    // event bar. Pure function of t — scrub-safe.
    // BUG-ST companion: the register + the pulse scope to the DRAWN bars'
    // extent — the old full-band register (190..1250) reached 106px under a
    // statement host's body envelope at 9:20 (hostBody ⇄ payoff-bars,
    // depth 20-60) while the drawn bars end ~1155.
    const lastCx = bandX0 + slotW * (bars.length - 0.5);
    const bandRight = lastCx + barW / 2 + 14;
    const bandDrawnW = bandRight - bandX0;
    // Review round 2: the pulse frame only draws once every bar has landed —
    // mid-build it read as an empty outlined box floating under the statement.
    if (t > 2400) {
      sceneIdlePulse(ctx, { x: bandX0 + bandDrawnW / 2, y: baseYb - barMax / 2 - 17 },
        bandDrawnW, barMax + 34, t, 3);
    }
    registerFixed('payoff-bars', bandX0 - 10, baseYb - barMax - 34, bandDrawnW + 10, baseYb - (baseYb - barMax - 34) + 110);
    // REVIEW FIX (F-09/U-06 — THE LABELLED TICK): the statement's gold rule
    // now carries a tick at the TOTAL bar's centre with a drop line to the
    // bar head and the film's own count printed beside it — the comparison
    // line and the chart are one mechanism, not two overlapping graphics.
    {
      // FLW-03 companion: the tick rides the LAST drawn bar's centre — the
      // single all-of-total bar's centre, not the hard-coded two-bar slot.
      const totalCx = lastCx;
      const tickY = H * 0.560;
      ctx.save();
      ctx.strokeStyle = rgba(PALETTE.gold, 0.9);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(totalCx, tickY - 9);
      ctx.lineTo(totalCx, tickY + 9);
      ctx.stroke();
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(totalCx, tickY + 9);
      ctx.lineTo(totalCx, baseYb - barMax - 6);
      ctx.stroke();
      setFont(ctx, 30, 700, FONT_UI);
      ctx.textAlign = 'left';
      // FLW-03: the tick's text prints only when totalDisp adds a unit the
      // bars don't already carry — the derived "in total N" duplicate retired.
      if (payoff.totalDisp) {
        ctx.fillStyle = PALETTE.goldDisplay;
        ctx.fillText(payoff.totalDisp, totalCx + 12, tickY - 12);
      }
      ctx.restore();
    }
    return;
  }
  if (payoff.kind === 'stack' && payoff.bars && payoff.bars.length >= 2) {
    // U-3 — the segmented stack: one bar, the beat's split (63/37), wiped
    // left→right with the values printed inside their own segments.
    const segs = payoff.bars.slice(0, 3);
    const total2 = segs.reduce((a, s2) => a + s2.v, 0) || 100;
    const span = bandX1 - bandX0;
    const stackY = 690;
    const stackH = 46;
    ctx.save();
    let sx = bandX0;
    segs.forEach((s2, i) => {
      const wSeg = ((bandX1 - bandX0) * s2.v) / total2;
      const e = clamp01((t - 1100 - i * 260) / 620);
      if (e <= 0) return;
      const wDraw = wSeg * e;
      const toneCol = i === 0 ? PALETTE.gold : i === 1 ? PALETTE.up : PALETTE.down;
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = rgba(PALETTE.shadow, 0.35);
      roundRect(ctx, sx - 2, stackY + 5, wDraw + 4, stackH, i === 0 ? 10 : 0);
      ctx.fill();
      ctx.fillStyle = toneCol;
      roundRect(ctx, sx, stackY, wDraw, stackH, i === 0 ? 10 : 0);
      ctx.fill();
      if (e > 0.7) {
        setFont(ctx, 34, 700, FONT_UI);
        const lab = `${Math.round(s2.v)}% · ${s2.label}`;
        const labW = ctx.measureText(lab).width;
        ctx.textAlign = 'left';
        if (labW <= wSeg - 30) {
          // the label fits its segment — ink inside the fill
          ctx.fillStyle = i === 0 ? '#1F1600' : '#FFFFFF';
          ctx.fillText(lab, sx + 18, stackY + stackH / 2 + 12);
        } else {
          // narrow segment: the % rides inside, the name drops below the stack
          ctx.fillStyle = i === 0 ? '#1F1600' : '#FFFFFF';
          ctx.fillText(`${Math.round(s2.v)}%`, sx + 18, stackY + stackH / 2 + 12);
          setFont(ctx, 30, 600, FONT_UI);
          ctx.fillStyle = PALETTE.inkFaint;
          ctx.fillText(s2.label, sx, stackY + stackH + 34);
        }
      }
      sx += wSeg;
    });
    ctx.restore();
    registerFixed('payoff-stack', bandX0 - 10, stackY - 10, span + 20, stackH + 20);
    return;
  }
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
    const right = Math.max(620, Math.min(1850, hostScreen - 40));
    ctx.font = '700 34px Inter, sans-serif';
    const numW = ctx.measureText(String(goldN)).width + 12;
    const lines = fitLines(ctx, label, right - 70 - numW, 2, 34, 700, FONT_UI, 40);
    ctx.textAlign = 'left';
    const y0 = H - 312;
    ctx.fillStyle = PALETTE.goldDeep;
    ctx.fillText(String(goldN), 70, y0);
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
      // A10: the hard 1340 floor parked the column UNDER the host's
      // reaching arm during the reaction push (the "4-row crumb behind the
      // fist"). The column right-aligns 210px clear of the host's screen
      // envelope, capped at 1290 — left of the arm sweep zone, on the band
      // below the rule.
      // V17 panel iterate: the 1290 cap still ellipsized 3-line subs; 1400
  // keeps 90px clear of the grip-arm zone and fits the full text.
  // V17 iterate 2: under a deep push the camera mapped the right-side host
  // to a small screen x, collapsing the slot to the 620 floor and
  // re-ellipsizing the sub. Statement hosts are always right-side; the
  // slot floors at 1250 so three full lines always fit.
  const right = Math.max(1250, Math.min(1400, hostScreen - 210));
      // the column floor is 200px — under the statement camera's full push
      // the host's screen envelope squeezes the gap, so the type drops to
      // the 22px floor across 4 rows rather than ellipsizing mid-word.
      // S12 (Premium Visual Audit): the 26px register shipped UNDER the
      // film's own 28px label floor — the descriptor rose to 30px and the
      // column widens to keep the wrap at 3 rows.
      const colW = Math.max(260, Math.min(420, right - 1010));
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 0.9 * ssp;
      ctx.font = '600 30px Inter, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillStyle = PALETTE.inkSoft;
      // A10 (panel round 2): the sub sat at 0.585H+40 — the dot field's own
      // label row prints in the same band and the earlier move put TEXT ON
      // TEXT. The sub rises to just below statement line 2 (0.535H), above
      // the whole payoff band; 2 rows max.
      // F09 (V17 panel): 2 lines at colW ellipsized the certified
      // question subs ("…receive · ho"). Three lines at the same register
      // fit the full text (the block bottoms at ~733, clear of the pill).
      const sLines = fitLines(ctx, sub, colW + 240, 3, 30, 600, FONT_UI, 34);
      const sy0 = H * 0.535 + 10;
      sLines.forEach((ln, li) => ctx.fillText(ln, right, sy0 + li * 30));
      const sw = Math.max(...sLines.map((ln) => ctx.measureText(ln).width));
      ctx.fillStyle = rgba(PALETTE.gold, 0.75);
      roundRect(ctx, right - sw, sy0 + sLines.length * 30 + 4, Math.min(72, sw), 5, 2.5);
      ctx.fill();
      registerFixed('bigText:sub', right - sw - 8, sy0 - 30, sw + 16, 40 + (sLines.length - 1) * 30);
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
  // A10: same clearance as the payoff path — 210px off the host envelope,
  // capped at 1290 so the sub never sits under the grip arm.
  // V17 panel iterate: the 1290 cap still ellipsized 3-line subs; 1400
  // keeps 90px clear of the grip-arm zone and fits the full text.
  // V17 iterate 2: under a deep push the camera mapped the right-side host
  // to a small screen x, collapsing the slot to the 620 floor and
  // re-ellipsizing the sub. Statement hosts are always right-side; the
  // slot floors at 1250 so three full lines always fit.
  const right = Math.max(1250, Math.min(1400, hostScreen - 210));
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
