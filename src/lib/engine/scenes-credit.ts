/**
 * MIDNIGHT VAULT — the private-credit film's bespoke scenes.
 *
 * Every drawer follows the house contract: paint the room (bg()), plate the
 * family architecture, draw the content with the theme's glass/gold grammar,
 * declare the on-screen headline (caption dedup), and stay a pure function
 * of (t, camState) — scrub-deterministic.
 */

import { T } from './tokens'; // VFX-R2 P19 (U6): the style tokens — single source
import { drawSlamImpact } from './effects'; // VFX-R2 P20 (U7)
import { SceneCtx, declareOnScreenHeadline, reactionAt } from './scene-context';
import {
  PALETTE, rgba, roundRect, card, chip, chipWidth, setFont, fitText, FONT_UI, FONT_DISPLAY,
  glowBlob, mixHex, TONE, scenePlate, paintBg, setRoomLook, chapterFamily, roomInk, LINE_WEIGHTS,
  captionSafeY, fitLines, valuePlaneFor, inkOn, DANGER_ON_NAVY, typeFloorWarn, SETFONT_FLOOR,
} from './theme';
import {
  clamp01, easeOutCubic, easeInOutSine, easeOutBack, springTo, hash01, hashStr, stagger,
  window4, landPulse, fmtCountUp, settleSquash, anticipate,
} from './easing';
import { Stickman, POSES, walkIn, accentPulse, nodPulse, blendPose } from './stickman';
import { drawStickmanV2, talkAt, setFigurePalette } from './stickman-v2';
import { subjectHalo, floatCoins, drawK3D, camState, setFontEff } from './effects';
import { sceneTitle, statCard, wrapText } from './charts';
import { registerRect, registerFixed, declareHostContact } from './collision';
import { autoStep, subPulseK } from './retention-subpulse';
import { frameContext, seatSafeX, hostTorsoMargin } from './composition';
// PREMIUM FIX PACK F1/F3: camera-safe quote span + camera-safe row origin.
import { fitSpanToCamera } from './upgrade-premium-fixes';
// Visual Quality Review (U4): the checklist question beats' worked example.
import { drawWorkedExample } from './upgrade-checklist-example';
// U-1a/F-B2: the slot-host presence floor is the single source of the
// effective presenter rig — scenes read it for their clearance envelopes.
import { slotRig } from './upgrade-host-continuity';

// ── shared scene prologue ────────────────────────────────────────────────────

type Tone = 'up' | 'down' | 'gold' | 'neutral';

/** Paint the room + the family architecture plate. */
function bg(g: SceneCtx, tone: Tone = 'neutral', lab = false): void {
  setRoomLook(lab ? 'lab' : 'studio');
  paintBg(g.ctx, g.W, g.H, g.t, g.chapterTone ?? tone);
  scenePlate(g.ctx, g.W, g.H, tone, 0.95, chapterFamily(g.chapterIdx) ?? null);
}

/** PREMIUM-10 F07b — the camera-safe left edge. Scene content rides the
 *  camera transform, so a design x of 110 can map off the left edge under
 *  a left truck (the verified 'E WATCHLIST' clip at 21:50). Returns the
 *  design x shifted so its SCREEN position clears minScreen px. */
function camSafeX(x: number, minScreen = 56): number {
  const s = Math.max(0.2, camState.scale || 1);
  const dx = camState.dx || 0;
  const sx = 960 + (x - 960) * s + dx;
  if (sx >= minScreen) return x;
  return x + (minScreen - sx) / s;
}

/** The scene's serif headline (top-left, rotating gold accent).
 *  U-02 (THE GENERALIZED FIXED-CHROME LAW): the title rides the camera;
 *  when the camera envelope lifts its cap band into the FIXED watermark's
 *  band (the top 92px), the design y compensates downward — every scene
 *  headline keeps 24px of air below the watermark at every camera state,
 *  not just fraudDocs' screen-space masthead. */
function headline(g: SceneCtx, text: string, x = 110, y = 190, maxW = 1500): void {
  const camS = camState.scale || 1;
  const camDY = camState.dy || 0;
  const capTopScreen = 540 + camDY + (y - 54 - 540) * camS;
  let yEff = y;
  if (capTopScreen < 92) yEff = y + (92 - capTopScreen) / camS;
  // UPGRADE P2: during a chapter's entry window the director's chrome
  // headline floor owns the headline (it draws it above the entry veil).
  // The scene header stands down so the two never stack at full alpha —
  // the "The gate / The gate" double at 0:00.5.
  if (!camState.headlineOwnedByChrome) {
    sceneTitle(g.ctx, text, x, yEff, clamp01(g.t / 420), maxW);
  }
  declareOnScreenHeadline(text);
}

/** PART-3 R2 (F-01): keep a design-space x ON the frame under the current
 *  camera. Returns x adjusted so the point `x ± margin` stays inside the
 *  screen-space safe band — the same compensation sceneTitle now applies,
 *  shared by scene-level figures and chips (the letterReveal host was half
 *  off the right edge under the chapter push; the distribution note chip
 *  lost its first word). Pure function of camState.
 *  PART-2 (F-08): exported — the director's slot-host seat uses the same
 *  law so a camera truck can never bisect a declared presenter. */
export function keepOnScreenX(x: number, margin: number): number {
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
function seamRule(g: SceneCtx, x: number, y: number, w: number, text = ''): void {
  if (g.seamEvent !== 'rule') return;
  // A11: g.t is the BEAT clock since B18 — a mid-beat re-split seam opened
  // with g.t already > 560ms and the payload skipped entirely. The payload
  // clock is the GROUP clock (g.p * g.d), so every seam lands it.
  const p = clamp01((g.p * g.d) / 560);
  if (p <= 0 || p >= 1) return;
  const ctx = g.ctx;
  ctx.save();
  // U9/A11 (market visual audit — THE THIN SEAM): a 12s-cap seam that
  // lands a hairline rule reads as a camera blink. When the caller passes
  // the beat's own hero text, the seam lands a MINI-STAT CHIP instead —
  // the number re-plated at the 34px register with a gold source dot —
  // a content event, not a reframe. Without text the hairline rule stays
  // (call sites that have no hero figure).
  if (text) {
    // PART-2 FIX (F-03 — THE FLOATING SEAM CHIP): the chip anchored to the
    // caller's hero geometry, which on slot-host beats sat beside the
    // presenter's hand — a navy plate floating mid-air next to the figure
    // (verified ch0 ~42s). The chip now anchors to the fixed furniture lane
    // under the headline (110, 326) — every scene's top-left reading rail,
    // clear of the mid-band cards and the host envelope — with the same
    // camera-safe x the rail law uses.
    ctx.globalAlpha = 0.95 * p;
    setFont(ctx, 34, 700, FONT_UI);
    const tw = ctx.measureText(text).width;
    const cy2 = 326;
    const cx2 = keepOnScreenX(110, 120);
    ctx.translate(0, (1 - easeOutBack(p)) * 12);
    card(ctx, cx2, cy2 - 28, tw + 56, 56, { r: 28 });
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath();
    ctx.arc(cx2 + 28, cy2, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.goldDisplay;
    ctx.textAlign = 'left';
    ctx.fillText(text, cx2 + 48, cy2 + 12);
    ctx.restore();
    return;
  }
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
  // A11: group clock, same law as seamRule.
  const p = clamp01((g.p * g.d) / 560);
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

/** U-REVIEW F2.1 (THE MARGIN IS MEASURED, NOT ASSUMED): the design-space x
 *  that maps to screen 1856 (the 64px safe margin) under the LIVE canvas
 *  transform — the beat camera includes push/shake terms camState does not
 *  carry, so every right-anchored element derives its clamp from the actual
 *  transform, never from a parallel camera estimate. */
function screenSafeRight(ctx: CanvasRenderingContext2D, screenX = 1856): number {
  const m = ctx.getTransform();
  const sc = m.a || 1;
  return (screenX - m.e) / sc;
}
/** A soft glass footnote chip, bottom-left. F-21 (V15): 26 → 28px floor.
 *  U-REVIEW F10.3: `side` 'right' seats the chip in the bottom-right corner —
 *  the shipped left seat put the Banker identity chip ON the left-staged
 *  host's feet at 16:00/18:10/21:42. */
function noteChip(g: SceneCtx, text: string, y = captionSafeY(972, 30), tone: string | null = null, side: 'left' | 'right' = 'left'): void {
  if (!text) return;
  const ctx = g.ctx;
  // PART-3 R2 (F-01): the chip is reading text — camera-compensated x so
  // its first word never clips off the left edge under the hero pushes.
  // U-7/AD-1 (Visual Quality Review round 2 — THE NOTE FLOOR): 28px notes
  // measured 7-9px on the phone twin (the AD-1 census). The note chip
  // reports through the type-floor registry and clamps to the 30px floor —
  // sub-caption text can no longer ship under the feed's legibility bar.
  const noteFs = SETFONT_FLOOR; // F-08: aligned with the floor — no clamp
  setFont(ctx, noteFs, 600, FONT_UI);
  const twR = ctx.measureText(text).width;
  const x = side === 'right'
    ? screenSafeRight(ctx, g.W - 96) - twR - 28
    : keepOnScreenX(110, 90);
  ctx.save();
  ctx.globalAlpha = 0.85 * clamp01(g.t / 380);
  ctx.fillStyle = rgba(PALETTE.shadow, 0.55);
  roundRect(ctx, x - 16, y - 26, twR + 44, 42, 21);
  ctx.fill();
  ctx.strokeStyle = rgba(tone ?? PALETTE.cardBorder, 0.8);
  ctx.lineWidth = 2;
  roundRect(ctx, x - 16, y - 26, twR + 44, 42, 21);
  ctx.stroke();
  ctx.fillStyle = rgba(PALETTE.inkFaint, 0.95);
  ctx.textAlign = 'left';
  ctx.fillText(text, x + 6, y + 2);
  // F-14 (audit): the source tag never registered itself — the caption
  // pill's own yield system (U15) could not see it, so on letterReveal
  // frames the tag and the pill top sat ~14px apart in the same x range
  // (the crowded bottom-left band). Registered as content, the pill now
  // slides to its nearest clear position by its own rule.
  registerRect('note-chip', x - 16, y - 26, twR + 44, 42, 'content');
  ctx.restore();
}

/** Count-up easing for numeric reveals. */
function countUp(target: number, p: number, decimals = 0, prefix = '', suffix = ''): string {
  return fmtCountUp(target, clamp01(p / 0.5), { decimals, prefix, suffix });
}

// F-AN-2 (review round 1 — THE SNAP COUNTER): per-beat counter content
// ("10.0 / 0.0 / 10.0" → "9.4 / -2.4 / 7.0") flipped in ONE frame at beat
// boundaries. rollNum settles a numeric string from ~82% of its value to
// 100% over the first 550ms of the beat (easeOutCubic) — the flip becomes
// a short roll, direction-aware for signed values. k=1 prints the input
// verbatim, so the settled frame is byte-identical to the old render.
function rollNum(str: string, k: number): string {
  if (k >= 1) return str;
  const m = String(str).match(/^([-+]?)(\d+(?:\.\d+)?)(.*)$/);
  if (!m) return str;
  const v = parseFloat(m[2]);
  const decimals = m[2].includes('.') ? m[2].split('.')[1].length : 0;
  const shown = v * (0.82 + 0.18 * easeOutCubic(clamp01(k)));
  return `${m[1]}${shown.toFixed(decimals)}${m[3]}`;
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

// UPGRADE U2 (V17 review — THE IDLE-MOTION FLOOR): one shared pulse for the
// data scenes whose build freezes after ~2s. A hairline gold frame breathes
// around the scene's hero object on a 5.2s loop — pure function of t, so the
// scrub-deterministic render path is untouched and every frozen scene now
// shows a visible change every second (the market's pattern-interrupt bar).
function sceneIdlePulse(
  ctx: CanvasRenderingContext2D,
  anchor: { x: number; y: number },
  w: number,
  h: number,
  t: number,
  seed = 0,
): void {
  const ph = ((t / 5200) + seed * 0.37) % 1;
  const edge = Math.sin(ph * Math.PI);
  // V17 panel iterate: 0.10-0.20 @ 2px measured invisible at the feed
  // twin — the pulse now rides 0.20-0.36 @ 3px with a 8-22px breath.
  ctx.save();
  ctx.globalAlpha = 0.20 + 0.16 * edge;
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 3;
  const grow = 8 + 14 * edge;
  roundRect(ctx, anchor.x - w / 2 - grow, anchor.y - h / 2 - grow, w + grow * 2, h + grow * 2, 10);
  ctx.stroke();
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
  // THE MID-RUN REFRAME, replaced by THE ONE-RIG LAW (U-REVIEW F5.2):
  // the shipped 2.15↔2.4 cycle made the figure visibly grow and shrink
  // mid-scene (measured at 18:10 — head plates the fixed watermark band,
  // torso widens into the board's value lane). Premium character work
  // holds ONE silhouette per scene: the rig pins at 2.0, whose head top
  // (≈756 − 2.0×292 ≈ 172) clears the fixed chrome band (y < 90) at every
  // camera state, and whose envelope keeps a clean aisle to the board.
  const rig = 2.0;
  const seed = 11;

  // the entrance — MARKET VISUAL REVIEW C4 (NARRATION PACING): the walk
  // ran the first 1.5s while the beat's dense line already delivered —
  // "a presenter cannot pace continuously and sound authoritative" (the
  // 8:51 burst showed a full stride cycle through the PIK line). The walk
  // compresses to 1.0s — a brisk, purposeful entrance that PLANTS on the
  // mark before the sentence settles; the object/gate windows follow.
  // AUDIT-PASS F07/U02 — THE FULLY-DRESSED FIRST SECOND: the walk compresses
  // to 700ms and the object/quote clocks open at 60ms/120ms, so a host beat
  // never opens on a lone figure in an empty room (the verified sparse
  // openings at 51.4s/284.6s/476.2s/536.9s/603.5s/1576.2s). The room is
  // dressed BEFORE the presenter finishes arriving; contact verbs still
  // wait for the plant (hasObject keeps the WALK_MS gate).
  const WALK_MS = 700;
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
  // U-1c — PICK-UP-AND-CARRY: a beat may declare `carryBig` — the previous
  // beat's stat rides in the host's hand as the held card, whether or not
  // the quote names a number (the carry IS the continuity).
  const carryBig = s.carryBig as string | undefined;
  const numMatch = quote ? quote.match(/\$?\d[\d.,]*\s?(?:%|T|bn|billion|million|bps|x)?/i) : null;
  const numeral = carryBig ?? (numMatch ? numMatch[0].trim() : '');
  // U4: the beat's own desk chips (script-data supplies them on host beats)
  const hostChips = (s.hostChips as Array<{ big: string; label: string; tone?: string }>) ?? [];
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
  const consoleX = hx + 175; // F-A3: one reach step closer — the bracing palm no longer drags the root across the torso
  // A7/U6 (market visual audit — THE STICKER BOARD): the desk chart board
  // shipped 260x150 — smaller than the 2.4-rig host's head, so the film's
  // most common frame read as figure + sticker + void. The board grows to
  // 420x240 (a readable desk chart) and the pull-quote column shifts right
  // so figure + board + quote fill the frame's width.
  const consoleY = groundY - 330;
  // INDEPENDENT-AUDIT FIX (F-03 / U4 — THE STICKER BOARD): 420x240 beside a 2.4-rig
  // (~450px) presenter still read as a coaster; the market bar is prop >= 55%
  // of host height. The board grows to 500x286 and CAPS to the frame so a
  // wide seat can never push it off-canvas.
  const consoleW = Math.min(500, W - 90 - consoleX);
  const consoleH = Math.round(consoleW * 0.57);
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
  // F-A4 (market review — THE BOARD CONTRADICTS ITS CHAPTER): the kind map
  // lent the PIK accrual board to the FRAUD chapter (6) and the default-mix
  // board to the MATURITY-WALL chapter (7) — the desk chart argued against
  // the chapter's own subject. The map now lends each board only to the
  // chapter that owns its subject (PIK → the covenant chapter, mix → the
  // defaults chapter); every other chapter presents the neutral spread
  // board, which argues for nothing.
  const boardKind = chIdxB === 5 ? 'pik' : chIdxB === 3 ? 'mix' : 'gate';
  // UPGRADE C (THE BOARD MONOCULTURE DIES): fourteen no-numeral host beats
  // shipped the SAME gate-dip sparkline — the audit's named repeat. The
  // board's series now rotates through three per-kind shapes keyed to the
  // run's own sceneKey hash, so consecutive host beats present different
  // data shapes (the label keeps its truthful chapter semantics).
  // UPGRADE U5 — THE BOARD ROTATES PER BEAT: the variant hash now mixes the
  // beat index with the sceneKey, so consecutive host beats inside one run
  // present different chart shapes (the shipped hash was per-run, which
  // still repeated across a chapter's host beats).
  // FIX (THE FRACTIONAL-HASH CRASH): hashStr returns a FLOAT in [0,1) —
  // `hashStr(...) % 3` stayed fractional, SERIES[fraction] was undefined,
  // and the swallowed scene exception blanked EVERY no-numeral host beat
  // past its first second (ch3/ch8 host frames). Floor the bucket.
  const boardVar = Math.floor(hashStr(String(g.beat.scene.sceneKey ?? 'host') + ':' + String(g.beatIdx ?? 0)) * 3) % 3;
  const SERIES: Record<string, number[][]> = {
    gate: [
      [0.30, 0.40, 0.50, 0.62, 0.44, 0.36, 0.55, 0.72, 0.88], // rise, gate dip, recover
      [0.22, 0.30, 0.46, 0.58, 0.70, 0.78, 0.60, 0.66, 0.84], // stair up, double dip
      [0.55, 0.48, 0.40, 0.34, 0.42, 0.52, 0.60, 0.76, 0.92], // valley, recover
    ],
    pik: [
      [0.10, 0.16, 0.26, 0.40, 0.58, 0.74, 0.88, 0.96, 1.0], // the accrual knee
      [0.12, 0.20, 0.30, 0.44, 0.62, 0.80, 0.94, 1.0, 1.0],  // early toggle
      [0.08, 0.12, 0.20, 0.24, 0.42, 0.66, 0.86, 0.98, 1.0], // late knee
    ],
    mix: [
      [0.62, 0.34, 0.12],
      [0.48, 0.52, 0.20],
      [0.72, 0.22, 0.16],
    ],
  };
  // U-04 (per-chapter stance): with no declared gesture, the presenter's
  // rest attitude follows the chapter — the covenant chapters lean IN
  // (the material is cautionary), the risk chapters stand serious.
  const stanceGesture = (s.gesture as string) ?? (boardKind === 'pik' ? 'leanIn' : boardKind === 'mix' ? 'serious' : 'idle');
  // REVIEW UPGRADE U-02 (THE SIGNATURE TAKE — report §4.3): payoff lines
  // (script `dropOut` beats — the dramatic-silence windows) fire the Banker's
  // signature wry take (one brow, half-smile, head tilt): the character
  // becomes a punchline the audience learns. Deterministic from the beat.
  const isPayoffBeat = !!(g.beat as { dropOut?: boolean } | undefined)?.dropOut;
  const gesture = isPayoffBeat ? 'wry' : stanceGesture;
  const talking = g.speaking;
  const talkEnv = talking ? talkAt(g.beatT, g.wordTimes) : 0;
  const pose = entrance.walking
    ? entrance.pose
    : Stickman.poseAt(t, {
        gesture,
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
  // AUDIT-PASS F07/U02 — THE BOARD IS FURNITURE, NOT A PROP: the desk chart
  // board no longer waits for the walk to plant — it draws from the 60ms
  // op clock on the figure's parallax plane, so the room is dressed while
  // the presenter still walks in (the verified +400ms empty openings).
  // The CONTACT (the bracing palm at line ~629) stays gated by hasObject.
  if (!numeral) {
    const op = clamp01((t - 60) / 300);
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
    setFont(ctx, 26, 700, FONT_UI);
    ctx.textAlign = 'left';
    // F-06: goldDeep on the navy board card measured ~2.3:1 — the smallest
    // text in the film now rides goldDisplay (~7:1 on #22335B).
    // A8: the board label lifts to the 26px register (above the label floor).
    ctx.fillStyle = PALETTE.goldDisplay;
    // U-1b clearance: the bracing palm solves at the board's left edge —
    // the label starts right of the palm glyph zone (+76).
    // PREMIUM-10 F11 (owner report — THE MISLABELED BOARD): every default
    // board printed 'THE SPREAD' regardless of what its chips carried
    // (recovery data at 4:45, maturity data at 19:50, returns at 22:15) —
    // a caption arguing against the narration. The label now names the
    // run chapter's own subject (same set as the chapter rail).
    const BOARD_TOPIC = [
      'THE GATE', 'THE DEMAND', 'THE PAYMENT', 'DEFAULT MIX', 'RECOVERY',
      'PIK ACCRUAL', 'THE COVENANTS', 'THE WALL', 'VALUE VS ACCESS',
      'THE EVIDENCE', 'THE CHECKLIST',
    ];
    // PREMIUM-10 F11 round-2 (panel): chapter-level labels still collided
    // across host beats in one chapter — sceneKey overrides win.
    const SK_TOPIC: Record<string, string> = {
      'c4-host': 'RECOVERY', 'c8-host': 'THE WALL',
      'c9-host': 'VALUE VS ACCESS', 'c11-host': 'THE CHECKLIST',
    };
    const boardTopic = boardKind === 'pik' ? 'PIK ACCRUAL'
      : boardKind === 'mix' ? 'DEFAULT MIX'
      : (SK_TOPIC[String(s.sceneKey ?? '')] ?? BOARD_TOPIC[g.chapterIdx] ?? 'THE SPREAD');
    ctx.fillText(boardTopic, consoleX + 150, consoleY + 46);
    // the chart plane — hairline baseline + the gate-dip sparkline
    // U4: when the beat carries desk chips, the chart plane lifts so the
    // chip band owns the board's bottom strip (no sparkline/chip overlap).
    const baseY = consoleY + consoleH - (hostChips.length > 0 ? 66 : 22);
    ctx.strokeStyle = rgba(PALETTE.inkSoft, 0.35);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(consoleX + 20, baseY);
    ctx.lineTo(consoleX + consoleW - 20, baseY);
    ctx.stroke();
    // U-04: the board's own data — accrual knee (PIK chapters), mini-bars
    // (risk chapters) or the gate dip (market chapters); UPGRADE C: three
    // shapes per kind, picked by the run's sceneKey hash.
    // UPGRADE U5 — THE BEAT'S OWN NUMBERS ARE THE CHART: when the beat
    // carries numeric hostChips, the invented sparkline retires and the
    // chart plane draws the chips' own values as the payoff-bars grammar
    // (two columns, value on the head, label under the baseline, the same
    // draw-on clock as the pen). The board now argues the beat's data, not
    // set dressing. Benchmarks: props carry the beat's own numbers (U5).
    const chartChips = hostChips.filter((c) => /\d/.test(c.big)).slice(0, 2);
    const vals = (SERIES[boardKind] ?? SERIES.gate)[boardVar];
    // U-REVIEW F10.2: the chip-value lane started 22px inside the board —
    // exactly where the bracing palm and forearm sit, so the beat's own
    // numbers drew behind the host at 18:10 ("…/$112…" hidden). The lane
    // opens 120px inside the board, clear of the braced edge.
    const px0 = consoleX + 120, px1 = consoleX + consoleW - 24;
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
    // F-A3: on the DEFAULT MIX board the bars ARE the chart — the gate-dip
    // sparkline no longer draws through them (the two encodings printed
    // over each other on every mix board frame). U5: the sparkline also
    // stands down whenever the beat's own numeric chips own the chart.
    if (boardKind !== 'mix' && chartChips.length === 0) {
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
    }
    // U-04 mix variant: three mini-bars (senior recoveries gold, junior
    // teal, equity red) drawing up in sequence — the board's own story.
    // UPGRADE C: the bar heights ride the run's own series (vals).
    if (boardKind === 'mix') {
      const barCols = [PALETTE.gold, PALETTE.up, PALETTE.down];
      const bw2 = 44;
      vals.forEach((v, i) => {
        const bx2 = px0 + 26 + i * ((px1 - px0 - 40) / 3);
        const bh2 = (pyBase - pyTop) * v * drawP;
        ctx.fillStyle = barCols[i % 3];
        roundRect(ctx, bx2, pyBase - bh2, bw2, bh2, 6);
        ctx.fill();
      });
    }
    // UPGRADE U5 — THE CHIPS' OWN BAR CHART: the beat's numeric chips draw
    // as two columns on the chart plane (gold lead / teal second), rising
    // with the pen clock. PANEL-FIX R2: the bar band caps at consoleY+78 —
    // 20px under the board title's baseline, so a full-height bar can never
    // touch the title — and the value prints INSIDE the bar head (dark on
    // gold / white on teal) once the column is tall enough to carry it.
    if (chartChips.length > 0) {
      const maxC = Math.max(...chartChips.map((c) => parseFloat(String(c.big).replace(/[^0-9.]/g, '')) || 0), 1);
      const slotC = (px1 - px0) / chartChips.length;
      const bwC = Math.min(150, slotC * 0.44);
      const bhMax = pyBase - (consoleY + 78);
      chartChips.forEach((c, ci) => {
        const vC = parseFloat(String(c.big).replace(/[^0-9.]/g, '')) || 0;
        const bhC = Math.max(10, bhMax * (vC / maxC)) * drawP;
        const bxC = px0 + slotC * (ci + 0.5);
        ctx.globalAlpha = op;
        ctx.fillStyle = rgba(PALETTE.shadow, 0.35);
        roundRect(ctx, bxC - bwC / 2 - 2, pyBase - bhC + 4, bwC + 4, bhC, 6);
        ctx.fill();
        ctx.fillStyle = ci === 0 ? PALETTE.gold : PALETTE.up;
        roundRect(ctx, bxC - bwC / 2, pyBase - bhC, bwC, bhC, 6);
        ctx.fill();
        // PANEL-FIX R3 (B1): the bar carries only its VALUE (inside the
        // head when tall) — the labels live in the restored bottom chip
        // band, so a bar label and a chip can never overprint again.
        setFont(ctx, 30, 700, FONT_UI);
        ctx.textAlign = 'center';
        if (bhC > 52) {
          ctx.fillStyle = ci === 0 ? '#1F1600' : '#FFFFFF';
          ctx.fillText(String(c.big), bxC, pyBase - bhC + 34);
        } else {
          ctx.fillStyle = ci === 0 ? PALETTE.goldDisplay : PALETTE.upVivid;
          ctx.fillText(String(c.big), bxC, pyBase - bhC - 12);
        }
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
    // UPGRADE U4 (V17 review — THE HOST'S OWN NUMBERS): no-numeral beats
    // showed a generic sparkline. When the beat declares hostChips, up to
    // two live chips from the beat's own data draw in the board's bottom
    // band (big value + label, the house chip grammar) — the presenter
    // physically holds the beat's numbers, not set dressing.
    if (hostChips.length > 0) {
      // U5: the bottom band keeps only what the chart does not already
      // carry — non-numeric chips (qualitative states like "HIGH") still
      // draw in the band when the numeric chips own the chart plane.
      // VFX-R2b (F05): the band keeps only what the chart plane does not
      // already carry — numeric chips render as the board's own columns,
      // so repeating them here duplicated the stat (the verified 0/5 tile
      // + band on one board). Qualitative chips keep their band cell.
      const bandSrc = hostChips.filter((c) => !/\d/.test(c.big));
      // PART-5 UPGRADE B — THE BOARD BAND DE-MUSH: the band's micro type was
      // set through setFont(18/26), which the SETFONT_FLOOR=30 clamp silently
      // raises to 30px — two 30px label rows on a 14px pitch printed THROUGH
      // each other on every two-chip host beat (the verified garble on
      // c2-host / c7-host / c8-host). The band is a MINIATURE surface: it
      // uses the same direct-ctx.font exception the held stat card already
      // uses (stickman-v2 holdCardData), with measured shrink-then-fit.
      const chipY = consoleY + consoleH - 84; // VFX-R2b (F05): the cell insets 10px above the board's bottom border
      const shown = bandSrc.slice(0, 2);
      shown.forEach((c, ci) => {
        const cxc = consoleX + 24 + ci * ((consoleW - 48) / shown.length);
        const cp2 = clamp01((t - 1500 - ci * 240) / 500);
        if (cp2 <= 0) return;
        ctx.globalAlpha = op * cp2;
        const cellW = Math.max((consoleW - 48) / shown.length - 14, 150);
        const cellH = 74;
        ctx.fillStyle = rgba(TONE(c.tone ?? 'gold').main, 0.16);
        roundRect(ctx, cxc, chipY, cellW, cellH, 10);
        ctx.fill();
        ctx.textAlign = 'left';
        // the value — 22px display serif, shrink-to-fit the cell (direct
        // font: the SETFONT_FLOOR would inflate it past the cell)
        let vFs = 26;
        ctx.font = `700 ${vFs}px Fraunces, Georgia, serif`;
        while (vFs > 26 && ctx.measureText(c.big).width > cellW - 24) {
          vFs -= 1;
          ctx.font = `700 ${vFs}px Fraunces, Georgia, serif`;
        }
        ctx.fillStyle = TONE(c.tone ?? 'gold').vivid ?? PALETTE.gold;
        ctx.fillText(c.big, cxc + 12, chipY + 25);
        // the label — 14px UI on a 19px pitch, two rows, measured wrap
        // REVIEW FIX E9 (sub-floor type): the board band labels shipped at a
        // direct 14px ctx.font (below the 30px setFont floor, invisible at
        // feed scale). They render at the 30px register via setFont.
        // F-MG-3 + F-USER-3 (review round 1): the tail was a raw character
        // slice ("cov-lite …") and the row pitch (19px) sat UNDER the 30px
        // glyph height — rows printed through each other. The label now
        // shrink-fits to two rows at a 32px pitch, and a tail (if still
        // needed) ellipsizes at a WORD boundary, never mid-word.
        const labMax = cellW - 24;
        const words = String(c.label).split(/\s+/);
        let labFs = 30;
        const wrapLabel = (fs: number): { rows: string[]; tail: string } => {
          setFont(ctx, fs, 600, FONT_UI);
          const rows: string[] = [];
          let tail = '';
          let cur = '';
          for (const w of words) {
            const cand = cur ? cur + ' ' + w : w;
            if (ctx.measureText(cand).width <= labMax || !cur) cur = cand;
            else {
              rows.push(cur);
              cur = w;
              if (rows.length === 2) break;
            }
          }
          if (rows.length < 2 && cur) rows.push(cur);
          else if (rows.length === 2 && cur) tail = cur; // overflow beyond two rows
          return { rows, tail };
        };
        let wrapped = wrapLabel(labFs);
        while (wrapped.tail && labFs > 26) {
          labFs -= 2;
          wrapped = wrapLabel(labFs);
        }
        const labPitch = labFs + 2;
        ctx.fillStyle = PALETTE.inkFaint;
        if (wrapped.tail) {
          // ellipsize the SECOND row at a word boundary — never mid-word
          let r2 = wrapped.rows[1];
          while (ctx.measureText(r2 + '…').width > labMax && r2.includes(' ')) {
            r2 = r2.slice(0, r2.lastIndexOf(' '));
          }
          wrapped.rows[1] = r2 + '…';
        }
        wrapped.rows.forEach((ln, li2) => ctx.fillText(ln, cxc + 12, chipY + 46 + li2 * labPitch));
      });
      ctx.globalAlpha = op;
    }
    ctx.restore();
    sheenSweep(ctx, consoleX + pax, consoleY + pay, consoleW, consoleH, t + 2200);
    registerRect('host-object', consoleX + pax, consoleY + pay, consoleW, consoleH, 'content');
  }
  drawStickmanV2(ctx, x, groundY, rig, t, {
    pose,
    // F-08 (GHOST-FRAME LAW): the entrance floors at 0.85 alpha and keys to
    // the RUN clock (sceneT) — a 12s-cap re-split seam resets the group
    // clock but never re-fades the presenter mid-scene.
    alpha: Math.min(1, 0.85 + 0.15 * clamp01(g.sceneT / 650)),
    look: stance === 'center' ? 0.15 : 0.75,
    // U-01: the board/card the host grips sits at chest height — a slight
    // down-gaze at the held object instead of a stare-ahead
    gazeY: hasObject ? 0.22 : 0.05,
    scarf: true,
    talk: talkEnv, // A12: full viseme envelope on object beats too (the 0.6 mute read as murmuring)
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
          : { x: consoleX + pax + 8, y: groundY - 160 + pay, hand: 'palm' }) // F10/U7: the palm braces the board's left edge at chest height — below the shoulder line, on its plane
      : undefined,
    // U-1b — THE BRACE VERB: on board beats the FAR hand solves onto the
    // board's far edge — the presenter holds what he presents with both
    // hands instead of gesturing beside an object only he can see.
    braceAt: hasObject && !numeral
      ? { x: consoleX + pax + consoleW - 10, y: consoleY + pay + 64 }
      : undefined,
  }, seed);
  if (hasObject) declareHostContact('host-object');

  // THE OBJECT — held stat card or braced console (drawn after the figure
  // so the held card rides IN FRONT of the gripping hand).
  if (hasObject) {
    const op = clamp01((t - 60) / 300);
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
      // U-1c: the carry values are compound ("9.2% · 5.0%", "6.2% / 2.41%") —
      // shrink-then-fit inside the 244px plate; the value can never clip.
      const numParse = numeral.match(/^(\$?)(\d[\d.,]*)(\s?[%Tbn]*)$/i);
      setFont(ctx, 64, 700, FONT_DISPLAY);
      let heldFs = 64;
      while (ctx.measureText(numeral).width > 214 && heldFs > 30) {
        heldFs -= 4;
        setFont(ctx, heldFs, 700, FONT_DISPLAY);
      }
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
    // REVIEW FIX EC-2 (THE QUOTE CROPS AT THE LEFT EDGE): the center-stance
    // column started at x 110 — under the exit truck + drift (camX −62,
    // scale 1.1) the first characters rendered past the frame edge
    // (verified 25:45.2 "…rivate credit."). Round 2: the pair render showed
    // the 180px seat still clipping line 1 by ~60px under the exit truck —
    // the column seats at 260 with a 560px measure: worst-case camera keeps
    // the first glyph ≥ 100px inside the frame.
    const qx = center ? 260 : 1120, qy = center ? 300 : 330;
    const qwRaw = center ? 560 : 700;
    // VFX-R2b (F04): the pull-quote column floors at 600px — the quote sits
    // center-left, far from any crop edge, so the camera compensation may
    // not shrink it into the ellipsis zone (the panel caught the 520px
    // column truncating at the 6-line tier).
    // U-REVIEW F2.1: the 600px floor overrode the camera-safe span and the
    // quote crossed the right margin (21:42, "…credit nev[er]" sliced). The
    // floor now lives INSIDE the safe lane: never wider than the span that
    // keeps the frame margin under the live camera.
    const spanCam = fitSpanToCamera(qx, qwRaw, 70);
    const safeRQ = screenSafeRight(ctx, W - 64);
    const qw = Math.min(Math.max(spanCam, 600), Math.max(360, safeRQ - qx));
    ctx.save();
    ctx.globalAlpha = clamp01(t / 120);
    setFont(ctx, 54, 700, FONT_DISPLAY);
    // F-11: the quote used to slice at 4 lines silently — a 5-line quote lost
    // its ending mid-sentence. Shrink to fit, ellipsize only as the last resort.
    // F-B6 (market review — THE CRUMB QUOTE): fitLines floored at 22px, so a
    // 33-word pull-quote rendered as a ~22px paragraph — the beat's key line
    // at caption-crumb size on a character frame. The size now steps down
    // 54 → 34 with a matching line height until the quote fits THREE lines;
    // 34px is the hard floor (the film's label register) and 4 lines at 34
    // is the last resort. The key line is always readable.
    // VFX-R2c (F04): the ladder keys on TRUNCATION, not line count —
    // fitLines ellipsizes WITHIN three lines at 38px, so the shipped loop
    // exited with a 3-line ellipsized quote and the fallbacks never ran
    // (the panel caught the flagship quote truncating in two consecutive
    // rounds, pixel-identical to BEFORE). The quote descends 54 -> 28px and
    // 3 -> 6 lines until the sentence actually completes.
    const quoteEnd = quote.trim().slice(-1);
    const quoteComplete = (ls: string[]): boolean =>
      ls.length > 0 && !ls[ls.length - 1].includes('\u2026')
      && ls.join(' ').trimEnd().endsWith(quoteEnd);
    let qFs = 54;
    let qLh = 72;
    let lines = fitLines(ctx, quote, qw, 3, qFs, 700, FONT_DISPLAY, qLh);
    while (qFs > 34 && !quoteComplete(lines)) {
      qFs -= 4;
      qLh = Math.round(qFs * 1.33);
      lines = fitLines(ctx, quote, qw, 3, qFs, 700, FONT_DISPLAY, qLh);
    }
    if (!quoteComplete(lines)) {
      qLh = 40;
      lines = fitLines(ctx, quote, qw, 5, 30, 700, FONT_DISPLAY, 40);
    }
    if (!quoteComplete(lines)) {
      qLh = 37;
      lines = fitLines(ctx, quote, qw, 6, 28, 700, FONT_DISPLAY, 37);
    }
    ctx.fillStyle = roomInk().ink;
    lines.forEach((ln, i) => {
      ctx.fillText(ln, qx, qy + i * qLh);
    });
    ctx.fillStyle = PALETTE.gold;
    // F-A3: the pull-quote rule lifts clear of the first line's cap height
    roundRect(ctx, qx, qy - 58, 86, 7, 3.5);
    ctx.fill();
    ctx.restore();
    declareOnScreenHeadline(quote);
  }
  const note = (s.note as string) ?? '';
  // U-REVIEW F10.3: the identity chip seats bottom-RIGHT — the left seat
  // printed it on the left-staged host's feet (16:00/18:10/21:42).
  if (note) noteChip(g, note, undefined, null, 'right');
}

// ── THE LETTER — the BCRED gate cold open ────────────────────────────────────

export function letterRevealScene(g: SceneCtx): void {
  bg(g, 'gold');
  const { ctx, W, H, s } = g;
  const mode = (s.mode as string) ?? 'gate';
  // REVIEW FIX (F1 — THE RUN CLOCK): the gate build keys to sceneT (the
  // sceneKey RUN clock, which never resets inside the run) so the 12s cap
  // can re-split the 21.6s cold open at sentence seams WITHOUT replaying
  // the crash/shock choreography. The distribution staging keeps its own
  // beat clock (beatT) so its strip/numeral entrance still PLAYS at its
  // beat start instead of appearing pre-built at the seam.
  const t = mode === 'gate' ? g.sceneT : g.beatT;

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
  // UPGRADE D (THE LETTER STOPS PLATING THE BANKER): the gate two-shot
  // popped the 600px letter at W*0.60 while the rig-3.0 banker stood at
  // 1560 — the paper's right edge (1452) crossed his body envelope (1230)
  // by 222px, and the crash frames printed the card OVER his chin and
  // torso. The letter narrows to 540 and seats at W*0.48: right edge 1189,
  // 41px of certified air before the banker — the two-shot reads as two
  // subjects, never as a collage.
  const lw = 540, lh = 490;
  // PART-3 R5: the letter's home depends on the staging — gate mode moves
  // it to the CENTER (between the left numeral column and the right host),
  // distribution keeps the original left placement.
  // F-B1: the distribution letter sits DOWN+RIGHT of the headline row —
  // its top edge (screen ≥209) clears the compensated headline's glyph
  // band (bottom ≤186 at the worst camera) and its bottom (742) stays
  // above the two-row pill top (808). No camera state re-introduces it.
  const letterCx = mode === 'gate' ? W * 0.48 : W * 0.40;
  // U6/U8: the letter bottoms at ~730 — clear of the 742 two-row pill
  // top — and the card REGISTERS so the guard owns it (it drew un-
  // registered before: the pill could plate its bottom edge unseen).
  const lx = letterCx - lw / 2, ly = mode === 'gate' ? H * 0.44 - lh / 2 : H * 0.46 - lh / 2;
  // U8: the gate-mode letter crashes AFTER the face registers (1500ms);
  // distribution keeps the fast 120ms pop.
  // REVIEW FIX QC-3 (THE COLD-OPEN GAP): the 700ms crash left ~4 frames of
  // near-empty navy after the brand plate cleared (the sweep's 0.43-0.73s
  // window measured 6-7% content — the most expensive second on YouTube,
  // empty). The choreography starts at 200ms: the letter crashes under the
  // face's build and the grip lands at 750ms.
  const popAt = mode === 'gate' ? 200 : 120;
  const pop = springTo(0, 1, Math.min(Math.max(t - popAt, 0), 620), mode === 'gate' ? 190 : 170, 21);
  // U8 + U7 (THE LETTERS STACK INTO THE GATE): at 2050ms the host's hand
  // enters from the desk edge, grips the card's bottom-right corner and
  // physically LIFTS it -1.3° (spring overshoot, held) — the reveal is
  // handled like an exhibit, not projected.
  const liftK = mode === 'gate'
    ? springTo(0, 1, Math.min(Math.max(t - 750, 0), 560), 150, 13)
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
  setFontEff(ctx, 28, 400, FONT_UI);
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
      // A13: three strips — the distribution letter filled only its top
      // half (2 rows on a 510px paper). The third strip is the film's own
      // stated fact (5% repurchase), so the paper reads as a full letter.
      ? [['9.2% annualized', 'distribution rate · Class I shares'], ['paid while', 'the gate held at 5%'], ['5.0% repurchase', 'capital returned in the same window']]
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
      // U07 (review — THE HOOK'S FIRST READ): the letter strips used to
      // land at 950ms — before the two hero numerals existed. The strips
      // delay +350ms so the 10%/5% numerals are the hook's FIRST read and
      // the letter builds underneath them (the paradox leads).
      ? springTo(0, 1, Math.min(Math.max(t - 1300 - i * 260, 0), 640), 170, 15)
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
    const gasp0 = Stickman.poseAt(Math.max(0, t), { gesture: 'shock', speaking: false, seed: 21 });
    const think = Stickman.poseAt(Math.max(0, t), { gesture: 'think', speaking: false, seed: 21 });
    // F-A9 — THE GASP IS A BEAT, NOT A STATUE: a 3-key progression layered
    // on the shock key (recoil → brace → tremble-settle) so the 2.5s hold
    // visibly lives — the head/shoulders answer the letter crash instead
    // of freezing in one mannequin V.
    const recoil = clamp01(t / 380);
    const braceP = clamp01((t - 500) / 900) * (1 - clamp01((t - 1400) / 400));
    const tremble = t < 1750 ? 1 : 0;
    const gasp: import('./stickman').Pose = {
      ...gasp0,
      lean: gasp0.lean + recoil * 2 - braceP * 4 + Math.sin(t / 290) * 2.2 * tremble,
      headTilt: gasp0.headTilt + Math.sin(t / 340 + 1.1) * 2.6 * tremble - braceP * 3,
      rootY: gasp0.rootY - recoil * 3 + braceP * 2,
      rAU: gasp0.rAU + Math.sin(t / 230) * 3.2 * tremble + braceP * 8,
      lAU: gasp0.lAU - Math.sin(t / 250 + 0.7) * 3.0 * tremble - braceP * 6,
    };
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
    // U-2b (verdict report — THE STEP-BACK): the gasp physically lands — the
    // figure settles 14px away from the letter over the first 500ms (weight
    // onto the back foot), then holds. Pure function of t — scrub-safe.
    const stepBack = 14 * easeOutCubic(clamp01(t / 500));
    const hostXg = keepOnScreenX(1450, 120) - stepBack;
    // F-12 (verdict report — THE GRIP SEATS ON THE PAPER): a short shadow
    // band on the letter's right edge under the fist zone, so an ivory hand
    // keeps its silhouette against the cream stock it grips.
    if (liftK > 0.03) {
      ctx.save();
      ctx.strokeStyle = rgba(PALETTE.shadow, 0.30);
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(lx + lw - 1, ly + lh * 0.42 - 34);
      ctx.lineTo(lx + lw - 1, ly + lh * 0.42 + 34);
      ctx.stroke();
      ctx.restore();
    }
    // AUDIT-PASS F05/U01 — THE HOOK TWO-SHOT: rig 3.0 at ground 0.80H shipped
  // the banker's bowler at y≈0..35 (plating the watermark band) and the
  // chapter-1 camera push cropped his head fully out of frame by mid-beat
  // (verified 2.5–8.5s clip). The verified retune: rig 2.55 at ground
  // 0.74H — head top ≈ y208 design, clear of the 92px watermark band at
  // every certified camera state. (drawStickmanV2's vertical content floor
  // is the generic guarantee for every other hero staging.)
  drawStickmanV2(ctx, hostXg, H * 0.74, 2.55, t, {
      pose: facePose2,
      alpha: 1,
      look: -0.55,
      scarf: true,
      hostBody: true,
      parallax: false,
      subject: true,
      figureTag: 'host',
      // U01 (review — THE MUTE CAST): the cold-open banker speaks.
      talk: g.speaking ? talkAt(g.beatT, g.wordTimes) : 0,
      wordTimes: g.wordTimes,
      wordTexts: g.wordTexts,
      beatT: g.beatT,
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
    // UPGRADE-PACK B4 — THE DISTRIBUTION CONTINUITY: the film's second scene
    // retired its presenter entirely (the shipped block is dead code,
    // `&& false`) — the cold open established a banker and the very next
    // beat dropped him. The host now WALKS IN from the right and takes the
    // lane BETWEEN the letter (right edge 1038) and the hero numeral
    // (glyph left edge ≈1493): rig 1.42 at ground 0.74H keeps the body
    // envelope (±156) clear of both, he points at the letter's gripped
    // edge — the same exhibit the cold open handled — and speaks the beat.
    // Benchmarks: continuity (no hostless scene after the host is
    // established); character-to-data contact (point on the letter edge).
    const hp = clamp01((t - (mode === 'gate' ? 2350 : 250)) / 480);
    if (hp > 0 && mode !== 'gate') {
      const arrive = Stickman.poseAt(Math.max(0, t - 700), { gesture: 'present', speaking: false, seed: 21 });
      const seatD = keepOnScreenX(1270, 160);
      const walkD = walkIn(t, W + 100, seatD, 700, arrive, 1.42);
      const pose = walkD.walking ? walkD.pose : arrive;
      drawStickmanV2(ctx, walkD.x, H * 0.74, 1.42, t, {
        pose,
        alpha: Math.max(0.85, hp),
        look: -0.6,
        gazeY: 0.2,
        scarf: true,
        hostBody: true,
        parallax: false,
        subject: true,
        figureTag: 'host',
        walkPhase: walkD.walking ? walkD.phase : undefined,
        talk: g.speaking ? talkAt(g.beatT, g.wordTimes) : 0,
        wordTimes: g.wordTimes,
        wordTexts: g.wordTexts,
        beatT: g.beatT,
        pointAt: { x: lx + lw + 4, y: ly + lh * 0.42, w: 240, h: 160, hand: 'point', strength: 0.8 },
      }, 21);
    }
  }
  // the numbers — the big counter (gate: the LEFT column beside the letter;
  // distribution: the right column). S11 (Premium Visual Audit): the
  // distribution numeral sat at 0.72W — its right glyph edge crossed the
  // rig-2.0 host's certified envelope (1485) and the % printed behind his
  // head. The column moves to 0.66W, whose right edge (~1437) clears the
  // envelope by ~48px.
  const big = String(s.big ?? '');
  // CO-1 (Visual Quality Review round 2 — THE NUMERAL IS MEASURED, NOT PARKED):
  // the distribution column centered at 0.55W printed its left glyphs ON the
  // letter paper (letter right edge ~1038 vs a '9.2%' glyph block spanning
  // ~926..1186 at 118px): gold ink on ivory read as the stat being occluded
  // by its own prop — the cold open's hero number, half-hidden. The numeral
  // now measures its own glyph width and centers in the FREE band between
  // the letter's near edge (+30px air) and the host's certified envelope
  // (envL − glyphW/2 − 26). Gate mode keeps its left column but gets the
  // same right-edge clamp so a longer value can never slide under the card.
  const bxRaw = mode === 'gate' ? W * 0.185 : W * 0.55;
  const by = H * 0.42;
  // U8: the numeral lands WITH the brace (after the letter crash); gate
  // mode retimes 420 → 2450, distribution keeps the fast clock.
  // U07 (review — THE HOOK'S FIRST READ): the gate numeral lands at 700ms
  // (was 1100) — the two paradox numbers are on screen BEFORE the letter
  // strips build, so the hook's first read is the 10% vs 5% itself.
  // PREMIUM-10 F08 (owner report — THE DIM HOOK NUMERAL): the gate ramp
  // (700ms from t=700) left the film's first hero number at ~43% alpha one
  // second in — dark gold on navy during the retention decision window
  // (verified 0:01). The hook numeral reaches full brightness by ~800ms.
  const bp = clamp01((t - (mode === 'gate' ? 380 : 420)) / 420);
  ctx.save();
  ctx.globalAlpha = bp;
  const bSize = mode === 'gate'
    ? (Number(big.replace(/[^0-9.]/g, '')) > 0 ? 200 : 150)
    : (Number(big.replace(/[^0-9.]/g, '')) > 0 ? 118 : 100); // VFX-PATCH P2: 118 keeps the glyph block inside the free band
  setFont(ctx, bSize, 700, FONT_DISPLAY);
  const glyphW = ctx.measureText(big).width;
  const hostXd1 = keepOnScreenX(1705, 110);
  const envL1 = hostXd1 - 110 * 2.0;
  // gate mode: the numeral sits LEFT of the letter — its RIGHT edge must
  // clear the card's left edge (the round-1 formula inverted this and pushed
  // '10%' ONTO the paper — the panel regression). Distribution mode: the
  // numeral sits RIGHT of the letter between the card and the host envelope.
  const bx = mode === 'gate'
    ? Math.max(120, Math.min(bxRaw, lx - 30 - glyphW / 2 - 20))
    : (() => {
        const bandLo = lx + lw + 30 + glyphW / 2 + 20;
        const bandHi = Math.max(bandLo + 10, envL1 - glyphW / 2 - 26);
        return Math.min(bandHi, Math.max(bxRaw, bandLo));
      })();
  ctx.textAlign = 'center';
  // the gold glow behind the numeral — PREMIUM-10 F08: the glow peaks while
  // the numeral is still ramping in, so the early frames read bright, not dim
  glowBlob(ctx, bx, by - 40, mode === 'gate' ? 320 : 230, PALETTE.gold, (0.30 - 0.08 * bp) * bp);
  ctx.fillStyle = PALETTE.goldDisplay;
  // F-SB-1/U-8 (review round 1 — THE HOOK'S NUMBERS MUST MOVE): the hook
  // numeral faded in as a static glyph. In gate mode it now ROLLS up to
  // its value as the letter crashes in (count-up keyed to the same clock),
  // so the film's first number is an event, not a print.
  const bigNum = parseFloat(String(big).replace(/[^0-9.]/g, ''));
  const bigSuffix = String(big).replace(/^[^0-9.]*[0-9.]+/, '');
  if (mode === 'gate' && Number.isFinite(bigNum)) {
    ctx.fillText(countUp(bigNum, bp, big.includes('.') ? 1 : 0) + bigSuffix, bx, by);
  } else {
    ctx.fillText(big, bx, by);
  }
  // F-SB-1/U-8: the paradox COLLIDES inside the first 2.2s — the two gate
  // numbers (10 requested vs 5 repurchased) wipe across ONE compact
  // proportion strip in the free band under the stamp plate (y 756-788,
  // clear of the letter, the stamp chip lane 768 and the 808 pill top).
  // The strip is the film's own 'stack' grammar (BREAK POINT 5) — no new
  // geometry, values printed inside their fills.
  if (mode === 'gate' && Number.isFinite(bigNum)) {
    const barK = clamp01((t - 1600) / 800);
    if (barK > 0) {
      // PREMIUM-10 F01 (owner report — THE HOOK TRIPLE TEXT COLLISION): the
      // gate strip used to draw its label at y≈749 ON TOP of the disclosures
      // note chip (pill 752-784) and with its bars (761-787) crossing the
      // same band — three text layers overprinted in the film's first six
      // seconds (verified native crop, guard log 2500ms). One lane each:
      // the strip moves UNDER THE LETTER (x from the paper's left edge,
      // right of the stamp/chip lane), label above its own bars, chip keeps
      // the left lane. Measured lanes: stamp plate bottom 721 · chip
      // 752-784 (left) · strip label 714-746 + bars 752-778 (from lx) ·
      // caption pill top 808. No shared rows.
      const stY = 752, stH = 26, stW = 300;
      const stX = Math.max(lx + 12, Math.min(bx + 40, lx + lw - stW - 40));
      const segs = [
        { v: bigNum, col: PALETTE.gold },
        { v: bigNum * 0.5, col: PALETTE.up },
      ];
      const tot = segs.reduce((a2, b2) => a2 + b2.v, 0);
      let sx = stX;
      segs.forEach((b2, i2) => {
        const e2 = clamp01(barK * 1.5 - i2 * 0.5);
        if (e2 <= 0) return;
        const w2 = (stW * (b2.v / tot)) * easeOutCubic(e2);
        ctx.globalAlpha = bp;
        ctx.fillStyle = b2.col;
        roundRect(ctx, sx, stY, Math.max(4, w2), stH, i2 === 0 ? 8 : 0);
        ctx.fill();
        sx += stW * (b2.v / tot);
      });
      // F-MG-1: the strip's label sits ABOVE it at the 30px reading floor —
      // in-segment text at 22px would clamp up and overflow the 26px band.
      setFont(ctx, 30, 600, FONT_UI);
      ctx.textAlign = 'left';
      ctx.fillStyle = PALETTE.inkFaint;
      ctx.fillText('requested vs repurchased', stX, stY - 12);
      ctx.globalAlpha = 1;
    }
  }
  setFont(ctx, 30, 600, FONT_UI);
  ctx.fillStyle = PALETTE.inkSoft;
  const sub = String(s.sub ?? '');
  // F-B1c — THE DUPLICATED FACT: the distribution letter's three strips
  // already carry every fact the numeral sub restates ("distribution rate ·
  // Class I shares" twice in one frame). The sub stands down in
  // distribution mode; the letter is the single source of the detail.
  // MARKET REVIEW A2 + F13: the sub column must clear the host's body band.
  // S11 (Premium Visual Audit): the shipped 420px column at bx-50 STILL
  // reached x≈1592 — 107px into the rig-2.0 envelope (left edge 1485), so
  // 'Class I shares' printed behind his legs. The column now anchors to
  // the measured envelope: its right edge is capped at envL - 26 and the
  // column recenters on whatever width the wrap needs (never wider than
  // 420, never crossing the numeral's left flank).
  {
    const hostXd2 = keepOnScreenX(1705, 110);
    const envL2 = hostXd2 - 110 * 2.0;
    const colW = 420;
    const rightCap = envL2 - 26;
    const cxCol = Math.min(bx - 50, rightCap - colW / 2);
    const subEff = mode === 'distribution' ? '' : sub;
    wrapText(ctx, subEff, colW, 30, 600).forEach((ln, i) => {
      ctx.fillText(ln, cxCol, by + 66 + i * 40);
    });
  }
  ctx.restore();

  // the stamp — the gate closing
  const stamp = s.stamp as { text: string; label: string; tone: string } | undefined;
  if (stamp && mode === 'gate') {
    const sp = clamp01((t - (mode === 'gate' ? 2200 : 1200)) / 420);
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
      ctx.translate(mode === 'gate' ? W * 0.185 : W * 0.72, H * 0.615);
      // INDEPENDENT-AUDIT FIX (F-08 — THE PLATE KISSED THE PAPER): the
      // −0.10 rad swing carried the widened plate's top-right corner onto
      // the letter paper's bottom-left. A gentler −0.065 plus the seat
      // pulled 15px left keeps ≥10px of air at every camera state.
      ctx.rotate(-0.065);
      ctx.scale(sk, sk);
      // F-A1 (rev 2): the label keeps the 24px TYPE_FLOOR (setFont clamps
      // smaller sizes back up — a shrink loop can never win), so the PLATE
      // widens to the measured label instead: the label lives inside the
      // border at the feed-legal size, on both axes.
      setFont(ctx, 24, 600, FONT_UI);
      const labW2 = ctx.measureText(stamp.label).width;
      const plateW = Math.max(340, labW2 + 72);
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 6;
      roundRect(ctx, -plateW / 2, -58, plateW, 116, 16);
      ctx.stroke();
      setFont(ctx, 64, 700, FONT_DISPLAY);
      ctx.fillStyle = PALETTE.goldDisplay;
      ctx.textAlign = 'center';
      ctx.fillText(stamp.text, 0, -8);
      // UPGRADE F1 (independent audit — THE LABEL ATE THE PLATE): the label
      // drew while ctx.font was STILL the 64px display face set for the
      // numeral — a ~930px serif on a plate measured for 26px Inter, so the
      // label overflowed the frame's left edge in the film's first 10
      // seconds ("und agreed to repurchas"). The label re-sets its own font.
      setFont(ctx, 24, 600, FONT_UI);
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
  // F-14 (audit): the tag rode the default caption-safe y and crowded the
  // caption pill (and the stamp block above it). It now owns its own lane
  // at y 768 — 32px clear of the stamp label above, 80px clear of the
  // two-row pill top, and (as a registered rect) the pill yields around it
  // horizontally; the position also clears the caption-clearance band
  // (content must end above y 788).
  // PREMIUM-10 F01/F05 (gate evidence 0:01-0:06.5): even at 768 the chip's
  // bottom edge sat 4-21px inside the caption-clearance band, and in gate
  // mode it shared its row with the moved proportion strip. The chip moves
  // to the source-tag seat UNDER THE HEADLINE (the genre's standard source
  // line) — clear of the stamp plate, the strip lanes and the caption band
  // at every camera state in both modes.
  noteChip(g, 'fund disclosures — dated as filed', 252);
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
  // AUDIT-PASS F13/U06 — THE RUN-CLOCK LAW: the cascade's build clocks key
  // to the RUN clock so the established room never erases and re-staggers
  // at a beat boundary; the per-beat highlight zoom keeps the beat clock.
  const { ctx, W, H, t: bt, s } = g;
  const t = g.sceneT;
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
  // REVIEW FIX EC-1: stepX becomes mutable — when the 236px left floor binds,
  // the pitch compresses (min 252) so the cascade's last card keeps its
  // 90px host clearance instead of crossing back under the presenter.
  let stepX = 310;
  const stepY = 68;
  // F-13 (audit, 75s + 1556s): with a right host slot declared (hostX 1470),
  // the cascade's last node card (right edge 1550) sat UNDER the presenter —
  // his legs covered the INVESTOR card and its sub-label. When a host slot
  // is declared the cascade shifts left so the last card's right edge keeps
  // 24px clear of the host's body envelope (hostX − 110·rig); the declared
  // hostTarget then kisses the card's right edge instead of crossing it.
  const hostXc = (s.hostX as number | undefined) ?? null;
  const hostRigC = slotRig((s.hostRig as number | undefined) ?? 1.5);
  const cardW = 250, cardH = 226;
  let x0 = W / 2 - ((n - 1) * stepX) / 2;
  // PART-2 FIX (F-04 FOLLOW-UP): the clearance shift ran on even seams only —
  // with the mirror retired, ODD runs kept the un-shifted x0 and the host's
  // body/briefcase plated the 04 card (panel-flagged). The shift now runs on
  // every run with a declared host seat.
  if (hostXc != null) {
    // PART-2 (F-04 round-2): the margin grows 24 -> 90 — the briefcase swing
    // still clipped the 04 label at 24px (panel round-2).
    const limit = hostXc - 110 * hostRigC - (n - 1) * stepX - cardW / 2 - 90;
    // REVIEW FIX EC-1 (THE LEFT-EDGE LABEL, ROUND 2): the pair render proved
    // the clip is the CAMERA (exit truck + drift + scale 1.29), not the
    // cascade seat — node 1's card needs x0 ≥ ~500 so its label survives the
    // worst certified camera state. The seat floor rises 236 → 500 and the
    // pitch compresses (min 265) so the LAST card keeps its 90px host
    // clearance — both ends hold.
    if (x0 > limit) x0 = Math.max(500, limit);
    if (x0 + (n - 1) * stepX + cardW / 2 > hostXc - 110 * hostRigC - 90) {
      const availPitch = (hostXc - 110 * hostRigC - 90 - cardW / 2 - x0) / (n - 1);
      stepX = Math.max(265, Math.min(stepX, availPitch));
    }
  }
  const y0 = H * (g.seamIdx % 2 === 1 ? 0.385 : 0.415);
  // R4a (Premium Visual Audit — BREAK THE STAGING MONOCULTURE): odd scene
  // runs varied the cascade's seat.
  // PART-2 FIX (F-04 — THE BACKWARDS CASCADE): odd runs mirrored the NODE
  // ORDER (Investor → Borrower on screen) — the flow-of-funds arrows then
  // contradicted the script's causal order mid-chapter. The cascade now
  // ALWAYS descends left→right in causal order; the seam variety moves to
  // the run's vertical seat above (direction carries meaning — the same
  // grammar the fraudDocs chain already follows).
  const nodeX = (i: number): number => x0 + i * stepX;

  if (title) {
    // the title card register — big serif center
    ctx.save();
    ctx.globalAlpha = clamp01(t / 500);
    setFont(ctx, 70, 700, FONT_DISPLAY);
    ctx.fillStyle = roomInk().ink;
    if (hostXc != null) {
      // VFX-PATCH P6: with a declared slot host the title left-aligns and
      // shrinks into the free band — the centered 70px register plated the
      // presenter's bowler (glyph band vs head band at 0.24H).
      const maxWt = hostXc - 110 * hostRigC - 80 - 110;
      let tFs = 70;
      while (tFs > 34 && ctx.measureText(title).width > maxWt) {
        tFs -= 2;
        setFont(ctx, tFs, 700, FONT_DISPLAY);
      }
      // CO-2 round 2: the host branch left-aligned at a fixed 110 — under the
      // chapter camera (truck + scale 1.29) the glyph box still ran off the
      // LEFT edge (the verified 'RIVATE...' clip). The drawn box is measured
      // and its center runs through keepOnScreenX so BOTH screen edges hold
      // >= 48px of air at every certified camera state.
      const twHost = ctx.measureText(title).width;
      const xHost = keepOnScreenX(110 + twHost / 2, twHost / 2 + 16) - twHost / 2;
      ctx.textAlign = 'left';
      ctx.fillText(title, Math.max(48, xHost), H * 0.24);
      setFont(ctx, 28, 600, FONT_UI);
      ctx.fillStyle = PALETTE.inkFaint;
      ctx.textAlign = 'left';
      ctx.fillText('the four layers the money moves through', 112, H * 0.30);
    } else {
      // CO-2 (Visual Quality Review round 2 — THE CENTERED TITLE FITS): the
      // no-host branch drew the 70px serif centered with no measurement —
      // 'PRIVATE CREDIT — FOLLOW THE MONEY' rendered edge-to-edge and lost
      // its first and last glyphs under the chapter camera (verified 1:14).
      // The title now shrinks into a 1400px budget (1460+ design px stays
      // on-frame at the certified 1.29 camera scale) and centers via
      // keepOnScreenX so both screen edges hold air at every camera state.
      const budget = 1400;
      let tFs = 70;
      while (tFs > 34 && ctx.measureText(title).width > budget) {
        tFs -= 2;
        setFont(ctx, tFs, 700, FONT_DISPLAY);
      }
      const tw2 = ctx.measureText(title).width;
      ctx.textAlign = 'center';
      ctx.fillText(title, keepOnScreenX(W / 2, tw2 / 2 + 20), H * 0.24);
      setFont(ctx, 28, 600, FONT_UI);
      ctx.fillStyle = PALETTE.inkFaint;
      ctx.textAlign = 'center';
      ctx.fillText('the four layers the money moves through', W / 2, H * 0.30);
    }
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
    const ax = nodeX(i) + cardW / 2 + 12;
    const ay = y0 + i * stepY + 22;
    const bx = nodeX(i + 1) - cardW / 2 - 12;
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
  // U-04 (F-09 — CONTENT ADVANCES WITH THE SCRIPT): the highlighted layer
  // ZOOMS 1.18x with a spring — the beat's own node owns the frame instead
  // of three near-identical cascades differing by a glow.
  nodes.forEach((label, i) => {
    const np = stagger(t, i, 220, 520, 140);
    if (np <= 0) return;
    const e = springTo(0, 1, Math.min(Math.max(t - 140 - i * 220, 0), 520), 190, 20);
    const isHi = highlight === i;
    const cx = nodeX(i);
    // U-04: the beat's node zooms — deterministic spring, scrub-safe.
    // (per-beat clock — the highlight CHANGES per beat, so the zoom re-pops)
    const zoom = isHi ? 1 + 0.18 * springTo(0, 1, Math.min(Math.max(bt - 260, 0), 520), 190, 18) : 1;
    // F27 (V17 review): the zoomed card's bottom reached 785 — inside the
    // caption band. The zoom now lifts the card as it scales, so even the
    // fully-zoomed INVESTOR card bottoms at ~763.
    const cy = y0 + i * stepY + (1 - e) * 22 - (zoom - 1) * 120;
    const zw = cardW * zoom, zh = cardH * zoom;
    // the glow on the highlighted layer
    if (isHi) glowBlob(ctx, cx, cy, 260 * zoom, PALETTE.gold, 0.24);
    card(ctx, cx - zw / 2, cy - zh / 2, zw, zh, {
      r: 20,
      alpha: np,
      glow: isHi ? rgba(PALETTE.gold, 0.35) : undefined,
      register: false,
    });
    registerRect(`chain-node-${i}`, cx - zw / 2, cy - zh / 2, zw, zh, 'content');
    // the layer number chip — the cascade's step count (rides the zoom)
    ctx.save();
    ctx.globalAlpha = np;
    if (zoom !== 1) {
      ctx.translate(cx, cy);
      ctx.scale(zoom, zoom);
      ctx.translate(-cx, -cy);
    }
    // F27 (V17 review): the step chip was the film's smallest text (19px,
    // ≤4px at the 320 twin). It lifts to the 26px register with the box.
    ctx.fillStyle = rgba(PALETTE.gold, 0.16);
    roundRect(ctx, cx - cardW / 2 + 14, cy - cardH / 2 + 14, 66, 40, 10);
    ctx.fill();
    setFont(ctx, 26, 700, FONT_UI);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText('0' + (i + 1), cx - cardW / 2 + 47, cy - cardH / 2 + 42);
    // the glyph
    const glyph = NODE_GLYPH[label];
    if (glyph) glyph(ctx, cx, cy - 30, 52, isHi ? PALETTE.goldDisplay : PALETTE.inkSoft);
    setFont(ctx, 28, 700, FONT_UI);
    ctx.textAlign = 'center';
    ctx.fillStyle = roomInk().ink;
    ctx.fillText(label.toUpperCase(), cx, cy + 58);
    if (mode === 'final') {
      setFont(ctx, 22, 600, FONT_UI);
      // F-11: shrink-then-fit (was a silent 2-line slice)
      // F27 (V17 review): line 2's descenders overflowed the card bottom by
      // ~9px — the block lifts to cy+80 with a 24px pitch, and the fit floor
      // drops to 22px, so both lines always end inside the card.
      fitLines(ctx, notes[i] ?? '', cardW - 44, 2, 22, 600, FONT_UI, 26).forEach((ln, li) => {
        ctx.fillStyle = highlight === i || highlight < 0 ? PALETTE.goldInk : PALETTE.inkFaint;
        ctx.fillText(ln, cx, cy + 80 + li * 24);
      });
    }
    ctx.restore();
  });
}

/**
 * VFX-PATCH P8 — THE MEASURED CHIPS-ROW AIM (shared with the director's
 * slot-host target). The director's hard-coded [hx±170, 585] pointed at
 * empty air below the pills and logged 46-121px reach violations; the aim
 * now computes from the same wrap sim the scene draws with — the near edge
 * of row 0's last chip, inside the rig's reach.
 */
export function chipsRowTarget(
  s: Record<string, unknown>,
  slot: string,
  meas: (text: string, size: number) => number
): [number, number] {
  const chips = (s.chips as string[]) ?? [];
  if (String(s.focus ?? '') !== '') {
    // F-11 (Visual Quality Review — THE REACHABLE PLATE): the focus aim was
    // a hard-coded [1410, 566] that logged "83px beyond reach (rig 1.93,
    // seat right)" on every focus beat — the grip parked short of the plate.
    // The aim now COMPUTES from the shared plate geometry (chipsFocusPlate —
    // the same rect the scene draws): the fist grips the plate's near-top
    // corner, inside 0.9·REACH of the continuity layer's shoulder for the
    // beat's own rig and seat.
    const slotEff = String((s.hostSlot as string | undefined) ?? (Number(s.hostX ?? 1640) > 960 ? 'right' : 'left'));
    let simX2 = 110, simRow2 = 0, simMaxH2 = 0;
    chips.forEach((c) => {
      let w2: number;
      if (c.length > 22) {
        const words2 = c.split(' ');
        let split2 = Math.ceil(words2.length / 2);
        let best2 = Infinity;
        for (let k = 1; k < words2.length; k++) {
          const d2 = Math.abs(k - words2.length / 2);
          if (d2 < best2) { best2 = d2; split2 = k; }
        }
        const fs2 = chips.length <= 2 ? 42 : 30;
        w2 = Math.max(meas(words2.slice(0, split2).join(' '), fs2), meas(words2.slice(split2).join(' '), fs2)) + (chips.length <= 2 ? 110 : 86);
      } else {
        w2 = meas(c, chips.length <= 2 ? 50 : 34) + 60 + (chips.length <= 2 ? 50 : 34) * 0.9 + 10;
      }
      const envX2 = keepOnScreenX((Number(s.hostX) || (slotEff === 'left' ? 230 : 1640)), 140);
      const envRig2 = (Number(s.hostRig) || 1.5);
      if (simX2 + w2 > 1920 - 130 || (simX2 < envX2 + 110 * envRig2 && simX2 + w2 > envX2 - 110 * envRig2)) { simRow2++; simX2 = 110; }
      simMaxH2 = Math.max(simMaxH2, c.length > 22 ? (chips.length <= 2 ? 116 : 88) : (chips.length <= 2 ? 82 : 66));
      simX2 += w2 + 26;
    });
    const railBottom2 = 1080 * 0.30 + 128 * simRow2 + simMaxH2;
    const plate = chipsFocusPlate(s, slotEff, railBottom2);
    return [plate.x + plate.w - 6, plate.y + 6];
  }
  const W = 1920;
  const slotH = (s.hostSlot as string | undefined) ?? null;
  const envX = keepOnScreenX((s.hostX as number | undefined) ?? (slotH === 'left' ? 230 : 1640), 140);
  const envRig = (s.hostRig as number | undefined) ?? 1.5;
  const envL = envX - 110 * envRig;
  const envR = envX + 110 * envRig;
  const hitsHost = (x0: number, w0: number): boolean => x0 < envR && x0 + w0 > envL;
  const sparse = chips.length <= 2;
  const chipSize = sparse ? 50 : 34;
  let simX = 110, simRow = 0, lastRight = 110;
  chips.forEach((c) => {
    let w: number;
    if (c.length > 22) {
      const words = c.split(' ');
      let split = Math.ceil(words.length / 2);
      let best = Infinity;
      for (let k = 1; k < words.length; k++) {
        const d = Math.abs(k - words.length / 2);
        if (d < best) { best = d; split = k; }
      }
      const fs2 = sparse ? 42 : 30;
      w = Math.max(meas(words.slice(0, split).join(' '), fs2), meas(words.slice(split).join(' '), fs2)) + (sparse ? 110 : 86);
    } else {
      w = meas(c, chipSize) + 60 + chipSize * 0.9 + 10;
    }
    if (simX + w > W - 130 || hitsHost(simX, w)) { simRow++; simX = 110; }
    lastRight = simX + w;
    simX += w + 26;
  });
  const y = simRow >= 1 ? 1080 * 0.355 : 1080 * 0.42;
  const tx = slot === 'left' ? Math.min(1810, lastRight + 12) : Math.max(110, lastRight - 12);
  return [tx, y + 30];
}

/**
 * F-11 (Visual Quality Review — THE SHARED FOCUS PLATE). One geometry for
 * BOTH the chipsRow drawer and the grip aim (chipsRowTarget), so the two
 * can never drift apart. When a slot host shares the beat, the plate SLIDES
 * toward the host (capped ±90px) until its near-top corner sits inside
 * 0.9·REACH of the continuity layer's shoulder (x ± 4·rig from the seat,
 * y = 756 − 180·rig) — the hard-coded [1410, 566] aim logged "83px beyond
 * reach (rig 1.93, seat right)" and the grip parked short of the plate.
 * Pure function of (props, slot, railBottom) — scrub-safe.
 */
export function chipsFocusPlate(
  s: Record<string, unknown>,
  slot: string,
  railBottom: number
): { x: number; y: number; w: number; h: number; shift: number } {
  const W = 1920, H = 1080;
  const w = 980, h = 172;
  const y = Math.min(H * 0.515 + 40, Math.max(H * 0.515, railBottom + 24));
  const hasHost = s.hostSlot != null || s.hostX != null;
  let shift = 0;
  if (hasHost) {
    const rig = Number(s.hostRig) || 1.5;
    const hostX = keepOnScreenX(Number(s.hostX) || (slot === 'left' ? 230 : 1640), 140);
    const sign = slot === 'left' ? 1 : -1;
    const shX = hostX + sign * 4 * rig;      // mirror of the continuity shoulder
    const shY = 756 - 180 * rig;
    const reach = 111.6 * rig * 0.9;         // the continuity clamp's own envelope
    const nearEdge = W / 2 + w / 2;          // the plate's host-side edge
    const dy = y + 6 - shY;
    const dx = nearEdge - shX;
    const d = Math.hypot(dx, dy);
    if (d > reach) {
      const needDx = Math.sqrt(Math.max(0, reach * reach - dy * dy));
      const wantNear = shX - needDx * (Math.sign(dx) || 1);
      shift = Math.max(-90, Math.min(90, wantNear - nearEdge));
    }
  }
  return { x: W / 2 - w / 2 + shift, y, w, h, shift };
}

/**
 * AUDIT-PASS F06/U04 — THE CHAIN-FLOW CONTACT LAYOUT (shared by the scene
 * and the director's slot-host target). The script's declared chain targets
 * ([1393.7,488]/[1398,600]/[1530,600]) were certified against a rig the
 * presence floor overrode — the engine logged them 48–249px beyond reach and
 * the fingertip parked short of the card. The target is now COMPUTED from
 * the cascade's own geometry (the same x0/nodeX/zoom math the scene draws
 * with): the fingertip aims at the highlighted card's near edge at
 * mid-height, inside the effective rig's reach on every run, mirrored or
 * not. Pure function of (props, seamIdx, highlight) — scrub-safe.
 */
export function chainFlowTarget(
  s: Record<string, unknown>,
  seamIdx: number,
  W = 1920,
  H = 1080,
  highlight = 0
): [number, number] {
  const nodes = (s.nodes as string[]) ?? ['Borrower', 'Loan', 'Fund', 'Investor'];
  const n = nodes.length;
  // REVIEW FIX EC-1: mirror the scene's pitch compression — when the 236px
  // left floor binds, the cascade compresses so the last card keeps its
  // 90px host clearance; the director's contact target reads the SAME
  // compressed geometry (the layout-target law, U-01).
  let stepX = 310;
  const stepY = 68;
  const hostXc = (s.hostX as number | undefined) ?? null;
  const hostRigC = slotRig((s.hostRig as number | undefined) ?? 1.5);
  const cardW = 250, cardH = 226;
  let x0 = W / 2 - ((n - 1) * stepX) / 2;
  if (hostXc != null) {
    // PART-2 (F-04 round-2): the margin grows 24 -> 90 — the briefcase swing
    // still clipped the 04 label at 24px (panel round-2).
    // REVIEW FIX EC-1 round 2: seat floor 500 + pitch compression (mirror of
    // the scene's own law — the contact target reads the SAME geometry).
    const limit = hostXc - 110 * hostRigC - (n - 1) * stepX - cardW / 2 - 90;
    if (x0 > limit) x0 = Math.max(500, limit);
    if (x0 + (n - 1) * stepX + cardW / 2 > hostXc - 110 * hostRigC - 90) {
      const availPitch = (hostXc - 110 * hostRigC - 90 - cardW / 2 - x0) / (n - 1);
      stepX = Math.max(265, Math.min(stepX, availPitch));
    }
  }
  // PART-2 FIX (F-04): the cascade never mirrors node order — see chainFlowScene
  const nodeX = (i: number): number => x0 + i * stepX;
  const y0 = H * (seamIdx % 2 === 1 ? 0.385 : 0.415);
  const hi = Math.max(0, Math.min(n - 1, highlight));
  const zoomK = 1.25;
  const cxN = nodeX(hi);
  const cyN = y0 + hi * stepY;
  const side = hostXc != null && cxN > hostXc ? -1 : 1;
  const target: [number, number] = [cxN + side * (cardW * zoomK) / 2 - side * 6, cyN - 8];
  // THE REACH LAW (the same envelope drawSlotHost enforces): when the
  // highlighted card sits beyond the effective rig's arm (a far cascade
  // node), the aim degrades HONESTLY to the max-extension point ON the
  // line toward the card — the arm points along the data without logging
  // a false violation or straining past its skeleton.
  const seatX = hostXc ?? (side < 0 ? W - 230 : 230);
  const shX = seatX + (side < 0 ? -1 : 1) * 4 * hostRigC;
  const shY = 756 - 180 * hostRigC;
  const REACH = 111.6 * hostRigC * 0.9;
  const dx = target[0] - shX, dy = target[1] - shY;
  const dist = Math.hypot(dx, dy) || 1;
  if (dist > REACH) return [shX + (dx / dist) * REACH, shY + (dy / dist) * REACH];
  return target;
}

// ── REVIEW UPGRADE U-01 — THE LAYOUT-TARGET LAW ─────────────────────────────
// Every scene below exports the SAME geometry its drawer uses as a contact
// target: the director aims the presenter and the annotator at these instead
// of stale script coordinates. Pure functions of (props, W, H) — scrub-safe.
// Side-aware: the aim is the object's NEAR edge from the presenter's seat,
// then degrades honestly along the aim line to the effective rig's reach
// (the same law chainFlowTarget follows) — never a rubber arm, never a
// 558px staging violation. Benchmarks: premium finance explainers put the
// presenter's hand ON the data's frame (the annotated-chart grammar), never
// beside or through it.

/** Shared reach law: project the target onto the seat's max-extension line. */
function projectToReach(
  s: Record<string, unknown>, target: [number, number], W = 1920
): [number, number] {
  const seat = (s.hostX as number | undefined) ?? ((s.hostSlot as string | undefined) === 'left' ? 230 : 1640);
  const rig = slotRig((s.hostRig as number | undefined) ?? 1.5);
  const side = seat < W / 2 ? 1 : -1;
  const shX = seat + side * 4 * rig;
  const shY = 756 - 180 * rig;
  const REACH = 111.6 * rig * 0.9;
  const dx = target[0] - shX, dy = target[1] - shY;
  const dist = Math.hypot(dx, dy) || 1;
  if (dist > REACH) return [shX + (dx / dist) * REACH, shY + (dy / dist) * REACH];
  return target;
}

/** loanTicket — the ticket card's near EDGE (grip the frame, never the type).
 *  Mirrors the scene's own tw/tx math including the 96px CD-1 clearance. */
export function loanTicketTarget(
  s: Record<string, unknown>, W = 1920, H = 1080, seamIdx = 0
): [number, number] {
  const hostXt = (s.hostX as number | undefined);
  const side = (s.hostSlot as string | undefined) === 'left' ? 'left' : 'right';
  const envLt = hostXt != null ? hostXt - 110 * slotRig((s.hostRig as number | undefined) ?? 1.5) : null;
  const twRaw = envLt != null ? 2 * (envLt - 24 - W / 2) : 1080;
  const tw = Math.max(820, Math.min(1080, twRaw));
  // CO-6 (Visual Quality Review round 2 — THE TICKET CLEARS THE CAPTION BAND):
  // th 545 at ty 0.46H put the card's bottom edge at 785 — inside the 742
  // two-row caption pill's band — so the karaoke pill plated the card's
  // bottom border on every loanTicket beat (verified 4:41). The ticket
  // height drops to 525 and the seat clamps to the caption-clearing law
  // (bottom <= 735, top >= 210 — clear of the headline's 186 glyph band).
  // The same law lives in loanTicketTarget + loanTicketAnnotator so the
  // reach and annotation anchors move WITH the card.
  const th = 525;
  const tx = W / 2 - tw / 2 + (seamIdx % 2 === 1 ? -120 : 0);
  const ty = Math.min(H * 0.46 - th / 2 + 16, 735 - th);
  const edge: [number, number] = side === 'left' ? [tx + 10, ty + th / 2 - 60] : [tx + tw - 10, ty + th / 2 - 60];
  return projectToReach(s, edge, W);
}

/** CO-5 (Visual Quality Review round 2 — THE RING ANNOTATES THE ROW, NOT THE
 *  REACH): the annotator pass circled the PROJECTED host target — the point
 *  the FIST should reach (clamped toward the shoulder) — so on the spread
 *  beat the gold ellipse hung in the air between the ticket's right edge and
 *  the presenter's chest (verified 4:30). The scene now exports its own
 *  annotation anchor: the HIGHLIGHTED ROW's band inside the ticket (or the
 *  ticket face when no row is highlighted), computed from the same
 *  deterministic geometry the scene draws. Benchmark: annotation marks land
 *  ON the data they describe (frame-retention rubric CO-5). */
export function loanTicketAnnotator(
  s: Record<string, unknown>, W = 1920, H = 1080, seamIdx = 0
): { x: number; y: number; rx: number; ry: number } {
  const hostXt = (s.hostX as number | undefined);
  const envLt = hostXt != null ? hostXt - 110 * slotRig((s.hostRig as number | undefined) ?? 1.5) : null;
  const twRaw = envLt != null ? 2 * (envLt - 24 - W / 2) : 1080;
  const tw = Math.max(820, Math.min(1080, twRaw));
  const th = 525;
  const tx = W / 2 - tw / 2 + (seamIdx % 2 === 1 ? -120 : 0);
  const ty = Math.min(H * 0.46 - th / 2 + 16, 735 - th);
  const highlight = (s.highlight as number) ?? -1;
  if (highlight >= 0) {
    const rowY = ty + 306 + highlight * 62;
    return { x: tx + tw / 2, y: rowY - 8, rx: tw / 2 - 64, ry: 46 };
  }
  return { x: tx + tw / 2, y: ty + th / 2 - 20, rx: tw / 2 - 60, ry: 168 };
}

/** defaultGrid — the grid frame's lower-left corner (present the frame, not
 *  the cells). Mirrors the scene's host-shifted gx so the aim lands on the
 *  frame edge wherever the grid moved. */
export function defaultGridTarget(
  s: Record<string, unknown>, W = 1920, H = 1080
): [number, number] {
  // REVIEW FIX (F-02 — THE GRID READS AS A PROP): 520x380 cells of ~30px
  // floated in a 1920px room — the portfolio read as a stamp sheet. The
  // grid grows to 640x460 (cells ~38px) so the 100 loans own their frame;
  // the note + gauge rows keep their measured clearances below (note top
  // at gy+gh+34 <= 742 stays true: gy rises with the taller box).
  const gw = 640, gh = 460;
  const slotL = (s.hostSlot as string | undefined) === 'left';
  const hostXL = (s.hostX as number | undefined) ?? (slotL ? 230 : 0);
  const hostRigL = slotRig((s.hostRig as number | undefined) ?? 1.5);
  const gridClear = slotL ? Math.max(0, hostXL + 110 * hostRigL + 26 - (W * 0.27 - gw / 2)) : 0;
  const gx = W * 0.27 - gw / 2 + gridClear;
  const gy = H * 0.40 - gh / 2;
  return projectToReach(s, [gx - 14, gy + gh - 56], W);
}

/** maturityWall — the near end of the wall from the presenter's side (the
 *  first gold tower from the left; for a right-seat host the tallest tower's
 *  cap edge). Mirrors the scene's x0 pitch and height normalization. */
export function maturityWallTarget(
  s: Record<string, unknown>, W = 1920, H = 1080
): [number, number] {
  const bars = (s.bars as Array<{ pct: number }>) ?? [];
  const n = Math.max(1, bars.length);
  const bw = 210;
  const maxPct = Math.max(1, ...bars.map((b) => b.pct));
  const x0 = W / 2 - (n * (bw + 100) - 100) / 2;
  const yBase = H * 0.635;
  const seatLeft = (s.hostSlot as string | undefined) === 'left';
  const idx = seatLeft ? 0 : n - 1;
  const bh = 360 * ((bars[idx]?.pct ?? maxPct) / maxPct);
  const capY = yBase - Math.min(bh, 360) - 10;
  return projectToReach(s, [x0 + idx * (bw + 100) + bw / 2, capY], W);
}

/** covenantClock — the lane track's near end (present the clock, not the
 *  room). Mirrors the scene's host-shortened track. */
export function covenantClockTarget(
  s: Record<string, unknown>, W = 1920, H = 1080
): [number, number] {
  const hostRight = (s.hostSlot as string | undefined) === 'right';
  const tx1 = hostRight ? W - 380 : W - 150;
  const laneY = H * 0.42;
  return projectToReach(s, [tx1 - 8, laneY], W);
}

/** valueLiquidity — the valuation panel's NEAR-TOP frame corner (the CD-3
 *  fix shifts the panel right on left-seat beats; the aim follows it). */
export function valueLiquidityTarget(
  s: Record<string, unknown>, W = 1920, H = 1080
): [number, number] {
  const mode = (s.mode as string) ?? 'value';
  const hostLeft = (s.hostSlot as string | undefined) === 'left';
  const lw = mode === 'stats' ? 330 : 640;
  const lh = mode === 'stats' ? 330 : 420;
  const lx = W * 0.335 - lw / 2 + (hostLeft ? 56 : 0);
  const ly = mode === 'stats' ? 445 : Math.min(H * 0.50 - lh / 2 + 10, 700 - lh);
  const corner: [number, number] = hostLeft ? [lx + 8, ly + 60] : [lx + lw - 8, ly + 60];
  return projectToReach(s, corner, W);
}

// ── PREMIUM-10 U5 — ANNOTATION ANCHORS (the ring lands ON the data) ──────────
// The annotator pass used to ring the PROJECTED reach point on the four
// target scenes — a gold ellipse hanging in the air between the object and
// the presenter (verified 17:20 maturityWall). Each anchor re-derives the
// SAME geometry its scene draws (no projection), so the mark lands on the
// object exactly the way loanTicketAnnotator already does for the ticket.

export function defaultGridAnnotator(
  s: Record<string, unknown>, W = 1920, H = 1080
): { x: number; y: number; rx: number; ry: number } {
  const gw = 640, gh = 460;
  const slotL = (s.hostSlot as string | undefined) === 'left';
  const hostXL = (s.hostX as number | undefined) ?? (slotL ? 230 : 0);
  const hostRigL = slotRig((s.hostRig as number | undefined) ?? 1.5);
  const gridClear = slotL ? Math.max(0, hostXL + 110 * hostRigL + 26 - (W * 0.27 - gw / 2)) : 0;
  const gx = W * 0.27 - gw / 2 + gridClear;
  const gy = H * 0.40 - gh / 2;
  return { x: gx + gw / 2, y: gy + gh / 2, rx: gw / 2 - 36, ry: gh / 2 - 26 };
}

export function maturityWallAnnotator(
  s: Record<string, unknown>, W = 1920, H = 1080
): { x: number; y: number; rx: number; ry: number } {
  const bars = (s.bars as Array<{ pct: number }>) ?? [];
  const n = Math.max(1, bars.length);
  const bw = 210;
  const maxPct = Math.max(1, ...bars.map((b) => b.pct));
  const x0 = W / 2 - (n * (bw + 100) - 100) / 2;
  const yBase = H * 0.635;
  const seatLeft = (s.hostSlot as string | undefined) === 'left';
  const idx = seatLeft ? 0 : n - 1;
  const bh = 360 * ((bars[idx]?.pct ?? maxPct) / maxPct);
  const capY = yBase - Math.min(bh, 360) - 10;
  return { x: x0 + idx * (bw + 100) + bw / 2, y: capY + 46, rx: 128, ry: 84 };
}

export function covenantClockAnnotator(
  s: Record<string, unknown>, W = 1920, H = 1080
): { x: number; y: number; rx: number; ry: number } {
  const hostRight = (s.hostSlot as string | undefined) === 'right';
  const tx1 = hostRight ? W - 380 : W - 150;
  const laneY = H * 0.42;
  return { x: tx1 - 96, y: laneY, rx: 124, ry: 52 };
}

export function valueLiquidityAnnotator(
  s: Record<string, unknown>, W = 1920, H = 1080
): { x: number; y: number; rx: number; ry: number } {
  const mode = (s.mode as string) ?? 'value';
  const hostLeft = (s.hostSlot as string | undefined) === 'left';
  const lw = mode === 'stats' ? 330 : 640;
  const lh = mode === 'stats' ? 330 : 420;
  const lx = W * 0.335 - lw / 2 + (hostLeft ? 56 : 0);
  const ly = mode === 'stats' ? 445 : Math.min(H * 0.50 - lh / 2 + 10, 700 - lh);
  return { x: lx + lw - 96, y: ly + 96, rx: 130, ry: 74 };
}

// ── STAT CARDS — the duo/trio reveal ─────────────────────────────────────────

/** A5/U5: the statCards row layout — ONE source of truth for the scene's
 *  card row and the director's presenter contact target. */
export function statCardsLayout(
  s: Record<string, unknown>,
  W = 1920,
  H = 1080,
): { x0: number; cw: number; rowW: number; railY: number; envL: number; envR: number } {
  const cards = (s.cards as Array<unknown>) ?? [];
  const n = Math.max(1, cards.length);
  const cw = Math.min(520, (W - 380) / n - 60);
  const railY = H * 0.60;
  const slotS = (s.hostSlot as string | undefined) ?? null;
  const hostXs = (s.hostX as number | undefined) ?? (slotS === 'left' ? 230 : 1640);
  const hostRigS = slotRig((s.hostRig as number | undefined) ?? 1.5);
  const envL = slotS === 'left' ? hostXs + 110 * hostRigS : 110;
  const envR = slotS === 'right' ? hostXs - 110 * hostRigS : W - 110;
  const rowW = n * cw + (n - 1) * 70;
  const zoneMid = (envL + envR) / 2;
  let x0: number;
  if (slotS && rowW <= envR - envL - 60) {
    // A5/U5 — HUG THE PRESENTER: the row seats against the host's envelope
    // (30px air) instead of centering in the zone, so the pointing hand's
    // reach envelope covers the row's near edge on every statCards beat
    // (the old centered row left the fingertip ~115px in open air).
    // REVIEW FIX (QC-3 — RIGHT-EDGE CLAMP): the hug branch only checked the
    // LEFT envelope; a wide row hugging a LEFT-seated host ran off the
    // frame's right edge (rendered 20:30 — the '0.85x' card's right border
    // cut by the frame). The seat now clamps to W-48; if the row still
    // cannot fit between the envelope and the edge, it re-centers in the
    // frame-safe band instead.
    x0 = slotS === 'left' ? envL + 30 : envR - 30 - rowW;
    // REVIEW FIX (F-07): camera-safe right margin (see valueLiquidity stats
    // row) — the hug branch must also survive the full push envelope.
    if (x0 + rowW > W - 150) x0 = W - 150 - rowW;
    if (x0 < 110) x0 = Math.max(110, Math.min(x0, (W - rowW) / 2));
  } else {
    x0 = Math.max(110, Math.min(envR - rowW, Math.max(envL, zoneMid - rowW / 2)));
  }
  return { x0, cw, rowW, railY, envL, envR };
}

export function statCardsScene(g: SceneCtx): void {
  bg(g, 'neutral', true);
  const { ctx, W, H, t, s } = g;
  const cards = (s.cards as Array<{ big: string; label: string; tone?: string }>) ?? [];
  const kicker = String(s.kicker ?? '');
  const caption = String(s.caption ?? '');
  // MARKET VISUAL REVIEW B2 (OFF THE FLOATING ROW): the cards hovered in
  // the void at one uniform height — the exact template read. They now
  // STAND on a shared base rail, bottom-aligned, with the LEAD card
  // taller (editorial asymmetry: the first number owns the frame) and a
  // one-light shadow under each card. The trio reads as monuments on a
  // plinth, not stickers on glass.
  // A5/U5: the row layout lives in statCardsLayout (shared with the
  // director's contact-target solve).
  const { x0, cw, railY } = statCardsLayout(s, W, H);

  if (kicker) headline(g, kicker, 110, 190, 1400);

  // the base rail — the plinth the cards stand on
  {
    const rp = clamp01((t - 150) / 600);
    if (rp > 0) {
      ctx.save();
      ctx.globalAlpha = rp * 0.9;
      const rx0 = x0 - 46;
      // VFX-PATCH P9: the plinth clamps short of a declared right host's
      // envelope — the shipped rule ran through the presenter's feet zone.
      // VFX-R2 P9b: the default right seat (1640) counts as declared —
      // scenes that stage the slot host without an explicit hostX still
      // get the same clearance (mirrors statCardsLayout's own fallback).
      const hostXp = (s.hostX as number | undefined)
        ?? ((s.hostSlot as string | undefined) === 'right' ? 1640 : null);
      const rx1 = hostXp != null
        ? Math.min(x0 + cards.length * (cw + 70) - 70 + 46,
            hostXp - 110 * slotRig((s.hostRig as number | undefined) ?? 1.5) - 34)
        : x0 + cards.length * (cw + 70) - 70 + 46;
      ctx.strokeStyle = rgba(PALETTE.gold, 0.42);
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(rx0, railY + 6);
      ctx.lineTo(rx0 + (rx1 - rx0) * easeOutCubic(rp), railY + 6);
      ctx.stroke();
      ctx.restore();
    }
  }

  // S9/R4c (Premium Visual Audit — THE VALUE PLANE ROTATION, REWRITTEN):
  // the shipped rotation keyed to CHAPTER parity, so odd chapters drew the
  // whole row as the brown 'room' slab next to the teal/glass cards of even
  // chapters — two design systems inside one film (flaw S8). The rotation
  // now keys to the BEAT and the 'room' slab retires: glass 'card' and the
  // 'desk' plane (the value on the room over one gold rule) alternate beat
  // by beat, so consecutive statCards rooms differ while the material
  // system stays one family.
  // F-19 (verdict report — ONE MATERIAL PER FAMILY): the beat-parity
  // alternation made identical stat beats read as glass (6:00) then as bare
  // type (0:40) — style drift, not design. The glass card is the family's
  // ONE material; the desk plane retires.
  const plane = 'card' as import('./theme').ValuePlane;
  // UPGRADE U4a — THE GRIP PRESS: the slot host's fist lands on the lead
  // card's near edge at ~900ms (the reach settle); the card ANSWERS — a
  // 0.8° tilt on the same spring family, easing back as the grip holds.
  // The presenter doesn't just point at the numbers — he holds one, and
  // the data visibly responds to his weight (character-to-data contact,
  // the genre's core retention test).
  const pressK = springTo(0, 1, Math.min(Math.max(t - 900, 0), 420), 170, 16);
  const pressTilt = -0.014 * pressK;
  cards.forEach((c, i) => {
    // U3 (dead-open law): the row builds fast — 120ms lead, 160ms stagger —
    // so every statCards beat shows its full number row inside ~0.6s.
    // U9 NOTE (panel round 2): an anticipation pre-dip was implemented and
    // measured — the counter-movement lands inside the element's fade-in
    // window (element ≤13% opaque during the dip), so it is invisible at
    // 30fps and the delayed spring only slowed the certified fast build.
    // The dip was REVERTED; U9 stays unresolved by measurement, not by
    // omission (see the audit's final report).
    const e = springTo(0, 1, Math.min(Math.max(t - 120 - i * 160, 0), 400), 180, 20); // VFX-R2 P17 (F17/U4): the slam law caps the entrance at 400ms
    if (e <= 0.01) return;
    // VFX-R2 P20 (U7): the slam lands at spring end — the flash underlay +
    // dust burst peak AT contact and decay over 300ms; the card settles
    // with a 5px damped shake (impact the eye can price).
    const landMs = 120 + i * 160 + 400;
    const impactK = t < landMs ? 0 : t > landMs + 200 ? 0 : (t - landMs) / 200;
    const shakeAmp = 5 * (1 - clamp01((t - landMs) / 380)) * (i === 0 ? 1 : 0.6);
    // U4a: the card ANSWERS the host's grip with a tilt (kept from U4a).
    const ch = i === 0 ? 380 : 312; // the lead card owns the frame
    const x = x0 + i * (cw + 70) + (impactK > 0 ? Math.sin(t / 34) * shakeAmp : 0);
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
    // U4a: the lead card rotates around its bottom-near corner under the
    // grip press — the tilt is the card's ANSWER to the held fist.
    const tiltPivot = Math.abs(pressTilt) > 0.0004 && i === 0;
    if (tiltPivot) {
      ctx.save();
      ctx.translate(x + cw * 0.85, railY);
      ctx.rotate(pressTilt);
      ctx.translate(-(x + cw * 0.85), -railY);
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
    if (tiltPivot) ctx.restore();
    // VFX-R2 P20 (U7): the impact reads OVER the landed card — rim flash +
    // dust burst at contact, decaying in 200ms (the slam's weight).
    if (impactK > 0) {
      drawSlamImpact(ctx, x + cw / 2, y + ch / 2, cw, ch, impactK);
    }
  });

  if (caption) {
    const cp = clamp01((t - 800) / 500);
    if (cp > 0) {
      ctx.save();
      ctx.globalAlpha = cp;
      ctx.textAlign = 'center';
      setFont(ctx, 32, 600, FONT_UI);
      ctx.fillStyle = PALETTE.inkFaint;
      ctx.fillText(caption, W / 2, railY + 84);
      ctx.restore();
    }
  }
  // PART-3 R3 (F-03): the seam payload — at a re-split group start the lead
  // card pulses or the plinth rule re-draws (content, not a camera bump).
  seamPulse(g, x0 + cw / 2, railY - 360, 150);
  // F-04 (Visual Quality Review — THE DUPLICATE CHIP): the seam chip passed
  // the first card's own big title as its text — "CASH" printed twice on one
  // frame (a small chip above the giant serif title it duplicates). The only
  // text the scene could give the chip IS a card title, so the chip is
  // retired here: the hairline rule carries the seam (seamRule's no-text
  // branch), and the cards keep their single serif identity.
  seamRule(g, x0, railY + 26, cards.length * (cw + 70) - 70, '');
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
  // F-11 (independent audit — THE EDGE-BRUSH SEAT): the default right seat
  // clamps to the frame so the bowler never brushes the edge at max camera.
  const envX = keepOnScreenX((s.hostX as number | undefined) ?? (slotH === 'left' ? 230 : 1640), 140);
  const envRig = (s.hostRig as number | undefined) ?? 1.5;
  const envL = envX - 110 * envRig;
  const envR = envX + 110 * envRig;
  const hitsHost = (x0: number, w0: number): boolean => x0 < envR && x0 + w0 > envL;
  // S9 (Premium Visual Audit — THE RAIL/PLATE COLLISION): a rail that wraps
  // to row 2 plated the focus plate's top-left corner (row-2 chips at
  // 0.42H+128 vs the plate top 0.515H). The wrap count is now PRE-MEASURED
  // before drawing: when a focus plate shares the beat and the rail wraps,
  // the whole rail lifts to 0.355H so row 2 clears the plate by ~9px+.
  let simX = camSafeX(110), simRow = 0; // PREMIUM-10 F07b: the origin rides camSafeX (the 1.19x hero push put design 110 at screen -54, verified 19:50)
  // PART-5 UPGRADE C — MEASURED PLATE SEAT: the sim now also tracks the
  // rail's real BOTTOM (two-line pills are 88/116 tall, single-line pills
  // ~66/82) so the focus plate seats below the rail with a real gap — the
  // shipped constant seat (0.515H) let row-1/row-2 pills and the plate's
  // top-edge tab print through each other (verified on c2-scope and
  // c8-outcomes).
  let simMaxH = 0;
  const pillH = (c: string): number =>
    c.length > 22 ? (chips.length <= 2 ? 116 : 88) : (chips.length <= 2 ? 82 : 66);
  chips.forEach((c) => {
    let w: number;
    if (c.length > 22) {
      const words = c.split(' ');
      let split = Math.ceil(words.length / 2);
      let best = Infinity;
      for (let k = 1; k < words.length; k++) {
        const d = Math.abs(k - words.length / 2);
        if (d < best) { best = d; split = k; }
      }
      // F-B12: the sim measures the SAME sparse register the pills draw at
      // (`sparse` = chips.length <= 2 — inlined here: the const is declared
      // below this loop and a TDZ reference would blank the whole scene)
      const simFs = chips.length <= 2 ? 42 : 30;
      setFont(ctx, simFs, 600, FONT_UI);
      w = Math.max(ctx.measureText(words.slice(0, split).join(' ')).width,
        ctx.measureText(words.slice(split).join(' ')).width) + (chips.length <= 2 ? 110 : 86);
    } else {
      setFont(ctx, 34, 600, FONT_UI);
      w = chipWidth(ctx, c, { size: 34, padX: 30, iconDot: true });
    }
    // PREMIUM-10 F07b (gate evidence 19:50): the sim wraps on the DESIGN
    // limit while the beat camera trucks right — the last chip rode to
    // screen 1984. The sim back-projects the screen-safe edge (1856)
    // through the live camera, the same law the draw loop below uses.
    const camSim = Math.max(0.2, camState.scale || 1);
    const wrapSim = 960 + (1856 - 960 - (camState.dx || 0)) / camSim;
    if (simX + w > wrapSim || hitsHost(simX, w)) { simRow++; simX = camSafeX(110); }
    simMaxH = Math.max(simMaxH, pillH(c));
    simX += w + 26;
  });
  let x = camSafeX(110);
  // U-02 (retention sub-pulse): chip rects captured for the 2.6s emphasis
  // stepper — the rail's active chip carries a gold ring that travels the
  // rail on the market's 2-3s event bar instead of the rail sitting still.
  const chipRects: Array<{ x: number; y: number; w: number; h: number }> = [];
  const y = focus ? H * 0.30 : simRow >= 1 ? H * 0.355 : H * 0.42;
  const railBottom = y + 128 * simRow + simMaxH;
  // S14 (Premium Visual Audit — THE SPARSE RAIL): a rail of one or two
  // chips read as a near-empty band. Sparse rails set their pills at the
  // 44px register and run the tape to the full safe width, so the frame
  // carries a real mid-band mass.
  const sparse = chips.length <= 2;
  // F-B12 (market review — THE SPARSE RAIL): a two-pill beat on the 44px
  // register read as caption crumbs in a wide room. The sparse rail steps
  // up one size register (44 → 50) so the pills own their beat.
  const chipSize = sparse ? 50 : 34;
  let row = 0;
  const rowY = (): number => y + 128 * row;
  chips.forEach((c, i) => {
    const cp = stagger(t, i, 160, 460, 200);
    if (cp <= 0) return;
    const e = springTo(0, 1, Math.min(Math.max(t - 200 - i * 160, 0), 460), 180, 19);
    ctx.save();
    ctx.globalAlpha = cp;
    ctx.translate(0, (1 - e) * 18);
    if (c.length > 22) {
      // the two-line pill: wrap at the space nearest the label's midpoint.
      // S14: sparse rails set the two-line register at the 36px label floor
      // (100px pill) so a two-chip band still carries real mid-band mass.
      const words = c.split(' ');
      let split = Math.ceil(words.length / 2);
      let best = Infinity;
      for (let k = 1; k < words.length; k++) {
        const d = Math.abs(k - words.length / 2);
        if (d < best) { best = d; split = k; }
      }
      const l1 = words.slice(0, split).join(' ');
      const l2 = words.slice(split).join(' ');
      // F-B12: sparse two-line pills step up to the 42px register (116px pill)
      const fs2 = sparse ? 42 : 30;
      const ph2 = sparse ? 116 : 88;
      setFont(ctx, fs2, 600, FONT_UI);
      const w = Math.max(ctx.measureText(l1).width, ctx.measureText(l2).width) + (sparse ? 110 : 86);
      if (x + w > W - 130 || hitsHost(x, w)) { row++; x = 110; }
      const py = rowY();
      ctx.fillStyle = rgba(PALETTE.card, 0.92);
      roundRect(ctx, x, py - 36, w, ph2, 18);
      ctx.fill();
      ctx.strokeStyle = rgba(PALETTE.cardBorder, 0.9);
      ctx.lineWidth = 2;
      roundRect(ctx, x, py - 36, w, ph2, 18);
      ctx.stroke();
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.arc(x + 30, py + 4, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.textAlign = 'left';
      setFont(ctx, fs2, 600, FONT_UI);
      ctx.fillStyle = roomInk().ink;
      ctx.fillText(l1, x + 52, py - 2);
      ctx.fillStyle = PALETTE.inkSoft;
      ctx.fillText(l2, x + 52, py + 34);
      x += w + 26;
    } else {
      setFont(ctx, chipSize, 600, FONT_UI);
      const w = chipWidth(ctx, c, { size: chipSize, padX: 30, iconDot: true });
      // PART-3 R2 (F-05): the wrap RESETS x to the rail's left margin — the
      // first render kept the row-2 chip at the row-1 x (it still crossed
      // the frame edge, the exact defect the wrap exists to kill).
      // PREMIUM-10 F07b (gate evidence 19:50): the wrap tested the DESIGN
      // limit (W-130) while the beat camera trucks right — design 1790 rode
      // to screen 1984 and the row's last chips cropped 64px off-frame.
      // The wrap limit now back-projects the screen-safe right edge (1856)
      // through the live camera, so the row wraps in design space.
      const camS = Math.max(0.2, camState.scale || 1);
      const wrapLimit = 960 + (1856 - 960 - (camState.dx || 0)) / camS;
      if (x + w > wrapLimit || hitsHost(x, w)) { row++; x = camSafeX(110); }
      chip(ctx, c, x, rowY(), { size: chipSize, padX: 30, padY: 16, iconDot: PALETTE.gold });
      chipRects.push({ x, y: rowY(), w, h: pillH(c) });
      x += w + 26;
    }
    ctx.restore();
  });
  // U-02 — the sub-pulse emphasis ring steps across the rail every ~2.6s
  // (420ms ease envelope). Pure function of t — scrub-safe.
  if (chipRects.length > 1) {
    const active = autoStep(t, chipRects.length);
    const k = subPulseK(t);
    if (k > 0.02) {
      const r2 = chipRects[active];
      ctx.save();
      ctx.globalAlpha = k;
      ctx.strokeStyle = PALETTE.goldDisplay;
      ctx.lineWidth = 4.5;
      roundRect(ctx, r2.x - 14, r2.y - 16, r2.w + 28, r2.h + 32, 20);
      ctx.stroke();
      ctx.restore();
    }
  }
  // REVIEW FIX (F-10 — THE SPRING DEVICE): the springing-covenant beat drew
  // two text chips — no mechanism. A drawn coil now links the two chips and
  // COMPRESSES at the beat's mid-seam (the "tested only when drawn" moment),
  // the clause's mechanics as an object. s.spring opts in from script-data.
  if ((s.spring as boolean | undefined) === true && chipRects.length >= 2) {
    const a = chipRects[0], b = chipRects[1];
    const x0 = a.x + a.w + 6, x1 = b.x - 6;
    const yC = Math.max(a.y, b.y) + Math.min(a.h, b.h) / 2;
    const span = Math.max(30, x1 - x0);
    // REVIEW FIX iter-2: adjacent chips leave no room for a horizontal coil
    // (span < 90 — rendered 13:00). The coil then runs BELOW the two chips,
    // center-to-center, still compressing on the beat clock.
    if (span >= 90) {
      const compress = 0.55 + 0.45 * Math.sin(Math.PI * clamp01((t % 2600) / 2600));
      const coils = 5;
      ctx.save();
      ctx.strokeStyle = rgba(PALETTE.goldDisplay, 0.95);
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      const cSpan = span * compress;
      const xC0 = x0 + (span - cSpan) / 2;
      for (let ci = 0; ci <= coils * 2; ci++) {
        const u = ci / (coils * 2);
        const cx2 = xC0 + cSpan * u;
        const cy2 = yC + (ci % 2 === 0 ? -11 : 11);
        if (ci === 0) ctx.moveTo(cx2, yC);
        else ctx.lineTo(cx2, cy2);
      }
      ctx.lineTo(x1, yC);
      ctx.stroke();
      // anchor plates
      ctx.fillStyle = rgba(PALETTE.gold, 0.9);
      ctx.beginPath(); ctx.arc(x0 + 4, yC, 5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x1 - 4, yC, 5, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }
  if ((s.spring as boolean | undefined) === true && chipRects.length >= 2 && (chipRects[1].x - chipRects[0].x - chipRects[0].w) < 90) {
    const a = chipRects[0], b = chipRects[1];
    const x0 = a.x + a.w / 2, x1 = b.x + b.w / 2;
    const yC = Math.max(a.y + a.h, b.y + b.h) + 34;
    const span = Math.max(40, x1 - x0);
    const compress = 0.55 + 0.45 * Math.sin(Math.PI * clamp01((t % 2600) / 2600));
    const coils = 6;
    ctx.save();
    ctx.strokeStyle = rgba(PALETTE.gold, 0.85);
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    const cSpan = span * compress;
    const xC0 = x0 + (span - cSpan) / 2;
    for (let ci = 0; ci <= coils * 2; ci++) {
      const u = ci / (coils * 2);
      const cx2 = xC0 + cSpan * u;
      const cy2 = yC + (ci % 2 === 0 ? -8 : 8);
      if (ci === 0) ctx.moveTo(cx2, yC - 34);
      else if (ci === coils * 2) ctx.lineTo(cx2, yC - 34);
      else ctx.lineTo(cx2, cy2);
    }
    ctx.stroke();
    ctx.fillStyle = rgba(PALETTE.gold, 0.9);
    ctx.beginPath(); ctx.arc(x0, yC - 34, 5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x1, yC - 34, 5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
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
      const railX1 = sparse ? W - 110 : Math.min(x + 8, W - 110);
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
      // the end tab — the rail's own label (sparse rails set it at the 28px
      // label floor so the beat's own words carry the band)
      // PREMIUM-10 F07b: the label rides camSafeX so a left truck can never
      // clip it off the frame edge (the verified 'E WATCHLIST' at 21:50).
      setFont(ctx, sparse ? 28 : 20, 700, FONT_UI);
      ctx.textAlign = 'left';
      ctx.fillStyle = sparse ? PALETTE.inkSoft : PALETTE.inkFaint;
      const labelX = camSafeX(110);
      ctx.fillText(String((s as { railLabel?: string }).railLabel ?? 'THE UNIVERSE'), labelX, railY + (sparse ? 52 : 44));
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
      // PART-5 UPGRADE C: the plate seats BELOW the measured rail bottom
      // (capped at the caption zone) — no more pill-through-plate overlap.
      // F-11 (Visual Quality Review): the plate rect comes from the SHARED
      // chipsFocusPlate() — the same geometry the grip aim uses — so when a
      // slot host shares the beat the plate slides toward the host until the
      // fist can actually land on its near-top corner (the hard-coded
      // centered plate logged the grip 83px beyond reach).
      const fw = 980, fh = 172;
      const plate = chipsFocusPlate(s as Record<string, unknown>, String((s.hostSlot as string | undefined) ?? (Number(s.hostX ?? 1640) > W / 2 ? 'right' : 'left')), railBottom);
      const fx = plate.x;
      const fy = plate.y;
      ctx.save();
      ctx.globalAlpha = fp;
      ctx.translate((1 - easeOutCubic(fp)) * 90, 0);
      glowBlob(ctx, fx + fw / 2, fy + fh / 2, 420, PALETTE.gold, 0.20);
      card(ctx, fx, fy, fw, fh, { r: 22, glow: rgba(PALETTE.gold, 0.30) });
      // the gold spine — the panel's binding edge
      ctx.fillStyle = PALETTE.gold;
      roundRect(ctx, fx, fy, 7, fh, 3.5);
      ctx.fill();
      // the corner tab — the plate's job, named. F-walk fix: the tab text
      // is the beat's own `focusTab` prop (default 'THIS VIDEO') — the
      // "ONLY A SUBSET FAIL" outcome plate shipped a hardcoded "THIS
      // VIDEO" tab that mislabeled the frame.
      // PART-5 UPGRADE C: the tab moves INSIDE the plate's top-left corner
      // (it used to straddle the top edge, biting into the chip rail above).
      const tabTxt = String((s as { focusTab?: string }).focusTab ?? 'THIS VIDEO');
      // REVIEW FIX E8 (tab overflow): the pill width measured the text then
      // multiplied it by 0 — a fixed 190px pill under 30px-clamped type.
      // The pill now sizes from the measured string at the render floor.
      setFont(ctx, 26, 700, FONT_UI);
      const tabW = Math.max(150, ctx.measureText(tabTxt).width + 40);
      ctx.fillStyle = rgba(PALETTE.gold, 0.9);
      roundRect(ctx, fx + 28, fy + 14, tabW, 34, 9);
      ctx.fill();
      ctx.fillStyle = '#141B2E';
      ctx.textAlign = 'center';
      ctx.fillText(tabTxt, fx + 28 + tabW / 2, fy + 36);
      setFont(ctx, 58, 700, FONT_DISPLAY);
      ctx.fillStyle = PALETTE.goldDisplay;
      ctx.fillText(focus, fx + fw / 2, fy + 104);
      if (focusSub) {
        setFont(ctx, 28, 400, FONT_UI);
        ctx.fillStyle = PALETTE.inkSoft;
        ctx.fillText(focusSub, fx + fw / 2, fy + 146);
      }
      ctx.restore();
      declareOnScreenHeadline(focus);
    }
  }
}

// ── THE LOAN TICKET — SOFR + spread, built row by row ────────────────────────

export function loanTicketScene(g: SceneCtx): void {
  bg(g, 'up', true);
  // AUDIT-PASS F11/U06 — THE RUN-CLOCK LAW: the ticket is one continuous
  // document across the run's beats (build → ref → spread); its build and
  // count-up clocks key to the RUN clock so the card stops ghost-rebuilding
  // at every mode boundary. (No per-beat zoom on this scene — the highlight
  // washes rows in place.)
  const { ctx, W, H, t: bt, s } = g;
  const t = g.sceneT;
  void bt;
  const mode = (s.mode as string) ?? 'build';
  const rows = (s.rows as string[]) ?? [];
  const highlight = (s.highlight as number) ?? -1;

  // the ticket card. R4a (seam mirroring): odd scene runs seat the ticket
  // LEFT of center — the film's five loanTicket runs stop rendering as one
  // composition five times while the declared right host slot keeps its
  // certified clearance either way.
  // VFX-PATCH P7: with a declared right slot host the ticket narrows so its
  // right edge keeps 44px clear of the presenter's envelope (the rig-floor
  // body band plated the card's border).
  // REVIEW FIX CD-1 (THE FIST GRIPS THE EDGE, IN REACH): at 44px the card's
  // edge sat ~105px beyond the solved fist's natural zone (the "ring in
  // air"); at 96px the disclosure line overflowed the narrowed card. The
  // card now ends 24px short of the envelope — the edge lands INSIDE the
  // fist's reach, the seal ring closes ON the card frame, the body never
  // crosses, and the full-width card carries its disclosure line.
  const hostXt = (s.hostX as number | undefined);
  const envLt = hostXt != null ? hostXt - 110 * slotRig((s.hostRig as number | undefined) ?? 1.5) : null;
  const twRaw = envLt != null ? 2 * (envLt - 24 - W / 2) : 1080;
  const tw = Math.max(820, Math.min(1080, twRaw));
  // CO-6: the ticket clears the caption band — same law as
  // loanTicketTarget/loanTicketAnnotator (bottom <= 735, top >= 210).
  const th = 525;
  const tx = W / 2 - tw / 2 + (g.seamIdx % 2 === 1 ? -120 : 0);
  const ty = Math.min(H * 0.46 - th / 2 + 16, 735 - th);
  const e = springTo(0, 1, Math.min(Math.max(t - 120, 0), 620), 170, 21);
  ctx.save();
  ctx.translate(tx + tw / 2, ty + th / 2);
  ctx.scale(0.94 + 0.06 * e, 0.94 + 0.06 * e);
  ctx.translate(-(tx + tw / 2), -(ty + th / 2));
  card(ctx, tx, ty, tw, th, { r: 24 });
  // F26 (V17 review): the seam payload re-plates the live coupon glyphs —
  // it drew LAST over the ticket. The annotation rule now draws FIRST so
  // the coupon renders over it, never under it.
  seamRule(g, tx + 56, ty + 214, 500, 'coupon = SOFR + spread');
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
    // REVIEW FIX CD-1 (THE DISCLOSURE FITS ITS CARD): the line shipped at a
    // fixed 44px and ran past the narrowed card's right edge under the
    // presenter (verified 4:13.7 "…not a quote" plated). The line
    // measure-fits the card's inner width, floor 30px.
    let dFs = 44;
    setFont(ctx, dFs, 600, FONT_UI);
    const dText = `\u2248 ${rate} today \u2014 an illustration, not a quote`;
    while (dFs > 30 && ctx.measureText(dText).width > tw - 200) {
      dFs -= 2;
      setFont(ctx, dFs, 600, FONT_UI);
    }
    ctx.fillStyle = PALETTE.inkFaint;
    ctx.fillText(dText, tx + 56, ty + 244);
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

  // the mode callouts — F26 (V17 review): they drew at ty+th+76 (y 861),
  // inside the caption band; the pill danced around them every beat. They
  // now draw INSIDE the ticket's own bottom strip (a gold-wash footnote
  // row the card geometry guarantees), registered as before.
  if (mode === 'ref' || mode === 'spread') {
    const cp = clamp01((t - 700) / 500);
    if (cp > 0) {
      const msg = mode === 'ref'
        ? 'the reference rate is the environment — not skill'
        : 'the spread pays for: credit · structure · complexity · illiquidity';
      ctx.save();
      ctx.globalAlpha = cp;
      ctx.fillStyle = rgba(PALETTE.gold, 0.10);
      roundRect(ctx, tx + 40, ty + th - 40, tw - 80, 32, 10);
      ctx.fill();
      ctx.textAlign = 'center';
      setFont(ctx, 26, 600, FONT_UI);
      ctx.fillStyle = mode === 'ref' ? PALETTE.inkSoft : PALETTE.goldInk;
      ctx.fillText(msg, tx + tw / 2, ty + th - 14);
      ctx.restore();
      declareOnScreenHeadline(mode === 'ref' ? 'the reference rate is the environment' : 'the spread pays for credit, structure, complexity, illiquidity');
    }
  }
  headline(g, String(s.title ?? 'The loan ticket'), 110, 190);
  // U2: the ticket card is the scene's hero object — it breathes.
  sceneIdlePulse(ctx, { x: tx + tw / 2, y: ty + th / 2 }, tw, th, t, 2);
}

// ── UPSTREAM FLOW — the payment's journey ────────────────────────────────────

/**
 * F-B2 — THE MEASURED ROW (shared by the scene and the director's slot-host
 * target, so the presenter's fingertip lands on the highlighted card's edge
 * wherever the row moved). A LEFT-slot presenter used to plate the first
 * card's label ("THE BUSINESS" behind his torso): the row now clears the
 * host's certified envelope (110·rig + 30px) and re-centers in the free
 * band, exactly the defaultGrid gridClear contract.
 */
export function upstreamFlowLayout(
  s: Record<string, unknown>,
  W = 1920,
  H = 1080
): { x0: number; gap: number; y: number; bw: number; bh: number; n: number } {
  const n = 4;
  const bw = 290, bh = 170;
  const rawSpan = (n - 1) * 360 + bw;
  const spanEff = fitSpanToCamera((W - rawSpan) / 2, rawSpan, 60);
  let gap = spanEff <= rawSpan ? Math.max(240, (spanEff - bw) / (n - 1)) : 360;
  let x0 = W / 2 - ((n - 1) * gap) / 2;
  const slotL = (s.hostSlot as string | undefined) === 'left';
  const slotR = (s.hostSlot as string | undefined) === 'right';
  if (slotL) {
    const hostXL = (s.hostX as number | undefined) ?? 230;
    const rig = slotRig((s.hostRig as number | undefined) ?? 1.5);
    const minX0 = hostXL + 110 * rig + 30 + bw / 2;
    if (x0 < minX0) x0 = minX0;
    // camera-safe right bound: if the shifted row would push the last card
    // past it, compress the pitch (never clip THE INVESTOR at the edge).
    const maxR = W - 260; // chapter hero push maps design ~1770 past the frame edge
    const lastR = x0 + (n - 1) * gap + bw / 2;
    if (lastR > maxR) {
      gap = Math.max(240, (maxR - bw / 2 - x0) / (n - 1));
    }
  }
  if (slotR) {
    const hostXR = (s.hostX as number | undefined) ?? 1650;
    const rig = slotRig((s.hostRig as number | undefined) ?? 1.5);
    const envLu = hostXR - 110 * rig - 24;
    const maxSpan = envLu - 60 - bw;
    if ((n - 1) * gap + bw > maxSpan) {
      gap = Math.max(230, (maxSpan - bw) / (n - 1));
      x0 = Math.max(60, envLu - 60 - bw - (n - 1) * gap);
    }
  }
  return { x0, gap, y: H * 0.52, bw, bh, n };
}

export function upstreamFlowScene(g: SceneCtx): void {
  bg(g, 'up', true);
  // AUDIT-PASS F10/U06 — THE RUN-CLOCK LAW: the stage cards' build stagger
  // keys to the RUN clock (g.sceneT) so a multi-beat run EXTENDS its room
  // instead of erasing and re-staggering it at every beat boundary (the
  // verified 310.8s frame shipped 2 of 4 cards mid-rebuild). Per-beat
  // content — the highlight zoom — keeps the beat clock (bt).
  const { ctx, W, H, t: bt, s } = g;
  const t = g.sceneT;
  const highlight = (s.highlight as number) ?? 0;
  const stages = [
    { label: 'THE BUSINESS', sub: 'sells · pays · invests' },
    { label: 'THE INTEREST', sub: 'cash coupon on the loan' },
    { label: 'THE FUND', sub: 'fees · financing · expenses' },
    { label: 'THE INVESTOR', sub: 'distributions + NAV' },
  ];
  const n = stages.length;
  // F-B2: the row's geometry comes from the SHARED layout function — a
  // left-slot presenter pushes the row off his envelope (the "THE BUSINESS
  // behind his torso" defect) and the director's contact target reads the
  // same numbers, so the fingertip lands on the highlighted card's edge.
  const { x0, gap, y } = upstreamFlowLayout(s as Record<string, unknown>, W, H);
  const bw = 290, bh = 170;

  stages.forEach((st, i) => {
    const e = springTo(0, 1, Math.min(Math.max(t - 160 - i * 220, 0), 520), 185, 20);
    if (e <= 0.01) return;
    const cx = x0 + i * gap;
    const isHi = highlight === i;
    // U-04 (F-09 — CONTENT ADVANCES WITH THE SCRIPT): the beat's stage
    // ZOOMS 1.25x and its caption lifts to the gold register — three ops
    // beats stop rendering as one composition.
    const zoom = isHi ? 1 + 0.25 * springTo(0, 1, Math.min(Math.max(bt - 420, 0), 520), 185, 16) : 1;
    ctx.save();
    ctx.translate(cx, y);
    ctx.scale((0.92 + 0.08 * e) * zoom, (0.92 + 0.08 * e) * zoom);
    if (isHi) glowBlob(ctx, 0, 0, 250, PALETTE.gold, 0.22);
    card(ctx, -bw / 2, -bh / 2, bw, bh, { r: 20, glow: isHi ? rgba(PALETTE.gold, 0.3) : undefined, register: false });
    // PREMIUM-10 U4 (round-2 panel — THE UPSTREAM CARD MEASURED FLAT): the
    // glass card's own gradient is subtle at this card size; the one-light
    // diagonal is reinforced in-card (key upper-right +9%, shadow
    // lower-left −8%), clipped to the card's rounded rect.
    ctx.save();
    roundRect(ctx, -bw / 2, -bh / 2, bw, bh, 20);
    ctx.clip();
    const litG = ctx.createLinearGradient(bw * 0.35, -bh / 2, -bw * 0.35, bh / 2);
    litG.addColorStop(0, rgba('#FFFFFF', 0.09));
    litG.addColorStop(0.55, rgba('#FFFFFF', 0));
    litG.addColorStop(1, rgba(PALETTE.shadow, 0.10));
    ctx.fillStyle = litG;
    ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
    ctx.restore();
    // U6: register in SCREEN coords — the local rect put all four stage
    // cards at (-150,-85), invisible to the guard (four phantom twins).
    // U-04: the registration widens with the zoom so the guard stays exact.
    registerRect(`flow-card-${i}`, cx - (bw * zoom) / 2, y - (bh * zoom) / 2, bw * zoom, bh * zoom, 'content');
    setFont(ctx, 30, 700, FONT_UI);
    ctx.textAlign = 'center';
    ctx.fillStyle = isHi ? PALETTE.goldDisplay : roomInk().ink;
    ctx.fillText(st.label, 0, -14);
    setFontEff(ctx, 26, 400, FONT_UI);
    ctx.fillStyle = isHi ? PALETTE.goldInk : PALETTE.inkFaint;
    // F-02/F-14 iteration: the sub wraps INSIDE the card's own width — the
    // single centered line overflowed into the neighbour cards at the
    // highlight zoom.
    const subLns = fitLines(ctx, st.sub, bw - 24, 2, 26, 400, FONT_UI, 22);
    subLns.forEach((ln, li) => ctx.fillText(ln, 0, 30 + li * 26));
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
  const cp = window4(t, 1400, 1700, 1e9, 1e9);
  if (cp > 0) {
    ctx.save();
    ctx.globalAlpha = cp * 0.9;
    setFont(ctx, 24, 600, FONT_UI);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.inkFaint;
    // PREMIUM-10 F07a (owner report — NO ELLIPSIS TRUNCATION): the 250px
    // fitLines box truncated 'financing costs · management fees · expenses
    // leave here' to "…management …" (verified 5:10). The card's own label
    // register is 'fees · financing · expenses' (stated in the narration);
    // the wider 300px box fits the shortened copy at the same 24px floor
    // with no truncation and no new facts.
    fitLines(ctx, 'financing costs · fees · expenses', 300, 2, 24, 600, FONT_UI, 28)
      .forEach((ln, li) => ctx.fillText(ln, x0 + 2 * gap, y + bh / 2 + 46 + li * 28));
    ctx.strokeStyle = rgba(PALETTE.down, 0.5 * cp);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x0 + 2 * gap, y + bh / 2 + 30);
    ctx.lineTo(x0 + 2 * gap, y + bh / 2 + 44);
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
  // AUDIT-PASS F14 — THE SEESAW OWNS ITS FRAME: the plank centered at W/2
  // put the left-slot presenter's solved arm across the "LENDER: coupon
  // rises" end label (verified 370s still) and left the right 40% of the
  // frame as empty deck. The fulcrum moves to 0.56W: the end labels clear
  // the presenter's envelope, the bill stack + BORROWER label land inside
  // the right safe margin, and the dead half fills. All end furniture is
  // plank-local, so it moves with the span by construction.
  const cx = Math.round(W * 0.56), cy = H * 0.52;
  // F-B3 (market review — THE SMALL METAPHOR): the plank spanned 45% of the
  // frame while both host stagings reached across empty deck. The seesaw is
  // the beat's hero object — it now owns ~54% of the frame width (±520).
  // The end labels, coin stack, bill stack and crack marks are all plank-
  // local, so they scale with the span by construction.
  const half = 520;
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
    // REVIEW FIX E7 (coin rain replay): the drops were keyed to the beat
    // clock, so the coin rain re-ran at every beat boundary inside the
    // 27s seesaw run. Keyed to the run clock: the coins land once.
    const p = springTo(0, 1, Math.min(Math.max(g.sceneT - 600 - ci * 500, 0), 700), 160, 16);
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
  const wob = Math.sin(t / 1300) * (mode === 'intro' ? 0.045 : 0.02);
  // F29 (V17 review): the acting modes teetered at ±0.01 rad — LESS than the
  // empty intro's ±0.045 (emphasis inverted). The acted modes now keep a
  // visible teeter of their own on top of the driven tilt.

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
  // H2 (this review — THE BRAND GLYPH AS AN INSTRUMENT): the spread mark —
  // the film's own logo — becomes the measuring device this scene is about.
  // A small gold spread glyph sits ON the plank's center line: its two bars
  // stay level with the ENDS' heights, so as the plank tilts the glyph's
  // opening widens — the "spread" the chapter names, measured live by the
  // brand mark itself. Benchmark: review Part 3 U6/H2 (props match the
  // finance idea; the logo earns a job).
  {
    const endDrop = Math.sin(tilt + wob) * half; // height delta of the ends
    const gs = 26 + Math.min(34, Math.abs(endDrop) * 0.55);
    ctx.save();
    ctx.translate(0, -30);
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = rgba(PALETTE.gold, 0.95);
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    const o = gs * 0.5;
    // the spread glyph: a shorter top bar and a longer rising bar —
    // rotated by the plank angle so it reads as part of the instrument
    ctx.rotate(tilt + wob);
    ctx.beginPath();
    ctx.moveTo(-o, -gs * 0.28);
    ctx.lineTo(o * 0.35, -gs * 0.28);
    ctx.moveTo(-o * 0.9, gs * 0.34);
    ctx.lineTo(o, -gs * 0.3);
    ctx.stroke();
    ctx.restore();
  }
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
  // F29 (V17 review): both end labels sat at y −56 — the LENDER label's
  // glyph box crossed the coin stack tops (−70) and the BORROWER label's
  // descender zone grazed the bill stack (−55). Both lift to −92, above
  // every mass the plank carries in any mode.
  const endP = clamp01((t - 400) / 500);
  ctx.globalAlpha = endP;
  setFont(ctx, 28, 700, FONT_UI);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.upVivid;
  ctx.fillText('LENDER: coupon rises', -half + 170, -92);
  ctx.fillStyle = mode === 'strain' ? PALETTE.downVivid : PALETTE.inkSoft;
  ctx.fillText('BORROWER: bill rises', half - 190, -92);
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

  // U-4/CD-2 (Visual Quality Review round 2 — THE BORROWER IS A PERSON):
  // the film's whole seesaw argument described what the rate does to the
  // BORROWER while casting only the lender's coins. The counterpart figure
  // now stands at the plank's rising end in the BORROWER palette (slate
  // vest, red tie — no gold wire), in the strainKneel key: knee down, both
  // fists pressed UP under the bill stack, leaning into the load the coins
  // drop on. He arrives with the bill stack (800ms), his stance rides the
  // plank's end height, and the whole rig — visemes, contact verbs,
  // ground shadow — is the SHARED rig under the borrower palette (no
  // duplicated draw code). Benchmarks: CD-2 (a counterparty figure),
  // U-4 (palette override, reusable rig), role 7 (character interacts
  // with the data — he HOLDS the end that is rising).
  {
    const borrowerP = clamp01((t - 800) / 600);
    if (borrowerP > 0) {
      setFigurePalette('borrower');
      const ang = tilt + wob;
      const endX = cx + Math.cos(ang) * (half - 130);
      const endY = cy + Math.sin(ang) * (half - 130);
      drawStickmanV2(ctx, endX + 118, cy + 118, 0.95, t, {
        pose: POSES.strainKneel,
        alpha: borrowerP,
        flip: true,
        gazeY: 0.3,
        shadow: 1,
      });
      setFigurePalette('banker');
    }
  }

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
    setFont(ctx, 34, 600, FONT_UI);
    // AD-2 (U-7 DANGER_ON_NAVY): the strain caption was pure red on navy —
    // the film's risk words were the least legible text on screen. Amber
    // keeps the alarm tone at 5.9:1 contrast.
    ctx.fillStyle = mode === 'strain' ? DANGER_ON_NAVY : PALETTE.inkSoft;
    ctx.fillText(cap, W / 2, captionSafeY(H * 0.80, 34));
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
  // F6 (PREMIUM FIX PACK): when the beat stages a LEFT slot host, the grid
  // shifts right of the host's certified body envelope — the presenter
  // stops standing ON the leftmost cells (c4-grid 6:44-7:52).
  const slotL = (s.hostSlot as string | undefined) === 'left';
  const hostXL = (s.hostX as number | undefined) ?? (slotL ? 230 : 0);
  const hostRigL = slotRig((s.hostRig as number | undefined) ?? 1.5);
  const gridClear = slotL ? Math.max(0, hostXL + 110 * hostRigL + 26 - (W * 0.27 - gw / 2)) : 0;
  const gx = W * 0.27 - gw / 2 + gridClear, gy = H * 0.40 - gh / 2;
  // F30 (V17 review): the cell pitch was asymmetric — 22px x-gutters vs 8px
  // y-gutters (cell = min(pitch)-8 on a 38px y-pitch vs 52px x-pitch). The
  // grid now uses ONE pitch on both axes, centered in the 520px box.
  const pitch = Math.min(gw, gh) / 10;
  const cell = pitch - 8;
  const gxc = gx + (gw - pitch * 10) / 2;
  for (let i = 0; i < 100; i++) {
    const cx = gxc + (i % 10) * pitch + cell / 2 + 4;
    const cy = gy + Math.floor(i / 10) * pitch + cell / 2 + 4;
    // FIX (V17 review): the 100-cell wave keyed to the BEAT clock (t) — at
    // every beat boundary the grid erased and rebuilt (a 10.2s wave on beats
    // as short as 8s: the room never finished building). It now keys to the
    // scene-group run clock (rt = g.sceneT), matching the stamps/counters.
    const ap = stagger(rt, i, 9, 300, 100);
    if (ap <= 0) break;
    const isDef = i < defaults;
    // U5 (review — THE 52s STAGE HOLD): the default stamps keyed to the run
    // clock only, so the room went silent after the first beat's build. The
    // stamps now RE-POP on every beat (500ms stagger — one per ~half-second,
    // the report's one-per-second register): each new question is a visible
    // event in the model room, and the grid never freezes.
    // REVIEW FIX ANIM-5 (THE STAMP RE-POP): the beat-clock term re-ran the
    // six default stamps' 500ms stagger at EVERY beat boundary inside the
    // c4-grid run — the grid said "new information" mid-sentence (verified
    // 7:24.1 / 7:39.4). Stamps key to the RUN clock alone: they land once
    // with the scene's build and stay.
    const defPop = isDef
      ? clamp01((rt - 1300 - i * 90) / 260)
      : 0;
    ctx.save();
    ctx.globalAlpha = ap;
    // U-5a (Visual Quality Review round 2 — THE HOST GRIPS THE FAILING LOAN):
    // the first default tile physically LEAVES the grid toward the presenter
    // as its stamp pops (a 34px pull along the host's flank) — the host is
    // not pointing at a chart, he is pulling the failing loan out of the
    // portfolio. Pure function of the run clock; the neighbouring tiles keep
    // their seats so the gap reads as "this loan left the pool".
    if (isDef && i === 0 && (slotL || s.hostSlot === 'right')) ctx.translate(slotL ? -34 * defPop : 34 * defPop, 0);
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
      // F01/U2 (V17 review): the healthy cells carry a diagonal breathing
      // shimmer on the run clock — the grid never freezes after its wave.
      // REVIEW FIX ED-4 (THE FEED-PERCEPTION FLOOR): ±0.16 alpha on ~30px
      // cells measured 0.68 mean inter-frame diff over 3s at the feed
      // register — under the market's static-perception floor. The shimmer
      // doubles its swing and quickens its period (the report's §4.4 pulse
      // budget): the grid breathes at ~8px-equivalent at the 320 twin.
      const shim = 0.60 + 0.40 * Math.sin(rt / 520 - (i % 10 + Math.floor(i / 10)) * 0.4);
      // PREMIUM-10 F06: the portfolio BREATHES — a slow wave rolls across
      // the rows (each cell bobs ±2.5px, phase by row+column; round-2
      // panel: 5px read as bowed tiles in stills). A uniform grid
      // translating with the camera produces near-zero pixel change (the
      // 8s static-run finding); a phase wave is visible structure.
      const bob = Math.sin(rt / 2200 - (i % 10) * 0.5 - Math.floor(i / 10) * 0.42) * 2.5;
      ctx.fillStyle = rgba(PALETTE.upVivid, shim);
      roundRect(ctx, cx - cell / 2, cy + bob - cell / 2, cell, cell, 6);
      ctx.fill();
    }
    ctx.restore();
  }
  // the grid's frame label — MARKET VISUAL REVIEW D2: lifted out of the
  // 14px-grey register (readable ink) and REGISTERED so the collision
  // guard owns it against the caption pill.
  // U-REVIEW F10.2: the caption was CENTERED under the grid, which put its
  // first word behind the left-staged host's hip at 7:10 ("00 loans" — the
  // "1" hidden). It left-aligns at the grid edge, clamped right of the
  // host lane (hostX 170 × rig 1.45 ⇒ envelope ends ≈ 320px).
  setFont(ctx, 26, 600, FONT_UI);
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.inkSoft;
  const gridNoteX = Math.max(gx, 336);
  ctx.fillText('100 loans · 1 unit each · 10% cash coupon', gridNoteX, gy + gh + 34);
  registerRect('grid-note', gridNoteX, gy + gh + 10, 520, 34, 'content');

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
  // F30 (V17 review): the counters printed at W*0.72 with no right-host
  // handling — a right-staged presenter platted them. They shift left of
  // the envelope when the beat stages the host on the right.
  const slotR = (s.hostSlot as string | undefined) === 'right';
  const counterX = slotR ? W * 0.585 : W * 0.72;
  counters.forEach((c, i) => {
    // F18: counters are per-beat CONTENT (values change each beat), so they
    // key to the beat clock — but the entrance tightens (80ms lead, 100ms
    // stagger, 260ms spring) so the between-beat gap where the room shows
    // no numbers shrinks to ~0.1s. The red default stamps above ARE run
    // state and stay on the run clock.
    // AUDIT-PASS F15 — NO COUNTER FLASH: the counter column is persistent
    // furniture; its stagger keys to the RUN clock so a beat boundary swaps
    // values in place (with the settle pop) instead of blanking the column
    // for ~0.4s per beat.
    const e = springTo(0, 1, Math.min(Math.max(rt - 80 - i * 100, 0), 260), 180, 20);
    if (e <= 0.01) return;
    const cx = counterX;
    const y = cy0 + i * 130;
    ctx.save();
    ctx.globalAlpha = e;
    ctx.translate(cx, y);
    ctx.scale(0.94 + 0.06 * e, 0.94 + 0.06 * e);
    setFont(ctx, 72, 700, FONT_DISPLAY);
    ctx.textAlign = 'left';
    ctx.fillStyle = TONE(c.tone).main;
    // F-AN-2: the counter rolls into its value over the first 550ms of the
    // beat (per-beat content used to flip in one frame at 7:10.5).
    ctx.fillText(rollNum(c.big, clamp01((t - i * 60) / 550)), 30, 0);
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
  // PREMIUM-10 F06 — THE HOLD CLOCK (owner report: 60-80% repetitive
  // frames; measured HERE: 8s static runs, 17/20 sub-threshold bins in the
  // 7:05-7:25 sample — the cells' own shimmer sits under the feed's
  // perception floor and the counters column froze for whole beats). Two
  // deterministic content events now own the hold, on the run clock so
  // cap seams never replay them (round-2: 3200/4400ms with offset phases
  // so no 5s window is event-free):
  // (1) the counter-emphasis cycle — every 3.2s a lit gold plate + sweep
  //     lands under the next counter: the economics column reads as a
  //     rotating story, not furniture;
  // (2) the reading scan — a soft one-light band crosses the grid every
  //     4.4s: a visible event that never touches the data.
  {
    const cycE = 3200;
    const kE = rt % cycE;
    const idxE = counters.length ? Math.floor(rt / cycE) % counters.length : -1;
    // round-3 panel: the dwell widens (in by 400ms, out 2900-3200) so the
    // event is active ~88% of the cycle — no sub-threshold gap survives.
    const sweep = easeOutCubic(clamp01((kE - 400) / 600)) * (1 - clamp01((kE - 2900) / 300));
    if (sweep > 0.02 && idxE >= 0) {
      const cx = counterX, yE = cy0 + idxE * 130;
      ctx.save();
      // the emphasis plate — a lit gold wash behind the active counter so
      // the event reads at the feed (a bare 5px underline measured
      // sub-threshold at 320; the wash + underline read as one event)
      ctx.globalAlpha = 0.26 * sweep;
      ctx.fillStyle = PALETTE.goldWash;
      roundRect(ctx, cx - 26, yE - 64, 330, 132, 18);
      ctx.fill();
      ctx.strokeStyle = rgba(PALETTE.gold, 0.55 * sweep);
      ctx.lineWidth = 2.5;
      roundRect(ctx, cx - 26, yE - 64, 330, 132, 18);
      ctx.stroke();
      // the underline sweep
      ctx.globalAlpha = 0.9 * sweep;
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx + 30, yE + 58);
      ctx.lineTo(cx + 30 + 220 * sweep, yE + 58);
      ctx.stroke();
      ctx.restore();
    }
  }
  {
    const cycS = 4400;
    const kS = ((rt - 700) % cycS + cycS) % cycS;
    const sp = (kS - 1200) / 2400;
    if (sp > 0 && sp < 1) {
      const eS = easeInOutSine(sp);
      const sx = gx + (gw + 220) * eS - 110;
      const grad = ctx.createLinearGradient(sx - 90, 0, sx + 90, 0);
      grad.addColorStop(0, rgba('#FFFFFF', 0));
      grad.addColorStop(0.5, rgba(PALETTE.goldDisplay, 0.18));
      grad.addColorStop(1, rgba('#FFFFFF', 0));
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = grad;
      ctx.fillRect(gx - 100, gy - 24, gw + 200, gh + 48);
      ctx.restore();
    }
  }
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
  // F31/U11 (V17 review): the bars summed to 95% with no remainder — a
  // viewer adding them hits an unexplained 5% gap. An 'Other' slice now
  // closes the mix to 100 (muted tone, the honesty the film teaches).
  const barsRaw = (s.bars as Array<{ label: string; pct: number; tone: string }>) ?? [];
  const bars = barsRaw.slice(0, 4);
  const pctSum = barsRaw.reduce((a2, b2) => a2 + (b2.pct || 0), 0);
  if (bars.length > 0 && pctSum < 100) {
    bars.push({ label: 'other / unlisted', pct: Math.round((100 - pctSum) * 10) / 10, tone: 'muted' });
  }
  bars.forEach((b2) => { b2.pct = Math.max(0, Math.min(100, b2.pct || 0)); });

  // the total — the hero numeral with its glow
  // MARKET VISUAL REVIEW D6 (THE FROZEN NUMERAL): the hero drew once and
  // froze — "the only motion across 1.6s is the karaoke highlight". It
  // now COUNTS UP over the reveal window like every other hero figure.
  const tp = clamp01((t - 200) / 700);
  if (tp > 0) {
    ctx.save();
    ctx.globalAlpha = tp;
    glowBlob(ctx, W * 0.215, H * 0.42, 300, PALETTE.gold, 0.20);
    setFont(ctx, 170, 700, FONT_DISPLAY);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.goldDisplay;
    const totalNum = parseFloat(total);
    const totalShown = Number.isFinite(totalNum)
      ? `${countUp(totalNum, clamp01((t - 200) / 900), total.includes('.') ? 1 : 0)}%`
      : total;
    ctx.fillText(totalShown, W * 0.215, H * 0.46);
    setFont(ctx, 26, 400, FONT_UI);
    ctx.fillStyle = PALETTE.inkFaint;
    // F-02 (audit, 503s): the 480px caption block ran to x 701 — under the
    // slot host's head band (640-760 at hostX 700). The block caps at 340px
    // centered W*0.225, clearing the head by ~47px; the label wraps to two
    // lines instead of printing behind the skull.
    wrapText(ctx, totalLabel, 340, 26, 400).forEach((ln, i) => {
      ctx.fillText(ln, W * 0.225, H * 0.52 + i * 36);
    });
    ctx.restore();
  }
  // the bars — the mix. MARKET VISUAL REVIEW D6 (THE VISIBLE BREATH):
  // the rows froze after landing — the frame read as a podcast still. The
  // fills breathe ±3% of their width on a slow 2.7s clock (phase-shifted
  // per row) — the sampling wobble the note describes, ACTED by the bars;
  // ~±14px of travel at 1080p, clearly visible in any burst.
  // F07 (review — THE PRESENTER PLATES THE LABELS): the bar block anchored
  // at 0.46W while the beat stages the slot host at 920 — the row labels
  // printed behind his body ("…d maturity extensions"). The block anchors
  // to the measured host envelope: labels can never sit behind him.
  {
    const envR = (s.hostX != null)
      ? Number(s.hostX) + 118 * slotRig((s.hostRig as number | undefined) ?? 1.93)
      : 0;
    var mixBx = Math.max(W * 0.46, envR + 40);
    // F07 iteration: the % column also caps at 1740 design — the beat's
    // push camera maps anything past it past the safe right margin.
    var mixBw = Math.min(W - 110 - mixBx, 1740 - mixBx);
  }
  const bx = mixBx, bw = mixBw;
  bars.forEach((b, i) => {
    // REVIEW FIX (F-29): the mix bars waited 400ms + 260ms/row — the beat's
    // first second showed the hero numeral alone in an empty right half.
    // The rows start landing at 150ms with a 140ms stagger (the film's
    // dead-open law: content inside ~0.6s).
    const e = springTo(0, 1, Math.min(Math.max(t - 150 - i * 140, 0), 520), 185, 20);
    if (e <= 0.01) return;
    // F03/F31 (V17 review): a 4th row at the 124px pitch put its track at
    // 757-787 — inside the caption band. Four-row runs compress to a 104px
    // pitch so even the last track bottoms at ~727, clear of the pill.
    const rowPitch = bars.length >= 4 ? 104 : 124;
    const y = H * 0.34 + i * rowPitch;
    // U7: the breath at the report's ±4-6% register — visible at the
    // feed twin, not a shimmer
    const breathe = 1 + Math.sin(t / 2700 + i * 1.4) * 0.05;
    ctx.save();
    ctx.globalAlpha = e;
    setFont(ctx, 30, 600, FONT_UI);
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.fillText(b.label, bx, y);
    // MG-4 (Visual Quality Review round 2 — THE LEGEND READS ON A PHONE):
    // the bar's percentage carries INSIDE the bar's filled end — 30px ivory
    // ink on the fill, so the number and its bar are one object (no eye
    // travel between a right-aligned numeral and a 30px track), and every
    // legend glyph sits at the 30px feed floor.
    setFont(ctx, 36, 700, FONT_DISPLAY);
    ctx.textAlign = 'right';
    ctx.fillStyle = TONE(b.tone).main;
    ctx.fillText(`${b.pct}%`, bx + bw, y);
    ctx.fillStyle = PALETTE.track;
    // F7 (Visual Quality Review): 22px bars carried too little ink mass on
    // a 1920px canvas — 30px reads as a data bar at the feed twin.
    // F-MG-1: the track grows with the fill (36px) so the badge fits inside.
    roundRect(ctx, bx, y + 14, bw, 36, 18);
    ctx.fill();
    ctx.fillStyle = TONE(b.tone).vivid ?? TONE(b.tone).main;
    const fillW = bw * (b.pct / 100) * e * breathe;
    // F-MG-1 (review round 1): the in-bar badge wanted 24px (below the
    // 26px floor) in a 30px bar — the 30px clamp overflowed the bar. The
    // bar grows to 36px so the 30px-rendered badge sits INSIDE the fill.
    roundRect(ctx, bx, y + 14, fillW, 36, 18);
    ctx.fill();
    // MG-4: the percentage rides INSIDE the fill's end (dark ink on the
    // vivid fill) whenever the bar can carry it — number and bar read as one.
    if (fillW > 96) {
      setFont(ctx, 26, 700, FONT_UI);
      ctx.textAlign = 'right';
      ctx.fillStyle = rgba('#101826', 0.85);
      ctx.fillText(`${b.pct}%`, bx + fillW - 14, y + 42);
    }
    ctx.restore();
  });
  // MARKET VISUAL REVIEW D2 (THE SOURCE NOTE): the 26px inkFaint line at
  // 0.78H sat in the caption band AND the sub-gate register. It lifts
  // into a readable glass chip, REGISTERED.
  // F07 iteration 3: the right-of-host band (1188..1740) is narrower than
  // this text at ANY legal size — every anchor variant either clipped the
  // tail or slid the chip behind the presenter's hat. The chip moves to
  // the LEFT column (under the 6.2% numeral block, x 110, clear of the
  // host envelope at 810+) and wraps to TWO lines at a measured 24px —
  // the full caveat reads, nothing is plated.
  const np = clamp01((t - 1300) / 500);
  if (np > 0) {
    ctx.save();
    ctx.globalAlpha = np;
    const noteTxt = 'shares of default events, not of the portfolio — samples and definitions differ';
    // REVIEW FIX DV-5 (THE 24PX CAVEAT): the mix-note caveat shipped at a
    // direct 24px — sub-floor reading text (the report's DV-5 register).
    // setFont floors it at the 30px label register; the chip wraps wider.
    const noteFs = 30;
    setFont(ctx, noteFs, 600, FONT_UI);
    const noteLines: string[] = [];
    let noteCur = '';
    for (const wd of noteTxt.split(' ')) {
      const cand = noteCur ? noteCur + ' ' + wd : wd;
      if (ctx.measureText(cand).width <= 560) noteCur = cand;
      else { if (noteCur) noteLines.push(noteCur); noteCur = wd; }
    }
    if (noteCur) noteLines.push(noteCur);
    const chipWm = 610;
    const chipHm = noteLines.length > 1 ? 84 : 52;
    const chipXm2 = 110, chipYm = 636;
    ctx.fillStyle = rgba(PALETTE.shadow, 0.55);
    roundRect(ctx, chipXm2, chipYm, chipWm, chipHm, 20);
    ctx.fill();
    ctx.strokeStyle = rgba(PALETTE.cardBorder, 0.8);
    ctx.lineWidth = 2;
    roundRect(ctx, chipXm2, chipYm, chipWm, chipHm, 20);
    ctx.stroke();
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath();
    ctx.arc(chipXm2 + 24, chipYm + chipHm / 2, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = rgba(PALETTE.inkSoft, 0.95);
    ctx.textAlign = 'left';
    setFont(ctx, noteFs, 600, FONT_UI);
    noteLines.forEach((ln, li) => {
      ctx.fillText(ln, chipXm2 + 44, chipYm + (chipHm - noteLines.length * 30) / 2 + 22 + li * 30);
    });
    registerRect('mix-note', chipXm2, chipYm, chipWm, chipHm, 'content');
    ctx.restore();
  }
  // F31 (V17 review): the headline was hardcoded — the beat's own title
  // prop is honored, with the old line as the fallback register.
  headline(g, String(s.title ?? '') || 'What the default number is made of', 110, 190);
}

// ── THE CAPITAL-STRUCTURE WATERFALL ──────────────────────────────────────────

export function capWaterfallScene(g: SceneCtx): void {
  bg(g, 'gold', true);
  const { ctx, W, H, t, s } = g;
  const layers = (s.layers as string[]) ?? [];
  const highlight = (s.highlight as number) ?? 0;
  const mode = (s.mode as string) ?? 'build';
  // F32 (V17 review): a right-staged presenter overlapped row 0's right
  // edge (the stack ran the full 1150px, recentered). When the beat
  // declares a right host slot, the stack narrows so its right edge keeps
  // 40px clear of the envelope; the stack re-centers in the remaining zone.
  const hostXw = (s.hostX as number | undefined) ?? (s.hostSlot === 'right' ? 1600 : null);
  // U-REVIEW F10.2 (ONE SEAT LAW): the stack narrows to the host's
  // EFFECTIVE (camera-clamped) body edge, not the declared one.
  const envLw = hostXw != null
    ? seatSafeX(ctx, hostXw, hostTorsoMargin(slotRig((s.hostRig as number) ?? 1.45))) - 130
    : null;
  const bw = envLw != null ? Math.max(900, Math.min(1150, (envLw - 40 - W / 2) * 2)) : 1150;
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

  layers.forEach((rawLabel, i) => {
    const label = String(rawLabel ?? '');
    const wK = widths[i] ?? widths[widths.length - 1];
    const sub = String(subs[i] ?? '');
    const e = springTo(0, 1, Math.min(Math.max(t - 200 - i * 220, 0), 540), 180, 20);
    if (e <= 0.01) return;
    const y = y0 + i * (bh + gapY);
    const w = bw * wK;
    const isHi = highlight === i;
    // AUDIT-PASS F16 — THE PULSE REGISTER: ±1.2% died in the transcode;
    // ±3% is the film's own readable highlight floor (chainFlow's law).
    const pulse = isHi ? 1 + Math.sin(t / 700) * 0.03 : 1;
    ctx.save();
    ctx.translate(bx + w / 2, y + bh / 2);
    ctx.scale(pulse * (0.95 + 0.05 * e), pulse * (0.95 + 0.05 * e));
    ctx.translate(-(bx + w / 2), -(y + bh / 2));
    // AUDIT-PASS F16 — THE HIGHLIGHT MUST READ: the ±1.2% pulse was
    // invisible after transcode (the audit's "subtle to the point of
    // invisible"). The register rises to the engine's own zoom law
    // (±3%, the chainFlow highlight's floor) with the glow to match.
    if (isHi) glowBlob(ctx, bx + w / 2, y + bh / 2, 320, PALETTE.gold, 0.30);
    card(ctx, bx + (bw - w) / 2, y, w, bh, {
      r: 16,
      glow: isHi ? rgba(PALETTE.gold, 0.32) : undefined,
    });
    // U-04 (F-09): the beat's row carries a gold seniority bar on its left
    // edge — a visible per-beat delta beyond the glow, no new content.
    if (isHi) {
      ctx.save();
      ctx.globalAlpha = clamp01((t - 420) / 400);
      ctx.fillStyle = PALETTE.gold;
      roundRect(ctx, bx + (bw - w) / 2 - 14, y + 8, 7, bh - 16, 3.5);
      ctx.fill();
      ctx.restore();
    }
    setFont(ctx, 34, 700, FONT_UI);
    ctx.textAlign = 'left';
    ctx.fillStyle = isHi ? PALETTE.goldDisplay : roomInk().ink;
    ctx.fillText(label.toUpperCase(), bx + (bw - w) / 2 + 44, y + bh / 2 + 4);
    // Z-FIX: on narrow rows the right-aligned sub ran into the label (EQUITY row).
    // Measure both; if the sub cannot fit beside the label, drop it under the label.
    const subX0 = bx + (bw - w) / 2 + 44;
    const labelW = ctx.measureText(label.toUpperCase()).width; // font is still 34/700 here
    // A8 (panel round 2): the fit test measured the sub at a STALE 24px font
    // while the draw runs 28px — narrow rows (JUNIOR DEBT) passed the test
    // and the right-aligned sub fused into the label. Measure at 28px.
    // F32 (V17 review): the measurement hardcoded '400 28px Inter' — it
    // breaks the moment the UI font or its loaded weights change. It now
    // measures through the theme's own setFont.
    setFont(ctx, 30, 400, FONT_UI);
    // F-A5: a right-slot presenter points at the row's right edge — the
    // right-aligned sub steps left of his reach zone so its tail word is
    // never under the fingertip.
    const subInset = envLw != null ? 96 : 0;
    const subFits = ctx.measureText(sub).width <= w - 88 - labelW - 40 - subInset;
    if (subFits) {
      setFont(ctx, 30, 400, FONT_UI);
      ctx.fillStyle = isHi ? PALETTE.goldInk : PALETTE.inkFaint;
      ctx.textAlign = 'right';
      ctx.fillText(sub, bx + (bw - w) / 2 + w - 44 - subInset, y + bh / 2 + 4);
    } else {
      setFont(ctx, 30, 400, FONT_UI);
      ctx.fillStyle = isHi ? PALETTE.goldInk : PALETTE.inkFaint;
      ctx.textAlign = 'left';
      ctx.fillText(sub, subX0, y + bh / 2 + 27);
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
        setFont(ctx, 30, 700, FONT_UI);
        ctx.textAlign = 'right';
        ctx.fillStyle = PALETTE.goldInk;
        // U-REVIEW F2.2: the axis name ships right-aligned at bx-56 — when
        // the camera trucks the waterfall left the word crossed the frame
        // edge ("riority", 10:00). The anchor keeps the full word on-frame.
        const prioW = ctx.measureText('priority').width;
        ctx.fillText('priority', Math.max(bx - 56, 24 + prioW), y0 + 4);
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
      setFont(ctx, 30, 600, FONT_UI);
      let fx = 110, fy = 258;
      risks.forEach((r) => {
        const wChip = chipWidth(ctx, r, { size: 26, padX: 24 });
        const wrapR = (s.hostSlot === 'right' && s.hostX != null)
          ? Number(s.hostX) - 110 * slotRig((s.hostRig as number | undefined) ?? 1.4) - 40
          : W - 110; // F-19 iteration: the row wraps short of the presenter's hat
        if (fx + wChip > wrapR) { fx = 110; fy += 58; }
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
  // U2 (V17 review): the waterfall freezes after its ~1.8s build — the
  // highlighted row's glow is the only life. The hero row (or the stack)
  // now carries the shared idle pulse.
  const hiRow = Math.max(0, Math.min(layers.length - 1, highlight));
  const hiW = bw * widths[hiRow];
  sceneIdlePulse(ctx, { x: bx + bw / 2, y: y0 + hiRow * (bh + gapY) + bh / 2 }, hiW, bh, t, 5);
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
  // U-REVIEW F10.2 (ONE SEAT LAW): the lane ends left of the host's
  // EFFECTIVE (camera-clamped) body edge — the shipped W-380 reserved for
  // the declared seat while the director clamped the real one, so the
  // presenter landed on the track's right segment (12:10).
  const hostSeatEff = hostRight && s.hostX != null
    ? seatSafeX(ctx, Number(s.hostX), hostTorsoMargin(slotRig((s.hostRig as number | undefined) ?? 1.45)))
    : null;
  const tx0 = 150, tx1 = hostSeatEff != null ? hostSeatEff - 100 : hostRight ? W - 380 : W - 150;
  const lanes = mode2 === 'compare'
    ? [
        { label: 'MAINTENANCE COVENANT', color: PALETTE.up, events: [[0.10, 'breach — month 3'], [0.34, 'negotiate · restructure'], [0.62, 'value still recoverable']] },
        { label: 'PAYMENT DEFAULT ONLY', color: PALETTE.down, events: [[0.66, 'default — month 9'], [0.88, 'negotiate — after value lost']] },
      ]
    : [
        { label: 'MAINTENANCE COVENANT', color: PALETTE.up, events: [[0.10, 'breach — month 3'], [0.34, 'negotiate · restructure'], [0.62, 'value still recoverable']] },
      ];

  lanes.forEach((lane, li) => {
    // REVIEW FIX E6 (blank beat boundary): the lane entrance was keyed to
    // the beat clock, which resets per beat — at every beat boundary the
    // covenant room rendered EMPTY for ~1-2s while the entrance re-ran.
    // The run clock (g.sceneT) never resets inside the sceneKey run, so
    // the room stays built from its first entrance onward.
    const ap = clamp01((g.sceneT - 200 - li * 300) / 500);
    if (ap <= 0) return;
    const y = laneY + li * laneGap;
    ctx.save();
    ctx.globalAlpha = ap;
    setFont(ctx, 30, 700, FONT_UI);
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
      const ep = clamp01((g.sceneT - 500 - li * 300 - ei * 340) / 320); // REVIEW FIX E6b (clock events)
      if (ep <= 0) return;
      const ex = tx0 + (tx1 - tx0) * (fx as number);
      const pop = springTo(0, 1, Math.min((g.sceneT - 500 - li * 300 - ei * 340), 320), 190, 19); // REVIEW FIX E6c (pop clock)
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
      // FIX (V17 review): long labels centered on their event could run past
      // the track end and INTO the right slot host ('negotiate — after value
      // lost' at fx 0.88 crossed the host envelope by ~88px). The label
      // clamps inside the track and stays clear of the host hand zone.
      setFont(ctx, 30, 600, FONT_UI);
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.inkSoft;
      const above = ei % 2 === 0;
      const lw2 = ctx.measureText(String(label)).width;
      const leftLimit = tx0 + lw2 / 2 + 8;
      const rightLimit = tx1 - lw2 / 2 - (hostRight ? 150 : 24);
      const cxLabel = Math.min(Math.max(ex, leftLimit), Math.max(leftLimit, rightLimit));
      ctx.save();
      ctx.translate(cxLabel - ex, 0);
      ctx.fillText(String(label), 0, above ? -34 : 50);
      ctx.restore();
      ctx.restore();
    });
    ctx.restore();
  });

  // PART-3 R2 (F-19 — THE SPARSE CLOCK): the build mode drew ONE lane with
  // three dots for 27s — the film's emptiest data scene. The second lane
  // (the comparison the next beat delivers) now ghosts in from 1400ms: a
  // dashed track + its label at whisper alpha, no events yet. The frame
  // pre-announces the payoff and the mid band stops reading as bare room.
  // PART-3 R2 (F-19 — THE SPARSE CLOCK) …
  // UPGRADE (V17 review — THE FROZEN CLOCK): this is a scene about TIME and
  // after its ~2s build it froze — no tick, no sweep, nothing. A gold 'now'
  // cursor now walks the maintenance track on a 14s cycle: the timeline
  // reads as a live clock for the whole beat, not a diagram.
  {
    const sweep = (t / 14000) % 1;
    const cxNow = tx0 + (tx1 - tx0) * sweep;
    ctx.save();
    ctx.globalAlpha = 0.28 + 0.20 * Math.sin(t / 300);
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cxNow, laneY - 16);
    ctx.lineTo(cxNow, laneY + 16);
    ctx.stroke();
    ctx.fillStyle = PALETTE.goldDisplay;
    ctx.beginPath();
    ctx.arc(cxNow, laneY, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  if (mode2 !== 'compare') {
    // U11 (audit R4): the ghost lane arrives at 600ms (was 1400) and reads
    // at 0.55 alpha (was 0.34) — the build beat opens with BOTH lanes'
    // architecture on screen, so the room is never one-lane-empty.
    const gp = clamp01((t - 600) / 600);
    if (gp > 0) {
      const y = laneY + laneGap;
      ctx.save();
      ctx.globalAlpha = gp * 0.55;
      setFontEff(ctx, 28, 700, FONT_UI);
      ctx.textAlign = 'left';
      // AD-2 (U-7 DANGER_ON_NAVY): the lane label was pure red on navy at
      // 28px — amber keeps the danger semantics at feed legibility.
      ctx.fillStyle = DANGER_ON_NAVY;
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
      // FIX (V17 review): the payoff row sat at laneY + laneGap + 92 — its
      // verdict words at y 770 were inside the caption band (pill top 742).
      // The block lifts 36px: verdicts land at 733.6, clear of the pill,
      // and still below the lane-2 event labels.
      const y = laneY + 1 * laneGap + 56;
      const bw = tx1 - tx0;
      ctx.save();
      ctx.globalAlpha = vp;
      setFontEff(ctx, 28, 600, FONT_UI);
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
  // F-22a (verdict report — THE DENSITY FLOOR): the build beat's upper-right
  // third idled for ~20s. The chapter's OWN head-start stat — the 3mo window
  // the maintenance covenant buys (the same content-true stat the c6-host
  // beat carries) — seats there as a quiet glass chip, left of the host's
  // certified envelope (hostX 1500 − reach 213 → chip ends ≤1264).
  if (mode2 !== 'compare' && hostRight) {
    // AUDIT-PASS F17 — THE CHIP ARRIVES WITH THE BEAT: 2600ms left the
    // lane's upper band idle through the beat's first 2.6s (the verified
    // sparse window); 1600ms seats it while the lane labels are still
    // landing.
    const cp = clamp01((t - 1600) / 600);
    if (cp > 0) {
      ctx.save();
      ctx.globalAlpha = cp * 0.95;
      const big = '3mo', lab = 'maintenance head-start';
      setFont(ctx, 26, 600, FONT_UI);
      const labW = ctx.measureText(lab).width;
      setFont(ctx, 44, 700, FONT_DISPLAY);
      const bigW = ctx.measureText(big).width;
      const cw = bigW + labW + 96;
      const cx0 = 1264 - cw, cy0 = 236;
      ctx.fillStyle = rgba(PALETTE.card, 0.92);
      roundRect(ctx, cx0, cy0, cw, 64, 18);
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = rgba(PALETTE.up, 0.55);
      roundRect(ctx, cx0, cy0, cw, 64, 18);
      ctx.stroke();
      ctx.fillStyle = PALETTE.goldDisplay;
      ctx.textAlign = 'left';
      setFont(ctx, 44, 700, FONT_DISPLAY);
      ctx.fillText(big, cx0 + 26, cy0 + 46);
      setFont(ctx, 26, 600, FONT_UI);
      ctx.fillStyle = PALETTE.inkSoft;
      ctx.fillText(lab, cx0 + 26 + bigW + 18, cy0 + 42);
      ctx.restore();
      registerRect('c6-headstart', cx0, cy0, cw, 64, 'content');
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
  // F33 (V17 review): the headline was hardcoded — the beat's title prop is
  // honored with the old line as the fallback register.
  headline(g, String(s.title ?? '') || 'Covenant-lite is spreading', 110, 190);

  // MARKET VISUAL REVIEW D4 (TWO GEOMETRIES, ONE COMPARISON): the 2023
  // bar at 10% drew 42px tall x 240 wide with r12 corners and a cap
  // light — it read as a FLAT PILL beside 2025's standing block; the
  // viewer could not compare magnitudes. Same family for both years:
  // narrower columns (210), a wider gap, the corner radius proportional
  // to the bar's own height, and the cap light only on bars tall enough
  // to carry it. Two standing columns on one shared baseline.
  // REVIEW FIX (F3 — THE EMPTY ROOM): the composition used ~35% of the
  // frame width and both side thirds sat dead for ~20s. The columns widen
  // (112→150) and spread (gap 260→560); a gold delta bracket spans the two
  // column tops so the spread itself becomes the scene's second read.
  const bw = 150, bhMax = 460;
  const x0 = W / 2 - (bars.length * (bw + 300) - 300) / 2; // Z-FIX: gap was 420 here but 260 at placement → 80px left bias
  // F-02 iterate: at H*0.70 the year labels (yBase+48 → 804) and the mode
  // caption (guarded to ~766) collided in the guarded band. The whole
  // composition lifts to H*0.64: bars end at 688, year labels at 736,
  // caption at ~766 — three clear bands, no shared pixels.
  const yBase = H * 0.64;
  bars.forEach((b, i) => {
    const e = springTo(0, 1, Math.min(Math.max(t - 300 - i * 380, 0), 700), 150, 18);
    if (e <= 0.01) return;
    const bh = bhMax * (b.pct / 100) * e;
    const x = x0 + i * (bw + 300);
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
    // UPGRADE F3 rev-3 (independent audit — THE LABEL IN THE ARM CORRIDOR):
    // the hero bar's value sat centered above the tower — exactly where the
    // slot host's solved forearm crosses on every beat ("48%" printed under
    // the arm). The tall bar's value anchors to the tower's LEFT flank
    // (right-aligned, outside the arm's approach); the short bar keeps its
    // centered label.
    const isHeroBar = b.pct >= Math.max(...bars.map((o) => o.pct)) - 0.01;
    setFont(ctx, 64, 700, FONT_DISPLAY);
    // AUDIT-PASS F18 (panel send-back) — THE VALUE LIVES IN ITS COLUMN: the
    // hero bar's value floated at the tower's top-left corner, hung on the
    // Δ38 bracket ("48% floats half-off its column" — identical before and
    // after the first fix). The hero value now sits INSIDE its own column,
    // near the cap, in the bar's own light ink: numeral and column are one
    // object; the Δ bracket keeps the air around it.
    ctx.textAlign = 'center';
    if (isHeroBar && bh > 150) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(`${countUp(b.pct, clamp01((t - 300 - i * 380) / 800))}%`, x + bw / 2, yBase - bh + 96);
    } else {
      ctx.fillStyle = TONE(b.tone).main;
      ctx.fillText(`${countUp(b.pct, clamp01((t - 300 - i * 380) / 800))}%`, x + bw / 2, yBase - bh - 34);
    }
    setFont(ctx, 30, 600, FONT_UI);
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.fillText(b.label, x + bw / 2, captionSafeY(yBase + 48, 30));
    ctx.restore();
  });

  // REVIEW FIX (F3 — THE DELTA BRACKET): the spread between the two
  // columns is the beat's actual claim ("covenant-lite is spreading") —
  // a gold bracket spans the two column tops with the Δ chip at its
  // midpoint, so the frame's center reads the comparison, not air.
  const dK = clamp01((t - 1400) / 600);
  if (bars.length === 2 && dK > 0) {
    const lo = bars.reduce((a, b) => (b.pct < a.pct ? b : a), bars[0]);
    const hi = bars.reduce((a, b) => (b.pct > a.pct ? b : a), bars[0]);
    const xLo = x0 + bars.indexOf(lo) * (bw + 300) + bw / 2;
    const xHi = x0 + bars.indexOf(hi) * (bw + 300) + bw / 2;
    // 104px above the column tops clears the 64px value numerals
    const yLo = yBase - (bhMax * lo.pct) / 100 - 104;
    const yHi = yBase - (bhMax * hi.pct) / 100 - 104;
    ctx.save();
    ctx.globalAlpha = dK;
    ctx.strokeStyle = rgba(PALETTE.gold, 0.9);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(xLo + 26, yLo);
    ctx.lineTo(xHi - 26, yHi);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(xLo + 26, yLo - 9); ctx.lineTo(xLo + 26, yLo + 9);
    ctx.moveTo(xHi - 26, yHi - 9); ctx.lineTo(xHi - 26, yHi + 9);
    ctx.stroke();
    const midX = (xLo + xHi) / 2, midY = (yLo + yHi) / 2;
    const dLabel = `Δ ${Math.round(hi.pct - lo.pct)} points`;
    setFont(ctx, 30, 700, FONT_UI);
    const dw = ctx.measureText(dLabel).width + 44;
    ctx.fillStyle = rgba(T.color.gold, 0.24); // VFX-R2 P19 (U6): chip wash consumes the token (gold @ 0.24 == the shipped goldWash alpha)
    // VFX-R2 P11 (F08): the Δ chip rides ABOVE the bracket with a small
    // connecting tick — the chip no longer sits on the bracket line inside
    // the annotator/hand corridor.
    roundRect(ctx, midX - dw / 2, midY - 70, dw, 48, 24);
    ctx.fill();
    ctx.strokeStyle = rgba(PALETTE.gold, 0.7);
    ctx.lineWidth = 2;
    roundRect(ctx, midX - dw / 2, midY - 70, dw, 48, 24);
    ctx.stroke();
    ctx.strokeStyle = rgba(PALETTE.gold, 0.7);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(midX, midY - 22);
    ctx.lineTo(midX, midY - 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.goldInk;
    ctx.textAlign = 'center';
    ctx.fillText(dLabel, midX, midY - 36);
    ctx.restore();
  }

  const cp = clamp01((t - 1300) / 500);
  if (cp > 0) {
    ctx.save();
    ctx.globalAlpha = cp;
    setFont(ctx, 26, 400, FONT_UI);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.inkFaint;
    // R4b parity: on the mirrored run the presenter stands at the left
    // flank — the source caption mirrors to the right half so his feet
    // never plate the footer line.
    // INDEPENDENT-AUDIT FIX (F-20b — THE CAPTION UNDER THE LEGS): with a
    // right-seated host the centered caption's tail ran under his legs.
    // The caption's center now slides left of the host envelope.
    const rotated = (g.chapterIdx + g.seamIdx) % 2 === 1;
    const capW2 = ctx.measureText(caption).width;
    const hostL2 = (s.hostSlot === 'right' && s.hostX != null)
      ? Number(s.hostX) - 110 * slotRig((s.hostRig as number | undefined) ?? 1.5) - 40
      : Number.POSITIVE_INFINITY;
    // F-20b iteration-2: centering still landed the tail under the legs at
    // some camera states — the caption now LEFT-ALIGNS at the safe margin,
    // where no seat can ever reach it.
    ctx.textAlign = 'left';
    void hostL2; void capW2; void rotated;
    ctx.fillText(caption, 90, captionSafeY(H * 0.80, 26));
    ctx.restore();
  }
  // U2 (V17 review): the taller bar is the scene's hero object — it breathes
  // after the build instead of freezing for the rest of the beat.
  const hiB = bars.reduce((best, b) => (b.pct > (best?.pct ?? -1) ? b : best), bars[0]);
  if (hiB) sceneIdlePulse(ctx, { x: x0 + bars.indexOf(hiB) * (bw + 300) + bw / 2, y: yBase - (bhMax * hiB.pct / 100) / 2 }, bw + 40, bhMax * hiB.pct / 100 + 40, t, 3);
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

  // F-B10 — the phantom-earnings annotation: a ∪ bracket under the
  // denominator + the note below it (an annotation OF the assumption).
  const drawPhantomNote = (cx0: number, alpha: number): void => {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = rgba(PALETTE.downVivid, 0.85);
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx0 - 172, 620);
    ctx.quadraticCurveTo(cx0, 642, cx0 + 172, 620);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx0, 642);
    ctx.lineTo(cx0, 654);
    ctx.stroke();
    setFont(ctx, 31, 700, FONT_UI);
    ctx.textAlign = 'center';
    // AD-2 (U-7 DANGER_ON_NAVY): 31px pure red on navy measured ~3:1 —
    // amber (5.9:1) carries the same warning at feed legibility.
    ctx.fillStyle = DANGER_ON_NAVY;
    ctx.fillText('30 of the 100 were assumed future savings', cx0, 690);
    ctx.restore();
  };

  if (mode === 'headline') {
    // REVIEW FIX (F-01/AD-2 — THE DEAD OPEN): the headline fraction faded in
    // over 300..800ms — the beat's first ~0.7s read as an empty room
    // (rendered 13:04). The dead-open law: content inside ~0.6s.
    drawFrac(W / 2 - 180, H * 0.50, 'Debt 500', 'EBITDA 100', '5.0x', 'gold', clamp01((t - 150) / 400));
    // U-11 (F-17): the headline beat teaches too — the phantom-earnings
    // correction lands at 1.2s beside the fraction, so the empty right
    // half carries the exact number the next beat will strike through.
    const cpH = clamp01((t - 1200) / 500);
    if (cpH > 0) {
      // F-B10 (market review — THE STRIKE READ): the red arc ran so close
      // under the fraction block that the whole read as struck through.
      // The annotation is now a ∪ BRACKET under the denominator plus the
      // note below it — pointing AT the assumption, never crossing glyphs.
      drawPhantomNote(W / 2 - 180, cpH * 0.95);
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
        drawPhantomNote(W / 2 - 180 + (1 - aA) * 46, cp);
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
  }
  // U2/F34 (V17 review): the fraction block is the scene's hero object — it
  // breathes after the handover instead of freezing (the note anchor was
  // already host-cleared by the F05 audit, so only motion was missing).
  sceneIdlePulse(ctx, { x: W / 2 - 60, y: H * 0.50 }, 700, 200, t, 4);
  declareOnScreenHeadline(note);
}

// ── THE PIK TOGGLE ───────────────────────────────────────────────────────────

export function pikToggleScene(g: SceneCtx): void {
  bg(g, 'up', true);
  const { ctx, W, H, t, s } = g;
  const mode = (s.mode as string) ?? 'toggle';
  headline(g, String(s.title ?? ''), 110, 190);

  // the toggle — ON draws PIK interest into the balance
  const on = mode !== 'toggle' || t > 800;
  // A7 (panel round 2): the 1.6x pill's bottom edge covered the chart's
  // own 'loan balance (accruing)' label — the control rises to 0.31H.
  const tx = W * 0.30, ty = H * 0.31;
  ctx.save();
  ctx.translate(tx, ty);
  // A7/U6 (market visual audit — THE THUMBNAIL-SCALE UI): the toggle pill
  // shipped 120x60 with a 26px label — smaller than the host's fist. The
  // whole control draws at 1.6x so the toggle is a real scene object.
  ctx.scale(1.6, 1.6);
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
  const chartX = W * 0.24, chartY = H * 0.60, chartW = 900, chartH = 300;
  // AM-3 (Visual Quality Review round 2 — CONTENT FROM THE FIRST SECOND):
  // the baseline drew at 500ms and the curve only eased in from 900ms over
  // 1400ms — the beat's first ~1.2s rendered as title + toggle over a bare
  // baseline (the frame census measured the early beat ~70% empty). The
  // baseline lands at 250ms and the accrual curve rises from 500ms over
  // 1200ms — the room's chart is visibly rising inside the first second.
  const bp = clamp01((t - 250) / 600);
  ctx.save();
  ctx.globalAlpha = bp;
  ctx.strokeStyle = rgba(PALETTE.inkSoft, 0.35);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(chartX, chartY);
  ctx.lineTo(chartX + chartW, chartY);
  ctx.stroke();
  // the accrual curve (rises with the toggle) and the cash line (flat)
  const grow = on ? easeInOutSine(clamp01((t - 500) / 1200)) : 0;
  // UPGRADE (V17 review — THE CURVE THAT STOPPED): the compounding curve
  // froze at t=2300 mid-story — a scene about continuous accrual that stops
  // accruing. The head now keeps living: the head dot breathes and a small
  // 'still accruing' pulse rides the curve head after the build lands.
  const headU = Math.max(0.02, grow);
  const hx = chartX + chartW * headU;
  const hy = chartY - 8 - chartH * 0.55 * headU * headU;
  const breathe = 1 + 0.22 * Math.sin(t / 420);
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
  // the live accrual head (V17): gold core + breathing halo + pulse chip
  ctx.save();
  ctx.globalAlpha = bp * clamp01((t - 2100) / 400);
  ctx.fillStyle = PALETTE.goldDisplay;
  ctx.beginPath();
  ctx.arc(hx, hy, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = rgba(PALETTE.gold, 0.5 * breathe);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(hx, hy, 13 * breathe, 0, Math.PI * 2);
  ctx.stroke();
  if (t > 2600 && mode === 'grow') {
    // F-A5 (market review — SUB-FLOOR STATUS TAG): the shipped 22px '+
    // accruing' was the beat's only status line and sat under the film's
    // 34px label floor. It now draws at 34px on a shadow plate — readable
    // at the feed twin.
    setFont(ctx, 34, 700, FONT_UI);
    const tagW = ctx.measureText('+ accruing').width + 28;
    // INDEPENDENT-AUDIT FIX (F-24 — THE TAG ATE THE FACE): the tag anchored
    // right of the accrual head, straight into a right-seated presenter's
    // face ("+ acc…" clipped by the head). The tag flips to the LEFT of the
    // head whenever it would cross the host's body envelope.
    // F-24 iteration-2: pikToggle skips the slot host and draws its OWN
    // coin-stack presenter at W*0.80 (rig 1.5) — the envelope is that
    // figure's, not a slot seat that never exists on this beat.
    const hostEnvL = W * 0.80 - 110 * 1.5 - 24;
    const tagRight = hx + 20 + tagW;
    const tagX = tagRight > hostEnvL ? hx - 20 - tagW : hx + 20;
    ctx.textAlign = 'left';
    ctx.fillStyle = rgba(PALETTE.shadow, 0.55);
    roundRect(ctx, tagX, hy - 30, tagW, 44, 22);
    ctx.fill();
    ctx.fillStyle = PALETTE.goldInk;
    ctx.globalAlpha = bp * (0.55 + 0.35 * Math.sin(t / 700));
    ctx.fillText('+ accruing', tagX + 14, hy + 2);
  }
  ctx.restore();
  ctx.strokeStyle = rgba(PALETTE.upVivid, 0.9);
  ctx.lineWidth = 5;
  ctx.setLineDash([10, 10]);
  ctx.beginPath();
  ctx.moveTo(chartX, chartY - 8 - chartH * 0.16);
  ctx.lineTo(chartX + chartW * bp, chartY - 8 - chartH * 0.16);
  ctx.stroke();
  ctx.setLineDash([]);
  setFont(ctx, 28, 600, FONT_UI);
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
      // FIX (V17 review): the note was drawn at chartY - chartH - 34 = y 314 —
      // straight through the 1.6x toggle pill (y 287-383). It now sits in the
      // clear band UNDER the control and ABOVE the chart's own labels.
      ctx.fillText('useful liquidity management — or a bigger debt to repay', tx - 96, ty + 96);
      ctx.restore();
      declareOnScreenHeadline('useful liquidity management — or a bigger debt to repay');
    }
  }

  // U-11 (F-17) + U-12 (F-20): the right half stops being an empty room.
  // The host balances the film's dormant coinStack prop on his palm while
  // the accrual curve compounds — the PIK balance literally grows in his
  // hand (the balance is a live act, the prop's own design intent).
  {
    const pp = clamp01((t - 900) / 500);
    if (pp > 0) {
      const pose = Stickman.poseAt(Math.max(0, t - 900), { gesture: 'present', speaking: false, seed: 77 });
      // PART-3 R2 (F-21): the balance host rises 1.3 → 1.6 — at 1.3 the
      // balanced stack drew as specks and the presenter read as a bystander.
      // At 1.6 with the screen-floored coins the PIK balance is a legible
      // live act on the frame's right column.
      // F35 (V17 review): the 0.76H ground put ~79px of legs inside the
      // caption zone; the figure stands at 0.72H (feet clear of the pill
      // band) with the rig trimmed 1.6 → 1.5 to keep the head in frame.
      drawStickmanV2(ctx, W * 0.80, H * 0.72, 1.5, t, {
        pose,
        // F-08 (GHOST-FRAME LAW): no translucent-presenter frames.
        alpha: pp > 0 ? Math.max(0.85, pp) : 0,
        look: -0.7,
        gazeY: -0.35,
        prop: 'coinStack',
        hostBody: true,
        parallax: false,
        subject: true,
        figureTag: 'host',
        // U01 (review — THE MUTE CAST): the balance presenter speaks.
        talk: g.speaking ? talkAt(g.beatT, g.wordTimes) : 0,
        wordTimes: g.wordTimes,
        wordTexts: g.wordTexts,
        beatT: g.beatT,
      }, 76);
    }
  }
}

// ── THE DOCUMENTS — alleged deception ────────────────────────────────────────

export function fraudDocsScene(g: SceneCtx): void {
  bg(g, 'down', true);
  // AUDIT-PASS F21/U06 — THE RUN-CLOCK LAW: masthead, amount numeral and the
  // paper chain build ONCE per run (g.sceneT); the per-beat ALLEGED stamps
  // keep the beat clock. The verified near-empty 908.3s entry and the
  // per-beat chain re-stagger die together.
  const { ctx, W, H, t, s } = g;
  const rt = g.sceneT;
  const entity = String(s.entity ?? '');
  const amount = String(s.amount ?? '');
  const amountLabel = String(s.amountLabel ?? '');
  const chain = (s.chain as string[]) ?? ['invoices', 'financing vehicle', 'lender'];
  const flags = (s.flags as string[]) ?? [];
  const alleged = String(s.mode ?? '') === 'alleged';

  // UPGRADE B (THE MASTHEAD LEAVES THE WATERMARK'S BAND): the entity title
  // rode the camera at design y 190 — under the fraud chapters' hero push
  // its cap band crossed the FIXED watermark's band (the TRICOLOR frame
  // printed the two lockups on top of each other). The masthead now draws
  // in SCREEN space, directly under the watermark (y 118) like sourceTag:
  // fixed furniture never collides with fixed furniture, and the camera
  // envelope cannot re-introduce the overlap.
  {
    ctx.save();
    // screen-space masthead: undo the scene camera, keep the design-grid scale
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.scale(W / 1920, H / 1080);
    setFont(ctx, 56, 700, FONT_DISPLAY);
    ctx.textAlign = 'left';
    ctx.fillStyle = roomInk().ink;
    ctx.fillText(entity, 96, 122);
    const etw = ctx.measureText(entity).width;
    ctx.fillStyle = PALETTE.gold;
    roundRect(ctx, 96, 138, etw * easeOutCubic(clamp01(rt / 420)), 7, 3.5);
    ctx.fill();
    registerFixed('fraud-masthead', 96, 76, Math.max(240, etw), 72);
    ctx.restore();
    declareOnScreenHeadline(entity);
  }

  // R4a (Premium Visual Audit — BREAK THE STAGING MONOCULTURE): odd scene
  // runs mirrored the whole exhibit composition.
  // PART-2 FIX (F-10 — THE OVER-CONSTRAINED MIRROR): with the amount+stamp
  // column LEFT, the chain anchored at 780 and the presenter on the right
  // flank, the 1920px row could not fit amount (400) + stamp (408) + chain
  // (960) + a presence-floor presenter (312) without one plating the other
  // (the verified shoe-on-document). Composition variety may not purchase a
  // collision: the exhibit runs ONE geometry (amount right, chain
  // left→right, presenter left); odd-run variety moves to the chain's
  // vertical seat below — the Kurzgesagt law that layout variety never
  // breaks the read.
  const flipFD = false;
  // U6 (Visual Quality Review F-17 — THE CAMERA-SAFE AMOUNT COLUMN): the
  // amount column centered at 0.76W wrapped at 520px, putting its right
  // design edge at ~1719 — and the camera's own content-edge clamp FORCES
  // camX ≥ 850·scale−940 on deep pushes (the title-side protection), so at
  // scale ~1.18 the design 1719 printed at screen x ≈ 1931: the attribution
  // ran off the frame ("Patrick & Edward James · indict" was cut mid-word,
  // verified at 813-839s). The column re-anchors at 0.74W with a 440px
  // wrap (right design edge 1641 → worst-case screen ≈ 1805 at scale
  // 1.18, camX forced +63) and the ALLEGED plate shifts to amtX+12
  // (right design edge ~1636, screen ≈ 1800): every element of this scene
  // stays inside the 64px safe margin at the scene's worst certified
  // camera state. The seal kisses the LENDER exhibit's right edge —
  // the seal-on-the-chain read the film already ships.
  const amtX = W * 0.74;

  // the amount — the hero numeral
  const ap = clamp01((rt - 260) / 650);
  if (ap > 0) {
    ctx.save();
    ctx.globalAlpha = ap;
    glowBlob(ctx, amtX, H * 0.40, 300, PALETTE.down, 0.18);
    setFont(ctx, 130, 700, FONT_DISPLAY);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.downVivid;
    ctx.fillText(amount, amtX, H * 0.44);
    setFont(ctx, 26, 400, FONT_UI);
    ctx.fillStyle = PALETTE.inkFaint;
    // F36 (V17 review): the wrapped label's second line printed over paper
    // 3's top edge (~9px) — the label block lifts to 0.477H so both lines
    // end above the exhibit row's top (574).
    wrapText(ctx, amountLabel, 440, 26, 400).forEach((ln, i) => {
      ctx.fillText(ln, amtX, H * 0.477 + i * 36);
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
  // F14 iteration: on mirrored runs the anchor floor rises so the INVOICES
  // paper clears the ALLEGED stamp column (the stamp owns the left band at
  // amtX 0.24W).
  // PART-2 FIX (F-11 — THE STAMP PLATES THE EXHIBIT): the mirrored floor
  // (700) let the ALLEGED plate (408 wide, centered amtX−96) still cross
  // the INVOICES paper's left edge by ~24px (verified 924s). The floor
  // rises to 780 — 92px of clear navy between the stamp's right edge and
  // the paper's left edge at every camera state.
  // REVIEW FIX CD-2 (THE ARM THROUGH THE EXHIBIT): the shipped staging put
  // the presenter's body band within ~3px of the INVOICES paper's left edge
  // and the reach line grazed its face (verified 15:10.7). The non-flip
  // chain floor moves 380 → 440, the presenter seats at 0.105W, and the
  // aim pulls to 40px short of the edge: body-to-paper air ≥ 150px and the
  // fingertip presents the exhibit from outside its frame.
  const x0 = Math.max(W * 0.28 - ((n - 1) * gap) / 2, flipFD ? 780 : 440);
  // the mirrored run anchors the chain from the RIGHT edge, building left
  // F14 iteration: the chain geometry un-mirrors — papers always sit
  // left→right in causal order; only the anchor shifts per run.
  const docX = (i: number): number => x0 + i * gap;
  // MARKET VISUAL REVIEW D1 (THE TILE LABELS THE PILL CUT): the chain sat
  // at 0.66H with its labels at y+104 = 817 — under the caption pill. The
  // chain lifts to 0.60H and the labels move INSIDE the paper (D5).
  // PART-2 (F-10): the odd-run variety lost by the un-mirroring lives here —
  // odd runs seat the chain one step higher (0.565H), clear of everything.
  const y = H * (g.seamIdx % 2 === 1 ? 0.565 : 0.60);
  // F14 (review — THE BACKWARDS CHAIN): the mirrored run placed the chain
  // labels right-to-left (LENDER ← FINANCING VEHICLE ← INVOICES) — English
  // viewers parsed the causal chain backwards, and a label-only reversal
  // leaves the arrowheads contradicting the text. The chain now ALWAYS
  // builds left→right in causal order (INVOICES → FINANCING VEHICLE →
  // LENDER, arrows right-pointing) on every run; the mirrored run keeps
  // its composition variety via the amount/ALLEGED column + presenter side.
  chain.forEach((label, i) => {
    const e = springTo(0, 1, Math.min(Math.max(rt - 500 - i * 260, 0), 520), 185, 20);
    if (e <= 0.01) return;
    const cx = docX(i);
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
    // U-08 (THE PAPER CARRIES ITS OWN BODY): the exhibits shipped as blank
    // skeletons — the accusation beat showed three gray strokes. Each paper
    // now carries a letterhead band (header rule + tab) and ONE crimson
    // markup tick per flag the beat names, drawn OVER the suspect lines
    // (the red count IS the accusation — visual texture, no invented text,
    // and the label zone at the paper's foot stays clear).
    ctx.strokeStyle = 'rgba(31, 41, 66, 0.75)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-70, -56);
    ctx.lineTo(62, -56);
    ctx.stroke();
    ctx.fillStyle = 'rgba(31, 41, 66, 0.32)';
    roundRect(ctx, -70, -64, 46, 6, 3);
    ctx.fill();
    const tickYs = [-34, -8, 18];
    const tickN = Math.max(1, Math.min(3, flags.length || 1));
    for (let tk = 0; tk < tickN; tk++) {
      const ty = tickYs[tk];
      ctx.strokeStyle = rgba(PALETTE.down, 0.85);
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-70, ty);
      ctx.lineTo(30, ty);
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
        // F14 iteration: the money path always flows LEFT→RIGHT on screen
        // (invoices → financing vehicle → lender), both runs.
        ctx.moveTo(cx + 128, y);
        ctx.lineTo(cx + gap - 128, y);
        ctx.stroke();
        ctx.setLineDash([]);
        // F-18 (verdict report — THE FLOW HAS A DIRECTION): a solid arrowhead
        // at the target end — the accusation chain reads along the money's
        // path on mirrored and straight runs alike.
        const tipX = cx + gap - 128;
        const dirX = 1;
        ctx.fillStyle = rgba(PALETTE.down, 0.85);
        ctx.beginPath();
        ctx.moveTo(tipX, y);
        ctx.lineTo(tipX - dirX * 16, y - 9);
        ctx.lineTo(tipX - dirX * 16, y + 9);
        ctx.closePath();
        ctx.fill();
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
    // PART-2 FIX (F-12 — THE HOSTLESS BEAT): profP keyed to the GROUP clock
    // re-ran the fade at every 12s cap seam AND left the run's later beats
    // presenterless when a group opened on them (verified ~935s: no
    // presenter mid-run). The presenter enters ONCE per run (sceneT) and
    // persists across every beat and seam — the presence law.
    const profP = clamp01((rt - 800) / 500);
    if (profP > 0) {
      const pose = Stickman.poseAt(Math.max(0, t - 800), { gesture: 'present', speaking: false, seed: 41 });
      // UPGRADE-PACK A7 — THE MIRRORED SEAT OWNS THE CHAIN'S MEASURED EDGE:
      // the shipped seat (keepOnScreenX(W*0.90)) parked the presenter's
      // body envelope ON the LENDER paper's corner and the mid-chain aim
      // (W − x0 − 256) sent the reach line ACROSS the exhibit's face
      // (verified 904.7s: arm over the paper, white on white). Seat and aim
      // now compute from the chain's measured right edge — the body clears
      // the last paper by 40px and the fingertip lands ON its edge center,
      // alongside the face, never across it.
      const chainRightFD = x0 + (n - 1) * gap + 120;
      // PART-2 FIX (F-10 — THE FIST ON THE EXHIBIT): the mirrored seat sat
      // 40px past the chain's edge at rig 1.42 — with the camera truck the
      // body band crossed the LENDER paper and the fist printed ON its
      // label (verified 944s: "LENDER" read "LE DER"). The clearance grows
      // to 64px, the keepOnScreenX margin widens so the clamp cannot push
      // him back onto the paper, and the aim moves to the edge line (+8)
      // — the fingertip presents the paper's edge, never its face.
      const profSeatFD = flipFD
        ? Math.min(keepOnScreenX(W * 0.90, 170), chainRightFD + 110 * 1.42 + 64)
        : W * 0.105;
      const profAimFD = flipFD ? chainRightFD + 8 : x0 - 40;
      drawStickmanV2(ctx, profSeatFD, H * 0.66, 1.42, t, { // F-25 iteration-2: seat camera-compensated — 0.935 under the +120px push sliced the figure at the frame edge
        pose,
        // F-08 (GHOST-FRAME LAW): no translucent-presenter frames.
        alpha: profP > 0 ? Math.max(0.85, profP) : 0,
        look: flipFD ? -0.6 : 0.6,
        gazeY: 0.25,
        // REVIEW FIX (F-15 — ONE HOST, ONE HEAD): the fraud-chapter
        // presenter drew the 'prof' variant (swept hair, no bowler) — the
        // host read as a different person at 15:00. The narrator draws the
        // bowler everywhere; variant is reserved for genuine cast roles.
        hostBody: true,
        parallax: false,
        subject: true,
        figureTag: 'host',
        // F19 (audit R4 — THE ARM NEVER CROSSES THE EXHIBIT): the old target
        // sat at the paper's top-left corner, so the reach line crossed the
        // paper's face. The point now aims at the LEFT EDGE center — the arm
        // approaches alongside the exhibit and the fingertip presents it
        // (out-of-reach targets stop short by the U7 law; they never plate).
        // F36 (V17 review): the aim point sat 18px BELOW the paper's bottom
        // edge (y+92 vs bottom y+74) — the presenter presented the corner
        // shadow, not the exhibit. The aim lands on the edge center (y+60).
        pointAt: { x: profAimFD, y: y + 60, w: 280, h: 180, hand: 'point', strength: 0.8 },
        // U01 (review — THE MUTE CAST): the documents presenter speaks.
        talk: g.speaking ? talkAt(g.beatT, g.wordTimes) : 0,
        wordTimes: g.wordTimes,
        wordTexts: g.wordTexts,
        beatT: g.beatT,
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
    // R4a: the stamp anchors to the mirrored composition (the amount's
    // column) — on mirrored runs it stamps BELOW the left-column amount,
    // never over the right-anchored paper chain.
    // PART-2 FIX (F-11): the mirrored anchor pulls a further 96px left so
    // the plate's right edge keeps ~92px of clear navy before the INVOICES
    // paper (the x0 floor rose to 780 to match).
    ctx.translate(amtX + 12 - (flipFD ? 96 : 0), H * 0.615); // U6/F-17: the plate keeps its own band right of the re-anchored amount column (right design edge ~1636) — it no longer inherits the 0.68W pull that plated the LENDER paper
    ctx.rotate(-0.09);
    const k = 1 + (1 - easeOutBack(sp)) * 0.5;
    ctx.scale(k, k);
    // F-A1 (rev 2): the label keeps the 24px TYPE_FLOOR (setFont clamps
    // smaller sizes back up), so the PLATE is sized to the measured label —
    // one border, sized once, before any text.
    setFont(ctx, 24, 600, FONT_UI);
    const algW = ctx.measureText('charges — not convictions').width;
    const algPlateW = Math.max(336, algW + 72);
    ctx.strokeStyle = PALETTE.down;
    ctx.lineWidth = 6;
    // F36 (V17 review): the plate deepens to 128px and the sub-line sits
    // INSIDE it, mirroring the letterReveal F2 fix.
    roundRect(ctx, -algPlateW / 2, -52, algPlateW, 128, 12);
    ctx.stroke();
    setFont(ctx, 52, 700, FONT_UI);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.downVivid;
    ctx.fillText('ALLEGED', 0, 8);
    setFont(ctx, 24, 600, FONT_UI);
    ctx.fillText('charges — not convictions', 0, 52);
    ctx.restore();
  }

  // the flags
  // F-08: every flag drew at the same (110, 252) — 'collateral' stamped over
  // the ghost of 'misleading statements'. Wrap by measured width, max 2 rows.
  {
    // A8: the flag chips lift to the 28px register (they are the beat's
    // sourcing furniture and shipped under the label floor).
    // UPGRADE B2 (THE LEFT-EDGE FLAG CLIP): the row's origin was a fixed
    // design 110 — under the fraud chapters' hero push + negative drift the
    // first chip's left edge crossed the frame ("nflated invoices"). The
    // origin camera-compensates with the house keepOnScreenX law.
    // F36 (V17 review): with 6+ flags the third row's glyphs ended 2px from
    // the amount's cap band. The row starts at 240 with a 56px pitch, so
    // even three rows end 21px above the numeral's cap.
    setFont(ctx, 30, 600, FONT_UI);
    let fx = keepOnScreenX(110, 90), fy = 240;
    flags.forEach((f, i) => {
      const fp = stagger(t, i, 240, 440, 900);
      if (fp <= 0) return;
      const wChip = chipWidth(ctx, f, { size: 30, padX: 20 });
      if (fx + wChip > W - 110) { fx = keepOnScreenX(110, 90); fy += 56; }
      ctx.save();
      ctx.globalAlpha = fp;
      chip(ctx, f, fx, fy, {
        size: 30, padX: 20, padY: 10,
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
  // PART-2 FIX (F-15 — THE WALL EMPTIES MID-SCENE): bars, landing squash and
  // the 37% callout keyed to the GROUP clock — at the 'sample' beat's new
  // group the whole wall re-ran its build (bars vanished, the later tower
  // drew as an empty outline ~1-2s, verified ~1069s). They key to the RUN
  // clock (sceneT) now: the schedule builds once and the beat boundary only
  // changes the caption/chip layer.
  const rt = g.sceneT;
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
    const e = springTo(0, 1, Math.min(Math.max(rt - 300 - i * 220, 0), 640), 160, 19);
    if (e <= 0.01) return;
    const bh = bhMax * (b.pct / maxPct) * e;
    // FIX (V17 review): placement used gap 120 while the centering used gap
    // 100 — the row drifted +30px right and the last tower ran 60px under
    // the 37% numeral. Placement now matches the centering pitch.
    const x = x0 + i * (bw + 100);
    ctx.save();
    // U-2c — THE LANDING SQUASH: the bar compresses 6% tall / widens 5%
    // for ~0.2s as its spring settles — mass arriving, not a height tween
    // (the animation-principles pass). Applied around the bar's own draw.
    {
      const landMs = 300 + i * 220 + 560;
      const sq = settleSquash(rt - landMs - 80);
      if (sq.sy < 0.999) {
        // squash = shorter AND wider at the landing (scale by sq, not 1/sq)
        ctx.translate(x + bw / 2, yBase);
        ctx.scale(sq.sx, sq.sy);
        ctx.translate(-(x + bw / 2), -yBase);
      }
    }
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
    // F37 (V17 review): the cap light drew on every bar — a short bar got a
    // floating white sliver near its top edge. It only draws when the bar
    // can carry it (taller than the light's own placement zone).
    if (bh > 48) {
      roundRect(ctx, x + 10, yBase - bh + 8, bw - 20, 6, 3);
      ctx.fill();
    }
    // U-09a (audit): the wall carried year labels only — the 13/12/12/63
    // percentages lived in the VO alone, and the tallest teal bar dwarfed
    // the three gold bars with no numbers to reconcile. Each bar now
    // carries its pct INSIDE its own cap (ink on the bar's own gradient,
    // clear of the 37% callout column by construction).
    // REVIEW FIX DV-2 (WHITE ON LIGHT GOLD): white ink on the goldDisplay
    // cap top measured ~1.6:1 — the numbers washed into the gradient at
    // feed scale (verified 17:03.2). Each pct now sits on its own dark
    // inset plate (the film's badge grammar): ≥7:1 on every tone.
    if (e > 0.55) {
      const labelA = clamp01((e - 0.55) / 0.45);
      ctx.fillStyle = rgba(PALETTE.shadow, 0.62 * labelA);
      roundRect(ctx, x + bw / 2 - 40, yBase - bh + 16, 80, 34, 9);
      ctx.fill();
      setFont(ctx, 30, 700, FONT_UI);
      ctx.textAlign = 'center';
      ctx.fillStyle = rgba(PALETTE.inkDeep, labelA);
      ctx.fillText(Math.round(b.pct) + '%', x + bw / 2, yBase - bh + 40);
      // F-B14 (market review — THE LATER MASS HAS NO MARK): the 63% tower
      // carries the schedule's weight with only its own ink. A gold hairline
      // underline inside the cap marks it as the tower the beat is about.
      if (!isNear && b.pct >= maxPct * 0.99) {
        ctx.fillStyle = rgba(PALETTE.gold, clamp01((e - 0.55) / 0.45));
        roundRect(ctx, x + 42, yBase - bh + 52, bw - 84, 6, 3);
        ctx.fill();
      }
    }
    setFont(ctx, 28, 600, FONT_UI);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.fillText(b.label, x + bw / 2, captionSafeY(yBase + 42, 30));
    ctx.restore();
  });
  // the axis row is REGISTERED so the guard owns it against the pill
  // PREMIUM-10 F05 (gate evidence 17:20): with a left-seat presenter the
  // row band plated his hip envelope by 36px. When the wall stages the
  // host left, the band starts clear of his measured envelope (the same
  // env law defaultGridTarget uses); the labels keep their bar positions.
  {
    const slotLeft = (s.hostSlot as string | undefined) === 'left';
    const hostXLm = (s.hostX as number | undefined) ?? (slotLeft ? 230 : 0);
    const hostRigLm = slotRig((s.hostRig as number | undefined) ?? 1.5);
    const axisX0 = slotLeft
      ? Math.max(x0 - 20, hostXLm + 110 * hostRigLm + 24)
      : x0 - 20;
    registerRect('maturity-axis', axisX0, yBase + 16, x0 + bars.length * (bw + 100) - 100 - axisX0, 36, 'content');
  }

  // the 37% callout — MARKET VISUAL REVIEW D3: the bigLabel drew at a
  // fixed width and clipped the frame edge ("matures 2026-202…"). It now
  // fits to the right margin, wrapping to two lines when needed.
  // F-22 (V16): the numeral column shifts right (W*0.855) and the label
  // right-aligns at the frame margin, so neither the numeral nor the
  // 'matures' label intersects the teal tower anymore.
  const bp = clamp01((rt - 1200) / 600);
  if (bp > 0 && big) {
    // F37 (V17 review): the callout column had no right-host handling — a
    // right-staged presenter would plate it. When a right host is declared
    // the column shifts left of the envelope.
    const hostRightM = (s.hostSlot as string | undefined) === 'right';
    const hostXm = hostRightM ? ((s.hostX as number | undefined) ?? 1650) : null;
    // UPGRADE-PACK P4 — THE MEASURED CALLOUT LANE: the shipped W*0.84 seat
    // put the 96px numeral's left glyph edge (~1503) ON the teal tower's
    // right edge (bar 4 spans to ~1530), and the right-aligned "matures
    // 2026–2028" label crossed the tower's cap. Both now clamp against the
    // bars' MEASURED right edge — numeral and label live in the lane the
    // chart leaves free, at every camera state.
    const bwM4 = 210, gapM4 = 100;
    const x0M4 = W / 2 - (bars.length * (bwM4 + gapM4) - gapM4) / 2;
    const barRightM = x0M4 + (bars.length - 1) * (bwM4 + gapM4) + bwM4;
    // PANEL-FIX R2 (A3 — THE EDGE CLIP): the P4 lane sat the 96px numeral's
    // glyph box past 1920 under the c8 truck (measured: bbox to x=1919 —
    // the "%" clipped). The numeral moves INTO THE SKY BAND above the
    // towers (tower tops top out at y≈326; the numeral's baseline sits at
    // y=300 — vertical separation makes horizontal overlap impossible),
    // right-anchored with keepOnScreenX's own margin so no certified
    // camera clips it.
    // PANEL-FIX R3 (A3 FINAL): the 96px numeral is WIDER than the lane
    // between the tower (right edge barRightM) and the camera-safe frame
    // margin, so every placement traded one collision for another. The
    // numeral drops to the 80px register (≈190px wide) — it fits the lane
    // beside the tower at the headline's own y-band — and keepOnScreenX
    // with the glyph's own margin guarantees no certified camera clips it.
    const bigX = hostXm != null
      ? Math.min(W * 0.868, hostXm - 110 * slotRig((s.hostRig as number) ?? 1.4) - 150)
      : keepOnScreenX(Math.max(W * 0.78, barRightM + 160), 110);
    ctx.save();
    ctx.globalAlpha = bp;
    setFont(ctx, 80, 700, FONT_DISPLAY);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.goldDisplay;
    // L2 (this review — THE COLLISION GATE): the callout registers its glyph
    // box against the wall's own content rects so the render guard, not a
    // reviewer's eye, is what certifies numeral-vs-tower separation.
    registerRect('maturity-big', bigX - 100, H * 0.40 - 74, 200, 92, 'content');
    ctx.fillText(big, bigX, H * 0.40);
    setFont(ctx, 30, 400, FONT_UI);
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.textAlign = 'center';
    // the label rides under the numeral, centered on it; the wrap width is
    // capped so the line's left edge stays right of the measured tower
    // edge (barRightM + 20) at the certified camera set. I2: the lane
    // widens 130 → 170 — at the mid-beat camera state the measured gap to
    // the tower's gold outline box was ~5px (verified 16:59.5); 170 gives
    // the callout a real lane instead of a lucky gap.
    const labelX = Math.max(bigX, barRightM + 170);
    // U-REVIEW F2.1 (THE MARGINS ARE LAW): the shipped lane wrapped the
    // label but the second line ("2026–2028") still crossed the frame edge
    // at 17:00 because the draw was CENTERED on an anchor near the margin.
    // The label now RIGHT-ALIGNS to the 64px safe margin and wraps in the
    // lane between the measured tower edge and that margin — no certified
    // camera can clip a glyph off-frame.
    // U-REVIEW F2.1: the margin clamp derives from the LIVE transform (the
    // beat camera carries push/shake terms camState does not publish).
    const safeR = screenSafeRight(ctx, W - 64);
    const labelLaneL = Math.max(barRightM + 40, labelX - 130);
    const labelRoom = Math.max(150, safeR - labelLaneL);
    ctx.textAlign = 'right';
    fitLines(ctx, bigLabel, labelRoom, 2, 30, 400, FONT_UI, 34).forEach((ln, li) => {
      ctx.fillText(ln, safeR, H * 0.40 + 40 + li * 34);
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
    // REVIEW FIX (THE CHIP UNDER THE BANKER): with a left slot host the
    // rig-1.9 presenter's head band sat on the chip's first words — the
    // chip slides right of the host envelope when he owns the left lane.
    setFont(ctx, 28, 600, FONT_UI);
    const ctw = Math.min(ctx.measureText(caption).width, 1240);
    const chipX = (s.hostSlot as string | undefined) === 'left' ? 430 : 94;
    ctx.fillStyle = rgba(PALETTE.shadow, 0.55);
    roundRect(ctx, chipX, 232, ctw + 56, 48, 24);
    ctx.fill();
    ctx.strokeStyle = rgba(PALETTE.cardBorder, 0.8);
    ctx.lineWidth = 2;
    roundRect(ctx, chipX, 232, ctw + 56, 48, 24);
    ctx.stroke();
    ctx.fillStyle = rgba(PALETTE.inkSoft, 0.95);
    ctx.textAlign = 'left';
    ctx.fillText(caption, chipX + 28, 263);
    registerRect('maturity-source', 94, 232, ctw + 56, 48, 'content');
    ctx.restore();
  }
  // U2 (V17 review): the tallest tower is the scene's hero object — it
  // breathes after the build instead of freezing.
  {
    const tallest = bars.reduce((best, b) => (b.pct > (best?.pct ?? -1) ? b : best), bars[0]);
    if (tallest) {
      const ti = bars.indexOf(tallest);
      const th2 = bhMax * (tallest.pct / maxPct);
      sceneIdlePulse(ctx, { x: x0 + ti * (bw + 100) + bw / 2, y: yBase - th2 / 2 }, bw + 30, th2 + 30, t, 6);
    }
  }
  // PART-3 R3 (F-03): the seam payload — the axis rule re-draws at re-split
  // group starts (a content event in the long wall hold).
  seamRule(g, x0, yBase + 34, bars.length * (bw + 120) - 120, big || 'the maturity schedule');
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
  // REVIEW FIX CD-3 (THE HAT ON THE PANEL TITLE): the left-seat presenter's
  // body band (110 · rig from hostX 150) reached ~392px — the valuation
  // panel's title ("LOAN VALUATION") lost its first letter behind the hat
  // (verified 19:33.2 / 20:12.2). The panel shifts 56px right on left-seat
  // beats; valueLiquidityTarget aims the presenter at the panel's shifted
  // top-right frame corner (U-01), so the contact follows the move.
  const hostLeftSeat = (s.hostSlot as string | undefined) === 'left';
  let lx = W * 0.335 - lw / 2 + (hostLeftSeat ? 56 : 0);
  // the queue panel's geometry is computed HERE (before either panel
  // draws) so the U-04 order flip below swaps the REAL rects — the old
  // order swapped AFTER the valuation card had already drawn at lx, which
  // stacked both 640px cards on the same rect (REVIEW FIX B6).
  const rw = 640, rh = mode === 'stats' ? 330 : 420;
  let rx = W * 0.775 - rw / 2;
  // U-REVIEW F2.1: the queue panel rode the beat's push camera past the
  // right margin (20:30 — the plate itself crossed the frame edge). The
  // panel's design-space right edge clamps against the LIVE camera so the
  // plate stays on-frame at every camera state.
  {
    const maxRightDesign = screenSafeRight(ctx, 1872);
    rx = Math.min(rx, maxRightDesign - rw);
  }
  // F-A4: the panels lift so the beat's own caption clears their bottom
  // border — the cap/fair caption printed ACROSS both panel edges (the
  // captionSafeY clamp lands inside the tall panels' footprint).
  const ry = mode === 'stats' ? 445 : Math.min(H * 0.50 - rh / 2 + 10, 700 - rh);
  // U-04 (F-09 — CONTENT ADVANCES WITH THE SCRIPT): the panel ORDER flips
  // per mode — on gate/cap beats without a left-seated presenter, VALUATION
  // seats right and the QUEUE left, so the five-mode run shows more than
  // one composition. (Left-host beats keep the certified order: the script
  // declares their hostTarget at the left panel, and a flip would strand
  // the point across the frame.)
  if ((mode === 'gate' || mode === 'cap') && (s.hostSlot as string | undefined) !== 'left') {
    const tx = lx; lx = rx; rx = tx;
  }
  const ly = mode === 'stats' ? 445 : Math.min(H * 0.50 - lh / 2 + 10, 700 - lh);
  // REVIEW FIX (U6.2 — THE TWIST DIP): on the gate beat the valuation
  // panel physically DIPS 12px when the VO lands "That is a restriction"
  // (~5.0s beat-local) — the presenter braces the panel's edge as it
  // sinks (the director aims his grip at the same dip). One physical
  // metaphor for the twist, per the market's one-motion-per-beat rule.
  const pull = mode === 'gate'
    ? 12 * easeOutCubic(clamp01((g.beatT - 5000) / 700))
    : 0;
  const e1 = springTo(0, 1, Math.min(Math.max(t - 150, 0), 560), 175, 20);
  ctx.save();
  ctx.translate(lx + lw / 2, ly + lh / 2 + pull);
  ctx.scale(0.94 + 0.06 * e1, 0.94 + 0.06 * e1);
  ctx.translate(-(lx + lw / 2), -(ly + lh / 2 + pull));
  card(ctx, lx, ly, lw, lh, { r: 22 });
  setFont(ctx, 30, 700, FONT_UI);
  ctx.textAlign = 'left';
  ctx.fillStyle = roomInk().ink;
  ctx.fillText('LOAN VALUATION', lx + 44, ly + 64);
  setFontEff(ctx, 30, 400, FONT_UI);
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
  // REVIEW FIX ED-4 (THE VALUATION HEAD BREATHES): the curve's origin dot
  // sat static — the valueLiquidity windows measured 0.0126 mean delta (a
  // parked read at the feed). The head pulses on the run clock (radius
  // 8→10.5, ring breathes) so the panel's mechanism is alive in every hold.
  ctx.arc(lx + 60, ly + lh * 0.62, 8 + 2.5 * (0.5 + 0.5 * Math.sin(g.sceneT / 620)), 0, Math.PI * 2);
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
  setFontEff(ctx, 26, 600, FONT_UI);
  ctx.fillStyle = PALETTE.inkFaint;
  ctx.textAlign = 'left';
  // F14 (audit R4): the axis label clamps INSIDE the panel — at the tall
  // layout it printed on the panel's bottom edge (19:10-21:10).
  const axisY = Math.min(baseY2 + 30, ly + lh - 24);
  ctx.fillText('periodic marks →', lx + 44, axisY);
  registerRect('valuation-axis', lx + 44, axisY - 22, 220, 34, 'content');
  ctx.restore();

  // RIGHT — the redemption queue card (F-04: compressed in stats mode, see left)
  // (rw/rx/ry + the U-04 swap now live above the valuation draw — B6.)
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
    // F38 (V17 review): the 92px pitch put the 7th dot's center ON the
    // panel's right edge (17px of it outside, past the 1810 safe margin).
    // The pitch tightens to 82px so all seven dots sit inside the queue.
    const dx = rx + 84 + i * 82;
    const dy = ry + 180 * qk + Math.sin(t / 900 + i) * 4;
    ctx.globalAlpha = dpp;
    ctx.beginPath();
    ctx.arc(dx, dy, 17, 0, Math.PI * 2);
    ctx.fillStyle = i < 5 ? rgba(PALETTE.gold, 0.85) : rgba(PALETTE.inkSoft, 0.45);
    ctx.fill();
    if (i === 4) {
      // the gate — the 5% cap line. F-B4 (market review): the cap rule and
      // its label sat ~44px under the dots row and read as one merged mass
      // at feed scale. The row spreads (rule 246·qk, label 280·qk) so the
      // dots, the cap and its label are three separate bands.
      ctx.strokeStyle = PALETTE.down;
      ctx.lineWidth = 5;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.moveTo(rx + 60, ry + 246 * qk);
      ctx.lineTo(rx + rw - 60, ry + 246 * qk);
      ctx.stroke();
      ctx.setLineDash([]);
      setFont(ctx, 30, 700, FONT_UI);
      ctx.fillStyle = PALETTE.downVivid;
      ctx.textAlign = 'left';
      ctx.fillText('the quarterly cap', rx + 62, ry + 282 * qk);
    }
  }
  ctx.globalAlpha = 1;
  if (gate) {
    // F-B4: the gate fact rides a plate of its own — a chip, not floating
    // text fused with the cap label above it.
    setFont(ctx, 30, 700, FONT_UI);
    const reqTxt = `${gate.req} requested  →  ${gate.rep} repurchased`;
    const reqW = ctx.measureText(reqTxt).width + 44;
    ctx.fillStyle = rgba(PALETTE.gold, 0.10);
    roundRect(ctx, rx + 30, ry + 310 * qk, Math.max(reqW, rw - 60), 44, 12);
    ctx.fill();
    ctx.fillStyle = PALETTE.goldInk;
    ctx.fillText(reqTxt, rx + 52, ry + 338 * qk);
    // AUDIT-PASS F22 — THE NOTE AT THE LABEL FLOOR: 22px dissolved at the
    // 320px feed twin; 26px is the film's own enforced floor (theme.TYPE_FLOOR).
    // U-REVIEW F2.1: the note WRAPS inside its card now — on the right card
    // it ran past the frame edge (20:30, "…that repurchas[e cap]" sliced).
    setFont(ctx, 30, 400, FONT_UI);
    ctx.fillStyle = PALETTE.inkFaint;
    const noteRoom = rw - 104;
    const noteLines: string[] = [];
    {
      const wordsN = String(gate.note).split(' ');
      let curN = '';
      for (const w of wordsN) {
        const cand = curN ? `${curN} ${w}` : w;
        if (ctx.measureText(cand).width > noteRoom && curN) { noteLines.push(curN); curN = w; }
        else curN = cand;
      }
      if (curN) noteLines.push(curN);
    }
    noteLines.forEach((ln, li) => ctx.fillText(ln, rx + 52, ry + 376 * qk + li * 32));
  }
  ctx.restore();

  // the bridge arrow
  const bp = clamp01((t - 900) / 500);
  if (bp > 0) {
    // FIX (V17 review): the arrow was anchored to the pre-U-09b geometry
    // (W*0.27 / W*0.73): it started 95px INSIDE the left panel and stopped
    // 116px short of the right one — a floating dotted strip touching
    // neither card. It now spans the real gap between the panels (flip-safe
    // — computed from the panel variables, so a host-driven swap keeps it
    // between the two cards) with a gold chevron head.
    const lxr = Math.min(lx, rx) + lw + 26;
    const rxr = Math.max(lx, rx) - 26;
    ctx.save();
    ctx.globalAlpha = bp;
    ctx.strokeStyle = rgba(PALETTE.gold, 0.6);
    ctx.lineWidth = 5;
    ctx.setLineDash([4, 14]);
    ctx.lineDashOffset = -t / 22;
    const ay = H * 0.50;
    ctx.beginPath();
    ctx.moveTo(lxr + (rxr - lxr) * (1 - bp), ay);
    ctx.lineTo(rxr, ay);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(rxr - 12, ay - 9);
    ctx.lineTo(rxr + 2, ay);
    ctx.lineTo(rxr - 12, ay + 9);
    ctx.stroke();
    ctx.restore();
  }

  // the stats mode — the fund's answers
  const stats = s.stats as Array<{ big: string; label: string; tone: string }> | undefined;
  if (mode === 'stats' && stats) {
    // CO-4b/MG-2 (Visual Quality Review round 2 — THE CHIP ROW CLEARS THE
    // PRESENTER): the row centered on the full frame, so its first card
    // started at x 265 while the left-seat presenter's body envelope reached
    // ~298 — the '75%' card's label printed behind his head (verified 20:21).
    // The row now centers inside the FREE band: left/right margins 48/1872,
    // tightened by 44px past the declared host's body envelope, and the card
    // width shrinks to fit that band. Benchmark: no chip/figure overlap at
    // any certified seat (CO-4), one clear focal row (MG-2).
    const slotSideS = (s.hostSlot as string | undefined);
    const hostXs = (s.hostX as number | undefined) ?? null;
    const rigS = slotRig((s.hostRig as number | undefined) ?? 1.4);
    let bandL = 48, bandR = 1872;
    if (hostXs != null && slotSideS === 'left') bandL = hostXs + 110 * rigS + 44;
    if (hostXs != null && slotSideS === 'right') bandR = hostXs - 110 * rigS - 44;
    const n = stats.length;
    const cw = Math.max(300, Math.min(430, ((bandR - bandL) - (n - 1) * 50) / n));
    let rowW = n * cw + (n - 1) * 50;
    let rowX0 = bandL + ((bandR - bandL) - rowW) / 2;
    // REVIEW FIX (F-07 — THE 0.85x CARD RAN OFF THE FRAME): the row fit the
    // free band in DESIGN space, but the beat's camera push (scale >1 about
    // the frame centre) maps a design right edge of 1872 past the rendered
    // frame edge — the third card's border and label were cut by the frame
    // (rendered 20:30). Design-space rows now keep a camera-safe margin:
    // right edge <= W-150 survives the full certified push envelope.
    if (rowX0 + rowW > W - 150) {
      rowX0 = Math.max(48, W - 150 - rowW);
    }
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
        // F38 (V17 review): the stats-mode headline's descenders reached
        // y 200 — 10px INTO the card row at y 190. The row drops to 214,
        // still 26px clear of the panels' top corners.
        x: rowX0 + i * (cw + 50),
        y: 214,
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
  // AUDIT-PASS F12/U06 — THE RUN-CLOCK LAW: the three evidence columns
  // build ONCE per run (g.sceneT); per-beat emphasis keeps the beat clock.
  const { ctx, W, H, t: bt, s } = g;
  const t = g.sceneT;
  void bt;
  const cols = (s.cols as Array<{ big: string; label: string; tag: string; tone: string }>) ?? [];
  headline(g, String(s.title ?? ''), 110, 190);

  // MARKET VISUAL REVIEW B2 (NAME-TRUE COMPOSITION): the "columns" drew
  // as the same floating card row as statCards. They now ARE columns —
  // glass pillars RISING from a drawn baseline (plinth + ticks), values
  // carried in the pillar heads, the caveat tags seated on the plinth.
  // A colonnade, not a card row.
  // A7/U6 (market visual audit — THE LONELY PILLAR): beat 1 shipped ONE
  // pillar and a vast right void. The colonnade now reserves its THREE
  // bays from the first frame — pending answers draw as dashed ghost
  // pillars at 0.35 alpha tagged "measured next", so the composition is
  // a full colonnade that fills in, never a lone column.
  const n = Math.max(3, cols.length);
  // A7 (panel round 2): with three bays the centered colonnade ran INTO the
  // declared slot host's envelope and he parked on the real pillar's
  // caption. The bays now fit the FREE band beside the host (pillars shrink
  // before anything overlaps), or center when no host is declared.
  const slotC = (s.hostSlot as string | undefined) ?? null;
  const hostXc = (s.hostX as number | undefined) ?? (slotC === 'left' ? 230 : 1640);
  const hostRigC = slotRig((s.hostRig as number | undefined) ?? 1.4);
  const zoneL = slotC === 'left' ? hostXc + 110 * hostRigC + 44 : 110;
  const zoneR = slotC === 'right' ? hostXc - 110 * hostRigC - 44 : W - 110;
  const zoneW = zoneR - zoneL;
  // PANEL-FIX R2 (A5 — THE LABEL STILL CUT): at 300px the pillar gave a
  // 244px wrap width — the 58-char citation needed 5 lines, floored at the
  // 30px register it did not fit and fitLines ellipsized the tail. Beats
  // with one or two cards own the zone: their pillars widen to 340px
  // (wrap 284px — the citation fits 4 lines), and the value/label stack
  // re-spaces (value head +120/+174, label from +208, 30px pitch) so four
  // lines end 32px above the plinth — full text, no ellipsis, no crowding.
  const pw = Math.max(220, Math.min(340, zoneW / n - 70));
  const ph = 372; // P5: the taller shaft carries the full wrapped label
  const baseY = H * 0.66;
  const span = n * (pw + 90) - 90;
  // PREMIUM-10 F07c (gate evidence 22:25): the colonnade's lintel band
  // ('col-tags') crossed the right frame edge under the beat camera. The
  // whole colonnade shifts left by the back-projected overflow so band and
  // pillars stay inside the frame at every camera state (position fix —
  // the drawn geometry moves WITH its registered band).
  const bx0Raw = slotC ? zoneL + Math.max(0, (zoneW - span) / 2) : W / 2 - span / 2;
  let bx0 = bx0Raw;
  {
    const camS2 = Math.max(0.2, camState.scale || 1);
    const rightScreen = 960 + (camState.dx || 0) + (bx0Raw - 60 + span + 120 - 960) * camS2;
    const over = rightScreen - 1876;
    if (over > 0) bx0 = bx0Raw - over / camS2;
  }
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
    // U5 (review — THE 65s STAGE HOLD): on beats after the first, the
    // NEWEST pillar re-arrives as a visible event — a slide up from the
    // reserved bay with a settle (the bay converts to the real column).
    // Pure function of (t, beatT) — scrub-safe.
    const baySlide = (i === cols.length - 1 && cols.length > 1)
      ? 1 - easeOutCubic(clamp01((g.beatT - 100) / 500))
      : 0;
    if (baySlide > 0) {
      ctx.save();
      ctx.translate(0, baySlide * 46);
      ctx.globalAlpha *= 1 - baySlide * 0.45;
    }
    const cx = bx0 + pw / 2 + i * (pw + 90);
    const grow = easeOutCubic(clamp01(e));
    // U-5b (Visual Quality Review round 2 — THE FEE PRESS): when the pillar
    // carries a double number ('8.9% vs 6.1%'), the beat's first 1.6 s press
    // the shaft down to the NET register (6.1/8.9 of its height) and spring
    // it back — the fee subtraction becomes a physical event on the data,
    // the report's own contact verb for this scene. Deterministic in beatT.
    const doubleVal = /([\d.]+)% vs ([\d.]+)%/.exec(String(c.big ?? ''));
    let pressP = 0;
    let pressFrac = 1;
    if (i === 0 && doubleVal) {
      const net = Number(doubleVal[2]) / Number(doubleVal[1]);
      pressFrac = Math.max(0.3, Math.min(1, net));
      const pt = clamp01(g.beatT / 700) * (1 - clamp01((g.beatT - 900) / 700));
      pressP = Math.sin(pt * Math.PI); // 0 → 1 → 0 across ~1.6 s
    }
    const colH = ph * grow * (1 - (1 - pressFrac) * pressP * 0.55);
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
    // REVIEW FIX ED-4 (THE COLONNADE BREATHES): the pillar stroke sat at a
    // fixed 0.65 alpha — the returnColumns holds measured 0.0119 mean delta
    // (a parked read). The stroke breathes ±0.12 on a staggered run clock,
    // so the colonnade shimmers at the feed's perception floor in every hold.
    ctx.strokeStyle = rgba(TONE(c.tone).main, 0.58 + 0.12 * (0.5 + 0.5 * Math.sin(g.sceneT / 700 + i * 1.3)));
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
    // the capital — the index badge at the pillar's head (raised with the
    // value: badge bottom 72 clears the value glyph top at ~75)
    ctx.fillStyle = rgba(TONE(c.tone).main, 0.18);
    ctx.beginPath();
    ctx.arc(cx, topY + 46, 26, 0, Math.PI * 2);
    ctx.fill();
    setFont(ctx, 30, 700, FONT_UI);
    ctx.textAlign = 'center';
    ctx.fillStyle = TONE(c.tone).main;
    ctx.fillText(String(i + 1), cx, topY + 38);
    // the big value — carried in the pillar head. PANEL-FIX R2: the value
    // head rises to +120/+174 so the 4-line label below starts at +208 and
    // still bottoms out ~32px above the plinth.
    // REVIEW FIX E5 + UPGRADE U-04 (value contrast): the value used to
    // inherit the badge's tone fill — "9.46%" rendered teal-on-teal
    // (verified 22:09.2). The headline number now draws through the
    // inkOn() contrast guard against the pillar's LOCAL gradient color at
    // the value's height (white ink on the dark mid-shaft; navy fallback
    // if a future tone ships a light shaft).
    setFont(ctx, i === 2 ? 62 : 58, 700, FONT_DISPLAY);
    ctx.fillStyle = inkOn(mixHex(TONE(c.tone).main, TONE(c.tone).soft, 0.45), PALETTE.inkDeep, PALETTE.shadow);
    const bigLines = c.big.length > 10 ? c.big.split(' vs ') : [c.big];
    bigLines.slice(0, 2).forEach((bl, bi) => {
      ctx.fillText(bl, cx, topY + 120 + bi * 54);
    });
    // label — inside the shaft, under the value. UG FIX (audit R3): the
    // label started at a fixed topY+236 while two-line values ("8.9% vs
    // 6.1%") occupy through topY+210 — the 23px label printed ON the "6.1%"
    // glyph bottoms (22:10/22:40). The label now starts BELOW the value
    // block's real extent.
    // UPGRADE-PACK P5 — THE LABEL FITS, NEVER DROPS: the shipped drop-line
    // guard (`if (ly2 > baseY - 16) return`) silently DELETED the wrapped
    // label's tail ("BCRED Class I net ·" with "since inception" gone).
    // PANEL-FIX R2: value head rises to topY+120/+174 and the label starts
    // at topY+208 on a 30px pitch — four wrapped lines end ~32px above the
    // plinth inside the 372px pillar: the full citation fits, no ellipsis.
    setFont(ctx, 30, 400, FONT_UI);
    ctx.fillStyle = PALETTE.inkSoft;
    const labelY0 = topY + 208;
    fitLines(ctx, c.label, pw - 56, 4, 30, 400, FONT_UI, 30).forEach((ln, li) => {
      const ly2 = labelY0 + li * 30;
      if (ly2 > baseY - 12) return;
      ctx.fillText(ln, cx, ly2);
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
    // U06 iteration: this chip is a MEASURED-FIT element — it must be
    // allowed to shrink below the global 30px floor or adjacent chips
    // collide (the floor is for reading text, not for fit-to-pitch chips).
    // MEASURED-FIT floor 22: this chip must be allowed below the 30px floor
    // or adjacent tag chips collide (the floor is for reading text, not for
    // fit-to-pitch chips) — reverted to the measured fit after the setFont
    // conversion widened the chips into each other (panel round 2).
    let tagFs = 28;
    ctx.font = `700 ${tagFs}px ${FONT_UI}`;
    let tagW = ctx.measureText(c.tag.toUpperCase()).width + 44;
    while (tagW > 360 && tagFs > 22) {
      tagFs -= 2;
      ctx.font = `700 ${tagFs}px ${FONT_UI}`;
      tagW = ctx.measureText(c.tag.toUpperCase()).width + 44;
    }
    // F39 (V17 review): the tag travelled with its pillar's own top — a
    // short pillar dropped its tag out of the protected lintel band and
    // under the yielding caption pill. Every tag now pins to ONE lintel
    // row above the colonnade's full height, regardless of pillar height.
    // U2 (V17 panel iterate): the colonnade's tallest pillar breathes —
    // returnColumns was the one frozen scene the pulse pass missed.
    if (colH >= ph * 0.98) {
      sceneIdlePulse(ctx, { x: cx, y: topY + (baseY - topY) / 2 }, pw + 30, baseY - topY + 30, t, 7 + i);
    }
    const tagY = baseY - ph - 58;
    roundRect(ctx, cx - tagW / 2, tagY, tagW, tagFs + 22, (tagFs + 22) / 2);
    ctx.stroke();
    ctx.fillStyle = TONE(c.tone).main;
    ctx.fillText(c.tag.toUpperCase(), cx, tagY + tagFs + 6);
    ctx.restore();
    if (baySlide > 0) ctx.restore();
  });
  // the lintel band is protected content — the caption pill always yields
  // (baseY − ph − 70 clears the tallest pillar's head by ~70px)
  registerRect('col-tags', bx0 - 60, baseY - ph - 70, span + 120, 78, 'content');
  // PART-3 R3 (F-03): the seam payload — the plinth rule re-draws at
  // re-split group starts (the colonnade's visible content event).
  // the reserved bays — AD-4 (Visual Quality Review round 2 — THE BAYS ARE
  // ARCHITECTURE, NOT PLACEHOLDERS): the dashed full-height ghost pillars
  // read as unfinished renders (the panel's 'measured next cycle' boxes read
  // as missing slots — AD-4). The bay keeps its plinth tick and one short
  // plinth-level caption instead: the floor stays honest (three bays, two
  // filled) with no fake column pretending to be data.
  // PREMIUM-10 F13 round-2 (panel: only 2 of 3 columns visible at 22:25 —
  // the bare stub read as missing): the reserved bay renders a REAL muted
  // dashed full-height column (honest architecture, clearly not data) with
  // its plinth stub; ONE 'measured next cycle' caption on the first bay
  // only (the repeated-filler law). gp from t=700ms.
  for (let gi = cols.length; gi < n; gi++) {
    const gp = clamp01((t - 700 - (gi - cols.length) * 240) / 600);
    if (gp <= 0) continue;
    const cx = bx0 + pw / 2 + gi * (pw + 90);
    ctx.save();
    // the dashed ghost column — explicitly not-data architecture
    ctx.globalAlpha = 0.5 * gp;
    ctx.strokeStyle = rgba(PALETTE.inkSoft, 0.5);
    ctx.lineWidth = 2.5;
    ctx.setLineDash([10, 12]);
    roundRect(ctx, cx - pw / 2, baseY - ph, pw, ph, 12);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 0.8 * gp;
    ctx.fillStyle = rgba(PALETTE.inkSoft, 0.22);
    roundRect(ctx, cx - pw / 2, baseY - 26, pw, 26, 10);
    ctx.fill();
    if (gi === cols.length) {
      setFont(ctx, 26, 600, FONT_UI);
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.inkFaint;
      ctx.fillText('measured next cycle', cx, baseY - 44);
    }
    ctx.restore();
  }
  // MG-1 (Visual Quality Review round 2 — THE SCALE IS DECLARED): the three
  // pillars are an evidence register, not a bar chart — the numbers measure
  // different bases (manager-reported net·gross, an index gross-of-fees, an
  // academic abnormal-return), so equal-height pillars are the honest form
  // and height carries NO quantity. The measure note under the baseline
  // states that, so no viewer reads the colonnade as a value chart that
  // 'contradicts its own numbers'.
  {
    const mp = clamp01((t - 900) / 500);
    if (mp > 0) {
      ctx.save();
      ctx.globalAlpha = 0.75 * mp;
      setFont(ctx, 26, 600, FONT_UI);
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.inkFaint;
      // PREMIUM-10 F07c (owner report — THE CLIPPED FOOTER): the note was
      // centered on the colonnade's mid and ran past the right frame edge
      // at the scene's camera states (verified 22:25). The center now
      // clamps so the measured line stays inside [40, 1880] at any camera.
      const note = 'evidence register — pillar height is not a scale · the values are as reported';
      const noteW = ctx.measureText(note).width;
      const noteCx = Math.max(noteW / 2 + 40, Math.min(1880 - noteW / 2, bx0 + span / 2));
      ctx.fillText(note, noteCx, baseY + 44);
      ctx.restore();
      declareOnScreenHeadline('evidence register — height is not a scale');
    }
  }
  seamRule(g, bx0 - 50, baseY + 30, span + 100, cols[0]?.big ?? '');
}

// ── STAT VERSUS — the before/after split the host walks through ─────────────
// REVIEW U6.3 (THE LATE-FILM VOCABULARY): chapters 5-11 rotated the same
// four stagings; two statCards beats convert to a BEFORE/AFTER split where
// the presenter stands IN the comparison — he grips the first number, then
// physically WALKS the center lane to brace the second (the market rule:
// a character moving through the frame beats a third identical card row).
// Benchmarks: character-to-scene contact on every data moment; a visible
// mid-beat pattern break (the cross) inside beats that ran one static row.

export function statVersusScene(g: SceneCtx): void {
  bg(g, 'neutral');
  const { ctx, W, H, t, s } = g;
  const d = Math.max(1, g.d);
  const cards = (s.cards as Array<{ big: string; label: string; tone: string }>) ?? [];
  const left = cards[0] ?? { big: '—', label: '', tone: 'gold' };
  const right = cards[1] ?? { big: '—', label: '', tone: 'up' };
  headline(g, String(s.title ?? s.kicker ?? ''), 110, 190);

  // the two panels + the walk lane (820..1100 — the host's own corridor)
  const pw = 690, ph = 330, py = H * 0.335;
  const lx = 130, rx2 = W - 130 - pw;
  // REVIEW FIX E4 (half-built comparison): the second panel + the presenter's
  // walk were keyed to 42% of the BEAT — 8.4s of one-panel "versus" on a 20s
  // beat. The cross now lands within the first 3s, inside the market's
  // 2.5-4s event bar.
  const crossAt = Math.min(d * 0.42, 3000);
  const WALK_MS = 950;
  // U-REVIEW F3.1 (THE PHYSICAL ARGUMENT): the shipped seats (895/1025)
  // floated the presenter mid-corridor, gesturing at neither card. The
  // seats now hug the panels — he grips the LEFT card's edge, crosses to
  // grip the RIGHT card's edge (the existing fist contact verbs), so the
  // versus reads as a body leaning between two claims.
  const xA = Math.min(lx + pw + 82, 920), xB = Math.max(rx2 - 104, 1020);
  const groundY = 756;
  const rigF = 1.5;

  const drawPanel = (x: number, c: { big: string; label: string; tone: string }, atMs: number, side: 'L' | 'R'): void => {
    const e = springTo(0, 1, Math.min(Math.max(t - atMs, 0), 560), 175, 20);
    if (e <= 0.01) return;
    ctx.save();
    ctx.translate(x + pw / 2, py + ph / 2);
    ctx.scale(0.94 + 0.06 * e, 0.94 + 0.06 * e);
    ctx.translate(-(x + pw / 2), -(py + ph / 2));
    card(ctx, x, py, pw, ph, { r: 24 });
    // the tone rule + big value + label — the film's own stat-card grammar
    ctx.fillStyle = rgba(TONE(c.tone).main, 0.9);
    roundRect(ctx, x + 44, py + 54, 64, 7, 3.5);
    ctx.fill();
    setFont(ctx, 96, 700, FONT_DISPLAY);
    ctx.textAlign = 'left';
    ctx.fillStyle = TONE(c.tone).main;
    ctx.fillText(String(c.big), x + 44, py + 190);
    setFont(ctx, 30, 600, FONT_UI);
    ctx.fillStyle = roomInk().inkSoft;
    const labelLines = fitLines(ctx, String(c.label), pw - 88, 2, 30, 600, FONT_UI, 40);
    labelLines.forEach((ln, li) => ctx.fillText(ln, x + 44, py + 246 + li * 40));
    // the grip edge marker — a 6px gold spine on the edge the host holds
    ctx.fillStyle = rgba(PALETTE.gold, 0.85);
    roundRect(ctx, side === 'L' ? x + pw - 8 : x, py + 90, 8, 150, 4);
    ctx.fill();
    ctx.restore();
  };
  drawPanel(lx, left, 150, 'L');
  drawPanel(rx2, right, crossAt + 550, 'R');

  // the presenter — grips panel A, CROSSES the lane, braces panel B
  const hp = clamp01(t / 500);
  const walking2 = t >= crossAt && t < crossAt + WALK_MS;
  const phaseB = t >= crossAt + WALK_MS;
  const cross = walking2 ? walkIn(t - crossAt, xA, xB, WALK_MS,
    Stickman.poseAt(Math.max(0, t - crossAt), { gesture: 'idle', speaking: false, seed: 44 }),
    rigF, 44) : null;
  const hostX = walking2 ? cross!.x : phaseB ? xB : xA;
  const hostPose = walking2
    ? cross!.pose
    : Stickman.poseAt(Math.max(0, t), { gesture: 'close', speaking: true, seed: 44 });
  const look = walking2 ? 0.35 : phaseB ? 0.45 : -0.45;
  const flip = !walking2 && !phaseB;
  const contact = walking2 || !hp
    ? undefined
    : phaseB
      ? { x: rx2 - 6, y: py + 165, hand: 'fist' as const }
      : { x: lx + pw + 6, y: py + 165, hand: 'fist' as const };
  drawStickmanV2(ctx, hostX, groundY, rigF, t, {
    pose: hostPose,
    alpha: hp > 0 ? Math.max(0.85, hp) : 0,
    look,
    gazeY: 0.05,
    shadow: 0.85,
    hostBody: true,
    parallax: false,
    walkPhase: walking2 ? cross!.phase : undefined,
    // U01 (review — THE MUTE CAST): the versus presenter speaks.
    talk: g.speaking ? talkAt(g.beatT, g.wordTimes) : 0,
    wordTimes: g.wordTimes,
    wordTexts: g.wordTexts,
    beatT: g.beatT,
    ...(contact ? { contact } : {}),
  }, 44);
  declareHostContact('statversus-grip');

  // the caption — the beat's own tension line, camera-safe band
  // UPGRADE-PACK P3 — THE HOST-AWARE CAPTION: the centered line crossed the
  // planted presenter's legs and ground shadow (he stands ON the caption
  // line at both cross seats). The line now measures itself against the
  // host's envelope: when the centered seat would plate him, it shifts to
  // the open side of the frame and clamps inside the safe margin.
  const cp = clamp01((t - 900) / 500);
  if (cp > 0 && s.caption) {
    ctx.save();
    ctx.globalAlpha = cp;
    setFont(ctx, 28, 600, FONT_UI);
    const capTxt = String(s.caption);
    const capW3 = ctx.measureText(capTxt).width;
    const capY3 = captionSafeY(H * 0.82, 28);
    const hostHalfEnv = 110 * rigF + 30;
    let capX3 = W / 2;
    if (Math.abs(hostX - W / 2) < hostHalfEnv + capW3 / 2) {
      const sideCenter = hostX < W / 2
        ? hostX + hostHalfEnv + capW3 / 2 + 40
        : hostX - hostHalfEnv - capW3 / 2 - 40;
      capX3 = Math.max(90 + capW3 / 2, Math.min(W - 90 - capW3 / 2, sideCenter));
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.fillText(capTxt, capX3, capY3);
    ctx.restore();
  }
}

// ── THE CHECKLIST — five questions, saveable ─────────────────────────────────

/**
 * F-B7 — the checklist's own five questions (verbatim from the script-data
 * beats). The reserved rows render the question they reserve — a ghost row
 * is a promise of CONTENT, never a blank slot.
 */
const CHECKLIST_QUESTIONS = [
  'how much of the income is cash?',
  'what protects me before the cash runs out?',
  'what do I have a claim on?',
  'what happens at maturity?',
  'what happens if I need my capital back?',
];

export function checklistScene(g: SceneCtx): void {
  bg(g, 'gold');
  const { ctx, W, H, t, s } = g;
  const items = (s.items as string[]) ?? [];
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
  // PREMIUM-10 NEW-1 (round-4 — THE INSET COLUMN): the 1240px card leaves
  // no side room in the frame, so the worked example becomes an inset
  // COLUMN of the card itself (left column, x cx+20..cx+400) and the
  // question rows shift right by 412 — the card reads as two designed
  // columns (evidence | questions) with zero occlusion at any camera.
  const panelShown = items.length >= 1;
  const panelInset = panelShown ? 412 : 0;
  // U-09c (audit F-08, checklist strip 1450-1455s): the side flip between
  // beats was a HARD restage — the card teleported mid-sentence (the
  // glitch read). The flip now GLIDES: sideShift eases in over 240ms at
  // each beat start, so the card travels to its new framing as a designed
  // move. (The residual size reset at 12s-cap seams is the director's cap
  // machinery — out of this scene's scope; the glide removes the teleport.)
  const sideShift = ((s.side as string) === 'right' ? 170 : (s.side as string) === 'left' ? -170 : 0)
    * easeOutCubic(clamp01(g.beatT / 240));
  const cx = W / 2 - cw / 2 + sideShift, cy = Math.min(H * 0.545 - ch / 2 + 20, 780 - ch);
  const e = springTo(0, 1, Math.min(Math.max(t - 120, 0), 620), 170, 21);
  ctx.save();
  ctx.translate(cx + cw / 2, cy + ch / 2);
  ctx.scale(0.95 + 0.05 * e, 0.95 + 0.05 * e);
  ctx.translate(-(cx + cw / 2), -(cy + ch / 2));
  card(ctx, cx, cy, cw, ch, { r: 26, glow: rgba(PALETTE.gold, 0.22) });
  // the header — F-B7: the card header repeated the watermark's channel
  // name in the same top band. The header now reads as the card's own title.
  setFont(ctx, 28, 700, FONT_UI);
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.goldInk;
  // PREMIUM-10 NEW-1: the title rides the questions column (the inset
  // evidence panel owns the card's left column below the header band).
  ctx.fillText('THE FIVE QUESTIONS', cx + 64 + panelInset, cy + 70);
  // AN-2 (Visual Quality Review round 2 — THE ANSWERED COUNT): the 89-second
  // recap held one card with per-question ticks but no visible score — the
  // viewer never saw the checklist ADVANCE. A gold progress pill in the
  // header's right end reads 'N/5 answered' (the newest question's box waits
  // unticked by design, so N = items shown minus the open one), and the pill
  // ticks up with each beat — the recap carries its own scoreboard. 28px,
  // inside the card, clear of the checkbox column (cbx at cw-110/236).
  {
    // REVIEW FIX (QC-2 — SCOREBOARD MUST MATCH THE BOXES): the pill used
    // items.length-1 while the tick marks below draw from the staggered
    // per-item progress — mid-beat the pill read '2/5' while three boxes
    // were visibly checked (rendered 24:45). The pill now counts boxes the
    // SAME formulas draw: a box is answered when its check progress >= 0.5.
    // Pure function of t — scrub-safe.
    const ticked = items.reduce((n, _it, i) => {
      const ip = stagger(t, i, 260, 480, 400);
      if (ip <= 0) return n;
      const newestPop = i === items.length - 1 && ip > 0.82 ? clamp01((ip - 0.82) / 0.18) : 0;
      const check = i < items.length - 1 ? clamp01(ip * 1.3 - 0.3) : newestPop;
      return n + (check >= 0.5 ? 1 : 0);
    }, 0);
    const answered = ticked;
    const label = `${answered}/5 answered`;
    setFont(ctx, 26, 700, FONT_UI);
    const pillW = Math.max(150, ctx.measureText(label).width + 44);
    const pillX = cx + cw - 64 - pillW;
    ctx.fillStyle = rgba(PALETTE.gold, 0.14);
    roundRect(ctx, pillX, cy + 38, pillW, 42, 21);
    ctx.fill();
    ctx.strokeStyle = rgba(PALETTE.gold, 0.55);
    ctx.lineWidth = 1.5;
    roundRect(ctx, pillX, cy + 38, pillW, 42, 21);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.goldInk;
    ctx.fillText(label, pillX + pillW / 2, cy + 66);
    registerRect('c11-progress', pillX, cy + 38, pillW, 42, 'content');
  }
  ctx.strokeStyle = rgba(PALETTE.gold, 0.5);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx + 64, cy + 92);
  ctx.lineTo(cx + cw - 64, cy + 92);
  ctx.stroke();
  // the items
  // REVIEW FIX (QC-1): the "N/5 answered" pill block above leaves
  // textAlign === 'center', so every question row printed CENTERED on its
  // cx+128 anchor — long questions extended LEFT over the numeral column
  // (rendered: numerals 1-5 sitting mid-word, 24:15-25:30; rows clipped
  // past the frame's left edge when the card sat at its left slot).
  // Both loops below now draw LEFT-aligned.
  ctx.textAlign = 'left';
  items.forEach((item, i) => {
    const ip = stagger(t, i, 260, 480, 400);
    if (ip <= 0) return;
    const iy = cy + 136 + i * 78;
    const qx = cx + panelInset;
    ctx.save();
    ctx.globalAlpha = ip;
    // the gold numeral
    setFont(ctx, 44, 700, FONT_DISPLAY);
    ctx.fillStyle = PALETTE.goldDisplay;
    ctx.fillText(String(i + 1), qx + 64, iy);
    // F-SB-3 (review round 1 — THE 89-SECOND CARD): the recap staged by
    // stagger alone — no per-question event. The question being asked NOW
    // (the newest row) carries a gold ring on its numeral that breathes
    // with the motion-floor reveal fraction (U-1 consumer), so every
    // question lands as its own visible event across the long card.
    if (i === items.length - 1) {
      const ringP = clamp01((g.revealFrac ?? 1));
      ctx.save();
      ctx.globalAlpha = ip * (0.40 + 0.20 * Math.sin(g.t / 700));
      ctx.strokeStyle = rgba(PALETTE.gold, 0.85);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(qx + 42, iy - 12, 24 + 3 * ringP, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    // the question
    setFont(ctx, 30, 600, FONT_UI);
    ctx.fillStyle = roomInk().ink;
    ctx.fillText(item, qx + 128, iy);
    // the checkbox — U-10: items BEFORE the current one show the gold
    // check; the current item's box stays empty until the next beat
    // (the newest question is the one being asked NOW).
    // F-A6: a right-slot presenter stands inside the card's right edge at
    // the 1.93+ presence rig — the checkbox column steps left of his reach
    // so the forearm never plates a box.
    const cbx = cx + cw - ((s.hostSlot === 'right') ? 236 : 110);
    ctx.strokeStyle = rgba(PALETTE.inkSoft, 0.5);
    ctx.lineWidth = 3;
    roundRect(ctx, cbx - 22, iy - 34, 44, 44, 10);
    ctx.stroke();
    // U-04 (F-09): the NEWEST item's box pops its gold check in the beat's
    // last 18% — the checklist visibly advances into the next beat instead
    // of holding one state for ~7s (the retention-pacing delta).
    const newestPop = i === items.length - 1 && ip > 0.82 ? clamp01((ip - 0.82) / 0.18) : 0;
    const check = i < items.length - 1 ? clamp01(ip * 1.3 - 0.3) : newestPop;
    if (check > 0) {
      if (newestPop > 0 && check >= newestPop) {
        // the one-beat gold ring on the newest box (the handoff event)
        const hr = 1 - newestPop;
        ctx.strokeStyle = rgba(PALETTE.gold, 0.85 * hr);
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(cbx, iy - 12, 34 + 18 * (1 - hr), 0, Math.PI * 2);
        ctx.stroke();
      }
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
  // PART-3 R2 (F-20): the reserved rows — F-B7 (market review): a ghost row
  // shipped as a numeral + dashed hairline + empty box — a blank slot on a
  // card the beat fills for ~80s. Each reserved row now renders the
  // QUESTION it reserves at the faint register (real text, real checkbox),
  // so the intro reads as a five-question checklist filling in, and the
  // intro beat (items: []) carries all five questions as unticked stubs
  // instead of an empty plate.
  for (let gi = items.length; gi < 5; gi++) {
    const iy = cy + 136 + gi * 78;
    const qx = cx + panelInset;
    ctx.save();
    ctx.globalAlpha = 0.52;
    ctx.textAlign = 'left'; // REVIEW FIX (QC-1): see the items loop above
    setFont(ctx, 44, 700, FONT_DISPLAY);
    ctx.fillStyle = PALETTE.inkFaint;
    ctx.fillText(String(gi + 1), qx + 64, iy);
    // the reserved question — the row's own content at the faint register
    setFont(ctx, 30, 600, FONT_UI);
    ctx.fillStyle = rgba(roomInk().ink, 0.55);
    ctx.fillText(CHECKLIST_QUESTIONS[gi] ?? '', qx + 128, iy);
    ctx.strokeStyle = rgba(PALETTE.inkSoft, 0.45);
    ctx.lineWidth = 3;
    roundRect(ctx, cx + cw - ((s.hostSlot === 'right') ? 236 : 110), iy - 34, 44, 44, 10);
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
    // A6 (market visual audit — THE TOP-CLIPPED PANEL): the design-space
    // anchor reintroduced a top-edge clip under the beat's push camera
    // (the panel's header tab cut at y=0 on the c4 question). The anchor
    // now clamps in DESIGN space to whatever y maps to screen 96 under the
    // live transform, and the plate compresses (its compact mode) rather
    // than clipping — the same "shrink, never crop" law the captions obey.
    const camM = ctx.getTransform();
    const minYDesign = (96 - camM.f) / (camM.a || 1);
    // F-B7 (market review — THE PANEL PLATED THE HEADER): the worked
    // example anchored to the card's LEFT half, up in the headline's own
    // band — the evidence chip printed over the header zone. It now anchors
    // to the card's RIGHT edge (clear of the left-seated headline), with a
    // 100px design-space floor below the top chrome.
    // U-REVIEW F9.3: the panel anchored at the card's RIGHT edge — the same
    // lane a right-staged host occupies, so the evidence chip printed on the
    // presenter's head at 25:30. It now anchors on the side OPPOSITE the
    // host (right host → panel left of the card, left host → panel right),
    // clamped inside the safe frame.
    const hostIsRight = ((s.hostSlot as string) === 'right');
    // PREMIUM-10 NEW-1 (round-4): the panel seats INSIDE the card's left
    // column (cx+20..cx+400, below the header band, right of nothing) —
    // the question rows shifted right by panelInset make room. The card's
    // own design space guarantees the panel can never plate the header or
    // the rows, at any camera state.
    const panelW = 380;
    const panelX = cx + 20;
    // INDEPENDENT-AUDIT FIX (F-31 — THE PANEL ATE THE CARD): the panel's
    // grown body (neededH up to ~236 for a 3-row example) extended past the
    // fixed y+194 budget onto the card's top edge (the "8%" row printed on
    // the checklist header). The panel now reserves a 12px design gap above
    // the card and is capped at 224px tall — the compact type path fits
    // three rows in that budget, so the plate never touches the card.
    // U-REVIEW F9.3 note: the shipped head-room (cy-236 / bottom cy-12)
    // let the panel's chip collide with the card header on the five-mode
    // beat — the bottom now holds 36px clear of the card's top edge.
    // PREMIUM-10 F02 + NEW-1: the inset seat starts under the card's
    // header band (cy+64) with the card's own body as its height budget —
    // no watermark interaction (the panel never rises above cy+64) and no
    // header/row occlusion (the rows shifted right).
    const panelY = cy + 64;
    const panelH = Math.max(140, Math.min(300, ch - 128 - 36));
    // U5 (review — THE 89s STAGE HOLD): the worked example SWAPS with a
    // directional slide per question (each new question is a new framing),
    // and the card header gains the film's own 5-cell progress strip —
    // filled = answered. The checklist visibly advances every beat.
    {
      const qDir = ((s.side as string) === 'right') ? -1 : 1;
      const slide = (1 - easeOutCubic(clamp01((g.beatT - 150) / 500))) * 60 * qDir;
      ctx.save();
      ctx.translate(slide, 0);
      ctx.globalAlpha = 1 - (1 - easeOutCubic(clamp01((g.beatT - 150) / 500))) * 0.35;
      drawWorkedExample(g, panelX, panelY, panelW, panelH, items.length - 1);
      ctx.restore();
    }
    // the answered-progress strip — five cells in the header band, RIGHT
    // side (F19 iteration: the first placement at cy+100 overlapped the
    // row-1 numeral's glyph top; the header band right side is clear of
    // the left-aligned header text and of the items).
    {
      const cells = 5;
      const filled = items.length;
      const stripW = cells * 46 - 8;
      const stripX = cx + cw - 64 - stripW, stripY = cy + 62;
      for (let i = 0; i < cells; i++) {
        ctx.fillStyle = i < filled ? PALETTE.gold : rgba('#FFFFFF', 0.18);
        roundRect(ctx, stripX + i * 46, stripY, 38, 8, 4);
        ctx.fill();
      }
    }
  }

  if (items.length === 0) {
    const pp = clamp01((t - 700) / 500);
    if (pp > 0) {
      ctx.save();
      ctx.globalAlpha = pp;
      setFont(ctx, 34, 600, FONT_UI);
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.inkSoft;
      // A7/U6: the promise moves INSIDE the card (above the caption zone —
      // at cy+ch+90 the karaoke pill plated it every intro frame).
      ctx.fillText('five questions — one page — save it', W / 2, cy + ch - 24);
      ctx.restore();
    }
  }
  // PART-3 R3 (F-03): the seam payload — the card breathes a gold ring at
  // re-split group starts (a content event in the 89s checklist run).
  seamPulse(g, cx + cw / 2, cy + ch / 2, 220);
}
