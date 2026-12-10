/**
 * MIDNIGHT VAULT — the private-credit film's bespoke scenes.
 *
 * Every drawer follows the house contract: paint the room (bg()), plate the
 * family architecture, draw the content with the theme's glass/gold grammar,
 * declare the on-screen headline (caption dedup), and stay a pure function
 * of (t, camState) — scrub-deterministic.
 */

import { SceneCtx, declareOnScreenHeadline, reactionAt } from './scene-context';
import {
  PALETTE, rgba, roundRect, card, chip, chipWidth, setFont, fitText, FONT_UI, FONT_DISPLAY,
  glowBlob, mixHex, TONE, scenePlate, paintBg, setRoomLook, chapterFamily, roomInk, LINE_WEIGHTS,
  captionSafeY, fitLines, valuePlaneFor,
} from './theme';
import {
  clamp01, easeOutCubic, easeInOutSine, easeOutBack, springTo, hash01, hashStr, stagger,
  window4, landPulse, fmtCountUp,
} from './easing';
import { Stickman, POSES, walkIn, accentPulse, nodPulse, blendPose } from './stickman';
import { drawStickmanV2, talkAt } from './stickman-v2';
import { subjectHalo, floatCoins, drawK3D, camState } from './effects';
import { sceneTitle, statCard, wrapText } from './charts';
import { registerRect, declareHostContact } from './collision';
import { frameContext } from './composition';
// Visual Quality Review (U4): the checklist question beats' worked example.
import { drawWorkedExample } from './upgrade-checklist-example';

// ── shared scene prologue ────────────────────────────────────────────────────

type Tone = 'up' | 'down' | 'gold' | 'neutral';

/** Paint the room + the family architecture plate. */
function bg(g: SceneCtx, tone: Tone = 'neutral', lab = false): void {
  setRoomLook(lab ? 'lab' : 'studio');
  paintBg(g.ctx, g.W, g.H, g.t, g.chapterTone ?? tone);
  scenePlate(g.ctx, g.W, g.H, tone, 0.95, chapterFamily(g.chapterIdx) ?? null);
}

/** The scene's serif headline (top-left, rotating gold accent). */
function headline(g: SceneCtx, text: string, x = 110, y = 190, maxW = 1500): void {
  sceneTitle(g.ctx, text, x, y, clamp01(g.t / 420), maxW);
  declareOnScreenHeadline(text);
}

/** PART-3 R2 (F-01): keep a design-space x ON the frame under the current
 *  camera. Returns x adjusted so the point `x ± margin` stays inside the
 *  screen-space safe band — the same compensation sceneTitle now applies,
 *  shared by scene-level figures and chips (the letterReveal host was half
 *  off the right edge under the chapter push; the distribution note chip
 *  lost its first word). Pure function of camState. */
function keepOnScreenX(x: number, margin: number): number {
  const camS = camState.scale || 1;
  const camDX = camState.dx || 0;
  const leftScreen = 960 + camDX + (x - margin - 960) * camS;
  const rightScreen = 960 + camDX + (x + margin - 960) * camS;
  let adj = 0;
  if (leftScreen < 48) adj = (48 - leftScreen) / camS;
  else if (rightScreen > 1920 - 48) adj = (1920 - 48 - rightScreen) / camS;
  return x + adj;
}

/**
 * PART-3 R3 (F-03 seam payloads) — the two scene-side payload events.
 * Every scene group carries a deterministic g.seamEvent ('host' | 'rule' |
 * 'pulse'); data scenes call these helpers with their hero geometry so a
 * 12s-cap re-split lands CONTENT, not a camera-only reframe:
 *   - seamRule: an annotation rule wipes on under the hero numeral
 *   - seamPulse: a one-beat gold ring breathes on the hero's anchor
 * Both are pure functions of g.t, land inside 600ms, and never repeat
 * within a group.
 */
function seamRule(g: SceneCtx, x: number, y: number, w: number): void {
  if (g.seamEvent !== 'rule') return;
  const p = clamp01(g.t / 560);
  if (p <= 0 || p >= 1) return;
  const ctx = g.ctx;
  ctx.save();
  ctx.globalAlpha = 0.75 * p;
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w * easeOutCubic(p), y);
  ctx.stroke();
  ctx.restore();
}
function seamPulse(g: SceneCtx, cx: number, cy: number, r: number): void {
  if (g.seamEvent !== 'pulse') return;
  const p = clamp01(g.t / 560);
  if (p <= 0 || p >= 1) return;
  const ctx = g.ctx;
  ctx.save();
  ctx.globalAlpha = 0.5 * (1 - p);
  ctx.strokeStyle = PALETTE.goldDisplay;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, r * (0.7 + 0.5 * easeOutCubic(p)), 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/** A soft glass footnote chip, bottom-left. F-21 (V15): 26 → 28px floor. */
function noteChip(g: SceneCtx, text: string, y = captionSafeY(972, 30), tone: string | null = null): void {
  if (!text) return;
  const ctx = g.ctx;
  // PART-3 R2 (F-01): the chip is reading text — camera-compensated x so
  // its first word never clips off the left edge under the hero pushes.
  const x = keepOnScreenX(110, 90);
  // F-20 (R0 — THE CHIP AT THE HEELS): when the run's slot host stands on
  // the left, the chip lane (y 972 band, x 110..) intersects his feet band
  // (ground 756 + shadow at the camera lift). The chip shifts to the
  // right of the host's envelope; with no host it stays at the margin.
  const slotN = (g.beat.scene as { hostSlot?: string; hostX?: number; hostRig?: number }).hostSlot ?? null;
  const hostXN = (g.beat.scene as { hostX?: number }).hostX ?? (slotN === 'left' ? 230 : null);
  const hostRigN = (g.beat.scene as { hostRig?: number }).hostRig ?? 1.5;
  const chipX = slotN === 'left' && hostXN != null
    ? Math.min(keepOnScreenX(hostXN + 110 * hostRigN + 40, 200), 1920 - 220)
    : x;
  setFont(ctx, 28, 600, FONT_UI);
  const tw = ctx.measureText(text).width;
  ctx.save();
  ctx.globalAlpha = 0.85 * clamp01(g.t / 380);
  ctx.fillStyle = rgba(PALETTE.shadow, 0.55);
  roundRect(ctx, chipX - 16, y - 26, tw + 44, 42, 21);
  ctx.fill();
  ctx.strokeStyle = rgba(tone ?? PALETTE.cardBorder, 0.8);
  ctx.lineWidth = 2;
  roundRect(ctx, chipX - 16, y - 26, tw + 44, 42, 21);
  ctx.stroke();
  ctx.fillStyle = rgba(PALETTE.inkFaint, 0.95);
  ctx.textAlign = 'left';
  ctx.fillText(text, chipX + 6, y + 2);
  // F-14 (audit): the source tag never registered itself — the caption
  // pill's own yield system (U15) could not see it, so on letterReveal
  // frames the tag and the pill top sat ~14px apart in the same x range
  // (the crowded bottom-left band). Registered as content, the pill now
  // slides to its nearest clear position by its own rule.
  registerRect('note-chip', chipX - 16, y - 26, tw + 44, 42, 'content');
  ctx.restore();
}

/** Count-up easing for numeric reveals. */
function countUp(target: number, p: number, decimals = 0, prefix = '', suffix = ''): string {
  return fmtCountUp(target, clamp01(p / 0.5), { decimals, prefix, suffix });
}

// MARKET VISUAL REVIEW U7 (THE HERO SWEEP): the film's hero masses (the
// letter, the chart board) carry a slow gold sheen that sweeps them every
// ~5.2s — the eye always has a landing spot on the frame's most valuable
// object, the "at least one continuous animation alive" motion floor.
function sheenSweep(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number, t: number, period = 5200,
): void {
  const p = (t % period) / period;
  if (p > 0.25) return; // the sweep runs in the first quarter of its period
  const u = p / 0.25;
  const sx = x - w * 0.5 + w * 2.0 * u;
  const g = ctx.createLinearGradient(sx - 70, y, sx + 70, y + h);
  g.addColorStop(0, 'rgba(233, 196, 106, 0)');
  g.addColorStop(0.5, 'rgba(233, 196, 106, 0.11)');
  g.addColorStop(1, 'rgba(233, 196, 106, 0)');
  ctx.save();
  ctx.beginPath();
  roundRect(ctx, x, y, w, h, 14);
  ctx.clip();
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

// ── THE HOST — the marble banker on his stage ────────────────────────────────

export function hostScene(g: SceneCtx): void {
  bg(g, 'neutral');
  const { ctx, W, H, t, s } = g;
  const stance = (s.stance as string) ?? 'left';
  const hx = stance === 'center' ? 960 : 430;
  // U17b: the ground lifts 772 → 756 — the 2.4 rig's feet band must clear
  // the caption zone (800) with the camera envelope; the guard flagged the
  // 772 ground at 11px depth on the c2 host.
  const groundY = 756;
  // U17 (Market Visual Review defect #9 — FEED-PROOF HOST) + §4.4.1 —
  // THE MID-RUN REFRAME: the rig rises 2.0 → 2.4 so the face clears the
  // ~90px readable band at 1080p (≈15px at the 320 twin), and the camera
  // DISTANCE alternates on the run clock — every ~12s re-split group
  // restages the figure (2.4 ↔ 2.15), the report's "change camera
  // distance" reset. Deterministic in sceneT — scrub-safe.
  const rig = Math.floor(g.sceneT / 12000) % 2 === 1 ? 2.15 : 2.4;
  const seed = 11;

  // the entrance — MARKET VISUAL REVIEW C4 (NARRATION PACING): the walk
  // ran the first 1.5s while the beat's dense line already delivered —
  // "a presenter cannot pace continuously and sound authoritative" (the
  // 8:51 burst showed a full stride cycle through the PIK line). The walk
  // compresses to 1.0s — a brisk, purposeful entrance that PLANTS on the
  // mark before the sentence settles; the object/gate windows follow.
  const WALK_MS = 1000;
  const entrance = walkIn(t, hx - 330, hx, WALK_MS,
    Stickman.poseAt(Math.max(0, t - WALK_MS), { gesture: 'idle', speaking: false, seed }), rig, seed);
  const x = entrance.walking ? entrance.x : hx;

  // U18 (Market Visual Review defect #1 + §4.2.1 — EVERY HOST BEAT GETS AN
  // OBJECT): the engine ships the full contact vocabulary; the host scene
  // never called it — the figure gestured into an empty room. Two object
  // classes now, derived deterministically from the beat's own data:
  //   • a numeral in the beat's quote → a held STAT CARD carrying that
  //     number (the beat's own value, revealed by a progressive 600ms
  //     wipe + count-up), the near hand GRIPPING its edge;
  //   • no numeral → the near hand BRACES on a glass console edge
  //     (lean/touch contact on a card edge, the report's fourth verb).
  // The 320 twin now always has a second mass beside the figure.
  // U-06 (F-11): EVERY host beat presents its own words. The serif quote
  // column existed but no script beat ever passed s.quote — 13+ host beats
  // rendered as figure + board only, 60–70% empty frame. When the beat
  // carries no explicit quote, the beat's own first sentence becomes the
  // pull-quote (the standard presenter-over-key-line shot).
  const quote = (s.quote as string | undefined)
    ?? g.beat.vo.split(/(?<=[.!?])\s/)[0];
  const numMatch = quote ? quote.match(/\$?\d[\d.,]*\s?(?:%|T|bn|billion|million|bps|x)?/i) : null;
  const numeral = numMatch ? numMatch[0].trim() : '';
  const hasObject = !entrance.walking && (t > WALK_MS);
  const objCx = hx + 230; // the object plane, right of the figure
  const cardCy = groundY - 312;
  const gripX = objCx - 105, gripY = cardCy + 46;
  // MARKET VISUAL REVIEW A1 (100-judge panel — HANDS ON THE INFORMATION):
  // the no-numeral console was an EMPTY 250×34 glass bar with a gold dash —
  // "a blank glass slab, a UI widget glued to the hand" — and it sat 293px
  // from the 2.4-rig shoulder against a 268px reach, so the palm clipped to
  // 94% and HOVERED beside it. The console is now a desk chart board at
  // figure scale (260×150) carrying the brand's spread-gate motif — gold
  // tab, THE SPREAD label, a rising sparkline with the gate dip, endpoint
  // dot — drawn BEFORE the figure so the palm rests ON its top face, and
  // the touch point moved to (hx+170, top face): 230px from the shoulder,
  // inside the 268px envelope, elbow bent, contact shadow sealing it.
  // F10/U7 (audit R4 — THE NATURAL BRACE): the board moves to the certified
  // held-object offset (+230, the same plane the held stat card uses — its
  // old +90 left edge sat BEHIND the 2.4-rig body band, which is what forced
  // the shoulder-line grip and the label-plating fist). The contact target
  // becomes the board's LEFT EDGE at chest height — below the shoulder
  // line, inside natural reach (239px vs 253px), elbow down, label clear.
  const consoleX = hx + 230;
  const consoleY = groundY - 268;
  const consoleW = 260, consoleH = 150;
  // THE PLANE LAW (the A1 render's root cause): the figure shifts by
  // camState × 0.4 (parallax) while scene-static objects do NOT — the
  // solved hand falls behind its target by camState × 0.6 the moment the
  // camera drifts. Every object the host touches rides the figure's OWN
  // plane: the board translates by (pax, pay) and the contact target aims
  // at the SHIFTED position. (The end screen already obeyed this — its
  // card and host share the 0.45 plane; that grip is the reference.)
  const pax = camState.dx * 0.4, pay = camState.dy * 0.4;

  // the halo + the figure
  subjectHalo(ctx, x, groundY - 170 * rig, 300 * rig, 0.85);
  // U-04 (audit F-05 — THE BOARD MONOCULTURE): every no-numeral host beat
  // shipped the same gate-dip board — fourteen consecutive-look frames
  // across ~2.5 minutes ("a presenter cannot name his chapter from these
  // frames"). The board rotates through THREE contents keyed to the
  // chapter's own subject (deterministic, scrub-safe): the gate-dip board
  // for market chapters, a PIK accrual board for the covenant chapters,
  // and a default-mix board for the risk chapters.
  const chIdxB = frameContext().chapterIdx ?? 0;
  const boardKind = chIdxB === 5 || chIdxB === 6 ? 'pik' : chIdxB === 3 || chIdxB === 7 ? 'mix' : 'gate';
  // U-04 (per-chapter stance): with no declared gesture, the presenter's
  // rest attitude follows the chapter — the covenant chapters lean IN
  // (the material is cautionary), the risk chapters stand serious.
  const stanceGesture = (s.gesture as string) ?? (boardKind === 'pik' ? 'leanIn' : boardKind === 'mix' ? 'serious' : 'idle');
  const talking = g.speaking;
  const talkEnv = talking ? talkAt(g.beatT, g.wordTimes) : 0;
  const pose = entrance.walking
    ? entrance.pose
    : Stickman.poseAt(t, {
        gesture: stanceGesture,
        speaking: talking && !hasObject, // the object owns the near hand
        seed,
        sentenceId: g.sentenceId,
        prevSentenceId: g.prevSentenceId,
        sentenceT: g.sentenceT,
        wordTimes: g.gWordTimes,
        words: g.wordTexts,
        pointBias: stance === 'center' ? 'right' : 'right',
      });
  const acc = talking ? accentPulse(g.beatT, g.wordTimes, g.wordTexts) : 0;
  // U19 (Market Visual Review §4.4.5 — REACTION CLOSE-UPS AT THE REVEALS):
  // the reaction envelope keys the face scale — at the film's reveal beats
  // (the REACTIONS registry) the face pushes to the 1.3 register while the
  // camera pushes; the reveal frames become character frames.
  const rP = reactionAt(g.beat.scene.sceneKey, g.t, g.d);
  // MARKET REVIEW A1 — THE DESK CHART BOARD (no-numeral beats): drawn
  // BEFORE the figure so the bracing palm renders ON its top face. The
  // board carries the brand's spread-gate story — a rising gold sparkline
  // that dips at the gate and recovers — so the host presents real
  // information at figure scale instead of an empty slab.
  if (hasObject && !numeral) {
    const op = clamp01((t - WALK_MS) / 620);
    ctx.save();
    ctx.translate(pax, pay); // the figure's parallax plane — hand and board travel together
    ctx.globalAlpha = op * 0.95;
    // the lit glass plate (one-light shadow + gold under-edge, house card)
    ctx.fillStyle = rgba(PALETTE.shadow, 0.5);
    roundRect(ctx, consoleX - 6, consoleY + 10, consoleW, consoleH, 16);
    ctx.fill();
    ctx.fillStyle = rgba(PALETTE.gold, 0.30);
    roundRect(ctx, consoleX - 3, consoleY - 3, consoleW + 6, consoleH + 6, 17);
    ctx.fill();
    ctx.fillStyle = rgba(PALETTE.card, 0.96);
    roundRect(ctx, consoleX, consoleY, consoleW, consoleH, 16);
    ctx.fill();
    ctx.strokeStyle = rgba(PALETTE.cardBorder, 1);
    ctx.lineWidth = 2.5;
    roundRect(ctx, consoleX, consoleY, consoleW, consoleH, 16);
    ctx.stroke();
    // the gold tab + the brand label
    ctx.fillStyle = PALETTE.gold;
    roundRect(ctx, consoleX + 18, consoleY + 16, 56, 6, 3);
    ctx.fill();
    setFont(ctx, 21, 700, FONT_UI);
    ctx.textAlign = 'left';
    // F-06: goldDeep on the navy board card measured ~2.3:1 — the smallest
    // text in the film now rides goldDisplay (~7:1 on #22335B).
    ctx.fillStyle = PALETTE.goldDisplay;
    ctx.fillText(boardKind === 'pik' ? 'PIK ACCRUAL' : boardKind === 'mix' ? 'DEFAULT MIX' : 'THE SPREAD', consoleX + 18, consoleY + 46);
    // the chart plane — hairline baseline + the gate-dip sparkline
    const baseY = consoleY + consoleH - 22;
    ctx.strokeStyle = rgba(PALETTE.inkSoft, 0.35);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(consoleX + 20, baseY);
    ctx.lineTo(consoleX + consoleW - 20, baseY);
    ctx.stroke();
    // U-04: the board's own data — accrual knee (PIK chapters), mini-bars
    // (risk chapters) or the gate dip (market chapters)
    const vals = boardKind === 'pik'
      ? [0.10, 0.16, 0.26, 0.40, 0.58, 0.74, 0.88, 0.96, 1.0] // the accrual knee
      : [0.30, 0.40, 0.50, 0.62, 0.44, 0.36, 0.55, 0.72, 0.88]; // rise, GATE dip, recover
    const px0 = consoleX + 22, px1 = consoleX + consoleW - 24;
    const pyTop = consoleY + 58, pyBase = baseY - 8;
    // MARKET VISUAL REVIEW U7 (THE HAND-DRAWN CHART): the sparkline no
    // longer prints whole — it DRAWS ON over 900ms, a gold pen tip riding
    // the reveal edge: the host visibly sketches his own gate-dip curve
    // (the report's hand-annotated-chart beat, from the existing draw
    // path). After the draw completes the endpoint dot holds the edge.
    // the draw-on clock starts as the board lands (WALK_MS=1000 entrance
    // + the 620ms board fade): the pen sketches while the board is still
    // materialising — visible from the first frame the object exists.
    const drawP = clamp01((t - 1200) / 900);
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    let epX = px0, epY = pyBase - (pyBase - pyTop) * vals[0];
    const segF = drawP * (vals.length - 1);
    const segI = Math.min(vals.length - 2, Math.floor(segF));
    const segU = segF - segI;
    vals.forEach((v, i) => {
      const px = px0 + ((px1 - px0) * i) / (vals.length - 1);
      const py = pyBase - (pyBase - pyTop) * v; // MARKET REVIEW A1: v=high draws HIGH (the rise), the dip at the gate
      if (i === 0) ctx.moveTo(px, py);
      else if (i <= segI) ctx.lineTo(px, py);
      epX = px; epY = py;
    });
    if (drawP > 0 && segI < vals.length - 1) {
      const vA = vals[segI], vB = vals[segI + 1];
      const pxA = px0 + ((px1 - px0) * segI) / (vals.length - 1);
      const pxB = px0 + ((px1 - px0) * (segI + 1)) / (vals.length - 1);
      epX = pxA + (pxB - pxA) * segU;
      epY = pyBase - (pyBase - pyTop) * (vA + (vB - vA) * segU);
      ctx.lineTo(epX, epY);
    }
    ctx.stroke();
    // the pen tip — the chart's live, drawing edge
    if (drawP > 0) {
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.arc(epX, epY, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(epX, epY, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
    // U-04 mix variant: three mini-bars (senior recoveries gold, junior
    // teal, equity red) drawing up in sequence — the board's own story
    if (boardKind === 'mix') {
      const bars: Array<[number, string]> = [[0.62, PALETTE.gold], [0.34, PALETTE.up], [0.12, PALETTE.down]];
      const bw2 = 44;
      bars.forEach(([v, col], i) => {
        const bx2 = px0 + 26 + i * ((px1 - px0 - 40) / 3);
        const bh2 = (pyBase - pyTop) * v * drawP;
        ctx.fillStyle = col;
        roundRect(ctx, bx2, pyBase - bh2, bw2, bh2, 6);
        ctx.fill();
      });
    }
    // U-04 PIK variant: the flat cash line the accrual curve diverges from
    if (boardKind === 'pik') {
      ctx.strokeStyle = rgba(PALETTE.up, 0.75);
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 7]);
      ctx.beginPath();
      ctx.moveTo(px0, pyBase - (pyBase - pyTop) * 0.22);
      ctx.lineTo(px0 + (px1 - px0) * Math.max(drawP, 0.001), pyBase - (pyBase - pyTop) * 0.22);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
    sheenSweep(ctx, consoleX + pax, consoleY + pay, consoleW, consoleH, t + 2200);
    registerRect('host-object', consoleX + pax, consoleY + pay, consoleW, consoleH, 'content');
  }
  drawStickmanV2(ctx, x, groundY, rig, t, {
    pose,
    alpha: clamp01(t / 260),
    look: stance === 'center' ? 0.15 : 0.75,
    // U-01: the board/card the host grips sits at chest height — a slight
    // down-gaze at the held object instead of a stare-ahead
    gazeY: hasObject ? 0.22 : 0.05,
    scarf: true,
    talk: hasObject ? talkEnv * 0.6 : talkEnv,
    wordTimes: g.wordTimes,
    wordTexts: g.wordTexts,
    beatT: g.beatT,
    faceScale: 1.12 + 0.18 * rP,
    hostBody: true,
    parallax: true,
    subject: true,
    figureTag: 'host',
    nod: talking ? nodPulse(g.beatT, g.wordTimes) : 0,
    smear: acc,
    walkPhase: entrance.walking ? entrance.phase : undefined,
    contact: hasObject
      ? (numeral
          ? { x: gripX + pax, y: gripY + pay, hand: 'fist' } // the grip verb: fist glyph wraps the card edge (card rides the figure's plane)
          : { x: consoleX + pax + 16, y: groundY - 160 + pay, hand: 'fist' }) // F07/U7: the wrist solves AT the board's edge (the point pull-back parked the palm behind it — the brace read as a float)
      : undefined,
  }, seed);
  if (hasObject) declareHostContact('host-object');
  // F-07 (R0 — THE FLOATING CONSOLE): the brace's visible mass. The solved
  // arm stopped at the board's edge but the palm hid behind the rim, so the
  // board read as parked next to the figure. A vertical palm knob draws ON
  // the edge AFTER the figure — the board is held, not adjacent.
  if (hasObject && !numeral) {
    const op2 = clamp01((t - WALK_MS) / 620);
    ctx.save();
    ctx.globalAlpha = op2;
    ctx.translate(consoleX + pax + 2, groundY - 160 + pay);
    ctx.fillStyle = PALETTE.white;
    ctx.beginPath();
    ctx.ellipse(0, 0, 13, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(31,41,66,0.9)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
  }

  // THE OBJECT — held stat card or braced console (drawn after the figure
  // so the held card rides IN FRONT of the gripping hand).
  if (hasObject) {
    const op = clamp01((t - WALK_MS) / 620);
    if (numeral) {
      // the held stat card — the beat's own number on a glass plate
      ctx.save();
      ctx.globalAlpha = op;
      ctx.translate(objCx + pax, cardCy + pay); // the figure's parallax plane (A1 plane law)
      ctx.rotate(-0.024);
      // progressive draw: the card WIPES left→right over 600ms (the
      // number is drawn on, never popped — §4.4.4)
      ctx.beginPath();
      ctx.rect(-130, -84, 260 * easeOutCubic(op), 168);
      ctx.clip();
      ctx.fillStyle = rgba(PALETTE.shadow, 0.55);
      roundRect(ctx, -122, -70, 244, 148, 16);
      ctx.fill();
      // U18b: the held card is a LIT glass plate — the house card fill one
      // glow step up, gold-tabbed, border committed. It must survive the
      // 320 twin as a shape (the report's dark-on-dark law, applied to the
      // host's own prop).
      ctx.fillStyle = rgba(PALETTE.gold, 0.30);
      roundRect(ctx, -129, -81, 246, 150, 17);
      ctx.fill();
      ctx.fillStyle = rgba(PALETTE.card, 0.97);
      roundRect(ctx, -126, -78, 244, 148, 16);
      ctx.fill();
      ctx.strokeStyle = rgba(PALETTE.cardBorder, 1);
      ctx.lineWidth = 2.5;
      roundRect(ctx, -126, -78, 244, 148, 16);
      ctx.stroke();
      ctx.fillStyle = PALETTE.gold;
      roundRect(ctx, -98, -52, 64, 6, 3);
      ctx.fill();
      // the numeral — counted when it is a plain number (progressive),
      // wiped when it is a compound ($1.9bn)
      const numParse = numeral.match(/^(\$?)(\d[\d.,]*)(\s?[%Tbn]*)$/i);
      setFont(ctx, 64, 700, FONT_DISPLAY);
      ctx.textAlign = 'left';
      ctx.fillStyle = PALETTE.goldDisplay;
      if (numParse) {
        const val = parseFloat(numParse[2].replace(/,/g, ''));
        const decimals = (numParse[2].split('.')[1] ?? '').length;
        const shown = val <= 1000
          ? fmtCountUp(val, op, { decimals, prefix: numParse[1], suffix: numParse[3].toUpperCase() })
          : numeral;
        ctx.fillText(shown, -98, 22);
      } else {
        ctx.fillText(numeral, -98, 22);
      }
      ctx.restore();
      registerRect('host-object', objCx + pax - 130, cardCy + pay - 84, 260, 168, 'content');
    }
    // MARKET REVIEW A1: the no-numeral console drew here as an EMPTY
    // 250×34 glass bar (a UI-widget slab the palm hovered beside). It is
    // retired — the desk chart board above (drawn before the figure, palm
    // ON its top face, gate-dip sparkline at figure scale) is the object.
  }

  // the host's line — the serif pull-quote column
  if (quote) {
    const center = stance === 'center';
    const qx = center ? 110 : 860, qy = center ? 300 : 330, qw = center ? 640 : 940;
    ctx.save();
    ctx.globalAlpha = clamp01((t - 500) / 500);
    setFont(ctx, 54, 700, FONT_DISPLAY);
    // F-11: the quote used to slice at 4 lines silently — a 5-line quote lost
    // its ending mid-sentence. Shrink to fit, ellipsize only as the last resort.
    const lines = fitLines(ctx, quote, qw, 4, 54, 700, FONT_DISPLAY, 72);
    ctx.fillStyle = roomInk().ink;
    lines.forEach((ln, i) => {
      ctx.fillText(ln, qx, qy + i * 72);
    });
    ctx.fillStyle = PALETTE.gold;
    roundRect(ctx, qx, qy - 44, 86, 7, 3.5);
    ctx.fill();
    ctx.restore();
    declareOnScreenHeadline(quote);
  }
  const note = (s.note as string) ?? '';
  if (note) noteChip(g, note);
}

// ── THE LETTER — the BCRED gate cold open ────────────────────────────────────

export function letterRevealScene(g: SceneCtx): void {
  bg(g, 'gold');
  const { ctx, W, H, t, s } = g;
  const mode = (s.mode as string) ?? 'gate';

  // MARKET VISUAL REVIEW U8 (REBUILD THE FIRST 30 SECONDS AROUND THE FACE):
  // the film opened on a static letter — "the character's face is the only
  // element that can carry an emotional hook, and it is currently hidden
  // behind a static letter for the film's first impression". The gate beat
  // now OPENS on the reaction close-up: the host's face at 2.6 scale, the
  // shock key (sclera eyes, full recoil) gasping at the letter's two
  // numbers, easing into the think key at ~800ms — a face with emotion
  // inside the first two seconds. At 1500ms the face releases and the
  // letter CRASHES in underneath it; the host's hand then physically
  // LIFTS the card's corner at 2050ms (the reveal is touched, not shown).
  // The distribution beat (second letter) keeps the fast pop — the face
  // has already registered.
  if (mode === 'gate') {
    // PART-3 R5 (F-10 / U-5 — THE COLD-OPEN TWO-SHOT): the rig-10.2 "close-up"
    // filled ≥40% of the frame with the head AND cropped the bowler's crown
    // at y=0, with the room-rail chips stamped over it (the first two seconds
    // of the film rendered uncanny and broken). The hook is rebuilt as a
    // TWO-SHOT: the banker at rig 3.0 on the right third — nothing crops,
    // the rail chips clear his head by 160px — holding the SHOCK key for the
    // full gasp window (no early think-blend; the gasp reads as a gasp),
    // the letter crashes in beside him at 1500ms, and at 2050ms his near
    // arm FIST-GRIPS the letter's right edge (a real arm from a real
    // shoulder — the disembodied lifting tube is retired). The block draws
    // AFTER the letter below, so the grip hand wraps the paper's edge.
    // Benchmarks: hook motion + face + number inside 2s (30s-slope guides);
    // no crop/no overprint (frame-retention rubric F-10).
  }

  // the letter — a paper card on the dark desk
  const lw = 600, lh = 510;
  // PART-3 R5: the letter's home depends on the staging — gate mode moves
  // it to the CENTER (between the left numeral column and the right host),
  // distribution keeps the original left placement.
  const letterCx = mode === 'gate' ? W * 0.60 : W * 0.30;
  // U6/U8: the letter bottoms at ~730 — clear of the 742 two-row pill
  // top — and the card REGISTERS so the guard owns it (it drew un-
  // registered before: the pill could plate its bottom edge unseen).
  const lx = letterCx - lw / 2, ly = H * 0.44 - lh / 2;
  // U8: the gate-mode letter crashes AFTER the face registers (1500ms);
  // distribution keeps the fast 120ms pop.
  const popAt = mode === 'gate' ? 700 : 120; // U-06 hook ladder: the letter crashes inside the first second
  const pop = springTo(0, 1, Math.min(Math.max(t - popAt, 0), 620), mode === 'gate' ? 190 : 170, 21);
  // U8 + U7 (THE LETTERS STACK INTO THE GATE): at 2050ms the host's hand
  // enters from the desk edge, grips the card's bottom-right corner and
  // physically LIFTS it -1.3° (spring overshoot, held) — the reveal is
  // handled like an exhibit, not projected.
  const liftK = mode === 'gate'
    ? springTo(0, 1, Math.min(Math.max(t - 2050, 0), 560), 150, 13)
    : 0;
  // registered only while the card is actually drawn — the guard must
  // not pair an invisible card against the opening close-up's head bands
  if (pop > 0.01) registerRect('letter-card', lx, ly, lw, lh, 'content');
  // U8: the gate-mode card is INVISIBLE until its crash (1500ms) — the
  // pop used to scale an always-drawn card, which kept the letter printed
  // over the opening face. Distribution keeps the fast fade.
  const cardA = mode === 'gate' ? clamp01((t - popAt) / 240) : 1;
  if (cardA > 0.01) {
  ctx.save();
  // PART-3 R5: the lift pivots around the GRIPPED right edge (the fist is
  // the hinge), not the old bottom-right corner.
  ctx.translate(lx + lw - 30, ly + lh * 0.42);
  ctx.rotate(-0.022 * liftK);
  ctx.translate(-(lx + lw - 30), -(ly + lh * 0.42));
  ctx.save();
  ctx.translate(letterCx, H * 0.485);
  ctx.scale(0.9 + 0.1 * pop, 0.9 + 0.1 * pop);
  ctx.rotate(-0.012);
  ctx.translate(-letterCx, -H * 0.485);
  if (cardA < 1) ctx.globalAlpha = cardA;
  // paper — warm ivory, one-light shadow
  ctx.fillStyle = rgba(PALETTE.shadow, 0.5);
  roundRect(ctx, lx - 8, ly + 14, lw, lh, 14);
  ctx.fill();
  const paper = ctx.createLinearGradient(0, ly, 0, ly + lh);
  paper.addColorStop(0, '#F7F3E8');
  paper.addColorStop(1, '#EDE7D6');
  ctx.fillStyle = paper;
  roundRect(ctx, lx, ly, lw, lh, 14);
  ctx.fill();
  ctx.strokeStyle = rgba('#B9AE8E', 0.8);
  ctx.lineWidth = 2;
  roundRect(ctx, lx, ly, lw, lh, 14);
  ctx.stroke();
  sheenSweep(ctx, lx, ly, lw, lh, t + 2600);
  // the letterhead
  setFont(ctx, 30, 700, FONT_UI);
  ctx.fillStyle = '#3A3D33';
  ctx.textAlign = 'left';
  ctx.fillText('BCRED · INVESTOR LETTER', lx + 48, ly + 84);
  setFont(ctx, 24, 400, FONT_UI);
  ctx.fillStyle = '#6E6E5E';
  ctx.fillText(String(s.cap ?? 'fund disclosure'), lx + 48, ly + 126);
  ctx.strokeStyle = rgba('#3A3D33', 0.35);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(lx + 48, ly + 152);
  ctx.lineTo(lx + lw - 48, ly + 152);
  ctx.stroke();
  // the highlighted disclosure lines
  const rows: Array<[string, string]> =
    mode === 'distribution'
      ? [['9.2% annualized', 'distribution rate · Class I shares'], ['paid while', 'the gate held at 5%']]
      // F8 (Visual Quality Review): the '~' at 44px Fraunces rendered
      // dash-like at feed scale — read as a negative number. The word form
      // removes the ambiguity entirely.
      : [['June 2026', ''], ['about 10% of shares', 'redemption requests received'], ['5.0% repurchase', 'the fund agreed to return']];
  let ry = ly + 208;
  rows.forEach(([big, sub], i) => {
    // U7 (THE LETTERS STACK INTO THE GATE): each disclosure row is a
    // paper STRIP that drops onto the pile with a landing spring — the
    // earlier rows compress 4px under each later landing, so the letter
    // visibly BUILDS instead of fading in. Rows ride the gate-mode clock
    // (1750ms, after the letter crash); distribution keeps the stagger.
    const rowP = mode === 'gate'
      ? springTo(0, 1, Math.min(Math.max(t - 1750 - i * 260, 0), 640), 170, 15)
      : stagger(t, i, 320, 560, 260);
    const pileSink = mode === 'gate' ? (rows.length - 1 - i) * 0 : 0;
    const dropY = (1 - rowP) * -64;
    const landed = mode === 'gate'
      ? rows.slice(i + 1).reduce((acc, _r, j) => acc + springTo(0, 1, Math.min(Math.max(t - 1750 - (i + 1 + j) * 260, 0), 400), 170, 15), 0)
      : 0;
    ctx.globalAlpha = clamp01(rowP * 1.4);
    ctx.save();
    ctx.translate(0, dropY + landed * 4 - pileSink);
    // the strip — a warm paper bar behind the row
    if (mode === 'gate') {
      ctx.fillStyle = 'rgba(255, 255, 251, 0.94)';
      roundRect(ctx, lx + 28, ry - 40, lw - 76, sub ? 84 : 58, 10);
      ctx.fill();
      ctx.strokeStyle = 'rgba(185, 174, 142, 0.75)';
      ctx.lineWidth = 1.5;
      roundRect(ctx, lx + 28, ry - 40, lw - 76, sub ? 84 : 58, 10);
      ctx.stroke();
      // the gold tab — the strip's filing edge, the stack reads at a glance
      ctx.fillStyle = rgba(PALETTE.gold, 0.9);
      roundRect(ctx, lx + 28, ry - 40, 7, sub ? 84 : 58, 3);
      ctx.fill();
    }
    setFont(ctx, 44, 700, FONT_DISPLAY);
    ctx.fillStyle = i === rows.length - 1 ? '#8F6E12' : '#23251E';
    ctx.fillText(big, lx + 48, ry);
    if (sub) {
      setFont(ctx, 22, 400, FONT_UI);
      ctx.fillStyle = '#6E6E5E';
      ctx.fillText(sub, lx + 48, ry + 30);
    }
    ctx.restore();
    ry += sub ? 104 : 66;
  });
  ctx.restore();
  }
  // PART-3 R5 (F-10/F-11/U-5): THE TWO-SHOT HOST. The disembodied lifting
  // forearm (a 34px tube entering from the bottom edge, crossing the
  // caption band) is retired. The banker stands at rig 3.0 on the right
  // third — head top ≈223px, nothing crops, the room-rail chips clear him —
  // holds the SHOCK key through the gasp window, eases to think as the
  // letter builds, and from 2050ms his near arm FIST-GRIPS the letter's
  // right edge: the wrist solve wraps the paper's edge and the card lifts
  // -1.3° around his fist. Drawn AFTER the letter so the grip reads held.
  if (mode === 'gate') {
    const gasp = Stickman.poseAt(Math.max(0, t), { gesture: 'shock', speaking: false, seed: 21 });
    const think = Stickman.poseAt(Math.max(0, t), { gesture: 'think', speaking: false, seed: 21 });
    // the shock HOLDS through the crash + strip window (the gasp is the
    // hook), then eases to think once the letter has built (1750ms)
    const k = clamp01(springTo(0, 1, Math.max(0, t - 1750), 150, 10.5));
    const facePose = blendPose(gasp, think, k);
    // F-04 (audit — THE ACTING PASS): the banker held 'think' through BOTH
    // landing events. The 5% stamp pop now earns its own beat — a skeptical
    // wry take (brow angle + half-lid, the report's "skeptical squint at
    // the partial repurchase") at 3470ms, holding ~1s, then back to think.
    // Deterministic, scrub-safe; the grip contact rides through the blend.
    const k2 = clamp01(springTo(0, 1, Math.max(0, t - 3470), 150, 9))
      * (1 - clamp01((t - 4470) / 300));
    const facePose2 = k2 > 0 ? blendPose(facePose, POSES.wry, k2 * 0.7) : facePose;
    const hostXg = keepOnScreenX(1560, 120);
    drawStickmanV2(ctx, hostXg, H * 0.92, 3.0, t, {
      pose: facePose2,
      alpha: 1,
      look: -0.55,
      scarf: true,
      hostBody: true,
      parallax: false,
      subject: true,
      figureTag: 'host',
      contact: liftK > 0.03
        ? { x: lx + lw + 4, y: ly + lh * 0.42, hand: 'fist', bend: 1 }
        : undefined,
    }, 21);
    declareHostContact('gate-letter-grip');
  }

  // U20 (Market Visual Review §4.4.2 — REBUILD THE FIRST 60 SECONDS) +
  // MARKET VISUAL REVIEW A2 (100-judge panel — THE COLD OPEN COLLISION):
  // the host drew AFTER the numeral in a single pass — head and forearm
  // printed OVER the gold glyphs and the sub text ran behind his skull —
  // and his point target sat INSIDE the "1". The staging is rebuilt:
  //   • the figure draws BEFORE the numeral block, so the glyphs occlude
  //     any residual arm overlap (the fingertip tucks behind the number's
  //     edge — a press, never a plate);
  //   • he now stands on the numeral's RIGHT flank (1720, 0.66H), clear
  //     of the sub text (capped at 460px) and the 5% stamp, with the near
  //     palm pressing the numeral's right edge (bend -1 cross-body brace,
  //     205px < 223px reach) — the hand ON the number, presenting it.
  // U20 (Market Visual Review §4.4.2) + MARKET REVIEW A2: the numeral-presents
  // host — DISTRIBUTION mode only (gate mode's presenter is the two-shot
  // banker above; two figures on one beat read as cast clutter).
  // PART-3 R2 (F-10b): his x is keepOnScreen-guarded — under the chapter
  // push the old fixed 1705 put half his body past the right frame edge.
  // PART-3 R2 (F-12): the brace lands at the numeral's EDGE, not on the
  // glyph — the fist kisses the "%" from the right flank and the press
  // shadow seals the junction, so the hero number stays readable.
  {
    const hp = clamp01((t - (mode === 'gate' ? 2350 : 900)) / 480);
    if (hp > 0 && mode !== 'gate') {
      const pose = Stickman.poseAt(Math.max(0, t - 900), { gesture: 'count1', speaking: false, seed: 21 });
      const bx = W * 0.72, by = H * 0.42;
      setFont(ctx, 200, 700, FONT_DISPLAY);
      const halfBig = Math.min(170, ctx.measureText(String(s.big ?? '')).width / 2);
      const hostXd = keepOnScreenX(1705, 110);
      drawStickmanV2(ctx, hostXd, H * 0.66, 2.0, t, {
        pose,
        alpha: hp,
        look: -0.7,
        scarf: true,
        hostBody: true,
        // MARKET REVIEW A2 (THE PLANE LAW): no foreground parallax — the
        // palm presses the numeral, and numeral and host must share one
        // plane or the drift pulls the hand off the glyph edge.
        parallax: false,
        subject: true,
        figureTag: 'host',
        contact: { x: bx + halfBig + 14, y: by + 6, hand: 'fist', bend: 1 },
      }, 21);
      declareHostContact('gate-numeral');
    }
  }
  // the numbers — the big counter (gate: the LEFT column beside the letter;
  // distribution: the right column, camera- AND host-clamped)
  const big = String(s.big ?? '');
  // F-06 (R0): the distribution numeral drew centered at a fixed W*0.72 —
  // the "%" glyph landed ON the host's bowler (glyph right edge ≈1612 vs
  // body left ≈1529 at rig 2.0). The numeral center now clamps to the
  // host's measured body band (he stands at keepOnScreenX(1705), body
  // half ≈176 design at rig 2.0): ≥40px of air between glyph and figure.
  const hostBodyLeftDist = keepOnScreenX(1705, 110) - 176;
  let bx = mode === 'gate' ? W * 0.185 : W * 0.72;
  if (mode !== 'gate') {
    const byTry = H * 0.42;
    setFont(ctx, 200, 700, FONT_DISPLAY);
    const halfBigPre = ctx.measureText(big).width / 2;
    bx = Math.min(bx, hostBodyLeftDist - 40 - halfBigPre);
    bx = Math.max(bx, W * 0.5 + 120 + halfBigPre); // never back over the letter card
    void byTry;
  }
  const by = H * 0.42;
  // U8: the numeral lands WITH the brace (after the letter crash); gate
  // mode retimes 420 → 2450, distribution keeps the fast clock.
  const bp = clamp01((t - (mode === 'gate' ? 900 : 420)) / 700); // U-06: the first number counts by ~0.9s
  ctx.save();
  ctx.globalAlpha = bp;
  const bSize = Number(big.replace(/[^0-9.]/g, '')) > 0 ? 200 : 150;
  setFont(ctx, bSize, 700, FONT_DISPLAY);
  ctx.textAlign = 'center';
  // the gold glow behind the numeral
  glowBlob(ctx, bx, by - 40, 320, PALETTE.gold, 0.22 * bp);
  ctx.fillStyle = PALETTE.goldDisplay;
  ctx.fillText(big, bx, by);
  setFont(ctx, 30, 600, FONT_UI);
  ctx.fillStyle = PALETTE.inkSoft;
  const sub = String(s.sub ?? '');
  // MARKET REVIEW A2: the sub column caps at 460px so its left edge clears
  // the host's body band (he stands on the numeral's right flank now).
  // F13 (audit R4): centered at bx the 460px column still reached x≈1612 —
  // 31px INTO the host's body band at the distribution beat (0:22, "Class I
  // shares" behind his legs). The column narrows to 420px and shifts 50px
  // left: the wrap now clears the host's certified envelope by ~49px.
  wrapText(ctx, sub, 420, 30, 600).forEach((ln, i) => {
    ctx.fillText(ln, bx - 50, by + 66 + i * 40);
  });
  ctx.restore();

  // the stamp — the gate closing
  const stamp = s.stamp as { text: string; label: string; tone: string } | undefined;
  if (stamp && mode === 'gate') {
    const sp = clamp01((t - (mode === 'gate' ? 2200 : 1200)) / 420); // U-06: the second number's stamp slams by ~2.4s
    if (sp > 0) {
      const sk = 1 + (1 - easeOutBack(sp)) * 0.6;
      ctx.save();
      ctx.globalAlpha = sp;
      // F2 (Visual Quality Review — STAMP/NOTE-CHIP COLLISION): the label
      // used to print BELOW the plate (y+92) where the -0.10 rotation
      // dropped its left tip to ~773 — straight onto the disclosures note
      // chip's lane (768). The label now lives INSIDE the plate (the
      // report's fold-into-the-plate option): the stamp carries its own
      // caption, the chip owns its lane, ~60px clearance.
      ctx.translate(mode === 'gate' ? W * 0.20 : W * 0.72, H * 0.615);
      ctx.rotate(-0.10);
      ctx.scale(sk, sk);
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 6;
      roundRect(ctx, -170, -58, 340, 116, 16);
      ctx.stroke();
      setFont(ctx, 64, 700, FONT_DISPLAY);
      ctx.fillStyle = PALETTE.goldDisplay;
      ctx.textAlign = 'center';
      ctx.fillText(stamp.text, 0, -8);
      setFont(ctx, 20, 600, FONT_UI);
      ctx.fillStyle = PALETTE.inkSoft;
      ctx.fillText(stamp.label, 0, 38);
      ctx.restore();
    }
  }
  // U20 note: the host's gate staging moved ABOVE the numeral block
  // (MARKET REVIEW A2 z-split — the figure draws first, the glyphs
  // occlude the press).
  headline(g, mode === 'distribution' ? 'The distribution rate' : 'The gate', 110, 190);
  // F-14 (audit): the tag rode the default caption-safe y and crowded the
  // caption pill (and the stamp block above it). It now owns its own lane
  // at y 768 — 32px clear of the stamp label above, 80px clear of the
  // two-row pill top, and (as a registered rect) the pill yields around it
  // horizontally; the position also clears the caption-clearance band
  // (content must end above y 788).
  noteChip(g, 'fund disclosures — dated as filed', 768);
}

// ── THE CHAIN — Borrower → Loan → Fund → Investor ────────────────────────────

const NODE_GLYPH: Record<string, (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, col: string) => void> = {
  Borrower: (ctx, x, y, r, col) => {
    // a factory: roof + body + door
    ctx.strokeStyle = col;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - r, y + r * 0.7);
    ctx.lineTo(x - r, y - r * 0.2);
    ctx.lineTo(x - r * 0.35, y - r * 0.55);
    ctx.lineTo(x - r * 0.35, y - r * 0.2);
    ctx.lineTo(x + r * 0.3, y - r * 0.62);
    ctx.lineTo(x + r * 0.3, y - r * 0.2);
    ctx.lineTo(x + r, y - r * 0.2);
    ctx.lineTo(x + r, y + r * 0.7);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - r * 0.45, y + r * 0.7);
    ctx.lineTo(x - r * 0.45, y + r * 0.15);
    ctx.stroke();
  },
  Loan: (ctx, x, y, r, col) => {
    // a document with a percent tick
    ctx.strokeStyle = col;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    roundRect(ctx, x - r * 0.62, y - r * 0.8, r * 1.24, r * 1.6, 8);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - r * 0.32, y - r * 0.34);
    ctx.lineTo(x + r * 0.32, y - r * 0.34);
    ctx.moveTo(x - r * 0.32, y + r * 0.05);
    ctx.lineTo(x + r * 0.2, y + r * 0.05);
    ctx.stroke();
  },
  Fund: (ctx, x, y, r, col) => {
    // a bank: pediment + columns
    ctx.strokeStyle = col;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - r * 0.85, y - r * 0.25);
    ctx.lineTo(x, y - r * 0.85);
    ctx.lineTo(x + r * 0.85, y - r * 0.25);
    ctx.stroke();
    for (const dx of [-0.55, 0, 0.55]) {
      ctx.beginPath();
      ctx.moveTo(x + dx * r, y - r * 0.1);
      ctx.lineTo(x + dx * r, y + r * 0.62);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(x - r * 0.85, y + r * 0.62);
    ctx.lineTo(x + r * 0.85, y + r * 0.62);
    ctx.stroke();
  },
  Investor: (ctx, x, y, r, col) => {
    // a person: head + shoulders
    ctx.strokeStyle = col;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(x, y - r * 0.34, r * 0.34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - r * 0.62, y + r * 0.66);
    ctx.quadraticCurveTo(x, y - r * 0.05, x + r * 0.62, y + r * 0.66);
    ctx.stroke();
  },
};

export function chainFlowScene(g: SceneCtx): void {
  bg(g, 'gold');
  const { ctx, W, H, t, s } = g;
  const nodes = (s.nodes as string[]) ?? ['Borrower', 'Loan', 'Fund', 'Investor'];
  const highlight = (s.highlight as number) ?? -1;
  const title = String(s.title ?? '');
  const mode = (s.mode as string) ?? 'layers';
  const n = nodes.length;
  // MARKET VISUAL REVIEW B2 (THE COMPOSITION CONVERGENCE): the nodes drew
  // as the SAME horizontal card row every other beat uses — beside
  // chipsRow the film showed "the same frame" twice inside ten seconds.
  // The money now moves DOWN through the layers: a descending cascade,
  // each node one step lower and further right, the connectors diagonal.
  // The flow-of-funds read is literal, and the composition no longer
  // converges on the card-row template. (Card bottoms stop at 765 — clear
  // of the 776 two-row caption-pill envelope.)
  const stepX = 310, stepY = 68;
  // F-13 (audit, 75s + 1556s): with a right host slot declared (hostX 1470),
  // the cascade's last node card (right edge 1550) sat UNDER the presenter —
  // his legs covered the INVESTOR card and its sub-label. When a host slot
  // is declared the cascade shifts left so the last card's right edge keeps
  // 24px clear of the host's body envelope (hostX − 110·rig); the declared
  // hostTarget then kisses the card's right edge instead of crossing it.
  const hostXc = (s.hostX as number | undefined) ?? null;
  const hostRigC = (s.hostRig as number | undefined) ?? 1.5;
  const cardW = 250, cardH = 226;
  let x0 = W / 2 - ((n - 1) * stepX) / 2;
  if (hostXc != null) {
    const limit = hostXc - 110 * hostRigC - (n - 1) * stepX - cardW / 2 - 24;
    if (x0 > limit) x0 = Math.max(236, limit);
  }
  const y0 = H * 0.415;

  if (title) {
    // the title card register — big serif center
    ctx.save();
    ctx.globalAlpha = clamp01(t / 500);
    setFont(ctx, 70, 700, FONT_DISPLAY);
    ctx.textAlign = 'center';
    ctx.fillStyle = roomInk().ink;
    ctx.fillText(title, W / 2, H * 0.24);
    setFont(ctx, 28, 600, FONT_UI);
    ctx.fillStyle = PALETTE.inkFaint;
    ctx.fillText('the four layers the money moves through', W / 2, H * 0.30);
    ctx.restore();
    declareOnScreenHeadline(title);
  }

  // the layer notes — drawn INSIDE each card as its subline (the old
  // floating row below the cards plaited the caption zone on the cascade)
  const notes = [
    'stress can enter here',
    'documents decide who is protected',
    'structure gates the exit',
    'liquidity is not the yield',
  ];

  // connectors — diagonal, with traveling coins
  for (let i = 0; i < n - 1; i++) {
    const ax = x0 + i * stepX + cardW / 2 + 12;
    const ay = y0 + i * stepY + 22;
    const bx = x0 + (i + 1) * stepX - cardW / 2 - 12;
    const by = y0 + (i + 1) * stepY + 22;
    const ap = clamp01((t - 500 - i * 240) / 500);
    if (ap <= 0) continue;
    ctx.save();
    ctx.globalAlpha = ap;
    ctx.strokeStyle = rgba(PALETTE.gold, 0.55);
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.setLineDash([4, 16]);
    ctx.lineDashOffset = -t / 22;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(ax + (bx - ax) * ap, ay + (by - ay) * ap);
    ctx.stroke();
    ctx.setLineDash([]);
    // the arrowhead — aimed along the descent
    {
      const ang = Math.atan2(by - ay, bx - ax);
      const hx = ax + (bx - ax) * ap, hy = ay + (by - ay) * ap;
      ctx.beginPath();
      ctx.moveTo(hx - Math.cos(ang - 0.5) * 15, hy - Math.sin(ang - 0.5) * 15);
      ctx.lineTo(hx, hy);
      ctx.lineTo(hx - Math.cos(ang + 0.5) * 15, hy - Math.sin(ang + 0.5) * 15);
      ctx.stroke();
    }
    // the traveling coin
    const coinP = ((t / 2200) + i * 0.28) % 1;
    if (coinP < ap) floatCoins(ctx, ax + (bx - ax) * coinP, ay + (by - ay) * coinP - 34, t, 1, 0);
    ctx.restore();
  }

  // the node cards — the descending cascade. Screen-coord draw (the card
  // helper registers its raw x/y — a translate wrapper would register
  // off-screen rects); the entrance is the house rise-in.
  nodes.forEach((label, i) => {
    const np = stagger(t, i, 220, 520, 140);
    if (np <= 0) return;
    const e = springTo(0, 1, Math.min(Math.max(t - 140 - i * 220, 0), 520), 190, 20);
    const isHi = highlight === i;
    const cx = x0 + i * stepX;
    const cy = y0 + i * stepY + (1 - e) * 22;
    // the glow on the highlighted layer
    if (isHi) glowBlob(ctx, cx, cy, 260, PALETTE.gold, 0.24);
    card(ctx, cx - cardW / 2, cy - cardH / 2, cardW, cardH, {
      r: 20,
      alpha: np,
      glow: isHi ? rgba(PALETTE.gold, 0.35) : undefined,
    });
    // the layer number chip — the cascade's step count
    ctx.save();
    ctx.globalAlpha = np;
    ctx.fillStyle = rgba(PALETTE.gold, 0.16);
    roundRect(ctx, cx - cardW / 2 + 14, cy - cardH / 2 + 14, 52, 30, 8);
    ctx.fill();
    setFont(ctx, 19, 700, FONT_UI);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText('0' + (i + 1), cx - cardW / 2 + 40, cy - cardH / 2 + 35);
    // the glyph
    const glyph = NODE_GLYPH[label];
    if (glyph) glyph(ctx, cx, cy - 30, 52, isHi ? PALETTE.goldDisplay : PALETTE.inkSoft);
    setFont(ctx, 28, 700, FONT_UI);
    ctx.textAlign = 'center';
    ctx.fillStyle = roomInk().ink;
    ctx.fillText(label.toUpperCase(), cx, cy + 58);
    if (mode === 'final') {
      setFont(ctx, 20, 600, FONT_UI);
      // F-11: shrink-then-fit (was a silent 2-line slice)
      fitLines(ctx, notes[i] ?? '', cardW - 44, 2, 20, 600, FONT_UI, 26).forEach((ln, li) => {
        ctx.fillStyle = highlight === i || highlight < 0 ? PALETTE.goldInk : PALETTE.inkFaint;
        ctx.fillText(ln, cx, cy + 90 + li * 26);
      });
    }
    ctx.restore();
  });
}

// ── STAT CARDS — the duo/trio reveal ─────────────────────────────────────────

export function statCardsScene(g: SceneCtx): void {
  bg(g, 'neutral', true);
  const { ctx, W, H, t, s } = g;
  const cards = (s.cards as Array<{ big: string; label: string; tone?: string }>) ?? [];
  const kicker = String(s.kicker ?? '');
  const caption = String(s.caption ?? '');
  const n = cards.length;
  // MARKET VISUAL REVIEW B2 (OFF THE FLOATING ROW): the cards hovered in
  // the void at one uniform height — the exact template read. They now
  // STAND on a shared base rail, bottom-aligned, with the LEAD card
  // taller (editorial asymmetry: the first number owns the frame) and a
  // one-light shadow under each card. The trio reads as monuments on a
  // plinth, not stickers on glass.
  const cw = Math.min(520, (W - 380) / Math.max(1, n) - 60);
  const railY = H * 0.60;
  // U-02 (audit F-02): with a slot host declared, the row centers in the
  // space BESIDE the presenter (margin..host-envelope) instead of frame
  // center — the pointing hand reaches the lead card without the body
  // overlapping the row (the c4-mix / c4-indexes head-over-caption class).
  // U-02 (R2 — THE TWO-HAND HOLD): on `handsOn` beats the scene stages its
  // OWN holder figure (the slot host is off for these beats): the row
  // REVERSES so the lead card sits at the row's right end, and the holder's
  // fist grips the lead card's right edge — the number is carried, not
  // pointed at from 300px away.
  const handsOn = !!s.handsOn;
  const slotS = handsOn ? null : ((s.hostSlot as string | undefined) ?? null);
  const hostXs = (s.hostX as number | undefined) ?? (slotS === 'left' ? 230 : 1640);
  const hostRigS = (s.hostRig as number | undefined) ?? 1.5;
  const envLs = slotS === 'left' ? hostXs + 110 * hostRigS : 110;
  const envRs = slotS === 'right' ? hostXs - 110 * hostRigS : (handsOn ? 1360 : W - 110);
  const rowW = n * cw + (n - 1) * 70;
  const zoneMid = (envLs + envRs) / 2;
  const x0 = Math.max(110, Math.min(envRs - rowW, Math.max(envLs, zoneMid - rowW / 2)));
  // the holder figure's staging (handsOn): planted beside the row's right end
  const holderX = 1420, holderRig = 1.75;
  const leadCardRight = handsOn ? x0 + rowW - 8 : 0;
  const gripYv = railY - 200;

  if (kicker) headline(g, kicker, 110, 190, 1400);

  // the base rail — the plinth the cards stand on
  {
    const rp = clamp01((t - 150) / 600);
    if (rp > 0) {
      ctx.save();
      ctx.globalAlpha = rp * 0.9;
      const rx0 = x0 - 46, rx1 = x0 + n * (cw + 70) - 70 + 46;
      ctx.strokeStyle = rgba(PALETTE.gold, 0.42);
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(rx0, railY + 6);
      ctx.lineTo(rx0 + (rx1 - rx0) * easeOutCubic(rp), railY + 6);
      ctx.stroke();
      ctx.restore();
    }
  }

  // S9 (audit R4 — THE VALUE PLANE ROTATION): the material alternates with
  // the chapter rhythm so consecutive statCards rooms stop rendering as the
  // same frame twice. DESIGN CHOICE: the rotation uses the two CERTIFIED
  // planes only (glass card / tone-room slab) — the third plane ('desk')
  // drops the plate entirely and rendered the numbers as bare rules on the
  // room at feed scale, so it stays reserved for its own scenes.
  const plane = g.chapterIdx % 2 === 0 ? 'card' : ('room' as import('./theme').ValuePlane);
  cards.forEach((c, i) => {
    // U3 (dead-open law): the row builds fast — 120ms lead, 160ms stagger —
    // so every statCards beat shows its full number row inside ~0.6s.
    // F-15: the lead starts at 40ms with a 360ms spring — the open frame
    // shows the lead plate inside 0.25s (no kicker-only window).
    const e = springTo(0, 1, Math.min(Math.max(t - 40 - i * 130, 0), 360), 165, 20);
    if (e <= 0.01) return;
    const ch = i === 0 ? 380 : 312; // the lead card owns the frame
    // U-02: on handsOn beats the row REVERSES — lead card at the right end
    const posIdx = handsOn ? n - 1 - i : i;
    const x = x0 + posIdx * (cw + 70);
    const y = railY - ch + (1 - e) * 40;
    // the one-light shadow under the standing card
    const sp = clamp01(e);
    if (sp > 0) {
      ctx.save();
      ctx.globalAlpha = 0.35 * sp;
      ctx.fillStyle = PALETTE.shadow;
      ctx.beginPath();
      ctx.ellipse(x + cw / 2, railY + 4, (cw / 2) * sp, 13 * sp, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    statCard(ctx, {
      x,
      y,
      w: cw,
      h: ch,
      big: c.big,
      label: c.label,
      tone: c.tone ?? 'gold',
      p: clamp01((t - 120 - i * 160) / 700),
      plane,
      t,
      landT: 200 + i * 260,
    });
  });

  if (caption) {
    const cp = clamp01((t - 800) / 500);
    if (cp > 0) {
      ctx.save();
      ctx.globalAlpha = cp;
      ctx.textAlign = 'center';
      setFont(ctx, 30, 600, FONT_UI);
      ctx.fillStyle = PALETTE.inkFaint;
      ctx.fillText(caption, W / 2, railY + 84);
      ctx.restore();
    }
  }
  // U-02: the holder figure — planted beside the lead card, fist gripping
  // its right edge, gaze on the card as it lands then up at the viewer
  if (handsOn) {
    const hp2 = clamp01(t / 300);
    const landT2 = 40 + (n - 1) * 130 + 360;
    const pose2 = Stickman.poseAt(Math.max(0, t - landT2), { gesture: 'present', speaking: false, seed: 21 });
    drawStickmanV2(ctx, holderX, 756, holderRig, t, {
      pose: pose2,
      alpha: hp2,
      look: -0.5,
      gazeY: t < landT2 + 500 ? -0.3 : -0.1,
      hostBody: true,
      parallax: false,
      subject: true,
      figureTag: 'host',
      contact: t > landT2 ? { x: leadCardRight - 6, y: gripYv, hand: 'fist' } : undefined,
    }, 22);
    registerRect('hands-holder', holderX - 90, 756 - 330 * holderRig, 180, 330 * holderRig, 'content');
  }
  // PART-3 R3 (F-03): the seam payload — at a re-split group start the lead
  // card pulses or the plinth rule re-draws (content, not a camera bump).
  seamPulse(g, x0 + cw / 2, railY - 360, 150);
  seamRule(g, x0, railY + 26, n * (cw + 70) - 70);
}

// ── CHIPS ROW — the labelled universe ────────────────────────────────────────

export function chipsRowScene(g: SceneCtx): void {
  bg(g, 'neutral', true);
  const { ctx, W, H, t, s } = g;
  const chips = (s.chips as string[]) ?? [];
  const focus = String(s.focus ?? '');
  const focusSub = String(s.focusSub ?? '');
  headline(g, String(s.title ?? ''), 110, 190);

  // the chip rail — U23 (Market Visual Review §4.4.3 — FEED-PROOF CHIPS):
  // every chip carries a gold icon dot (the anchor that survives the 320
  // downsample) and long labels wrap into TWO-LINE pills instead of
  // dissolving into a row of wide tablets.
  // PART-3 R2 (F-05 — THE FRAME-EDGE TRUNCATION): the rail wraps by MEASURED
  // width — when the next pill would cross the right safe margin it drops
  // to a second rail row instead of being cut mid-word at the frame edge
  // ("ask who owns wha"). Same grammar the fraudDocs flags already use.
  // U-02 (audit F-02 — THE PRESENTER ENVELOPE): the margin was the ONLY
  // wrap trigger, and it ran on row 0 only — so chips plated behind the
  // slot host's head/arm (verified at 208s, 1055s, 1191s, 1396s) and a
  // row-2 chip could still cross the frame edge ("restr…" at 1055s). The
  // presenter's full-body envelope — hostX ± 110·rig from the beat's own
  // slot props — is now a hard margin on EVERY row, and row overflow wraps
  // to a third rail row instead of clipping.
  const slotH = (s.hostSlot as string | undefined) ?? null;
  const envX = (s.hostX as number | undefined) ?? (slotH === 'left' ? 230 : 1640);
  const envRig = (s.hostRig as number | undefined) ?? 1.5;
  const envL = envX - 110 * envRig;
  const envR = envX + 110 * envRig;
  // F-11 (R5 — NO ORPHAN CHIPS): the rail is laid out BEFORE drawing:
  // (1) shrink-to-fit — the whole rail steps 34 → 30px before any wrap;
  // (2) balanced wrap — when a second row is unavoidable the chips split at
  // the width-balanced index (2+2, not 3+1), so the wrap reads as a designed
  // grid instead of one orphan chip dropped on row 2. Host envelopes are
  // hard margins on every row.
  const railX0 = slotH === 'left' ? Math.min(envR + 30, W * 0.4) : 110;
  const availR = (slotH === 'right' ? Math.min(W - 130, envL - 30) : W - 130) - railX0 + 110;
  const measureChip = (c: string, fs: number): number => {
    setFont(ctx, fs, 600, FONT_UI);
    if (c.length > 22) {
      const words = c.split(' ');
      let split = Math.ceil(words.length / 2);
      let best = Infinity;
      for (let k = 1; k < words.length; k++) {
        const d = Math.abs(k - words.length / 2);
        if (d < best) { best = d; split = k; }
      }
      return Math.max(ctx.measureText(words.slice(0, split).join(' ')).width, ctx.measureText(words.slice(split).join(' ')).width) + 86;
    }
    return chipWidth(ctx, c, { size: fs, padX: 30, iconDot: true });
  };
  let railFs = 34;
  const railTotalW = (): number => chips.reduce((a, c) => a + measureChip(c, railFs) + 26, 0) - 26;
  while (railFs > 30 && railTotalW() > availR) railFs -= 1;
  const rowBreak = new Set<number>();
  if (railTotalW() > availR) {
    const ws = chips.map((c) => measureChip(c, railFs) + 26);
    const total = ws.reduce((a, b) => a + b, 0);
    let bestK = Math.ceil(chips.length / 2), bestD = Infinity;
    for (let k = 1; k < chips.length; k++) {
      const w1 = ws.slice(0, k).reduce((a, b) => a + b, 0) - 26;
      const w2 = total - ws.slice(0, k).reduce((a, b) => a + b, 0) - 26;
      if (w1 <= availR && w2 <= availR) {
        const d = Math.abs(w1 - w2);
        if (d < bestD) { bestD = d; bestK = k; }
      }
    }
    rowBreak.add(bestK);
  }
  let x = railX0;
  const y = H * 0.42;
  let row = 0;
  const rowY = (): number => y + 128 * row;
  chips.forEach((c, i) => {
    if (rowBreak.has(i)) { row++; x = railX0; }
    const cp = stagger(t, i, 160, 460, 200);
    if (cp <= 0) return;
    const e = springTo(0, 1, Math.min(Math.max(t - 200 - i * 160, 0), 460), 180, 19);
    ctx.save();
    ctx.globalAlpha = cp;
    ctx.translate(0, (1 - e) * 18);
    if (c.length > 22) {
      // the two-line pill: wrap at the space nearest the label's midpoint
      const words = c.split(' ');
      let split = Math.ceil(words.length / 2);
      let best = Infinity;
      for (let k = 1; k < words.length; k++) {
        const d = Math.abs(k - words.length / 2);
        if (d < best) { best = d; split = k; }
      }
      const l1 = words.slice(0, split).join(' ');
      const l2 = words.slice(split).join(' ');
      setFont(ctx, railFs, 600, FONT_UI);
      const w = Math.max(ctx.measureText(l1).width, ctx.measureText(l2).width) + 86;
      const py = rowY();
      ctx.fillStyle = rgba(PALETTE.card, 0.92);
      roundRect(ctx, x, py - 36, w, 88, 18);
      ctx.fill();
      ctx.strokeStyle = rgba(PALETTE.cardBorder, 0.9);
      ctx.lineWidth = 2;
      roundRect(ctx, x, py - 36, w, 88, 18);
      ctx.stroke();
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.arc(x + 30, py + 4, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.textAlign = 'left';
      setFont(ctx, railFs, 600, FONT_UI);
      ctx.fillStyle = roomInk().ink;
      ctx.fillText(l1, x + 52, py - 2);
      ctx.fillStyle = PALETTE.inkSoft;
      ctx.fillText(l2, x + 52, py + 34);
      x += w + 26;
    } else {
      setFont(ctx, railFs, 600, FONT_UI);
      const w = chipWidth(ctx, c, { size: railFs, padX: 30, iconDot: true });
      chip(ctx, c, x, rowY(), { size: railFs, padX: 30, padY: 16, iconDot: PALETTE.gold });
      x += w + 26;
    }
    ctx.restore();
  });
  // MARKET VISUAL REVIEW B2 — THE TAPE: the chips now sit ON a drawn
  // ticker rail (baseline + ticks + the rail's end tab), not on a bare
  // void band — the universe reads as a quoted tape, and the frame's mid
  // band stops matching chainFlow's floating card row.
  // PART-3 R2 (F-07): the end tab is the BEAT'S OWN label (s.railLabel) —
  // the hardcoded "THE UNIVERSE" mislabeled the credit-work and
  // springing-covenant rails; script-data now labels every rail.
  {
    const railY = rowY() + 58;
    const rp = clamp01((t - 300) / 700);
    if (rp > 0) {
      ctx.save();
      ctx.globalAlpha = rp * 0.8;
      const railX1 = Math.min(x + 8, W - 110);
      ctx.strokeStyle = rgba(PALETTE.gold, 0.4);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(110, railY);
      ctx.lineTo(110 + (railX1 - 110) * easeOutCubic(rp), railY);
      ctx.stroke();
      // the ticks — the tape's graduation marks
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = rgba(PALETTE.gold, 0.28);
      const ticks = Math.floor((railX1 - 110) / 96);
      for (let i = 0; i <= ticks; i++) {
        const tx = 110 + i * 96;
        if (tx > railX1) break;
        ctx.beginPath();
        ctx.moveTo(tx, railY + 2);
        ctx.lineTo(tx, railY + 14);
        ctx.stroke();
      }
      // the end tab — the rail's own label
      setFont(ctx, 20, 700, FONT_UI);
      ctx.textAlign = 'left';
      ctx.fillStyle = PALETTE.inkFaint;
      ctx.fillText(String((s as { railLabel?: string }).railLabel ?? 'THE UNIVERSE'), 110, railY + 44);
      ctx.restore();
    }
  }

  // the focus plate — this video's lane, restaged as a SIDE PANEL with
  // the gold spine bar and the corner tab (B2: the plate stops reading as
  // "another centered glass card")
  if (focus) {
    const fp = clamp01((t - 700) / 560);
    if (fp > 0) {
      // MARKET REVIEW B2: the plate lifts clear of the caption envelope
      // (bottom 731 vs the two-row pill top ~742).
      const fw = 980, fh = 172;
      const fx = W / 2 - fw / 2, fy = H * 0.515;
      ctx.save();
      ctx.globalAlpha = fp;
      ctx.translate((1 - easeOutCubic(fp)) * 90, 0);
      glowBlob(ctx, W / 2, fy + fh / 2, 420, PALETTE.gold, 0.20);
      card(ctx, fx, fy, fw, fh, { r: 22, glow: rgba(PALETTE.gold, 0.30) });
      // the gold spine — the panel's binding edge
      ctx.fillStyle = PALETTE.gold;
      roundRect(ctx, fx, fy, 7, fh, 3.5);
      ctx.fill();
      // the corner tab — the plate's job, named. F-walk fix: the tab text
      // is the beat's own `focusTab` prop (default 'THIS VIDEO') — the
      // "ONLY A SUBSET FAIL" outcome plate shipped a hardcoded "THIS
      // VIDEO" tab that mislabeled the frame.
      const tabTxt = String((s as { focusTab?: string }).focusTab ?? 'THIS VIDEO');
      ctx.fillStyle = rgba(PALETTE.gold, 0.9);
      roundRect(ctx, fx + 28, fy - 16, Math.max(190, ctx.measureText(tabTxt).width * 0 + 190), 34, 9);
      ctx.fill();
      setFont(ctx, 19, 700, FONT_UI);
      ctx.fillStyle = '#141B2E';
      ctx.textAlign = 'center';
      ctx.fillText(tabTxt, fx + 123, fy + 6);
      setFont(ctx, 58, 700, FONT_DISPLAY);
      ctx.fillStyle = PALETTE.goldDisplay;
      ctx.fillText(focus, W / 2, fy + 92);
      if (focusSub) {
        setFont(ctx, 28, 400, FONT_UI);
        ctx.fillStyle = PALETTE.inkSoft;
        ctx.fillText(focusSub, W / 2, fy + 140);
      }
      ctx.restore();
      declareOnScreenHeadline(focus);
    }
  }
}

// ── THE LOAN TICKET — SOFR + spread, built row by row ────────────────────────

export function loanTicketScene(g: SceneCtx): void {
  bg(g, 'up', true);
  const { ctx, W, H, t, s } = g;
  const mode = (s.mode as string) ?? 'build';
  const rows = (s.rows as string[]) ?? [];
  const highlight = (s.highlight as number) ?? -1;

  // the ticket card
  // F-17: the 'why' ticket narrows and shifts left — the full-width panel
  // ran under the slot host (head + arm plated by the card at 4:37). The
  // presenter keeps his column; the ticket keeps its rows.
  const tw = mode === 'why' ? 940 : 1080, th = 545;
  const tx = (mode === 'why' ? W / 2 - 70 : W / 2) - tw / 2, ty = H * 0.46 - th / 2 + 16;
  const e = springTo(0, 1, Math.min(Math.max(t - 120, 0), 620), 170, 21);
  ctx.save();
  ctx.translate(tx + tw / 2, ty + th / 2);
  ctx.scale(0.94 + 0.06 * e, 0.94 + 0.06 * e);
  ctx.translate(-(tx + tw / 2), -(ty + th / 2));
  card(ctx, tx, ty, tw, th, { r: 24 });
  // the ticket header
  setFont(ctx, 30, 700, FONT_UI);
  ctx.fillStyle = PALETTE.inkFaint;
  ctx.textAlign = 'left';
  ctx.fillText('DIRECT LENDING · FLOATING RATE', tx + 56, ty + 76);
  ctx.fillStyle = PALETTE.gold;
  roundRect(ctx, tx + 56, ty + 96, 120, 7, 3.5);
  ctx.fill();
  // the coupon line — SOFR + spread
  const cp = clamp01((t - 320) / 600);
  if (cp > 0) {
    ctx.save();
    ctx.globalAlpha = cp;
    setFont(ctx, 64, 700, FONT_DISPLAY);
    ctx.fillStyle = roomInk().ink;
    ctx.fillText('coupon = SOFR', tx + 56, ty + 190);
    const plusX = tx + 56 + ctx.measureText('coupon = SOFR').width + 24;
    ctx.fillStyle = PALETTE.upVivid;
    ctx.fillText('+ spread', plusX, ty + 190);
    // the = result, counting up
    const rate = countUp(8.6, clamp01((t - 600) / 700), 1, '', '%');
    setFont(ctx, 44, 600, FONT_UI);
    ctx.fillStyle = PALETTE.inkFaint;
    ctx.fillText(`≈ ${rate} today — an illustration, not a quote`, tx + 56, ty + 244);
    ctx.restore();
  }
  // the rows — the ticket's structure
  const rowY0 = ty + 306;
  const rowList = mode === 'why' ? rows : ['reference rate · SOFR + floor', 'credit spread', 'fees / OID', 'seniority + covenants + maturity'];
  rowList.forEach((label, i) => {
    const rp = stagger(t, i, 150, 440, 520);
    if (rp <= 0) return;
    const ry = rowY0 + i * 62;
    const isHi = highlight === i;
    if (isHi) {
      ctx.fillStyle = rgba(PALETTE.gold, 0.12);
      roundRect(ctx, tx + 40, ry - 34, tw - 80, 50, 12);
      ctx.fill();
    }
    ctx.save();
    ctx.globalAlpha = rp;
    setFont(ctx, 30, isHi ? 700 : 400, FONT_UI);
    ctx.fillStyle = isHi ? PALETTE.goldInk : PALETTE.inkSoft;
    ctx.fillText(label, tx + 64, ry);
    // the row's value tick
    ctx.fillStyle = isHi ? PALETTE.gold : PALETTE.grid;
    roundRect(ctx, tx + tw - 100, ry - 12, 34, 6, 3);
    ctx.fill();
    ctx.restore();
  });
  ctx.restore();

  // the mode callouts
  if (mode === 'ref') {
    const cp = clamp01((t - 700) / 500);
    if (cp > 0) {
      ctx.save();
      ctx.globalAlpha = cp;
      ctx.textAlign = 'center';
      setFont(ctx, 34, 600, FONT_UI);
      ctx.fillStyle = PALETTE.inkSoft;
      ctx.fillText('the reference rate is the environment — not skill', W / 2, ty + th + 76);
      ctx.restore();
      declareOnScreenHeadline('the reference rate is the environment');
    }
  }
  if (mode === 'spread') {
    const cp = clamp01((t - 700) / 500);
    if (cp > 0) {
      ctx.save();
      ctx.globalAlpha = cp;
      ctx.textAlign = 'center';
      setFont(ctx, 34, 600, FONT_UI);
      ctx.fillStyle = PALETTE.goldInk;
      ctx.fillText('the spread pays for: credit · structure · complexity · illiquidity', W / 2, ty + th + 76);
      ctx.restore();
      declareOnScreenHeadline('the spread pays for credit, structure, complexity, illiquidity');
    }
  }
  headline(g, String(s.title ?? 'The loan ticket'), 110, 190);
  // PART-3 R3 (F-03): the seam payload — the annotation rule re-draws under
  // the coupon line at every re-split group start.
  seamRule(g, tx + 56, ty + 214, 500);
}

// ── UPSTREAM FLOW — the payment's journey ────────────────────────────────────

export function upstreamFlowScene(g: SceneCtx): void {
  bg(g, 'up', true);
  const { ctx, W, H, t, s } = g;
  const highlight = (s.highlight as number) ?? 0;
  const stages = [
    { label: 'THE BUSINESS', sub: 'sells · pays · invests' },
    { label: 'THE INTEREST', sub: 'cash coupon on the loan' },
    { label: 'THE FUND', sub: 'fees · financing · expenses' },
    { label: 'THE INVESTOR', sub: 'distributions + NAV' },
  ];
  const n = stages.length;
  // U6: the row narrows so the fourth card clears the frame edge under
  // the chapter camera (the old 420 gap pushed THE INVESTOR off-frame)
  const gap = 360;
  const x0 = W / 2 - ((n - 1) * gap) / 2;
  const y = H * 0.52;
  const bw = 290, bh = 170;

  stages.forEach((st, i) => {
    const e = springTo(0, 1, Math.min(Math.max(t - 160 - i * 220, 0), 520), 185, 20);
    if (e <= 0.01) return;
    const cx = x0 + i * gap;
    const isHi = highlight === i;
    ctx.save();
    ctx.translate(cx, y);
    ctx.scale(0.92 + 0.08 * e, 0.92 + 0.08 * e);
    if (isHi) glowBlob(ctx, 0, 0, 250, PALETTE.gold, 0.22);
    card(ctx, -bw / 2, -bh / 2, bw, bh, { r: 20, glow: isHi ? rgba(PALETTE.gold, 0.3) : undefined, register: false });
    // U6: register in SCREEN coords — the local rect put all four stage
    // cards at (-150,-85), invisible to the guard (four phantom twins)
    registerRect(`flow-card-${i}`, cx - bw / 2, y - bh / 2, bw, bh, 'content');
    setFont(ctx, 30, 700, FONT_UI);
    ctx.textAlign = 'center';
    ctx.fillStyle = isHi ? PALETTE.goldDisplay : roomInk().ink;
    ctx.fillText(st.label, 0, -14);
    setFont(ctx, 24, 400, FONT_UI);
    ctx.fillStyle = PALETTE.inkFaint;
    ctx.fillText(st.sub, 0, 30);
    ctx.restore();
    // the flow coins
    if (i < n - 1) {
      const fp = clamp01((t - 400 - i * 220) / 500);
      if (fp > 0) {
        const ax = cx + bw / 2 + 16;
        const bx2 = x0 + (i + 1) * gap - bw / 2 - 16;
        ctx.save();
        ctx.globalAlpha = fp;
        ctx.strokeStyle = rgba(PALETTE.gold, 0.5);
        ctx.lineWidth = 4;
        ctx.setLineDash([3, 14]);
        ctx.lineDashOffset = -t / 20;
        ctx.beginPath();
        ctx.moveTo(ax, y);
        ctx.lineTo(ax + (bx2 - ax) * fp, y);
        ctx.stroke();
        ctx.setLineDash([]);
        const coinP = ((t / 2000) + i * 0.33) % 1;
        if (coinP < fp) floatCoins(ctx, ax + (bx2 - ax) * coinP, y - 30, t, 1, 0);
        ctx.restore();
      }
    }
  });

  // the costs stripping out (under the fund stage)
  // F-18 (U-07): the annotation STAGES with the highlight — it sits under
  // the currently highlighted stage (or the fund by default), not fixed
  // under stage 3 narrating the wrong beat.
  const cp = window4(t, 1400, 1700, 1e9, 1e9);
  if (cp > 0) {
    const stageIdx = highlight >= 0 ? highlight : 2;
    ctx.save();
    ctx.globalAlpha = cp * 0.9;
    setFont(ctx, 26, 600, FONT_UI);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.inkFaint;
    const annX = x0 + stageIdx * gap;
    ctx.fillText('financing costs · management fees · expenses leave here', annX, y + bh / 2 + 66);
    ctx.strokeStyle = rgba(PALETTE.down, 0.5 * cp);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(annX, y + bh / 2 + 30);
    ctx.lineTo(annX, y + bh / 2 + 44);
    ctx.stroke();
    ctx.restore();
  }
  headline(g, String(s.title ?? ''), 110, 190);
}

// ── THE SEESAW — floating rate moves the risk ────────────────────────────────

export function seesawScene(g: SceneCtx): void {
  bg(g, 'down', true);
  const { ctx, W, H, t, s } = g;
  const mode = (s.mode as string) ?? 'intro';
  const cx = W / 2, cy = H * 0.52;
  const half = 430;
  // MARKET VISUAL REVIEW D6 (THE DEAD METAPHOR): the plank tilted by a
  // MODE CONSTANT under floating text — "nothing sits on it, nobody
  // pushes it". The seesaw is now ACTED OUT: gold coupon coins DROP onto
  // the lender's end (one per beat, each with a landing spring), the
  // plank tilt is DRIVEN by the landed coin count (spring overshoot per
  // landing), and the borrower's bill stack visibly COMPRESSES under the
  // load. The metaphor physically plays; the frame keeps a continuous
  // animation alive in every mode.
  // PART-3 R2 (F-18 — THE EMPTY PLANK): the intro beat staged a bare plank
  // with floating labels — "nothing sits on it". The intro now shows the
  // BALANCED state: two coupon coins on the lender's end, the bill stack
  // on the borrower's end, both at rest (their landings do NOT drive the
  // tilt in intro — the plank stays level and just teeters). The metaphor
  // has its masses from the first frame.
  const coinN = mode === 'intro' ? 2 : mode === 'rise' ? 3 : 4;
  let driven = 0;
  const coinDrop: number[] = [];
  for (let ci = 0; ci < coinN; ci++) {
    const p = springTo(0, 1, Math.min(Math.max(t - 600 - ci * 500, 0), 700), 160, 16);
    coinDrop.push(p);
    // intro coins are set dressing at rest — they never drive the tilt
    if (mode !== 'intro') driven += p;
  }
  const tiltBase = mode === 'intro' ? 0 : -0.03;
  const tilt = tiltBase - driven * 0.033;
  // MARKET VISUAL REVIEW D6 (INTRO MODE IS NOT EXEMPT): the intro beat's
  // ±0.02 rad wobble was sub-pixel — the empty plank read as FROZEN for
  // its whole window. An empty seesaw TEETERS: a slow ±2.6° rock on a
  // 2.6s clock — clearly visible, physically honest, continuous.
  const wob = Math.sin(t / 1300) * (mode === 'intro' ? 0.045 : 0.01);

  headline(g, String(s.title ?? ''), 110, 190);

  // the fulcrum
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(tilt + wob);
  // the plank
  const planks = ctx.createLinearGradient(-half, 0, half, 0);
  planks.addColorStop(0, mixHex(PALETTE.card, '#FFFFFF', 0.06));
  planks.addColorStop(1, PALETTE.card);
  ctx.fillStyle = rgba(PALETTE.shadow, 0.45);
  roundRect(ctx, -half, -16, half * 2, 34, 17);
  ctx.fill();
  ctx.fillStyle = planks;
  roundRect(ctx, -half, -16, half * 2, 30, 15);
  ctx.fill();
  ctx.strokeStyle = rgba('#FFFFFF', 0.16);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-half + 14, -14);
  ctx.lineTo(half - 14, -14);
  ctx.stroke();
  // D6 — the coupon coins land ON the lender's end and stack up
  coinDrop.forEach((p, ci) => {
    if (p <= 0.01) return;
    const coinX = -half + 150;
    const stackY = -18 - ci * 13;
    const dropY = stackY - (1 - p) * 210; // falls from above, springs to rest
    ctx.globalAlpha = clamp01(p * 1.6);
    ctx.fillStyle = PALETTE.goldDisplay;
    ctx.beginPath();
    ctx.ellipse(coinX, dropY, 30, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(PALETTE.gold, 0.9);
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = rgba('#FFFFFF', 0.3);
    ctx.beginPath();
    ctx.ellipse(coinX - 6, dropY - 3, 12, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  });
  // D6 — the borrower's bill stack rides the far end and COMPRESSES
  if (coinN > 0) {
    const billP = clamp01(driven / Math.max(1, coinN));
    for (let bi = 0; bi < 3; bi++) {
      const bh2 = 11 * (1 - 0.14 * billP);
      const by2 = -16 - bi * (bh2 + 3);
      ctx.globalAlpha = clamp01((t - 500) / 500);
      ctx.fillStyle = bi === 2 && mode === 'strain' ? PALETTE.downVivid : rgba(PALETTE.upVivid, 0.85);
      roundRect(ctx, half - 185, by2 - bh2, 74, bh2, 4);
      ctx.fill();
      ctx.strokeStyle = rgba('#FFFFFF', 0.3);
      ctx.lineWidth = 1.5;
      roundRect(ctx, half - 185, by2 - bh2, 74, bh2, 4);
      ctx.stroke();
    }
  }
  // the two ends
  const endP = clamp01((t - 400) / 500);
  ctx.globalAlpha = endP;
  setFont(ctx, 28, 700, FONT_UI);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.upVivid;
  ctx.fillText('LENDER: coupon rises', -half + 170, -56);
  ctx.fillStyle = mode === 'strain' ? PALETTE.downVivid : PALETTE.inkSoft;
  ctx.fillText('BORROWER: bill rises', half - 190, -56);
  // strain cracks — F-23 (V17): the cracks RUN THROUGH the plank's edge
  // (a jagged stroke crossing the top surface, not a floating chevron
  // beside the bill stack).
  if (mode === 'strain') {
    const cr = clamp01((t - 900) / 400);
    ctx.globalAlpha = cr;
    ctx.strokeStyle = rgba(PALETTE.downVivid, 0.9);
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    for (const dx of [120, 210, 320]) {
      ctx.beginPath();
      ctx.moveTo(dx, -8);
      ctx.lineTo(dx + 5, 3);
      ctx.lineTo(dx - 3, 11);
      ctx.lineTo(dx + 4, 22);
      ctx.stroke();
    }
    glowBlob(ctx, 240, 0, 200, PALETTE.down, 0.20 * cr);
  }
  ctx.restore();
  // the fulcrum triangle
  ctx.fillStyle = PALETTE.cardBorder;
  ctx.beginPath();
  ctx.moveTo(cx - 46, cy + 118);
  ctx.lineTo(cx, cy + 4);
  ctx.lineTo(cx + 46, cy + 118);
  ctx.closePath();
  ctx.fill();

  // the caption
  const cap =
    mode === 'intro' ? 'the same rate moves both ends'
    : mode === 'rise' ? 'the reference rate rises — both sides feel it'
    : 'the feature that protects the income can weaken the payer';
  const cp = clamp01((t - 700) / 500);
  if (cp > 0) {
    ctx.save();
    ctx.globalAlpha = cp;
    ctx.textAlign = 'center';
    // U-07 (R7 — FEED-SCALE CONTRAST): the strain caption is content —
    // 34px downVivid on navy sat at the feed floor; it runs 38px and lifts
    // one step (#FF8F80).
    setFont(ctx, 38, 600, FONT_UI);
    ctx.fillStyle = mode === 'strain' ? '#FF8F80' : PALETTE.inkSoft;
    ctx.fillText(cap, W / 2, captionSafeY(H * 0.80, 38));
    ctx.restore();
    declareOnScreenHeadline(cap);
  }
}

// ── THE 100-LOAN GRID — default vs loss, the illustration ────────────────────

export function defaultGridScene(g: SceneCtx): void {
  bg(g, 'down', true);
  const { ctx, W, H, t, s } = g;
  // F18 (audit R4 — THE PER-BEAT REBUILD): the run clock. Counters and the
  // red default stamps key to g.sceneT so a multi-beat grid run never
  // erases and re-animates its own established state at a beat boundary.
  const rt = g.sceneT;
  const mode = (s.mode as string) ?? 'build';
  const defaults = (s.defaults as number) ?? 0;
  const recovery = (s.recovery as number) ?? 60;
  const counters = (s.counters as Array<{ big: string; label: string; tone: string }>) ?? [];

  // the grid — 100 loans, 10×10, drawing on in waves
  // MARKET VISUAL REVIEW D1 (THE GRID'S RECOVERED NOTE UNDER THE PILL):
  // the 470px grid + its note rows ran to y 871 — the gauge sat fully
  // under the caption pill. The grid compresses to 380px at 0.40H and the
  // note + gauge ride directly under it, clear of the 742 pill top.
  const gw = 520, gh = 380;
  const gx = W * 0.27 - gw / 2, gy = H * 0.40 - gh / 2;
  const cell = Math.min(gw / 10, gh / 10) - 8;
  for (let i = 0; i < 100; i++) {
    const cx = gx + (i % 10) * (gw / 10) + cell / 2 + 4;
    const cy = gy + Math.floor(i / 10) * (gh / 10) + cell / 2 + 4;
    const ap = stagger(t, i, 9, 300, 100);
    if (ap <= 0) break;
    const isDef = i < defaults;
    const defPop = isDef ? clamp01((rt - 1300 - i * 90) / 260) : 0;
    ctx.save();
    ctx.globalAlpha = ap;
    if (isDef && defPop > 0) {
      // the default stamp — crimson with a ring
      ctx.fillStyle = rgba(PALETTE.down, 0.28 * defPop);
      ctx.beginPath();
      ctx.arc(cx, cy, cell * 0.62 * (0.4 + 0.6 * defPop), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba(PALETTE.downVivid, 0.9 * defPop);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, cell * 0.42, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = rgba(PALETTE.downVivid, 0.85 * defPop);
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(cx - cell * 0.16, cy - cell * 0.16);
      ctx.lineTo(cx + cell * 0.16, cy + cell * 0.16);
      ctx.moveTo(cx + cell * 0.16, cy - cell * 0.16);
      ctx.lineTo(cx - cell * 0.16, cy + cell * 0.16);
      ctx.stroke();
    } else {
      ctx.fillStyle = rgba(PALETTE.upVivid, 0.75);
      roundRect(ctx, cx - cell / 2, cy - cell / 2, cell, cell, 6);
      ctx.fill();
    }
    ctx.restore();
  }
  // the grid's frame label — MARKET VISUAL REVIEW D2: lifted out of the
  // 14px-grey register (readable ink) and REGISTERED so the collision
  // guard owns it against the caption pill.
  setFont(ctx, 26, 600, FONT_UI);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.inkSoft;
  ctx.fillText('100 loans · 1 unit each · 10% cash coupon', gx + gw / 2, gy + gh + 34);
  registerRect('grid-note', gx, gy + gh + 10, gw, 34, 'content');

  // the recovery gauge — the slider that changes everything
  const rpY = gy + gh + 62;
  const rw = gw;
  ctx.save();
  ctx.globalAlpha = clamp01((t - 1500) / 500);
  setFont(ctx, 26, 600, FONT_UI);
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.inkSoft;
  ctx.fillText(`recovery on defaulted principal: ${recovery}%`, gx, rpY);
  registerRect('grid-gauge', gx, rpY - 24, rw, 60, 'content');
  ctx.fillStyle = PALETTE.track;
  roundRect(ctx, gx, rpY + 16, rw, 14, 7);
  ctx.fill();
  ctx.fillStyle = PALETTE.gold;
  roundRect(ctx, gx, rpY + 16, rw * clamp01(recovery / 100), 14, 7);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(gx + rw * recovery / 100, rpY + 23, 13, 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.goldDisplay;
  ctx.fill();
  ctx.strokeStyle = rgba(PALETTE.shadow, 0.7);
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  // the counters — the economics
  const cy0 = H * 0.40;
  counters.forEach((c, i) => {
    // F18: counters are per-beat CONTENT (values change each beat), so they
    // key to the beat clock — but the entrance tightens (80ms lead, 100ms
    // stagger, 260ms spring) so the between-beat gap where the room shows
    // no numbers shrinks to ~0.1s. The red default stamps above ARE run
    // state and stay on the run clock.
    const e = springTo(0, 1, Math.min(Math.max(t - 80 - i * 100, 0), 260), 180, 20);
    if (e <= 0.01) return;
    const cx = W * 0.72;
    const y = cy0 + i * 130;
    ctx.save();
    ctx.globalAlpha = e;
    ctx.translate(cx, y);
    ctx.scale(0.94 + 0.06 * e, 0.94 + 0.06 * e);
    setFont(ctx, 72, 700, FONT_DISPLAY);
    ctx.textAlign = 'left';
    ctx.fillStyle = TONE(c.tone).main;
    ctx.fillText(c.big, 30, 0);
    setFont(ctx, 26, 400, FONT_UI);
    ctx.fillStyle = PALETTE.inkFaint;
    ctx.fillText(c.label, 34, 38);
    ctx.strokeStyle = rgba(TONE(c.tone).main, 0.5);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -44);
    ctx.lineTo(0, 52);
    ctx.stroke();
    ctx.restore();
  });
  // PART-3 R3 (F-03): the seam payload — the grid breathes a gold ring at
  // re-split group starts (a visible content event in the model room).
  seamPulse(g, gx + gw / 2, gy + gh / 2, 250);
  headline(g, String(s.title ?? ''), 110, 190);
}

// ── THE DEFAULT MIX — what "6.2%" is made of ─────────────────────────────────

export function defaultMixScene(g: SceneCtx): void {
  bg(g, 'down', true);
  const { ctx, W, H, t, s } = g;
  const total = String(s.total ?? '6.2%');
  const totalLabel = String(s.totalLabel ?? '');
  const bars = (s.bars as Array<{ label: string; pct: number; tone: string }>) ?? [];

  // the total — the hero numeral with its glow
  // MARKET VISUAL REVIEW D6 (THE FROZEN NUMERAL): the hero drew once and
  // froze — "the only motion across 1.6s is the karaoke highlight". It
  // now COUNTS UP over the reveal window like every other hero figure.
  // F-06b (R0): the numeral clamps clear of the slot host's measured body
  // band — the presenter stood ON the "6.2%" glyph's right edge (497s).
  const slotHostX = (s.hostX as number | undefined) ?? null;
  const slotRigV = (s.hostRig as number | undefined) ?? 1.5;
  let totalX = W * 0.24;
  if (slotHostX != null) {
    setFont(ctx, 170, 700, FONT_DISPLAY);
    const halfT = ctx.measureText(total).width / 2;
    totalX = Math.max(250 + halfT, Math.min(totalX, slotHostX - 110 * slotRigV - 40 - halfT));
  }
  const tp = clamp01((t - 200) / 700);
  if (tp > 0) {
    ctx.save();
    ctx.globalAlpha = tp;
    glowBlob(ctx, totalX, H * 0.42, 300, PALETTE.gold, 0.20);
    setFont(ctx, 170, 700, FONT_DISPLAY);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.goldDisplay;
    const totalNum = parseFloat(total);
    const totalShown = Number.isFinite(totalNum)
      ? `${countUp(totalNum, clamp01((t - 200) / 900), total.includes('.') ? 1 : 0)}%`
      : total;
    ctx.fillText(totalShown, totalX, H * 0.46);
    setFont(ctx, 26, 400, FONT_UI);
    ctx.fillStyle = PALETTE.inkFaint;
    // F-02 (audit, 503s): the 480px caption block ran to x 701 — under the
    // slot host's head band (640-760 at hostX 700). The block caps at 340px
    // centered W*0.225, clearing the head by ~47px; the label wraps to two
    // lines instead of printing behind the skull.
    wrapText(ctx, totalLabel, 340, 26, 400).forEach((ln, i) => {
      ctx.fillText(ln, totalX - 15, H * 0.52 + i * 36);
    });
    ctx.restore();
  }
  // the bars — the mix. MARKET VISUAL REVIEW D6 (THE VISIBLE BREATH):
  // the rows froze after landing — the frame read as a podcast still. The
  // fills breathe ±3% of their width on a slow 2.7s clock (phase-shifted
  // per row) — the sampling wobble the note describes, ACTED by the bars;
  // ~±14px of travel at 1080p, clearly visible in any burst.
  const bx = W * 0.46, bw = W * 0.44;
  bars.forEach((b, i) => {
    const e = springTo(0, 1, Math.min(Math.max(t - 400 - i * 260, 0), 520), 185, 20);
    if (e <= 0.01) return;
    const y = H * 0.34 + i * 124;
    // U7: the breath at the report's ±4-6% register — visible at the
    // feed twin, not a shimmer
    const breathe = 1 + Math.sin(t / 2700 + i * 1.4) * 0.05;
    ctx.save();
    ctx.globalAlpha = e;
    setFont(ctx, 28, 600, FONT_UI);
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.fillText(b.label, bx, y);
    setFont(ctx, 34, 700, FONT_DISPLAY);
    ctx.textAlign = 'right';
    ctx.fillStyle = TONE(b.tone).main;
    ctx.fillText(`${b.pct}%`, bx + bw, y);
    ctx.fillStyle = PALETTE.track;
    // F7 (Visual Quality Review): 22px bars carried too little ink mass on
    // a 1920px canvas — 30px reads as a data bar at the feed twin.
    roundRect(ctx, bx, y + 18, bw, 30, 15);
    ctx.fill();
    ctx.fillStyle = TONE(b.tone).vivid ?? TONE(b.tone).main;
    // F-21: the fill floors at 72px when landed — the 8% row drew ~55px
    // under the breath wobble and read as a hairline, not a bar.
    const fillW = bw * (b.pct / 100) * e * breathe;
    roundRect(ctx, bx, y + 18, e > 0.5 ? Math.max(fillW, 72) : fillW, 30, 15);
    ctx.fill();
    ctx.restore();
  });
  // MARKET VISUAL REVIEW D2 (THE SOURCE NOTE): the 26px inkFaint line at
  // 0.78H sat in the caption band AND the sub-gate register. It lifts
  // into a readable glass chip directly under the bars, REGISTERED.
  const np = clamp01((t - 1300) / 500);
  if (np > 0) {
    ctx.save();
    ctx.globalAlpha = np;
    // F7 (Visual Quality Review): the chip rode a fixed 25px font — at this
    // anchor its right edge crossed the frame and the text died mid-word
    // ("…definitions d|"). The font shrinks until the chip fits the safe
    // margin; the chip can never clip again.
    setFont(ctx, 25, 600, FONT_UI);
    const noteTxt = 'shares of default events, not of the portfolio — samples and definitions differ';
    let noteFs = 25;
    let ntw = ctx.measureText(noteTxt).width;
    // camera-aware: the chip's SCREEN right edge must clear the safe margin
    // (the beat's push maps design 1856 past the frame — the shrink loop
    // reads the live transform, the third application of the F1 lesson)
    const camM = ctx.getTransform();
    const chipScreenRight = (designX: number) => designX * camM.a + camM.e;
    while (chipScreenRight(W * 0.46 - 16 + ntw + 64) > 1860 && noteFs > 17) {
      noteFs -= 1;
      setFont(ctx, noteFs, 600, FONT_UI);
      ntw = ctx.measureText(noteTxt).width;
    }
    ctx.fillStyle = rgba(PALETTE.shadow, 0.55);
    roundRect(ctx, bx - 16, H * 0.66 - 30, ntw + 64, 44, 22);
    ctx.fill();
    ctx.strokeStyle = rgba(PALETTE.cardBorder, 0.8);
    ctx.lineWidth = 2;
    roundRect(ctx, bx - 16, H * 0.66 - 30, ntw + 64, 44, 22);
    ctx.stroke();
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath();
    ctx.arc(bx + 8, H * 0.66 - 8, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = rgba(PALETTE.inkSoft, 0.95);
    ctx.textAlign = 'left';
    setFont(ctx, noteFs, 600, FONT_UI);
    ctx.fillText(noteTxt, bx + 26, H * 0.66 - 2);
    registerRect('mix-note', bx - 16, H * 0.66 - 30, ntw + 64, 44, 'content');
    ctx.restore();
  }
  headline(g, 'What the default number is made of', 110, 190);
}

// ── THE CAPITAL-STRUCTURE WATERFALL ──────────────────────────────────────────

export function capWaterfallScene(g: SceneCtx): void {
  bg(g, 'gold', true);
  const { ctx, W, H, t, s } = g;
  const layers = (s.layers as string[]) ?? [];
  const highlight = (s.highlight as number) ?? 0;
  const mode = (s.mode as string) ?? 'build';
  const bw = 1150;
  const bx = W / 2 - bw / 2;
  // MARKET VISUAL REVIEW D1 (THE PILL PLATES THE EQUITY ROW): the 4-row
  // stack at 0.42H put the EQUITY cushion row at y 808-900 — fully inside
  // the caption band ("its right half hidden"; the row IS the joke of the
  // chart). The stack compresses (rows 78px, gaps 14) and lifts to 0.345H:
  // the EQUITY row now bottoms at 721, clear of the 742 two-row pill top.
  const bh = 78, gapY = 14;
  const y0 = H * 0.345;
  const widths = [1.0, 0.86, 0.72, 0.58];
  const tones = ['gold', 'up', 'neutral', 'down'];
  const subs = [
    'the lender\u2019s claim — first money out',
    'second claims on the collateral',
    'absorbs losses after the secured claims',
    'the cushion that protects everyone above',
  ];

  layers.forEach((label, i) => {
    const e = springTo(0, 1, Math.min(Math.max(t - 200 - i * 220, 0), 540), 180, 20);
    if (e <= 0.01) return;
    const y = y0 + i * (bh + gapY);
    const w = bw * widths[i];
    const isHi = highlight === i;
    const pulse = isHi ? 1 + Math.sin(t / 700) * 0.012 : 1;
    ctx.save();
    ctx.translate(bx + w / 2, y + bh / 2);
    ctx.scale(pulse * (0.95 + 0.05 * e), pulse * (0.95 + 0.05 * e));
    ctx.translate(-(bx + w / 2), -(y + bh / 2));
    if (isHi) glowBlob(ctx, bx + w / 2, y + bh / 2, 320, PALETTE.gold, 0.22);
    card(ctx, bx + (bw - w) / 2, y, w, bh, {
      r: 16,
      glow: isHi ? rgba(PALETTE.gold, 0.32) : undefined,
    });
    setFont(ctx, 34, 700, FONT_UI);
    ctx.textAlign = 'left';
    ctx.fillStyle = isHi ? PALETTE.goldDisplay : roomInk().ink;
    ctx.fillText(label.toUpperCase(), bx + (bw - w) / 2 + 44, y + bh / 2 + 4);
    // Z-FIX: on narrow rows the right-aligned sub ran into the label (EQUITY row).
    // Measure both; if the sub cannot fit beside the label, drop it under the label.
    const subX0 = bx + (bw - w) / 2 + 44;
    const labelW = ctx.measureText(label.toUpperCase()).width; // font is still 34/700 here
    ctx.font = '400 24px Inter';
    const subFits = ctx.measureText(subs[i]).width <= w - 88 - labelW - 40;
    if (subFits) {
      setFont(ctx, 24, 400, FONT_UI);
      ctx.fillStyle = PALETTE.inkFaint;
      ctx.textAlign = 'right';
      ctx.fillText(subs[i], bx + (bw - w) / 2 + w - 44, y + bh / 2 + 4);
    } else {
      setFont(ctx, 22, 400, FONT_UI);
      ctx.fillStyle = PALETTE.inkFaint;
      ctx.textAlign = 'left';
      ctx.fillText(subs[i], subX0, y + bh / 2 + 27);
    }
    ctx.restore();
    // the seniority arrow on the left
    if (i === 0) {
      const ap = clamp01((t - 900) / 500);
      if (ap > 0) {
        ctx.save();
        ctx.globalAlpha = ap;
        ctx.strokeStyle = rgba(PALETTE.gold, 0.7);
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(bx - 40, y0 - 8);
        ctx.lineTo(bx - 40, y0 + layers.length * (bh + gapY) - gapY + 8);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(bx - 52, y0 + 4);
        ctx.lineTo(bx - 40, y0 - 8);
        ctx.lineTo(bx - 28, y0 + 4);
        ctx.stroke();
        setFont(ctx, 24, 700, FONT_UI);
        ctx.textAlign = 'right';
        ctx.fillStyle = PALETTE.goldInk;
        ctx.fillText('priority', bx - 56, y0 + 4);
        ctx.restore();
      }
    }
  });

  // the risks — the label is not the guarantee
  // PART-3 R2 (F-16 — THE CHIP CROWD): the four risk chips drew at a fixed
  // 420px pitch — the 3rd and 4th pills touched. Measured widths + a real
  // wrap (the fraudDocs flag grammar): the row packs left-aligned and the
  // overflow drops to a second row, no two pills ever share an edge.
  if (mode === 'risks') {
    const rp = window4(t, 500, 800, 1e9, 1e9);
    if (rp > 0) {
      ctx.save();
      ctx.globalAlpha = rp;
      const risks = ['collateral worth less', 'intangibles that melt', 'unitranche\u2019s hidden priorities', 'impaired is impaired'];
      setFont(ctx, 26, 600, FONT_UI);
      let fx = 110, fy = 258;
      risks.forEach((r) => {
        const wChip = chipWidth(ctx, r, { size: 26, padX: 24 });
        if (fx + wChip > W - 110) { fx = 110; fy += 58; }
        chip(ctx, r, fx, fy, {
          size: 26, padX: 24, padY: 12,
          bg: rgba(PALETTE.downSoft, 0.5),
          fg: PALETTE.inkSoft,
          border: rgba(PALETTE.down, 0.6),
        });
        fx += wChip + 30;
      });
      ctx.restore();
    }
  }
  headline(g, String(s.title ?? ''), 110, 190);
}

// ── THE COVENANT CLOCK — timing is the value ─────────────────────────────────

export function covenantClockScene(g: SceneCtx): void {
  bg(g, 'up', true);
  const { ctx, W, H, t, s } = g;
  const mode2 = (s.mode2 as string) ?? 'maintenance';
  const laneY = H * 0.42;
  const laneGap = 170;
  // S7/U-2 + U11 (audit R4): the lane track shortens when the beat stages a
  // slot host (the host's certified target is the track's right end), and
  // the build mode's second lane reads as a REAL ghost lane — 0.55 alpha
  // sockets from t=600 — so the 27s build beat never reads as one-lane-empty.
  const hostRight = (s.hostSlot as string) === 'right';
  const tx0 = 150, tx1 = hostRight ? W - 380 : W - 150;
  const lanes = mode2 === 'compare'
    ? [
        { label: 'MAINTENANCE COVENANT', color: PALETTE.up, events: [[0.10, 'breach — month 3'], [0.34, 'negotiate · restructure'], [0.62, 'value still recoverable']] },
        { label: 'PAYMENT DEFAULT ONLY', color: PALETTE.down, events: [[0.66, 'default — month 9'], [0.88, 'negotiate — after value lost']] },
      ]
    : [
        { label: 'MAINTENANCE COVENANT', color: PALETTE.up, events: [[0.10, 'breach — month 3'], [0.34, 'negotiate · restructure'], [0.62, 'value still recoverable']] },
      ];

  lanes.forEach((lane, li) => {
    const ap = clamp01((t - 200 - li * 300) / 500);
    if (ap <= 0) return;
    const y = laneY + li * laneGap;
    ctx.save();
    ctx.globalAlpha = ap;
    setFont(ctx, 28, 700, FONT_UI);
    ctx.textAlign = 'left';
    ctx.fillStyle = lane.color;
    ctx.fillText(lane.label, tx0, y - 74);
    // the track
    ctx.strokeStyle = rgba(PALETTE.inkSoft, 0.35);
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(tx0, y);
    ctx.lineTo(tx0 + (tx1 - tx0) * ap, y);
    ctx.stroke();
    // the events pop
    lane.events.forEach(([fx, label], ei) => {
      const ep = clamp01((t - 500 - li * 300 - ei * 340) / 320);
      if (ep <= 0) return;
      const ex = tx0 + (tx1 - tx0) * (fx as number);
      const pop = springTo(0, 1, Math.min((t - 500 - li * 300 - ei * 340), 320), 190, 19);
      ctx.save();
      ctx.translate(ex, y);
      ctx.scale(pop, pop);
      ctx.fillStyle = lane.color;
      ctx.beginPath();
      ctx.arc(0, 0, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba(PALETTE.shadow, 0.6);
      ctx.lineWidth = 3;
      ctx.stroke();
      // F-21 (V15): 24 → 30px — the event labels are real content; at 24px
      // they died at the 320px feed twin (≤4px).
      setFont(ctx, 30, 600, FONT_UI);
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.inkSoft;
      const above = ei % 2 === 0;
      ctx.fillText(String(label), 0, above ? -34 : 50);
      ctx.restore();
    });
    ctx.restore();
  });

  // PART-3 R2 (F-19 — THE SPARSE CLOCK): the build mode drew ONE lane with
  // three dots for 27s — the film's emptiest data scene. The second lane
  // (the comparison the next beat delivers) now ghosts in from 1400ms: a
  // dashed track + its label at whisper alpha, no events yet. The frame
  // pre-announces the payoff and the mid band stops reading as bare room.
  if (mode2 !== 'compare') {
    // U11 (audit R4): the ghost lane arrives at 600ms (was 1400) and reads
    // at 0.55 alpha (was 0.34) — the build beat opens with BOTH lanes'
    // architecture on screen, so the room is never one-lane-empty.
    const gp = clamp01((t - 600) / 600);
    if (gp > 0) {
      const y = laneY + laneGap;
      ctx.save();
      ctx.globalAlpha = gp * 0.55;
      setFont(ctx, 28, 700, FONT_UI);
      ctx.textAlign = 'left';
      ctx.fillStyle = PALETTE.down;
      ctx.fillText('PAYMENT DEFAULT ONLY', tx0, y - 74);
      ctx.strokeStyle = rgba(PALETTE.inkSoft, 0.35);
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.setLineDash([16, 18]);
      ctx.beginPath();
      ctx.moveTo(tx0, y);
      ctx.lineTo(tx0 + (tx1 - tx0) * easeOutCubic(gp), y);
      ctx.stroke();
      ctx.setLineDash([]);
      // the two event slots the comparison beat fills — ghost sockets
      for (const fx of [0.66, 0.88]) {
        const ex = tx0 + (tx1 - tx0) * fx;
        ctx.strokeStyle = rgba(PALETTE.inkSoft, 0.4);
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(ex, y, 13, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // the value-loss bar — the comparison's payoff
  if (mode2 === 'compare') {
    const vp = clamp01((t - 1500) / 600);
    if (vp > 0) {
      const y = laneY + 1 * laneGap + 92;
      const bw = tx1 - tx0;
      ctx.save();
      ctx.globalAlpha = vp;
      setFont(ctx, 26, 600, FONT_UI);
      ctx.textAlign = 'left';
      ctx.fillStyle = PALETTE.inkFaint;
      ctx.fillText('value left when the lender finally reaches the table:', tx0, y);
      ctx.fillStyle = rgba(PALETTE.up, 0.7);
      roundRect(ctx, tx0, y + 18, bw * 0.62 * vp, 20, 10);
      ctx.fill();
      ctx.fillStyle = rgba(PALETTE.down, 0.7);
      roundRect(ctx, tx0 + bw * 0.66, y + 18, bw * 0.30 * vp, 20, 10);
      ctx.fill();
      // F-21 (V15): 24 → 30px, the payoff row's verdict words read at feed.
      setFont(ctx, 30, 700, FONT_UI);
      ctx.fillStyle = PALETTE.upVivid;
      ctx.fillText('more', tx0 + bw * 0.31, y + 54);
      ctx.fillStyle = PALETTE.downVivid;
      ctx.fillText('less', tx0 + bw * 0.81, y + 54);
      ctx.restore();
    }
  }
  headline(g, String(s.title ?? ''), 110, 190);
  // U-05 (F-12 — THE BUILD BAND): the build beat's lower band carries the
  // timing's own stake — a compact value card. The 27s build never reads
  // as one thin lane in a void; the card is the frame's second mass and
  // the anchor the market bar calls content from the first second.
  if (mode2 !== 'compare') {
    const vp = clamp01((t - 900) / 600);
    if (vp > 0) {
      const vx = tx0, vy = laneY + 150, vw = 560, vh = 96;
      ctx.save();
      ctx.globalAlpha = vp;
      card(ctx, vx, vy, vw, vh, { r: 16 });
      ctx.textAlign = 'left';
      setFont(ctx, 22, 700, FONT_UI);
      ctx.fillStyle = PALETTE.goldInk;
      ctx.fillText('WHY THE TIMING IS WORTH MONEY', vx + 30, vy + 36);
      setFont(ctx, 24, 600, FONT_UI);
      ctx.fillStyle = PALETTE.inkSoft;
      ctx.fillText('breach found early → value still recoverable', vx + 30, vy + 68);
      ctx.fillStyle = PALETTE.upVivid;
      ctx.beginPath();
      ctx.arc(vx + vw - 44, vy + vh / 2, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      registerRect('clock-value-card', vx, vy, vw, vh, 'content');
    }
  }
  // PART-3 R3 (F-03): the seam payload — the breach event pulses at
  // re-split group starts (the clock's visible content event).
  seamPulse(g, tx0 + (tx1 - tx0) * 0.10, laneY, 60);
}

// ── COV-LITE SHIFT — 10% → 48% ───────────────────────────────────────────────

export function covLiteShiftScene(g: SceneCtx): void {
  bg(g, 'up', true);
  const { ctx, W, H, t, s } = g;
  const bars = (s.bars as Array<{ label: string; pct: number; tone: string }>) ?? [];
  const caption = String(s.caption ?? '');
  headline(g, 'Covenant-lite is spreading', 110, 190);

  // MARKET VISUAL REVIEW D4 (TWO GEOMETRIES, ONE COMPARISON): the 2023
  // bar at 10% drew 42px tall x 240 wide with r12 corners and a cap
  // light — it read as a FLAT PILL beside 2025's standing block; the
  // viewer could not compare magnitudes. Same family for both years:
  // narrower columns (210), a wider gap, the corner radius proportional
  // to the bar's own height, and the cap light only on bars tall enough
  // to carry it. Two standing columns on one shared baseline.
  const bw = 112, bhMax = 420;
  const x0 = W / 2 - (bars.length * (bw + 260) - 260) / 2; // Z-FIX: gap was 420 here but 260 at placement → 80px left bias
  // F-02 iterate: at H*0.70 the year labels (yBase+48 → 804) and the mode
  // caption (guarded to ~766) collided in the guarded band. The whole
  // composition lifts to H*0.64: bars end at 688, year labels at 736,
  // caption at ~766 — three clear bands, no shared pixels.
  const yBase = H * 0.64;
  bars.forEach((b, i) => {
    const e = springTo(0, 1, Math.min(Math.max(t - 300 - i * 380, 0), 700), 150, 18);
    if (e <= 0.01) return;
    const bh = bhMax * (b.pct / 100) * e;
    const x = x0 + i * (bw + 260);
    // the bar — a glass column whose radius is PROPORTIONAL to its own
    // height: a short bar stays a column, never a pill (D4). The width
  // itself is column-narrow (112px): even the 10% bar reads as a standing
  // column beside the 48% tower — two bars of ONE family on ONE baseline.
    const br = Math.max(4, Math.min(10, bh * 0.28));
    ctx.save();
    ctx.fillStyle = rgba(PALETTE.shadow, 0.45);
    roundRect(ctx, x - 6, yBase - bh + 10, bw + 12, bh, br + 2);
    ctx.fill();
    const grad = ctx.createLinearGradient(0, yBase - bh, 0, yBase);
    grad.addColorStop(0, mixHex(TONE(b.tone).main, '#FFFFFF', 0.25));
    grad.addColorStop(1, TONE(b.tone).soft);
    ctx.fillStyle = grad;
    roundRect(ctx, x, yBase - bh, bw, bh, br);
    ctx.fill();
    ctx.strokeStyle = rgba(TONE(b.tone).main, 0.7);
    ctx.lineWidth = 2.5;
    roundRect(ctx, x, yBase - bh, bw, bh, br);
    ctx.stroke();
    // the cap light — only when the column can carry it
    if (bh > 90) {
      ctx.fillStyle = rgba('#FFFFFF', 0.25);
      roundRect(ctx, x + 10, yBase - bh + 8, bw - 20, 6, 3);
      ctx.fill();
    }
    // the shared-baseline tick under each column (the comparison anchor)
    ctx.strokeStyle = rgba(PALETTE.inkSoft, 0.5);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, yBase + 2);
    ctx.lineTo(x, yBase + 14);
    ctx.stroke();
    // the value + label
    setFont(ctx, 64, 700, FONT_DISPLAY);
    ctx.textAlign = 'center';
    ctx.fillStyle = TONE(b.tone).main;
    ctx.fillText(`${countUp(b.pct, clamp01((t - 300 - i * 380) / 800))}%`, x + bw / 2, yBase - bh - 34);
    setFont(ctx, 30, 600, FONT_UI);
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.fillText(b.label, x + bw / 2, captionSafeY(yBase + 48, 30));
    ctx.restore();
  });

  const cp = clamp01((t - 1300) / 500);
  if (cp > 0) {
    ctx.save();
    ctx.globalAlpha = cp;
    setFont(ctx, 26, 400, FONT_UI);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.inkFaint;
    ctx.fillText(caption, W / 2, captionSafeY(H * 0.80, 26));
    ctx.restore();
  }
}

// ── THE DENOMINATOR — 5.0x vs 6.25x ──────────────────────────────────────────

export function leverageMathScene(g: SceneCtx): void {
  bg(g, 'up', true);
  const { ctx, W, H, t, s } = g;
  const mode = (s.mode as string) ?? 'headline';
  headline(g, String(s.title ?? ''), 110, 190);

  const drawFrac = (cx: number, cy: number, num: string, den: string, result: string, tone: string, alpha: number): void => {
    ctx.save();
    ctx.globalAlpha = alpha;
    setFont(ctx, 58, 700, FONT_DISPLAY);
    ctx.textAlign = 'center';
    ctx.fillStyle = roomInk().ink;
    ctx.fillText(num, cx, cy - 22);
    ctx.fillText(den, cx, cy + 62);
    ctx.strokeStyle = rgba(PALETTE.inkSoft, 0.7);
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(cx - 120, cy + 18);
    ctx.lineTo(cx + 120, cy + 18);
    ctx.stroke();
    setFont(ctx, 84, 700, FONT_DISPLAY);
    ctx.fillStyle = TONE(tone).main;
    ctx.fillText(result, cx + 330, cy + 26);
    ctx.restore();
  };

  if (mode === 'headline') {
    drawFrac(W / 2 - 180, H * 0.50, 'Debt 500', 'EBITDA 100', '5.0x', 'gold', clamp01((t - 300) / 500));
    // U-11 (F-17): the headline beat teaches too — the phantom-earnings
    // correction lands at 1.2s beside the fraction, so the empty right
    // half carries the exact number the next beat will strike through.
    const cpH = clamp01((t - 1200) / 500);
    if (cpH > 0) {
      ctx.save();
      ctx.globalAlpha = cpH * 0.95;
      setFont(ctx, 31, 700, FONT_UI);
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.downVivid;
      // F05 (audit R4): the note centered at W*0.70 ran to x≈1594 — 114px
      // INTO the headline host's certified body band (1480..1720), the red
      // strikethrough disappearing behind him (13:10). The note shifts to
      // W*0.60: right edge ≈1402, 78px clear of the host envelope.
      ctx.fillText('30 of the 100 were assumed future savings', W * 0.60, H * 0.60);
      ctx.strokeStyle = rgba(PALETTE.downVivid, 0.85);
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(W * 0.60 - 250, H * 0.60 - 12);
      ctx.quadraticCurveTo(W * 0.60, H * 0.60 - 2, W * 0.60 + 262, H * 0.60 - 12);
      ctx.stroke();
      ctx.restore();
    }
  } else {
    // F-09: the outgoing fraction used to sit static while fading and the
    // incoming faded in at the SAME coordinates — the handover read as a
    // static double-print of two denominators. Real grammar: outgoing exits
    // left (slide −130px as it fades), incoming enters from +46px.
    const hA = clamp01(1 - (t - 300) / 400);
    if (hA > 0) drawFrac(W / 2 - 180 - (1 - hA) * 130, H * 0.50, 'Debt 500', 'EBITDA 100', '5.0x', 'gold', hA);
    const aA = clamp01((t - 620) / 600);
    if (aA > 0) {
      drawFrac(W / 2 - 180 + (1 - aA) * 46, H * 0.50, 'Debt 500', 'adjusted 80', '6.25x', 'down', aA);
      // the 30 of phantom earnings crossing out
      const cp = clamp01((t - 1000) / 500);
      if (cp > 0) {
        ctx.save();
        ctx.globalAlpha = cp;
        // MARKET VISUAL REVIEW D2: 27px → 31px — the strikethrough line is
        // real content (the phantom-earnings correction) and must read at
        // the 320 twin.
        setFont(ctx, 31, 700, FONT_UI);
        ctx.textAlign = 'center';
        ctx.fillStyle = PALETTE.downVivid;
        ctx.fillText('30 of the 100 were assumed future savings', W / 2, H * 0.645);
        ctx.strokeStyle = rgba(PALETTE.downVivid, 0.85);
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(W / 2 - 250, H * 0.645 - 12);
        ctx.quadraticCurveTo(W / 2, H * 0.645 - 2, W / 2 + 262, H * 0.645 - 12);
        ctx.stroke();
        ctx.restore();
      }
    }
  }
  const note = mode === 'headline'
    ? 'the headline read'
    : 'the same debt, a more conservative question';
  const np = clamp01((t - (mode === 'headline' ? 800 : 1500)) / 500);
  if (np > 0) {
    ctx.save();
    ctx.globalAlpha = np;
    setFont(ctx, 32, 600, FONT_UI);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.fillText(note, W / 2, captionSafeY(H * 0.80, 32));
    ctx.restore();
    declareOnScreenHeadline(note);
  }
  // U-05 (F-12 — THE EMPTY BAND): the worked example. Both modes left the
  // whole lower band bare around one fraction — the presenter's grip had
  // nothing to land on and the frame carried one content mass. The
  // denominator's own decomposition fills the band: current earnings vs
  // the phantom slice, the exact object the next beat strikes through.
  {
    const ep = clamp01((t - 700) / 600);
    if (ep > 0) {
      ctx.save();
      ctx.globalAlpha = ep;
      const exX = 300, exY = 710, exW = 940, exH = 112;
      card(ctx, exX, exY, exW, exH, { r: 18 });
      ctx.textAlign = 'left';
      setFont(ctx, 22, 700, FONT_UI);
      ctx.fillStyle = PALETTE.goldInk;
      ctx.fillText('WHAT THE DENOMINATOR IS MADE OF', exX + 32, exY + 34);
      const rows3: Array<[string, number, string]> = mode === 'headline'
        ? [['current operating earnings', 70, 'gold'], ['assumed future savings', 30, 'down']]
        : [['counted in the conservative question', 70, 'gold'], ['excluded as phantom', 30, 'down']];
      rows3.forEach(([lbl, v, tn], ri) => {
        const ry3 = exY + 64 + ri * 30;
        setFont(ctx, 21, 600, FONT_UI);
        ctx.fillStyle = PALETTE.inkSoft;
        ctx.fillText(lbl, exX + 32, ry3 + 6);
        ctx.fillStyle = PALETTE.track;
        roundRect(ctx, exX + 400, ry3 - 6, 360, 16, 8);
        ctx.fill();
        ctx.fillStyle = TONE(tn).vivid ?? TONE(tn).main;
        roundRect(ctx, exX + 400, ry3 - 6, 360 * (v / 100), 16, 8);
        ctx.fill();
        setFont(ctx, 21, 700, FONT_DISPLAY);
        ctx.fillStyle = TONE(tn).main;
        ctx.textAlign = 'right';
        ctx.fillText(`${v} of 100`, exX + exW - 36, ry3 + 6);
        ctx.textAlign = 'left';
      });
      ctx.restore();
      registerRect('leverage-panel', exX, exY, exW, exH, 'content');
    }
  }
}

// ── THE PIK TOGGLE ───────────────────────────────────────────────────────────

export function pikToggleScene(g: SceneCtx): void {
  bg(g, 'up', true);
  const { ctx, W, H, t, s } = g;
  const mode = (s.mode as string) ?? 'toggle';
  headline(g, String(s.title ?? ''), 110, 190);

  // the toggle — ON draws PIK interest into the balance
  const on = mode !== 'toggle' || t > 800;
  const tx = W * 0.30, ty = H * 0.40;
  ctx.save();
  ctx.translate(tx, ty);
  const knobX = on ? 52 : 0;
  const knobE = springTo(0, 1, Math.min(Math.max(t - (mode === 'toggle' ? 800 : 0), 0), 420), 190, 20);
  ctx.fillStyle = on ? rgba(PALETTE.gold, 0.35) : PALETTE.track;
  roundRect(ctx, -60, -30, 120, 60, 30);
  ctx.fill();
  ctx.strokeStyle = on ? rgba(PALETTE.goldDisplay, 0.8) : rgba(PALETTE.inkSoft, 0.5);
  ctx.lineWidth = 3;
  roundRect(ctx, -60, -30, 120, 60, 30);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-30 + knobX * knobE, 0, 22, 0, Math.PI * 2);
  ctx.fillStyle = on ? PALETTE.goldDisplay : PALETTE.inkSoft;
  ctx.fill();
  setFont(ctx, 26, 700, FONT_UI);
  ctx.textAlign = 'left';
  ctx.fillStyle = on ? PALETTE.goldInk : PALETTE.inkFaint;
  ctx.fillText('PIK TOGGLE', 80, 10);
  ctx.restore();

  // the loan balance — flat when OFF, compounding when ON
  const chartX = W * 0.30, chartY = H * 0.72, chartW = 640, chartH = 220;
  const bp = clamp01((t - 500) / 600);
  ctx.save();
  ctx.globalAlpha = bp;
  ctx.strokeStyle = rgba(PALETTE.inkSoft, 0.35);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(chartX, chartY);
  ctx.lineTo(chartX + chartW, chartY);
  ctx.stroke();
  // the accrual curve (rises with the toggle) and the cash line (flat)
  const grow = on ? easeInOutSine(clamp01((t - 900) / 1400)) : 0;
  ctx.strokeStyle = PALETTE.goldDisplay;
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(chartX, chartY - 8);
  for (let i = 0; i <= 40; i++) {
    const u = (i / 40) * Math.max(0.02, grow);
    ctx.lineTo(chartX + chartW * u, chartY - 8 - chartH * 0.55 * u * u);
  }
  ctx.stroke();
  ctx.strokeStyle = rgba(PALETTE.upVivid, 0.9);
  ctx.lineWidth = 5;
  ctx.setLineDash([10, 10]);
  ctx.beginPath();
  ctx.moveTo(chartX, chartY - 8 - chartH * 0.16);
  ctx.lineTo(chartX + chartW * bp, chartY - 8 - chartH * 0.16);
  ctx.stroke();
  ctx.setLineDash([]);
  setFont(ctx, 24, 600, FONT_UI);
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.goldInk;
  ctx.fillText('loan balance (accruing)', chartX + 8, chartY - chartH * 0.62);
  ctx.fillStyle = PALETTE.upVivid;
  ctx.fillText('cash interest (flat)', chartX + 8, chartY + 30);
  ctx.restore();

  if (mode === 'grow') {
    const wp = clamp01((t - 1200) / 500);
    if (wp > 0) {
      ctx.save();
      ctx.globalAlpha = wp;
      setFont(ctx, 32, 600, FONT_UI);
      ctx.textAlign = 'left';
      ctx.fillStyle = PALETTE.inkSoft;
      ctx.fillText('useful liquidity management — or a bigger debt to repay', chartX, chartY - chartH - 34);
      ctx.restore();
      declareOnScreenHeadline('useful liquidity management — or a bigger debt to repay');
    }
  }

  // U-11 (F-17) + U-12 (F-20): the right half stops being an empty room.
  // The host balances the film's dormant coinStack prop on his palm while
  // the accrual curve compounds — the PIK balance literally grows in his
  // hand (the balance is a live act, the prop's own design intent).
  // F-05 (R0 — THE DOUBLE BANKER): the balance figure draws ONLY on the
  // 'grow' beat. On the 'toggle' beat the slot host already stages the
  // left column — two identical bowler bankers in one frame was the
  // cheapest casting break in the film.
  {
    const pp = clamp01((t - 900) / 500);
    if (pp > 0 && mode === 'grow') {
      const pose = Stickman.poseAt(Math.max(0, t - 900), { gesture: 'present', speaking: false, seed: 77 });
      // PART-3 R2 (F-21): the balance host rises 1.3 → 1.6 — at 1.3 the
      // balanced stack drew as specks and the presenter read as a bystander.
      // At 1.6 with the screen-floored coins the PIK balance is a legible
      // live act on the frame's right column.
      // F-05 (R0): the balance act wears the PROF variant (round glasses +
      // the accessor rule) — a different cast member performs it, the
      // protagonist never meets himself.
      drawStickmanV2(ctx, W * 0.80, H * 0.76, 1.6, t, {
        pose,
        alpha: pp,
        look: -0.7,
        gazeY: -0.35,
        variant: 'prof',
        prop: 'coinStack',
        hostBody: true,
        parallax: false,
        subject: true,
        figureTag: 'host',
      }, 76);
    }
  }
}

// ── THE DOCUMENTS — alleged deception ────────────────────────────────────────

export function fraudDocsScene(g: SceneCtx): void {
  bg(g, 'down', true);
  const { ctx, W, H, t, s } = g;
  const entity = String(s.entity ?? '');
  const amount = String(s.amount ?? '');
  const amountLabel = String(s.amountLabel ?? '');
  const chain = (s.chain as string[]) ?? ['invoices', 'financing vehicle', 'lender'];
  const flags = (s.flags as string[]) ?? [];
  const alleged = String(s.mode ?? '') === 'alleged';

  headline(g, entity, 110, 190);

  // the amount — the hero numeral
  // F-02 (R0): the amount block drew at a fixed design x — under the ch6
  // hero push the label ran past the frame edge mid-word ("…alleg|"). The
  // numeral and its label now ride the scene's own keepOnScreenX law: the
  // composed camera can never crop the hero figure or its ALLEGED register.
  const ap = clamp01((t - 260) / 650);
  if (ap > 0) {
    ctx.save();
    ctx.globalAlpha = ap;
    setFont(ctx, 130, 700, FONT_DISPLAY);
    const amtHalf = ctx.measureText(amount).width / 2;
    const amtX = keepOnScreenX(W * 0.76, amtHalf + 30);
    glowBlob(ctx, amtX, H * 0.40, 300, PALETTE.down, 0.18);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.downVivid;
    ctx.fillText(amount, amtX, H * 0.44);
    setFont(ctx, 26, 400, FONT_UI);
    ctx.fillStyle = PALETTE.inkFaint;
    wrapText(ctx, amountLabel, 520, 26, 400).forEach((ln, i) => {
      ctx.fillText(ln, amtX, H * 0.50 + i * 36);
    });
    ctx.restore();
  }

  // the document chain
  // U-08 (audit F-03, 899s + 934s): the chain started at x0 177 — the first
  // paper exhibit's left edge sat at 57 design px, and at negative camX the
  // CAMERA pushed it past the frame edge (the clipped-INVOICES frame). The
  // chain's origin now keeps the first paper ≥ 260px from the design edge
  // (the certified camera travel ±92px cannot expose it), each paper
  // registers its rect so the exact-camera clamp protects it, and the tile
  // labels shrink-then-fit inside the paper's inner width (two lines) —
  // "ASSET-BACKED SECURITIES" never truncates against its neighbour again.
  const n = chain.length;
  const gap = 360;
  const x0 = Math.max(W * 0.28 - ((n - 1) * gap) / 2, 380);
  // MARKET VISUAL REVIEW D1 (THE TILE LABELS THE PILL CUT): the chain sat
  // at 0.66H with its labels at y+104 = 817 — under the caption pill. The
  // chain lifts to 0.60H and the labels move INSIDE the paper (D5).
  const y = H * 0.60;
  chain.forEach((label, i) => {
    const e = springTo(0, 1, Math.min(Math.max(t - 500 - i * 260, 0), 520), 185, 20);
    if (e <= 0.01) return;
    const cx = x0 + i * gap;
    ctx.save();
    ctx.translate(cx, y);
    ctx.scale(0.9 + 0.1 * e, 0.9 + 0.1 * e);
    // MARKET VISUAL REVIEW D5 (DARK-ON-DARK EXHIBITS): the tiles drew as
    // navy card() slabs on the navy room — the film's lowest-contrast
    // masses; "the documents that are supposed to feel like exhibits
    // vanish". Each document now draws as a LIGHT PAPER exhibit: the
    // ivory stock, the warm contour, deep-ink text lines — real evidence
    // the ALLEGED register can accuse. The label sits INSIDE the paper.
    ctx.fillStyle = rgba(PALETTE.shadow, 0.4);
    roundRect(ctx, -114, -66, 240, 148, 12);
    ctx.fill();
    ctx.fillStyle = '#F5F2E9';
    roundRect(ctx, -120, -74, 240, 148, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(31, 41, 66, 0.75)';
    ctx.lineWidth = 3;
    roundRect(ctx, -120, -74, 240, 148, 12);
    ctx.stroke();
    // the document's folded corner
    ctx.strokeStyle = 'rgba(31, 41, 66, 0.5)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(70, -74);
    ctx.lineTo(70, -46);
    ctx.lineTo(98, -46);
    ctx.stroke();
    // the suspect ticks — deep ink, the document's own text
    ctx.strokeStyle = 'rgba(31, 41, 66, 0.55)';
    ctx.lineWidth = 4;
    for (const dy of [-34, -8, 18]) {
      ctx.beginPath();
      ctx.moveTo(-70, dy);
      ctx.lineTo(30, dy);
      ctx.stroke();
    }
    // U-08: the label fits the paper's inner width (two lines, floor 22)
    ctx.textAlign = 'center';
    ctx.fillStyle = '#141B2E';
    const lns = fitLines(ctx, label.toUpperCase(), 200, 2, 25, 700, FONT_UI, 27);
    const yOff = 56 - (lns.length - 1) * 13;
    lns.forEach((ln: string, li: number) => ctx.fillText(ln, 0, yOff + li * 27));
    ctx.restore();
    registerRect(`fraud-doc-${i}`, cx - 120, y - 74, 240, 148, 'content');
    if (i < n - 1) {
      const lp = clamp01((t - 700 - i * 260) / 400);
      if (lp > 0) {
        ctx.save();
        ctx.globalAlpha = lp;
        ctx.strokeStyle = rgba(PALETTE.down, 0.7);
        ctx.lineWidth = 5;
        ctx.setLineDash([6, 12]);
        ctx.lineDashOffset = -t / 18;
        ctx.beginPath();
        ctx.moveTo(cx + 128, y);
        ctx.lineTo(cx + gap - 128, y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
    }
  });

  // U-12 (F-20): the 'prof' cast variant presents the document chain — the
  // analyst read (round glasses, no bowler) pointing INTO the exhibits the
  // beat is accusing. The chain's left flank was empty room; the presenter
  // claims it and points at the first document.
  // F10/F12 (Visual Quality Review — PRESENCE FLOOR): 1.15 drew a ~190px
  // speck pointing across a ~900px gap — the frame's narrator was its least
  // legible element. 1.42 puts him at the 22%-of-frame floor (≈238px body)
  // so the point verb reads at the 320 twin; x pulls right to keep the
  // wider body inside the left margin.
  {
    const profP = clamp01((t - 800) / 500);
    if (profP > 0) {
      const pose = Stickman.poseAt(Math.max(0, t - 800), { gesture: 'present', speaking: false, seed: 41 });
      drawStickmanV2(ctx, W * 0.115, H * 0.66, 1.42, t, {
        pose,
        alpha: profP,
        look: 0.6,
        gazeY: 0.25,
        variant: 'prof',
        hostBody: true,
        parallax: false,
        subject: true,
        figureTag: 'host',
        // F19 (audit R4 — THE ARM NEVER CROSSES THE EXHIBIT): the old target
        // sat at the paper's top-left corner, so the reach line crossed the
        // paper's face. The point now aims at the LEFT EDGE center — the arm
        // approaches alongside the exhibit and the fingertip presents it
        // (out-of-reach targets stop short by the U7 law; they never plate).
        pointAt: { x: x0 - 24, y: y + 92, w: 280, h: 180, hand: 'point', strength: 0.8 },
      }, 71);
    }
  }

  // the ALLEGED stamp
  const stampT = alleged ? 400 : 1500;
  const sp = clamp01((t - stampT) / 380);
  // F-07: the stamp was suppressed in 'alleged' mode (`!alleged`) — the beat
  // named for the register never showed it and the fast-pop branch was dead
  // code. It now draws in BOTH modes; 'alleged' pops it early (400ms).
  if (sp > 0) {
    ctx.save();
    ctx.globalAlpha = sp * 0.92;
    ctx.translate(W * 0.76, H * 0.60);
    ctx.rotate(-0.09);
    const k = 1 + (1 - easeOutBack(sp)) * 0.5;
    ctx.scale(k, k);
    ctx.strokeStyle = PALETTE.down;
    ctx.lineWidth = 6;
    roundRect(ctx, -168, -52, 336, 104, 12);
    ctx.stroke();
    setFont(ctx, 52, 700, FONT_UI);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.downVivid;
    ctx.fillText('ALLEGED', 0, 12);
    setFont(ctx, 20, 600, FONT_UI);
    ctx.fillText('charges — not convictions', 0, 84);
    ctx.restore();
  }

  // the flags
  // F-08: every flag drew at the same (110, 252) — 'collateral' stamped over
  // the ghost of 'misleading statements'. Wrap by measured width, max 2 rows.
  {
    setFont(ctx, 24, 600, FONT_UI);
    let fx = 110, fy = 252;
    flags.forEach((f, i) => {
      const fp = stagger(t, i, 240, 440, 900);
      if (fp <= 0) return;
      const wChip = chipWidth(ctx, f, { size: 24, padX: 20 });
      if (fx + wChip > W - 110) { fx = 110; fy += 54; }
      ctx.save();
      ctx.globalAlpha = fp;
      chip(ctx, f, fx, fy, {
        size: 24, padX: 20, padY: 10,
        bg: rgba(PALETTE.downSoft, 0.55),
        fg: PALETTE.inkSoft,
        border: rgba(PALETTE.down, 0.55),
        alpha: fp,
      });
      ctx.restore();
      fx += wChip + 18;
    });
  }
}

// ── THE MATURITY WALL — a schedule, not a cliff ──────────────────────────────

export function maturityWallScene(g: SceneCtx): void {
  bg(g, 'gold', true);
  const { ctx, W, H, t, s } = g;
  const bars = (s.bars as Array<{ label: string; pct: number; tone: string }>) ?? [];
  const caption = String(s.caption ?? '');
  const big = String(s.big ?? '');
  const bigLabel = String(s.bigLabel ?? '');
  headline(g, String(s.title ?? ''), 110, 190);

  const bw = 210;
  const bhMax = 360;
  const maxPct = Math.max(1, ...bars.map((b) => b.pct));
  // F-22 (V16): the inter-bar gap tightens 120 → 100 so the tall 'later'
  // tower's right edge clears the 37% callout column (bar 4 right edge
  // 1530 vs the numeral's left edge ~1542).
  const x0 = W / 2 - (bars.length * (bw + 100) - 100) / 2;
  // MARKET VISUAL REVIEW D1 (THE YEAR AXIS UNDER THE PILL): the baseline
  // at 0.72H put the year labels at y 824 — inside the caption band. The
  // wall stands on 0.635H: the labels bottom at ~732, clear of the 742
  // two-row pill top; the bars still tower through the mid band.
  const yBase = H * 0.635;
  bars.forEach((b, i) => {
    const e = springTo(0, 1, Math.min(Math.max(t - 300 - i * 220, 0), 640), 160, 19);
    if (e <= 0.01) return;
    const bh = bhMax * (b.pct / maxPct) * e;
    const x = x0 + i * (bw + 120);
    ctx.save();
    ctx.fillStyle = rgba(PALETTE.shadow, 0.45);
    roundRect(ctx, x - 6, yBase - bh + 10, bw + 12, bh, 14);
    ctx.fill();
    const isNear = b.tone === 'gold';
    const grad = ctx.createLinearGradient(0, yBase - bh, 0, yBase);
    grad.addColorStop(0, isNear ? PALETTE.goldDisplay : mixHex(TONE(b.tone).main, '#FFFFFF', 0.15));
    grad.addColorStop(1, isNear ? PALETTE.goldWash : TONE(b.tone).soft);
    ctx.fillStyle = grad;
    roundRect(ctx, x, yBase - bh, bw, bh, 12);
    ctx.fill();
    ctx.strokeStyle = rgba(isNear ? PALETTE.gold : TONE(b.tone).main, 0.7);
    ctx.lineWidth = 2.5;
    roundRect(ctx, x, yBase - bh, bw, bh, 12);
    ctx.stroke();
    ctx.fillStyle = rgba('#FFFFFF', 0.22);
    roundRect(ctx, x + 10, yBase - bh + 8, bw - 20, 6, 3);
    ctx.fill();
    // U-09a (audit): the wall carried year labels only — the 13/12/12/63
    // percentages lived in the VO alone, and the tallest teal bar dwarfed
    // the three gold bars with no numbers to reconcile. Each bar now
    // carries its pct INSIDE its own cap (ink on the bar's own gradient,
    // clear of the 37% callout column by construction).
    if (e > 0.55) {
      setFont(ctx, 30, 700, FONT_UI);
      ctx.textAlign = 'center';
      ctx.fillStyle = rgba(PALETTE.inkDeep, clamp01((e - 0.55) / 0.45));
      ctx.fillText(Math.round(b.pct) + '%', x + bw / 2, yBase - bh + 38);
    }
    setFont(ctx, 28, 600, FONT_UI);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.fillText(b.label, x + bw / 2, captionSafeY(yBase + 42, 30));
    ctx.restore();
  });
  // the axis row is REGISTERED so the guard owns it against the pill
  registerRect('maturity-axis', x0 - 20, yBase + 16, bars.length * (bw + 120), 36, 'content');

  // the 37% callout — MARKET VISUAL REVIEW D3: the bigLabel drew at a
  // fixed width and clipped the frame edge ("matures 2026-202…"). It now
  // fits to the right margin, wrapping to two lines when needed.
  // F-22 (V16): the numeral column shifts right (W*0.855) and the label
  // right-aligns at the frame margin, so neither the numeral nor the
  // 'matures' label intersects the teal tower anymore.
  const bp = clamp01((t - 1200) / 600);
  if (bp > 0 && big) {
    ctx.save();
    ctx.globalAlpha = bp;
    setFont(ctx, 96, 700, FONT_DISPLAY);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.goldDisplay;
    // F-04 (R0): the callout anchors ABOVE the 2026-2028 gold group — the
    // number DESCRIBES that group, and above the short bars there is always
    // open, camera-safe room. The old right-column placement kissed the
    // teal tower (22px) and, pushed right under the camera, ran off the
    // frame edge entirely.
    const bigHalf = ctx.measureText(big).width / 2;
    const groupCx = keepOnScreenX(x0 + bw / 2 + (bw + 120), bigHalf + 30);
    ctx.fillText(big, groupCx, yBase - 130);
    setFont(ctx, 26, 400, FONT_UI);
    ctx.fillStyle = PALETTE.inkSoft;
    // F-11: shrink-then-fit (was a silent 2-line slice)
    fitLines(ctx, bigLabel, 420, 2, 26, 400, FONT_UI, 32).forEach((ln, li) => {
      ctx.fillText(ln, groupCx, yBase - 92 + li * 32);
    });
    ctx.restore();
  }
  // MARKET VISUAL REVIEW D2 (THE 14PX-GREY SOURCE LINE): the caption drew
  // at 26px inkFaint in the caption band — dead micro-text the codec
  // spends bits on. It lifts into a readable glass chip under the
  // headline (the sourcing is brand honesty, it must READ).
  const cp = clamp01((t - 800) / 500);
  if (cp > 0 && caption) {
    ctx.save();
    ctx.globalAlpha = cp;
    // F-21 (V15): 25 → 28px, the source chip reads at the feed twin.
    setFont(ctx, 28, 600, FONT_UI);
    const ctw = Math.min(ctx.measureText(caption).width, 1240);
    ctx.fillStyle = rgba(PALETTE.shadow, 0.55);
    roundRect(ctx, 94, 232, ctw + 56, 48, 24);
    ctx.fill();
    ctx.strokeStyle = rgba(PALETTE.cardBorder, 0.8);
    ctx.lineWidth = 2;
    roundRect(ctx, 94, 232, ctw + 56, 48, 24);
    ctx.stroke();
    ctx.fillStyle = rgba(PALETTE.inkSoft, 0.95);
    ctx.textAlign = 'left';
    ctx.fillText(caption, 122, 263);
    registerRect('maturity-source', 94, 232, ctw + 56, 48, 'content');
    ctx.restore();
  }
  // PART-3 R3 (F-03): the seam payload — the axis rule re-draws at re-split
  // group starts (a content event in the long wall hold).
  seamRule(g, x0, yBase + 34, bars.length * (bw + 120) - 120);
}

// ── VALUE vs ACCESS — the split screen ───────────────────────────────────────

export function valueLiquidityScene(g: SceneCtx): void {
  bg(g, 'neutral', true);
  const { ctx, W, H, t, s } = g;
  const mode = (s.mode as string) ?? 'value';
  headline(g, String(s.title ?? 'VALUE vs ACCESS'), 110, 190);

  // LEFT — the valuation card (a slow stepped curve)
  // F-04: in stats mode the two panels compress (420→330) and drop so the
  // payoff stat cards own the top band (240–~400) — clear of the panels AND
  // of the karaoke caption zone (cards used to draw at H*0.795=858, plated
  // by the caption pill for the whole beat; the pill's ±600px horizontal
  // yield cannot escape a full-width card row).
  // U-09b (audit F-17b, 1158s): both panels spanned 128-1792 with the slot
  // host (hostX 150) standing INSIDE the left panel — the teal curve drew
  // behind his torso and his body covered the panel's own label. The
  // panels narrow 780→640 and shift right, opening a 92px presenter lane
  // on the left margin; the declared hostTarget re-aims at the panel's
  // left-top area (script-side) so the point lands ON the curve.
  const lw = 640, lh = mode === 'stats' ? 330 : 420;
  const lx = W * 0.335 - lw / 2;
  const ly = mode === 'stats' ? 445 : H * 0.50 - lh / 2 + 10;
  const e1 = springTo(0, 1, Math.min(Math.max(t - 150, 0), 560), 175, 20);
  ctx.save();
  ctx.translate(lx + lw / 2, ly + lh / 2);
  ctx.scale(0.94 + 0.06 * e1, 0.94 + 0.06 * e1);
  ctx.translate(-(lx + lw / 2), -(ly + lh / 2));
  card(ctx, lx, ly, lw, lh, { r: 22 });
  setFont(ctx, 30, 700, FONT_UI);
  ctx.textAlign = 'left';
  ctx.fillStyle = roomInk().ink;
  ctx.fillText('LOAN VALUATION', lx + 44, ly + 64);
  setFont(ctx, 27, 400, FONT_UI);
  ctx.fillStyle = PALETTE.inkSoft;
  ctx.fillText('periodic marks · judgment · lag', lx + 44, ly + 102);
  // the stepped curve
  const cp = clamp01((t - 500) / 800);
  // U21 (Market Visual Review §4.5.2 — EVERY CHART GETS AN ANCHOR): the
  // decorative curve drew with no baseline and no endpoints — "a default
  // matplotlib shape". The panel now carries a drawn baseline, marked
  // endpoints (an origin dot + a live head dot on the last mark) and a
  // period label — the marks read as periodic valuation marks, not a squiggle.
  const baseY2 = ly + lh * 0.845;
  ctx.strokeStyle = rgba(PALETTE.grid, 0.9);
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(lx + 44, baseY2);
  ctx.lineTo(lx + lw - 44, baseY2);
  ctx.stroke();
  ctx.strokeStyle = rgba(PALETTE.grid, 0.55);
  ctx.lineWidth = 1.5;
  for (const u of [0.25, 0.5, 0.75]) {
    const gx = lx + 60 + (lw - 120) * u;
    ctx.beginPath();
    ctx.moveTo(gx, baseY2);
    ctx.lineTo(gx, baseY2 - 10);
    ctx.stroke();
  }
  ctx.strokeStyle = PALETTE.upVivid;
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  const steps = 9;
  for (let i = 0; i <= steps * cp; i++) {
    const u = i / steps;
    const px = lx + 60 + (lw - 120) * u;
    const py = ly + lh * 0.62 - Math.sin(u * 4.2) * lh * 0.10 - u * lh * 0.16;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
    if (i < steps) {
      const u2 = Math.min(1, (i + 0.42) / steps) * cp;
      const px2 = lx + 60 + (lw - 120) * Math.min(1, (i + 0.42) / steps);
      const py2 = ly + lh * 0.62 - Math.sin(Math.min(1, (i + 0.42) / steps) * 4.2) * lh * 0.10 - Math.min(1, (i + 0.42) / steps) * lh * 0.16;
      ctx.lineTo(px2, py2);
    }
  }
  ctx.stroke();
  // the marked endpoints — origin + the live head of the series
  const headU = Math.min(1, steps * cp) / steps;
  const hx2 = lx + 60 + (lw - 120) * headU;
  const hy2 = ly + lh * 0.62 - Math.sin(headU * 4.2) * lh * 0.10 - headU * lh * 0.16;
  ctx.fillStyle = PALETTE.upVivid;
  ctx.beginPath();
  ctx.arc(lx + 60, ly + lh * 0.62, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(hx2, hy2, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = rgba(PALETTE.upVivid, 0.4);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(hx2, hy2, 17, 0, Math.PI * 2);
  ctx.stroke();
  // the period label rides the baseline (a protected reading rect)
  setFont(ctx, 21, 600, FONT_UI);
  ctx.fillStyle = PALETTE.inkFaint;
  ctx.textAlign = 'left';
  // F14 (audit R4): the axis label clamps INSIDE the panel — at the tall
  // layout it printed on the panel's bottom edge (19:10-21:10).
  const axisY = Math.min(baseY2 + 30, ly + lh - 24);
  ctx.fillText('periodic marks →', lx + 44, axisY);
  registerRect('valuation-axis', lx + 44, axisY - 22, 220, 34, 'content');
  ctx.restore();

  // RIGHT — the redemption queue card (F-04: compressed in stats mode, see left)
  const rw = 640, rh = mode === 'stats' ? 330 : 420;
  const rx = W * 0.775 - rw / 2;
  const ry = mode === 'stats' ? 445 : H * 0.50 - rh / 2 + 10;
  // F-04: scale the queue's fixed vertical rhythm with the shorter card
  const qk = mode === 'stats' ? 330 / 420 : 1;
  const e2 = springTo(0, 1, Math.min(Math.max(t - 350, 0), 560), 175, 20);
  ctx.save();
  ctx.translate(rx + rw / 2, ry + rh / 2);
  ctx.scale(0.94 + 0.06 * e2, 0.94 + 0.06 * e2);
  ctx.translate(-(rx + rw / 2), -(ry + rh / 2));
  card(ctx, rx, ry, rw, rh, { r: 22 });
  setFont(ctx, 30, 700, FONT_UI);
  ctx.textAlign = 'left';
  ctx.fillStyle = roomInk().ink;
  ctx.fillText('REDEMPTION QUEUE', rx + 44, ry + 64);
  setFont(ctx, 27, 400, FONT_UI);
  ctx.fillStyle = PALETTE.inkSoft;
  ctx.fillText('quarterly windows · caps · waiting', rx + 44, ry + 102);
  // the waiting dots + the gate bar
  const dp = clamp01((t - 700) / 700);
  const gate = s.gate as { req: string; rep: string; note: string } | undefined;
  for (let i = 0; i < 7; i++) {
    const dpp = clamp01(dp * 7 - i);
    if (dpp <= 0) break;
    const dx = rx + 90 + i * 92;
    const dy = ry + 180 * qk + Math.sin(t / 900 + i) * 4;
    ctx.globalAlpha = dpp;
    ctx.beginPath();
    ctx.arc(dx, dy, 17, 0, Math.PI * 2);
    ctx.fillStyle = i < 5 ? rgba(PALETTE.gold, 0.85) : rgba(PALETTE.inkSoft, 0.45);
    ctx.fill();
    if (i === 4) {
      // the gate — the 5% cap line
      ctx.strokeStyle = PALETTE.down;
      ctx.lineWidth = 5;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.moveTo(rx + 60, ry + 236 * qk);
      ctx.lineTo(rx + rw - 60, ry + 236 * qk);
      ctx.stroke();
      ctx.setLineDash([]);
      setFont(ctx, 22, 700, FONT_UI);
      ctx.fillStyle = PALETTE.downVivid;
      ctx.textAlign = 'left';
      ctx.fillText('the quarterly cap', rx + 62, ry + 264 * qk);
    }
  }
  ctx.globalAlpha = 1;
  if (gate) {
    setFont(ctx, 28, 700, FONT_UI);
    ctx.fillStyle = PALETTE.goldInk;
    ctx.fillText(`${gate.req} requested  →  ${gate.rep} repurchased`, rx + 44, ry + 330 * qk);
    setFont(ctx, 22, 400, FONT_UI);
    ctx.fillStyle = PALETTE.inkFaint;
    ctx.fillText(gate.note, rx + 44, ry + 366 * qk);
  }
  ctx.restore();

  // the bridge arrow
  const bp = clamp01((t - 900) / 500);
  if (bp > 0) {
    ctx.save();
    ctx.globalAlpha = bp;
    ctx.strokeStyle = rgba(PALETTE.gold, 0.6);
    ctx.lineWidth = 5;
    ctx.setLineDash([4, 14]);
    ctx.lineDashOffset = -t / 22;
    ctx.beginPath();
    ctx.moveTo(W * 0.27 + lw / 2 + 30, H * 0.50);
    ctx.lineTo(W * 0.73 - rw / 2 - 30, H * 0.50);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // the stats mode — the fund's answers
  const stats = s.stats as Array<{ big: string; label: string; tone: string }> | undefined;
  if (mode === 'stats' && stats) {
    const n = stats.length;
    const cw = Math.min(430, (rw + lw) / n - 40);
    stats.forEach((st, i) => {
      const e = springTo(0, 1, Math.min(Math.max(t - 400 - i * 240, 0), 520), 185, 20);
      if (e <= 0.01) return;
      statCard(ctx, {
        // F-04: top band (clear of panels and captions) + the x-origin was a
        // tautology that centered-left-shifted the row by cw/2 — center the
        // FULL row, matching the P1 statCards fix.
        // F14 (audit R4): compact cards with 3-line labels grow to ~222px —
        // at y 222 the plate+shadow grazed the panels' top corners (20:40).
        // The row rides at y 190: 33px of certified air above the panels.
        x: W / 2 - (n * cw + (n - 1) * 50) / 2 + i * (cw + 50),
        y: 190,
        w: cw,
        h: 0,
        big: st.big,
        label: st.label,
        tone: st.tone,
        p: clamp01((t - 400 - i * 240) / 700),
        t,
        compact: true,
      });
    });
  }

  if (mode === 'cap' || mode === 'fair') {
    const cp = clamp01((t - 1000) / 500);
    if (cp > 0) {
      const cap = mode === 'fair'
        ? 'a public price can overshoot · a private mark can lag — neither is automatically right'
        : 'the cap protects the fund — and the exiting investor waits';
      ctx.save();
      ctx.globalAlpha = cp;
      setFont(ctx, 32, 600, FONT_UI);
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.inkSoft;
      ctx.fillText(cap, W / 2, captionSafeY(H * 0.83, 32));
      ctx.restore();
      declareOnScreenHeadline(cap);
    }
  }
}

// ── THE RETURN COLUMNS — three answers ───────────────────────────────────────

export function returnColumnsScene(g: SceneCtx): void {
  bg(g, 'gold', true);
  const { ctx, W, H, t, s } = g;
  const cols = (s.cols as Array<{ big: string; label: string; tag: string; tone: string }>) ?? [];
  headline(g, String(s.title ?? ''), 110, 190);

  // MARKET VISUAL REVIEW B2 (NAME-TRUE COMPOSITION): the "columns" drew
  // as the same floating card row as statCards. They now ARE columns —
  // glass pillars RISING from a drawn baseline (plinth + ticks), values
  // carried in the pillar heads, the caveat tags seated on the plinth.
  // A colonnade, not a card row.
  const n = cols.length;
  const pw = Math.min(300, (W - 320) / n - 70);
  const ph = 330;
  const baseY = H * 0.66;
  const span = n * (pw + 90) - 90;
  const bx0 = W / 2 - span / 2;
  // the baseline + plinth ticks
  {
    const bp = clamp01((t - 200) / 600);
    if (bp > 0) {
      ctx.save();
      ctx.globalAlpha = bp;
      ctx.strokeStyle = rgba(PALETTE.gold, 0.5);
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(bx0 - 50, baseY);
      ctx.lineTo(bx0 - 50 + (span + 100) * easeOutCubic(bp), baseY);
      ctx.stroke();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = rgba(PALETTE.gold, 0.3);
      for (let i = 0; i <= n; i++) {
        const tx = bx0 - 50 + i * (pw + 90);
        ctx.beginPath();
        ctx.moveTo(tx, baseY + 2);
        ctx.lineTo(tx, baseY + 16);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
  cols.forEach((c, i) => {
    const e = springTo(0, 1, Math.min(Math.max(t - 250 - i * 320, 0), 560), 180, 20);
    if (e <= 0.01) return;
    const cx = bx0 + pw / 2 + i * (pw + 90);
    const grow = easeOutCubic(clamp01(e));
    const colH = ph * grow;
    const topY = baseY - colH;
    ctx.save();
    if (i === 0) glowBlob(ctx, cx, baseY - colH / 2, 300, PALETTE.gold, 0.16);
    // the pillar — glass shaft with the one-light vertical gradient
    const grad = ctx.createLinearGradient(0, topY, 0, baseY);
    grad.addColorStop(0, mixHex(TONE(c.tone).main, '#FFFFFF', 0.12));
    grad.addColorStop(1, TONE(c.tone).soft);
    ctx.fillStyle = grad;
    roundRect(ctx, cx - pw / 2, topY, pw, colH, 14);
    ctx.fill();
    ctx.strokeStyle = rgba(TONE(c.tone).main, 0.65);
    ctx.lineWidth = 2.5;
    roundRect(ctx, cx - pw / 2, topY, pw, colH, 14);
    ctx.stroke();
    // the shaft's fluting — two hairlines the light catches
    ctx.strokeStyle = rgba('#FFFFFF', 0.20);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - pw / 2 + 16, topY + 12);
    ctx.lineTo(cx - pw / 2 + 16, baseY - 12);
    ctx.moveTo(cx + pw / 2 - 16, topY + 12);
    ctx.lineTo(cx + pw / 2 - 16, baseY - 12);
    ctx.stroke();
    // the capital — the index badge at the pillar's head
    ctx.fillStyle = rgba(TONE(c.tone).main, 0.18);
    ctx.beginPath();
    ctx.arc(cx, topY + 54, 26, 0, Math.PI * 2);
    ctx.fill();
    setFont(ctx, 26, 700, FONT_UI);
    ctx.textAlign = 'center';
    ctx.fillStyle = TONE(c.tone).main;
    ctx.fillText(String(i + 1), cx, topY + 46);
    // the big value — carried in the pillar head
    setFont(ctx, i === 2 ? 62 : 58, 700, FONT_DISPLAY);
    // F-25 (R0 — THE UNREADABLE NUMERAL): the value inherited the capital
    // badge's tone.main fill — "9.46%" printed TEAL ON the teal pillar
    // (≈1.15:1) and "≈ 0" coral on coral (22:12/22:40 frames). The hero
    // number rides INK DEEP — white on every pillar tone (≥7:1).
    ctx.fillStyle = rgba('#FFFFFF', 0.96);
    const bigLines = c.big.length > 10 ? c.big.split(' vs ') : [c.big];
    bigLines.slice(0, 2).forEach((bl, bi) => {
      ctx.fillText(bl, cx, topY + 148 + bi * 62);
    });
    // label — inside the shaft, under the value. UG FIX (audit R3): the
    // label started at a fixed topY+236 while two-line values ("8.9% vs
    // 6.1%") occupy through topY+210 — the 23px label printed ON the "6.1%"
    // glyph bottoms (22:10/22:40). The label now starts BELOW the value
    // block's real extent.
    setFont(ctx, 23, 400, FONT_UI);
    ctx.fillStyle = PALETTE.inkSoft;
    const labelY0 = topY + 148 + bigLines.length * 62 + 10;
    fitLines(ctx, c.label, pw - 56, 3, 23, 400, FONT_UI, 30).forEach((ln, li) => {
      ctx.fillText(ln, cx, labelY0 + li * 30);
    });
    // the caveat tag — the verdict LINTEL above the colonnade
    // F-21 (V15): 22 → 28px floor — the tags are the pillars' sourcing
    // verdicts; at 22px they vanished at the feed twin. TWO collision
    // guards: (1) long tags shrink 28 → 22 (the engine's hard type floor)
    // instead of growing past the neighbour's pitch (390px); (2) the row
    // sits ABOVE the colonnade (topY−58 — between the headline and the
    // pillar heads): at the old under-the-baseline spot the yielding
    // caption pill plated the row, and on the plinth it hit the pillar
    // labels. The lintel band is guard-registered so the caption pill
    // always yields around it.
    ctx.strokeStyle = rgba(TONE(c.tone).main, 0.65);
    ctx.lineWidth = 2.5;
    let tagFs = 28;
    setFont(ctx, tagFs, 700, FONT_UI);
    let tagW = ctx.measureText(c.tag.toUpperCase()).width + 44;
    while (tagW > 360 && tagFs > 22) {
      tagFs -= 2;
      setFont(ctx, tagFs, 700, FONT_UI);
      tagW = ctx.measureText(c.tag.toUpperCase()).width + 44;
    }
    const tagY = topY - 58;
    roundRect(ctx, cx - tagW / 2, tagY, tagW, tagFs + 22, (tagFs + 22) / 2);
    ctx.stroke();
    ctx.fillStyle = TONE(c.tone).main;
    ctx.fillText(c.tag.toUpperCase(), cx, tagY + tagFs + 6);
    ctx.restore();
  });
  // the lintel band is protected content — the caption pill always yields
  // (baseY − ph − 70 clears the tallest pillar's head by ~70px)
  registerRect('col-tags', bx0 - 60, baseY - ph - 70, span + 120, 78, 'content');
  // PART-3 R3 (F-03): the seam payload — the plinth rule re-draws at
  // re-split group starts (the colonnade's visible content event).
  seamRule(g, bx0 - 50, baseY + 30, span + 100);
}

// ── THE CHECKLIST — five questions, saveable ─────────────────────────────────

export function checklistScene(g: SceneCtx): void {
  bg(g, 'gold');
  const { ctx, W, H, t, s } = g;
  const items = (s.items as string[]) ?? [];
  // F-26 (R0): the intro beat shipped five ghost rows and zero content for
  // ~7s. The checklist's own first question previews as a semi-solid row
  // from 700ms — the card reads as a checklist beginning, not an empty plate.
  const introPreview = items.length === 0 && (s.mode as string) === 'intro'
    ? 'how much of the income is cash?' : '';
  headline(g, String(s.title ?? ''), 110, 190);

  // the checklist card — U6: the pitch tightens (96 → 78) and the card's
  // bottom is HELD above the caption band (design ≤ 780): under the
  // beat's push-in camera the old 608px card mapped 110px into the
  // one-row pill (the guard's captionClearance pair, depth 92).
  // U-10 (F-13): the 89-second single-composition hold breaks — the card
  // alternates sides per beat (s.side 'left'|'right') so every new question
  // is a NEW framing, and the newest item's box waits UNCHECKED until the
  // next beat checks it (a checklist that fills in, not one pre-ticked).
  // PART-3 R2 (F-20 — THE EMPTY CARD): the intro beat drew a card with ONE
  // row (or zero) — a near-empty plate for ~7s. The card now RESERVES all
  // five rows from the first frame: filled rows carry the questions, the
  // remaining rows show ghost slots (faint numeral + hairline + empty
  // checkbox) so the frame reads as a checklist being filled in, never as
  // an empty card. Constant height also kills the per-beat card reflow.
  const cw = 1240, ch = 136 + 5 * 78;
  // U-09c (audit F-08, checklist strip 1450-1455s): the side flip between
  // beats was a HARD restage — the card teleported mid-sentence (the
  // glitch read). The flip now GLIDES: sideShift eases in over 240ms at
  // each beat start, so the card travels to its new framing as a designed
  // move. (The residual size reset at 12s-cap seams is the director's cap
  // machinery — out of this scene's scope; the glide removes the teleport.)
  // F-03 (R0): the ±170 shift is camera-clamped — under the ch10 push the
  // shifted card's right edge AND the host at hostX 1700 both ran off the
  // frame (the half-off-frame checklist frame). The shift shrinks with the
  // composed camera scale so card + host stay inside the 24px safe band.
  const camSCl = camState.scale || 1;
  const shiftMax = Math.max(0, 170 - Math.max(0, (camSCl - 1.06) * 700));
  const sideShift = ((s.side as string) === 'right' ? shiftMax : (s.side as string) === 'left' ? -shiftMax : 0)
    * easeOutCubic(clamp01(g.beatT / 240));
  const cx = W / 2 - cw / 2 + sideShift, cy = Math.min(H * 0.545 - ch / 2 + 20, 780 - ch);
  const e = springTo(0, 1, Math.min(Math.max(t - 120, 0), 620), 170, 21);
  ctx.save();
  ctx.translate(cx + cw / 2, cy + ch / 2);
  ctx.scale(0.95 + 0.05 * e, 0.95 + 0.05 * e);
  ctx.translate(-(cx + cw / 2), -(cy + ch / 2));
  card(ctx, cx, cy, cw, ch, { r: 26, glow: rgba(PALETTE.gold, 0.22) });
  // the header
  setFont(ctx, 28, 700, FONT_UI);
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.goldInk;
  ctx.fillText('BEYOND THE SPREAD · THE FIVE QUESTIONS', cx + 64, cy + 70);
  ctx.strokeStyle = rgba(PALETTE.gold, 0.5);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx + 64, cy + 92);
  ctx.lineTo(cx + cw - 64, cy + 92);
  ctx.stroke();
  // the items
  items.forEach((item, i) => {
    const ip = stagger(t, i, 260, 480, 400);
    if (ip <= 0) return;
    const iy = cy + 136 + i * 78;
    ctx.save();
    ctx.globalAlpha = ip;
    // the gold numeral — U-06: ANSWERED rows' numerals flip gold → ink so
    // the page visibly completes as the checklist fills (the current
    // question owns the gold; the past ones settle to the ink register).
    const answered = i < items.length - 1;
    setFont(ctx, 44, 700, FONT_DISPLAY);
    ctx.fillStyle = answered ? rgba(PALETTE.inkFaint, 0.9 * clamp01(ip * 1.2 - 0.2)) : PALETTE.goldDisplay;
    ctx.fillText(String(i + 1), cx + 64, iy);
    // the question
    setFont(ctx, 30, 600, FONT_UI);
    ctx.fillStyle = roomInk().ink;
    ctx.fillText(item, cx + 128, iy);
    // the checkbox — U-10: items BEFORE the current one show the gold
    // check; the current item's box stays empty until the next beat
    // (the newest question is the one being asked NOW).
    const cbx = cx + cw - 110;
    ctx.strokeStyle = rgba(PALETTE.inkSoft, 0.5);
    ctx.lineWidth = 3;
    roundRect(ctx, cbx - 22, iy - 34, 44, 44, 10);
    ctx.stroke();
    const check = i < items.length - 1 ? clamp01(ip * 1.3 - 0.3) : 0;
    if (check > 0) {
      ctx.strokeStyle = PALETTE.goldDisplay;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      const k = easeOutBack(check);
      ctx.beginPath();
      ctx.moveTo(cbx - 12, iy - 12);
      ctx.lineTo(cbx - 12 + 10 * k, iy - 2);
      ctx.lineTo(cbx + 12, iy - 2 - 16 * k);
      ctx.stroke();
    }
    ctx.restore();
  });
  // F-26: the intro preview — question 1 arrives as a semi-solid row
  if (introPreview) {
    const pp = clamp01((t - 700) / 500);
    if (pp > 0) {
      const iy = cy + 136;
      ctx.save();
      ctx.globalAlpha = 0.6 * pp;
      setFont(ctx, 44, 700, FONT_DISPLAY);
      ctx.fillStyle = PALETTE.goldDisplay;
      ctx.fillText('1', cx + 64, iy);
      setFont(ctx, 30, 600, FONT_UI);
      ctx.fillStyle = roomInk().ink;
      ctx.fillText(introPreview, cx + 128, iy);
      const cbx = cx + cw - 110;
      ctx.strokeStyle = rgba(PALETTE.inkSoft, 0.5);
      ctx.lineWidth = 3;
      roundRect(ctx, cbx - 22, iy - 34, 44, 44, 10);
      ctx.stroke();
      ctx.restore();
    }
  }
  // PART-3 R2 (F-20): the ghost rows — the reserved slots for the questions
  // that have not landed yet (faint numeral ring, hairline, empty checkbox).
  // F-26: row 1 is owned by the intro preview on the intro beat.
  for (let gi = items.length + (introPreview ? 1 : 0); gi < 5; gi++) {
    const iy = cy + 136 + gi * 78;
    ctx.save();
    ctx.globalAlpha = 0.20;
    setFont(ctx, 44, 700, FONT_DISPLAY);
    ctx.fillStyle = PALETTE.inkFaint;
    ctx.fillText(String(gi + 1), cx + 64, iy);
    ctx.strokeStyle = rgba(PALETTE.inkSoft, 0.45);
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 9]);
    ctx.beginPath();
    ctx.moveTo(cx + 128, iy - 8);
    ctx.lineTo(cx + cw - 150, iy - 8);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = rgba(PALETTE.inkSoft, 0.45);
    ctx.lineWidth = 3;
    roundRect(ctx, cx + cw - 132, iy - 34, 44, 44, 10);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // U4 (Visual Quality Review F6): the WORKED EXAMPLE — the checklist run
  // held one mostly-ghost card for ~80s while the narration quoted the
  // film's own numbers. Each question beat now seats a 400×360 evidence
  // panel beside the card (the question's own figures: 49/38/8 PIK mix ·
  // 48% cov-lite · 22/53 vs 8/11 · 37% wall · 10%→5% gate · 75% fulfilled),
  // so the beat carries the data it describes and the host has a second
  // mass to act on.
  // F6 iteration-2: the panel is PINNED to the frame (inverse of the live
  // camera) and anchored to the card's SCREEN edges — the beat's push
  // camera shoved the design-space placement off the right edge.
  if (items.length >= 1) {
    // UPGRADE FIX (audit R3 — THE MIXED-SPACE PANEL): the worked example
    // pinned itself to the SCREEN (inverse camera) while the checklist card
    // rides the camera — at the beat's push scale the two spaces disagreed
    // and the chip plated the card's header while the card covered the
    // chip's bottom row (rendered 24:10). The panel now lives in the card's
    // own DESIGN space, anchored above the card's left half: relative
    // clearance survives any camera state and the guard reads one system.
    drawWorkedExample(g, cx + 90, Math.max(40, cy - 214), 380, 194, items.length - 1);
  }

  if (items.length === 0) {
    const pp = clamp01((t - 700) / 500);
    if (pp > 0) {
      ctx.save();
      ctx.globalAlpha = pp;
      setFont(ctx, 34, 600, FONT_UI);
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.inkSoft;
      ctx.fillText('five questions — one page — save it', W / 2, cy + ch + 90);
      ctx.restore();
    }
  }
  // PART-3 R3 (F-03): the seam payload — the card breathes a gold ring at
  // re-split group starts (a content event in the 89s checklist run).
  seamPulse(g, cx + cw / 2, cy + ch / 2, 220);
}
