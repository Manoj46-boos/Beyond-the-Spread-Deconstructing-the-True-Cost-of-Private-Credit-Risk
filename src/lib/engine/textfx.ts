import { chapterAccent, drawK3D } from './effects';
/**
 * On-screen text system: karaoke captions synced to word timings,
 * chapter transition cards, corner watermark, thin gold progress bar.
 */

import { clamp01, easeInOutSine, easeOutCubic, easeOutQuad, springTo } from './easing';
import { PALETTE, FONT_UI, FONT_DISPLAY, rgba, roundRect, setFont, TYPE_FLOOR, mixHex } from './theme';
import { Stickman, walkIn } from './stickman';
import { drawStickmanV2 } from './stickman-v2';
import { registerPill, registerFixed, guardYieldFixed, guardYieldContent, guardCamera } from './collision';
import { captionDuplicatesHeadline, wordInHeadline } from './scene-context';
// PHASE 4 (FEED THUMB-STOP): the chapter divider joins the stage system.
import { drawStageWorld } from './stage';

export interface CaptionWord {
  t: number; // ms, absolute timeline time
  d: number;
  w: string;
}

export interface CaptionLine {
  start: number; // ms absolute
  end: number;
  words: CaptionWord[];
}

export interface CaptionStyle {
  mode: 'karaoke' | 'simple' | 'off';
  /** Optional baseline Y (design px) for the pill bottom edge. Defaults to
   *  H-128 — the Shorts 9:16 pipeline passes a higher baseY so the caption
   *  clears the YouTube Shorts overlay zone. (v3, panel P2-1) */
  baseY?: number;
  /** v9 (report P0-2): cap the pill at ONE row on host scenes, where the
   *  host figure lives in the lower third — a 2-row pill's top edge rises
   *  to y≈796 and plates the host's feet (defect D-02). Default 2. */
  maxRows?: number;
  /** v9 (report P0-7): words per sliding window (default 8; host scenes
   *  pass 6 so the single row fits the pill width cap). */
  maxWords?: number;
  /** PREMIUM-10 F05: seat the pill at the left margin instead of frame
   *  center — hero-rig scenes (the cold open's rig-2.55 banker) have a
   *  body envelope the centered 1144px two-row pill cannot yield out of
   *  (±600px search + vertical escape all blocked, verified by the gate). */
  seatLeft?: boolean;
  /** PHASE-0 (§7-D2): opt-in caption-vs-headline dedup. Only the 16:9
   *  drawFrame path sets it — the Shorts pipeline calls drawCaptions
   *  directly with its own vertical composition and its captions must
   *  stay ALWAYS-ON (feed viewers watch muted), so it never opts in and
   *  never inherits a 16:9 headline declaration. */
  dedup?: boolean;
  /** AUDIT-PASS F26 — THE SOUND-OFF FLOOR: when set, a majority-duplicate
   *  window never fully stands down — the pill draws at half alpha with the
   *  duplicated words dimmed (statement beats: the serif IS the sentence,
   *  and the market's muted-feed viewer must keep a readable line). */
  dedupFloor?: boolean;
}

/**
 * Draw the active caption. Returns nothing; safely no-ops when inactive.
 *
 * v9 (report P0-7 + D-06): the window is now WORD-CAPPED (8 words; 6 on
 * host scenes) and breaks rows on CLAUSE boundaries instead of slicing by
 * pixel width — the old 2-row-then-drop window silently ate the tail of
 * long sentences ("because most of the…" read as a render bug on 5 of 6
 * audited Shorts frames). A window that starts mid-sentence carries the
 * designed continuation mark (P0-6) so continuation reads as karaoke
 * windowing, never as a truncated render — and a width-dropped tail
 * still announces itself ("never drop clause tails").
 */
/* PHASE 2 (100-Judge audit §6 — CAPTION ARROW RETIREMENT): the P0-6
 * drawn chevron pair (« ») is RETIRED. The re-review panel twice read the
 * marks as media-player chrome ("a seek bar"); the karaoke underline plus
 * the window's karaoke sweep alone carry continuation. The window-fit
 * math below keeps its MARK_W reservation point (now zero) so the
 * continuation logic itself is untouched — only the chrome is gone. */

export function drawCaptions(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  tMs: number,
  lines: CaptionLine[],
  style: CaptionStyle
): void {
  if (style.mode === 'off' || !lines.length) return;
  let active: CaptionLine | null = null;
  for (const l of lines) {
    if (tMs >= l.start - 120 && tMs <= l.end + 260) active = l;
  }
  if (!active) return;

  const words = active.words;
  const maxRows = Math.max(1, Math.min(2, style.maxRows ?? 2));
  const maxWords = Math.max(3, style.maxWords ?? 8);
  // v8: 40→46px, 600→700 weight. The vision panel measured the caption as
  // the smallest reading text on a phone in landscape — the majority view
  // for finance explainers. 46px/1080 = 4.26% of frame height, inside
  // YouTube's own caption register; the extra weight survives the platform
  // transcode at 480p.
  const fontSize = 46;
  const maxW = Math.min(W - 460, W * 0.66); // hard cap: 66% of frame
  setFont(ctx, fontSize, 700, FONT_UI);
  const spaceW = ctx.measureText(' ').width;

  // spoken position
  let lastSpoken = -1;
  for (let i = 0; i < words.length; i++) {
    if (tMs >= words[i].t) lastSpoken = i;
  }

  // ── v9 window: word-capped, sliding, 2 words of spoken context back ──
  const len = words.length;
  let winStart = len <= maxWords ? 0 : Math.max(0, Math.min(lastSpoken - 2, len - maxWords));
  let winEnd = Math.min(len, winStart + maxWords);
  // never strand a fully-spoken window behind (early window keeps moving)
  if (lastSpoken >= 0 && winEnd <= lastSpoken) {
    winStart = Math.max(0, lastSpoken - 1);
    winEnd = Math.min(len, winStart + maxWords);
  }
  const continued = winStart > 0;
  // P0-6 (audit Table 2 — "kill the truncation read"): the ellipsis
  // CHARACTER is gone — three panels read it as "caption cut mid-sentence
  // looks like a rendering bug". Continuation now announces itself with
  // the DESIGNED mark (drawContMark above): drawn chevrons, brand-quiet —
  // a deliberate device, not a font truncating a string.
  const MARK_W = 0; // PHASE 2: the arrow reserve retires with the arrows
  const ellW = continued ? MARK_W : 0;
  // trails starts from the window math and is RE-AFFIRMED after any
  // display-side tail drop below ("never drop clause tails"): a clause
  // tail that goes unrendered for width still announces continuation.
  let trails = winEnd < len;
  let trlW = trails ? MARK_W : 0;
  let winWords = words.slice(winStart, winEnd);

  const measure = (ws: CaptionWord[]): number =>
    ws.reduce((n, wd) => n + ctx.measureText(wd.w).width + spaceW, 0) - (ws.length ? spaceW : 0);

  // ── rows: break on clause boundaries near the width midpoint ──
  let rows: CaptionWord[][] = [];
  if (maxRows === 1) {
    // host scenes: one row — keep the spoken words, drop unspoken overflow
    while (winWords.length && measure(winWords) + ellW + trlW > maxW && winWords.length > Math.min(3, lastSpoken - winStart + 1)) {
      winWords = winWords.slice(0, -1);
    }
    // P0-6 ("never drop clause tails"): words dropped for width still
    // announce continuation — a vanished tail with no mark is the
    // rendering-bug read the audit flagged.
    if (winWords.length < winEnd - winStart) trails = true;
    if (winWords.length) rows = [winWords];
  } else {
    const total = measure(winWords);
    if (total + ellW + trlW <= maxW) {
      rows = [winWords];
    } else {
      // candidate breaks: after clause-ending punctuation
      const breaks: number[] = [];
      winWords.forEach((wd, i) => {
        if (i < winWords.length - 1 && /[,;:.!?—–”)%]$/.test(wd.w)) breaks.push(i + 1);
      });
      let best = -1;
      let bestScore = Infinity;
      for (const b of breaks) {
        const head = winWords.slice(0, b);
        const tail = winWords.slice(b);
        // U9 (audit R4 — NO ORPHAN ROWS): a 2-row split with a single word
        // on one row ("debt," 2:40, "yield." 1:00, "methods," 23:10) reads
        // as a glitch. Both clause rows keep >= 2 words; a 1-word remainder
        // is handled by the fallback's rebalance instead.
        if (head.length < 2 || tail.length < 2) continue;
        const w1 = measure(head);
        const w2 = total - w1 - spaceW;
        // PANEL-10: row 1 of a 2-row split never carries the trailing mark
        // (it continues INSIDE the same pill), so only row 0's ellW counts
        // in the break fit; row 1 needs room for its own trlW.
        if (w1 + ellW <= maxW && w2 + trlW <= maxW) {
          const score = Math.abs(w1 - total / 2);
          if (score < bestScore) { bestScore = score; best = b; }
        }
      }
      if (best > 0) {
        rows = [winWords.slice(0, best), winWords.slice(best)];
        // F-16 (verdict report — NO DANGLING ROWS): a clause split that
        // leaves a sub-3-word tail ("so the", 10:30) reads as truncation.
        // Pull one word down from row 0 when BOTH rows still fit.
        if (rows[1].length < 3 && rows[0].length > 3) {
          const moved = rows[0][rows[0].length - 1];
          if (measure(rows[0].slice(0, -1)) + ellW <= maxW
            && measure([moved, ...rows[1]]) + trlW <= maxW) {
            rows = [rows[0].slice(0, -1), [moved, ...rows[1]]];
          }
        }
      } else {
        // width fallback (the v2 greedy break, now with a graceful tail drop)
        const r0: CaptionWord[] = [];
        const r1: CaptionWord[] = [];
        let rw = ellW;
        let cur = 0;
        let placed = 0; // P0-6: words actually placed (vs silently lost)
        for (const wd of winWords) {
          const ww = ctx.measureText(wd.w).width;
          if (rw + ww > maxW && (cur === 0 ? r0.length : r1.length) > 0) {
            if (cur === 1) break;
            cur = 1;
          }
          (cur === 0 ? r0 : r1).push(wd);
          placed++;
          rw = (cur === 0 ? measure(r0) : measure(r1)) + (cur === 0 ? ellW : 0);
        }
        // P0-6 ("never drop clause tails"): if the greedy break ran out of
        // room, the unplaced tail still announces continuation.
        if (placed < winWords.length) trails = true;
        rows = [r0, r1].filter((r) => r.length);
        // U9: rebalance a lone tail word — absorb it into row 0 when it
        // fits, otherwise pull row 0's last word down so both rows carry
        // real content. The orphan print is never the chosen layout.
        if (rows.length === 2 && rows[1].length === 1 && rows[0].length > 1) {
          if (measure(rows[0]) + spaceW + measure(rows[1]) + ellW <= maxW) {
            rows = [rows[0].concat(rows[1])];
          } else if (rows[0].length > 2) {
            const moved = rows[0].pop()!;
            rows[1].unshift(moved);
          }
        }
      }
    }
  }
  if (!rows.length) return;
  // P0-6: trlW final — the mark may have been earned by a tail drop after
  // the initial fit; the pill's width accounts for it here.
  trlW = trails ? MARK_W : 0;

  // PHASE-0 (panel report §7-D2 — the caption-vs-headline dedup): when the
  // on-screen headline (declared by the scene drawer this same frame)
  // already carries the words this window is about to print, the pill
  // STANDS DOWN. Duplicated copy was flagged in every host-scene audit as
  // the "AI template" tell; the serif headline is the premium element and
  // the caption returns the moment the narration moves past it. Pure
  // function of (tMs, declared text) — scrub-safe, no timing change.
  // Gated behind style.dedup: only the 16:9 path opts in (see CaptionStyle).
  //
  // U-07 (audit F-09 — THE WHOLE-SENTENCE STAND-DOWN): the binary dedup
  // suppressed entire caption windows that merely OVERLAPPED the headline —
  // on statement beats the pill vanished for whole sentences while the VO
  // ran (pixel-verified: no pill at c4-question gt 1.2-2.1s), so sound-off
  // viewers lost the sentence entirely and the sparse statement frames
  // lost their bottom band. Now: a MAJORITY overlap (the sentence IS the
  // headline) still stands the pill down; a minority overlap (>=2 duplicate
  // words) keeps the pill and dims only those words to 0.35 — the narration
  // stays readable, the duplicated words stop competing with the serif.
  let dimWords: Set<string> | null = null;
  let dedupDim = 1;
  if (style.dedup) {
    const rowWords = rows.flat().map((wd) => wd.w);
    if (captionDuplicatesHeadline(rowWords)) {
      // AUDIT-PASS F26: statement frames keep a half-alpha pill (the floor);
      // every other frame keeps the shipped full stand-down. The words keep
      // their normal in-pill weight — the floor dims the PLATE, not the
      // letters (dimming both stacked to 0.25 effective alpha).
      if (!style.dedupFloor) return;
      dedupDim = 0.5;
    } else {
      const dups = rowWords.filter((w) => wordInHeadline(w));
      if (dups.length >= 2) dimWords = new Set(dups);
    }
  }

  // F44 (V17 review): rowH fontSize+22 put the 2-row pill's top at 796 —
  // 4px above the 800 caption-zone line the scenes reserve. Tightened.
  const rowH = fontSize + 16;
  const totalH = rows.length * rowH + 20;
  const baseY = style.baseY ?? H - 128; // clear of the 8px progress bar + safe margin
  // PANEL-10: first row carries the leading mark, last row the trailing one
  // (a single row can carry both).
  const widest = Math.max(
    ...rows.map((r, i) => measure(r) + (i === 0 ? ellW : 0) + (i === rows.length - 1 ? trlW : 0))
  );

  // pill — fully opaque plate (scene text under it must occlude cleanly,
  // not ghost through), one hairline border, gold brand tab on the left
  // v9 (report P0-1): the pill rect feeds the collision guard so the harness
  // can assert scene content never sits under it.
  // v10 (panel TYPE-3): de-SaaS'd — radius 30→18 (broadcast plate, not app
  // bubble), a whisper drop shadow so the plate lifts off the scene, and
  // the teal tab becomes a gold-anchored two-tone mark (gold base + teal
  // active tip) that ties to the gold karaoke sweep.
  // AUDIT-2 / §10.5 (report Phase 4): captions DISSOLVE — the pill eases in
  // over 120ms and dissolves out over the 260ms past the line's end. The
  // hard vanish read on hold-frames as a dropped element ("burned-in
  // captions that are truncated look like render errors"); a dissolve
  // reads as a held breath. Pure function of tMs — scrub-safe.
  const fadeIn = clamp01((tMs - (active.start - 120)) / 120);
  const fadeOut = 1 - clamp01((tMs - active.end) / 260);
  const fade = Math.min(fadeIn, fadeOut);
  // P5 (100-judge audit §13 — THE CAPTION PILL MOVES): the only element on
  // screen for all 35,000 frames entered with alpha only. The pill now
  // slides up 14px on the engine's own soft spring (200/24 — ~7% overshoot)
  // and settles; the exit keeps its dissolve. Pure function of tMs —
  // scrub-safe.
  const enterMs = tMs - (active.start - 120);
  const enterE = springTo(0, 1, Math.min(Math.max(enterMs, 0), 420), 200, 24);
  const enterDy = (1 - enterE) * 14;
  // U15 (Market Visual Review defect #3 — THE PILL NEVER PLATES PROTECTED
  // INK): the pill used to plate chart axis labels, source lines and card
  // bottom rows — anything the caption-band guard did not cover. The pill
  // now YIELDS: it collects this frame's protected rects (fixed furniture
  // in screen space + camera-riding content rects transformed exactly as
  // collectViolations does) and shifts horizontally to the nearest
  // position with no significant overlap, staying inside the frame.
  // Deterministic in tMs — scrub-safe.
  const pillW = widest + 68;
  // PREMIUM-10 F05: the left seat shifts pill AND rows by the same delta.
  let pillX0 = W / 2 - widest / 2 - 34;
  const seatShift = style.seatLeft ? 46 - (W / 2 - widest / 2 - 34) : 0;
  if (seatShift) pillX0 += seatShift;
  const pillY = baseY - totalH + 4;
  const protectedRects: Array<{ x: number; y: number; w: number; h: number; id?: string }> = [];
  for (const f of guardYieldFixed()) {
    protectedRects.push({ x: f.x, y: f.y, w: f.w, h: f.h, id: f.id });
  }
  const cam = guardCamera();
  for (const r of guardYieldContent()) {
    if (cam) {
      protectedRects.push({
        x: (r.x - 960) * cam.scale + 960 + cam.dx,
        y: (r.y - 540) * cam.scale + 540 + cam.dy,
        w: r.w * cam.scale,
        h: r.h * cam.scale,
        id: r.id,
      });
    } else {
      protectedRects.push({ x: r.x, y: r.y, w: r.w, h: r.h, id: r.id });
    }
  }
  const overlapArea = (a: { x: number; y: number; w: number; h: number }, ox: number, oy = 0): number => {
    const ax0 = pillX0 + ox, ax1 = ax0 + pillW;
    const ay0 = pillY + oy, ay1 = ay0 + totalH;
    const bx0 = a.x, bx1 = a.x + a.w, by0 = a.y, by1 = a.y + a.h;
    const ix = Math.min(ax1, bx1) - Math.max(ax0, bx0);
    const iy = Math.min(ay1, by1) - Math.max(ay0, by0);
    return ix > 0 && iy > 0 ? ix * iy : 0;
  };
  const pillArea = pillW * totalH;
  const blocked = (ox: number, oy = 0): boolean => {
    // U15 criterion: a position is blocked when it plates a protected rect
    // MORE THAN 35% OF THAT RECT'S OWN AREA (a source tag or an axis label
    // is small — 13% of the pill can be 100% of the tag), or when the total
    // plating exceeds 22% of the pill's area (the big-rect guard).
    let sum = 0;
    for (const a of protectedRects) {
      const ov = overlapArea(a, ox, oy);
      if (ov <= 0) continue;
      // PREMIUM-10 F05 (owner report — the stickman on text; gate evidence
      // 0:04): a FIGURE band under the pill never plates. The old criterion
      // (35% of the rect / 22% of the pill) legally ignored a 31% kiss of a
      // host's feet band; any ≥900px² overlap with a figure now blocks the
      // seat, same threshold as the guard's own host-vs-pill check.
      if ((a.id?.startsWith('stickman@') || a.id?.startsWith('hostBody')) && ov >= 900) return true;
      sum += ov;
      const aArea = Math.max(1, a.w * a.h);
      if (ov > 0.35 * aArea) return true;
    }
    return sum > 0.22 * pillArea;
  };
  let shift = 0;
  let vShift = 0;
  // AUDIT-PASS F26 — THE STABLE SEAT: the raw yield search moves in 40px
  // steps, so a drifting camera envelope walked the pill horizontally
  // mid-sentence (the verified slide on valueLiquidity stats). The chosen
  // offset quantizes to a 120px seat grid — same collision freedom, no
  // sub-jitter migration. Pure function of the frame's protected rects.
  const seatQ = (ox: number): number => Math.round(ox / 120) * 120;
  if (blocked(0)) {
    const steps = [40, 80, 120, 160, 200, 240, 280, 320, 380, 440, 520, 600];
    outer:
    for (const sMag of steps) {
      for (const sDir of [1, -1]) {
        const ox = sMag * sDir;
        if (pillX0 + ox < 8 || pillX0 + pillW + ox > W - 8) continue;
        if (!blocked(ox)) { shift = seatQ(ox); break outer; }
      }
    }
    // U-10 (vertical escape): full-width obstacles (wider than the pill's
    // ±600px horizontal reach) defeat the horizontal yield — the pill used
    // to burn straight through them (valueLiquidity stats beat). Try short
    // vertical slides first (down toward the progress rail, then up), and
    // only keep 0 as the last resort.
    if (shift === 0) {
      for (const oy of [24, 44, 64, -24, -44]) {
        if (pillY + totalH + oy > 1040 || pillY + oy < 700) continue;
        if (!blocked(0, oy)) { vShift = oy; break; }
      }
    }
  }
  registerPill(pillX0 + shift, pillY + vShift, pillW, totalH);
  ctx.save();
  const px = pillX0 + shift;
  const py = pillY + vShift;
  ctx.globalAlpha = fade * dedupDim;
  ctx.translate(0, enterDy);
  // PHASE-0 (panel report §7-D4 — ONE LIGHT): the pill's whisper shadow
  // used to fall (+1, +4) — LOWER-RIGHT, the one shadow in the film that
  // contradicted the upper-right key light, on the element that appears in
  // the most frames. It now falls (−4, 0), the exact vector every figure's
  // ground shadow obeys.
  ctx.fillStyle = rgba(PALETTE.shadow, 0.6);
  roundRect(ctx, px - 4, py, widest + 68, totalH, 18);
  ctx.fill();
  ctx.fillStyle = PALETTE.captionPlate;
  roundRect(ctx, px, py, widest + 68, totalH, 18);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = rgba('#FFFFFF', 0.18);
  roundRect(ctx, px, py, widest + 68, totalH, 18);
  ctx.stroke();
  // the voice mark — gold base bar + teal active tip
  ctx.fillStyle = PALETTE.gold;
  roundRect(ctx, px + 3, py + 24, 7, Math.max(10, totalH - 48), 3.5);
  ctx.fill();
  ctx.fillStyle = PALETTE.upVivid;
  roundRect(ctx, px + 3, py + 24, 7, Math.max(10, (totalH - 48) * 0.42), 3.5);
  ctx.fill();
  ctx.restore();

  // words — spoken = ink, upcoming = 85% ink (PANEL-9 R1), active = sweep;
  // PHASE 2: continuation carries in the karaoke underline alone — the
  // edge chevrons are retired (they read as media-player chrome).
  // P5: the active word PUNCHES — a 6% scale bell over the word's first
  // 260ms with a gold fill (goldInk, the AA-safe register), then hands back
  // to ink as the teal sweep carries the duration.
  ctx.save();
  ctx.globalAlpha = fade * dedupDim;
  ctx.translate(0, enterDy);
  ctx.textBaseline = 'middle';
  setFont(ctx, fontSize, 700, FONT_UI);
  rows.forEach((row, ri) => {
    const last = ri === rows.length - 1;
    const rowW = measure(row) + (ri === 0 ? ellW : 0) + (last ? trlW : 0);
    let x = W / 2 - rowW / 2 + shift + seatShift; // U15 yield shift; PREMIUM-10 F05: rides the left seat too
    const y = py + 22 + ri * rowH + fontSize / 2;
    for (const w of row) {
      const spoken = tMs >= w.t;
      const activeW = spoken && tMs <= w.t + w.d + 90;
      // PANEL-9 R1: 0.85 blends to ≈4.8:1 on white (WCAG AA) for pre-read
      // text; the spoken state stays ink at ≈9.6:1.
      const since = tMs - w.t;
      const punch = activeW && since >= 0 && since < 260;
      if (punch) {
        // the punch: scale the word about its own center, gold fill
        const k = 1 + 0.06 * Math.sin(clamp01(since / 260) * Math.PI);
        const ww = ctx.measureText(w.w).width;
        ctx.save();
        if (dimWords?.has(w.w)) ctx.globalAlpha *= 0.45; // U-07: dimmed duplicates
        ctx.translate(x + ww / 2, y);
        ctx.scale(k, k);
        ctx.fillStyle = PALETTE.goldInk;
        ctx.fillText(w.w, -ww / 2, 0);
        ctx.restore();
      } else {
        // U-07: duplicate-of-headline words dim to 0.35 (see the dedup note)
        // F-13 (THE DIM ROW READS): duplicate-of-headline words dimmed to
        // 0.35 read momentarily as a broken caption row; 0.5 keeps them
        // clearly secondary but never broken.
        const dimW = dimWords?.has(w.w) ? 0.5 : 1;
        ctx.fillStyle = spoken ? rgba(PALETTE.ink, dimW) : rgba(PALETTE.captionUp, 0.92 * dimW);
        ctx.fillText(w.w, x, y);
      }
      if (style.mode === 'karaoke' && activeW) {
        const ww = ctx.measureText(w.w).width;
        const sweep = clamp01((tMs - w.t) / Math.max(w.d, 80));
        ctx.fillStyle = PALETTE.upVivid;                  // the teal karaoke sweep
        if (dimWords?.has(w.w)) ctx.globalAlpha *= 0.45;  // U-07: dimmed duplicates
        roundRect(ctx, x - 2, y + fontSize * 0.6, (ww + 4) * easeOutQuad(sweep), 8, 4);
        ctx.fill();
      }
      x += ctx.measureText(w.w).width + spaceW;
    }
  });
  ctx.restore();
}

/** Chapter card — the 0.9s premium transition between sections. */
/**
 * U-REVIEW F10.4 — THE SECOND TRANSITION GRAMMAR: the film owned one
 * wipe (the K). Eleven chapter cards on one wipe made the edit predictable
 * by minute ten. Odd-indexed cards open on THE SLAT WIPE — six vertical
 * navy slats with gold leading edges sweeping down in a stagger (same
 * brand tones, different motion), deterministic in cct, scrub-safe.
 */
export function slatWipe(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  cct: number,
  DUR = 520,
): void {
  if (cct < 0 || cct > DUR) return;
  const p = clamp01(cct / DUR);
  // F-AD-3 (review round 1 — THE BLOCKY WIPE): six 320px slats read as
  // heavy shutters next to the film's fine-line grammar. The wipe now
  // runs 32 slats of 60px on a 14ms stagger — the same diagonal spread,
  // one register finer (the film's own hairline language).
  const N = 32;
  const sw = W / N;
  for (let i = 0; i < N; i++) {
    const delay = i * 14;
    const sp = clamp01((cct - delay) / (DUR - delay));
    if (sp <= 0) continue;
    const h = easeOutCubic(sp) * H;
    const x = i * sw;
    ctx.fillStyle = '#0B1326';
    ctx.fillRect(x, 0, sw + 1, h);
    ctx.fillStyle = 'rgba(217,169,60,0.5)';
    ctx.fillRect(x, Math.max(0, h - 3), sw + 1, 3);
  }
}

export function drawChapterCard(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  t: number,
  dur: number,
  index: number,
  title: string,
  progress: number, // overall video progress 0..1
  totalChapters = 10, // v2 (PATCH 8): dots match the real chapter count
  tone: 'up' | 'down' | 'gold' | 'neutral' = 'up' // P1-2: the incoming chapter's room
): void {
  const p = clamp01(t / Math.min(dur, 500));
  // U-07b: the card used to fade out 380 ms early, exposing ~0.4 s of the
  // (entranceless) next scene — the empty-room beat of every chapter gap.
  // It now hands over late and fast, while the next beat's entrance is live.
  const out = clamp01((t - (dur - 200)) / 200);
  // REVIEW FIX MOG-2 ROUND 2 (THE SEE-THROUGH GHOST): the 1.4x ramp left the
  // backdrop at 84% opacity 300ms in — the outgoing headline read through it
  // (verified 9:28.7 "The capital-structure waterfall" printing across the
  // CH5 card). The backdrop lands fully opaque by ~230ms; the dissolve
  // stays, the ghost dies.
  const a = Math.min(1, p * 2.4) * (1 - easeInOutSine(out));
  ctx.save();
  ctx.globalAlpha = a;
  // P1-2 (report §12.2): the card's backdrop wipes in the chapter's OWN room
  // tone, not raw white — the interstitials join the color journey (a white
  // card measured 93-97% near-white; the toned card clears the 58% bar).
  const soft =
    tone === 'down' ? mixHex(PALETTE.bgTop, PALETTE.down, 0.10)
    : tone === 'gold' ? mixHex(PALETTE.bgTop, PALETTE.gold, 0.12)
    : tone === 'neutral' ? mixHex(PALETTE.bgTop, PALETTE.up, 0.10)
    : mixHex(PALETTE.bgTop, PALETTE.up, 0.10);
  // PHASE-0 (Fix 2): the card's room-tone backdrop deepens 0.97 -> 1.0
  // opacity — a chapter card at full tone is a ROOM CHANGE, not a lighter
  // version of the scene it interrupts (this card carried the phone gate's
  // worst empty-band flag: 32%).
  ctx.fillStyle = rgba(soft, 1.0);
  ctx.fillRect(0, 0, W, H);
  // PHASE 4 (Visual Audit — FEED THUMB-STOP): the divider JOINS the stage
  // system — the flat room tone was the film's emptiest frame at the feed
  // (13.5% designed content: "a letter and a big empty field" made
  // literal). The same floor plane + architecture band every scene now
  // owns paints INSIDE the card, in the card's own room: the transition
  // becomes a designed poster, not a disclaimer slide.
  drawStageWorld(ctx, W, H, t);
  // v4 (audit P1-5): ghost chapter number behind the title — the vision
  // panel called the bare card “a legal disclaimer slide”; a 10%-gold serif
  // numeral gives the card scale and brand without stealing legibility
  // PHASE-0 (report §6, Fix 2 — KILL THE EMPTY BANDS, chaptercard 32% —
  // the phone gate's worst flag): the ghost numeral rises 0.1 -> 0.22
  // alpha and the serif grows 400 -> 460px so the card carries real
  // tonal mass above and below the title band; still background-grade
  // (behind every element, gold on the room tone).
  ctx.save();
  // PHASE-0 round 4: ease-in window 700 -> 400ms — the harness pick at
  // t=450ms sat at ~0.19 effective alpha; at 400ms the ghost is fully
  // arrived by the pick (RMS 22.5 was the flat-frame flag).
  // PHASE 2 (audit §6 — CHAPTER NUMERAL INK): the pale-gold ghost was the
  // single most washed element in the film (frame 20, score 5.8: "renders
  // in washed-out pale gold on pink and nearly disappears"). It now fills
  // with goldNumeral — one register DEEPER than goldDisplay, the strongest
  // gold in the frame per the audit's prescription — at 0.88 effective
  // alpha, still behind every element (z-order unchanged).
  ctx.globalAlpha = a * 0.88 * easeOutCubic(clamp01(t / 400));
  // AUDIT-PASS F01/U07 — THE CARD IS RESOLUTION-SAFE: the ghost numeral was
  // an absolute 460px against an H-dependent baseline — at any canvas below
  // 1080p the assert `capTop < 12` threw and EVERY chapter card crashed the
  // render (verified: a 1280×720 render died at the first card). The numeral
  // scales with the frame and the assert floor becomes relative, so the
  // shipped layout contract holds at 1080p (identical pixels) and renders
  // correctly everywhere else.
  const numFs = Math.round(H * 0.426); // 460px at 1080p
  setFont(ctx, numFs, 700, FONT_DISPLAY);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = rgba(PALETTE.gold, 0.30);
  // PHASE-0 round 2: the ghost numeral moves from H/2+150 (0.64H — under
  // the title, where the title already carried the band) to 0.30H — it
  // now fills the card's dead TOP zone (the 32% flag was the 0-0.35H
  // band above the rule). At 460px serif the numeral's cap reaches
  // ~0.18H: top anchor done.
  // B6 FIX (100-Judge report — the numeral CROPPED at the frame top): at
  // the 0.30H baseline the 460px Fraunces cap-height lifts the glyph top
  // to y 0 and above — the sampled Chapter 04 card shipped the top of the
  // 04 flush-cut by the frame edge (gold ink measured in rows 0-6). The
  // baseline moves to 0.335H (cap top ~0.04H, 43px of air) and the safe
  // area is asserted below: the numeral's ink must start below y 12.
  ctx.fillText(String(index).padStart(2, '0'), W / 2, H * 0.335);
  ctx.restore();
  // B6 harness-side assert: the numeral's glyph top must clear the crop.
  // (The draw is the layout contract; this guard trips a build-gate
  // regression the same way the collision guard does.)
  {
    const capTop = H * 0.335 - numFs * 0.73; // Fraunces cap-height ~0.73em
    if (capTop < 12 * (H / 1080)) {
      throw new Error('chapterCard: ghost numeral cap enters the top crop-safe area (B6 regression)');
    }
  }
  // B8 FIX (100-JUDGE PANEL REPORT §2.2 — CHAPTER-CARD DEAD AIR): the
  // divider sampled as a near-empty gold field at 320px — the chapter
  // cards were the film's EMPTIEST frames instead of its most branded
  // ones. The report's prescription: one gold K motif ≥ 12% of frame
  // area, committed on the divider itself. The brand letter draws as a
  // large centered watermark (bbox ≈ 680×374 = 12.3% of the frame) at
  // 0.20 alpha — a committed tonal mass behind the numeral/title stack
  // (the same ghost-grammar the film already runs on statements), so the
  // card reads as THE FILM'S frame at every scale, not a loading screen.
  // F10 (review — THE BRAND-MARK COLLISION): the large K drew at
  // (0.80W, 0.17H) — its lower-left edge touched the ghost numeral's
  // upper-right glyph at every chapter. The mark moves clear of the
  // numeral band (0.845W, 0.24H, size 170) so the card's brand mass and
  // its numeral never kiss. (chapterAccent's second framed glyph on the
  // same card is retired with it — one brand mark per card, the report's
  // "one identity band" law; the bottom chapter map carries the band.)
  drawK3D(ctx, W * 0.845, H * 0.24, 170, 0.9, t, false);
  // PHONE-GATE (the 27% empty band, frame 20): the card's bottom zone
  // carried no full-width committed ink after the B19 atmosphere cut.
  // The fix is data-true, not decoration: the CHAPTER MAP — the film's
  // four chapter numerals spanning the width, the current one in the
  // numeral gold, the rest in faint ink, hairline rules between. The
  // card tells the viewer WHERE they are in the film, and the band
  // carries committed mass at the feed.
  {
    const total = Math.max(2, totalChapters); // the film's real chapter count
    const gapFrac = Math.min(0.16, 0.86 / Math.max(1, total - 1));
    const mapY = H * 0.76;
    setFont(ctx, Math.round(40 * (H / 1080)), 700, FONT_DISPLAY);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    for (let i = 1; i <= total; i++) {
      const mx = W * (0.5 + (i - (total + 1) / 2) * gapFrac);
      const cur = i === index;
      ctx.fillStyle = cur ? PALETTE.goldDisplay : rgba('#FFFFFF', 0.30);
      ctx.fillText(String(i).padStart(2, '0'), mx, mapY);
      if (i < total) {
        ctx.strokeStyle = rgba('#FFFFFF', 0.13);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(mx + 30, mapY - 13);
        ctx.lineTo(mx + W * gapFrac - 30, mapY - 13);
        ctx.stroke();
      }
    }
  }
  // U-REVIEW F8.2 (A MOTIF PER CHAPTER): the eleven cards differed only by
  // their numeral — a repeated template instead of a per-chapter beat. A
  // small vector glyph of the chapter's own IDEA (gate, demand, payment,
  // model, shield, clock, document, wall, exit, evidence, checklist) draws
  // under the gold rule, keyed to the card index — deterministic, brand-
  // stroked, and different on every card.
  {
    const mp = easeOutCubic(clamp01((p - 0.35) / 0.5));
    if (mp > 0.02) {
      // U-REVIEW F10.4 note: 0.615H sat on long subtitles (CH2 card struck
      // out "is not") — the glyph drops below the subtitle band, clear of
      // the chapter map at 0.76H.
      const mx = W / 2, my = H * 0.688, u = 7 * (H / 1080);
      ctx.save();
      ctx.globalAlpha *= mp;
      ctx.strokeStyle = PALETTE.gold;
      ctx.fillStyle = PALETTE.gold;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      switch (Math.min(11, Math.max(1, index))) {
        case 1: // the gate — posts + arch + lowered bar
          ctx.moveTo(mx - 4 * u, my + 3 * u); ctx.lineTo(mx - 4 * u, my - 1 * u);
          ctx.moveTo(mx + 4 * u, my + 3 * u); ctx.lineTo(mx + 4 * u, my - 1 * u);
          ctx.arc(mx, my - 1 * u, 4 * u, Math.PI, 0);
          ctx.moveTo(mx - 5 * u, my + 1 * u); ctx.lineTo(mx + 5 * u, my + 1 * u);
          break;
        case 2: // the demand — rising arrow into brackets
          ctx.moveTo(mx - 5 * u, my + 3 * u); ctx.lineTo(mx - 5 * u, my - 3 * u);
          ctx.moveTo(mx + 5 * u, my + 3 * u); ctx.lineTo(mx + 5 * u, my - 3 * u);
          ctx.moveTo(mx - 3 * u, my + 1 * u); ctx.lineTo(mx + 2 * u, my - 2 * u);
          ctx.moveTo(mx + 2 * u, my - 2 * u); ctx.lineTo(mx + 2 * u, my - 0.2 * u);
          ctx.moveTo(mx + 2 * u, my - 2 * u); ctx.lineTo(mx + 0.2 * u, my - 2 * u);
          break;
        case 3: // one interest payment — coin crossing a flow line
          ctx.moveTo(mx - 6 * u, my); ctx.lineTo(mx - 1.5 * u, my);
          ctx.moveTo(mx + 1.5 * u, my); ctx.lineTo(mx + 6 * u, my);
          ctx.moveTo(mx + 6 * u, my); ctx.lineTo(mx + 4.5 * u, my - 1.5 * u);
          ctx.moveTo(mx + 6 * u, my); ctx.lineTo(mx + 4.5 * u, my + 1.5 * u);
          ctx.arc(mx, my, 1.8 * u, 0, Math.PI * 2);
          break;
        case 4: // the 100-loan model — grid with one marked cell
          for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
            const gx = mx - 3 * u + c * 2 * u, gy = my - 3 * u + r * 2 * u;
            ctx.rect(gx, gy, 1.4 * u, 1.4 * u);
            if (r === 1 && c === 2) { ctx.save(); ctx.fillStyle = rgba(PALETTE.gold, 0.55); ctx.fill(); ctx.restore(); ctx.beginPath(); }
          }
          break;
        case 5: // senior secured — shield outline + claim check
          ctx.moveTo(mx, my - 3.5 * u);
          ctx.lineTo(mx + 3.5 * u, my - 2 * u); ctx.lineTo(mx + 3.5 * u, my + 1 * u);
          ctx.lineTo(mx, my + 3.5 * u); ctx.lineTo(mx - 3.5 * u, my + 1 * u);
          ctx.lineTo(mx - 3.5 * u, my - 2 * u); ctx.closePath();
          ctx.moveTo(mx - 1.5 * u, my); ctx.lineTo(mx - 0.3 * u, my + 1.2 * u);
          ctx.lineTo(mx + 1.8 * u, my - 1.2 * u);
          break;
        case 6: // the covenant clock — face + hands
          ctx.arc(mx, my, 3.6 * u, 0, Math.PI * 2);
          ctx.moveTo(mx, my); ctx.lineTo(mx, my - 2.6 * u);
          ctx.moveTo(mx, my); ctx.lineTo(mx + 2 * u, my + 0.6 * u);
          break;
        case 7: // the documents — sheet with statement lines
          ctx.rect(mx - 2.6 * u, my - 3.5 * u, 5.2 * u, 7 * u);
          ctx.moveTo(mx - 1.2 * u, my - 1.8 * u); ctx.lineTo(mx + 1.2 * u, my - 1.8 * u);
          ctx.moveTo(mx - 1.2 * u, my - 0.4 * u); ctx.lineTo(mx + 1.2 * u, my - 0.4 * u);
          ctx.moveTo(mx - 1.2 * u, my + 1 * u); ctx.lineTo(mx + 0.4 * u, my + 1 * u);
          break;
        case 8: // the maturity wall — brick courses
          for (let r = 0; r < 3; r++) {
            const gy = my - 3 * u + r * 2 * u;
            ctx.moveTo(mx - 4 * u, gy); ctx.lineTo(mx + 4 * u, gy);
            ctx.moveTo(mx - 4 * u + (r % 2) * 2 * u, gy - 2 * u); ctx.lineTo(mx - 4 * u + (r % 2) * 2 * u, gy);
            ctx.moveTo(mx - 2 * u + (r % 2) * 2 * u, gy - 2 * u); ctx.lineTo(mx - 2 * u + (r % 2) * 2 * u, gy);
          }
          break;
        case 9: // liquidity — door with arrow leaving
          ctx.rect(mx - 3 * u, my - 3.5 * u, 5 * u, 7 * u);
          ctx.moveTo(mx - 0.5 * u, my); ctx.lineTo(mx + 4.5 * u, my);
          ctx.moveTo(mx + 4.5 * u, my); ctx.lineTo(mx + 3 * u, my - 1.5 * u);
          ctx.moveTo(mx + 4.5 * u, my); ctx.lineTo(mx + 3 * u, my + 1.5 * u);
          break;
        case 10: // the evidence — three columns on a base
          ctx.moveTo(mx - 5 * u, my + 3 * u); ctx.lineTo(mx + 5 * u, my + 3 * u);
          for (const c of [-3.5, 0, 3.5]) {
            ctx.moveTo(mx + c * u, my + 3 * u); ctx.lineTo(mx + c * u, my - 2 * u);
            ctx.moveTo(mx + c * u - 1 * u, my - 2 * u); ctx.lineTo(mx + c * u + 1 * u, my - 2 * u);
          }
          break;
        default: // the checklist — box + checks
          ctx.rect(mx - 3.5 * u, my - 3.5 * u, 7 * u, 7 * u);
          ctx.moveTo(mx - 1.8 * u, my - 1.6 * u); ctx.lineTo(mx - 0.4 * u, my - 0.2 * u);
          ctx.lineTo(mx + 2 * u, my - 2.4 * u);
          ctx.moveTo(mx - 1.8 * u, my + 1.6 * u); ctx.lineTo(mx - 0.4 * u, my + 3 * u);
          ctx.lineTo(mx + 2 * u, my + 0.8 * u);
          break;
      }
      ctx.stroke();
      ctx.restore();
    }
  }
  // gold rule grows
  // PHASE-0 round 2: rule drops from H/2-120 (0.39H) to 0.44H — under the
  // relocated ghost numeral's baseline, closing the numeral→CHAPTER gap.
  const cw = 120 + 480 * easeOutCubic(p);
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(W / 2 - cw / 2, H * 0.44);
  ctx.lineTo(W / 2 + cw / 2, H * 0.44);
  ctx.stroke();
  // chapter number — goldInk (v4, audit P0-4): 30px small text needs the
  // AA-safe gold, not the display gold
  setFont(ctx, 30, 600);
  ctx.fillStyle = PALETTE.goldInk;
  ctx.textAlign = 'center';
  const kicker = `CHAPTER ${String(index).padStart(2, '0')}`;
  const kw = ctx.measureText(kicker).width;
  ctx.fillText(kicker, W / 2, H * 0.485);
  // D-10 (100-judge dossier): the chapter's ACCENT OBJECT — the brand K
  // mark flanks the kicker, so the transition carries the film's owned
  // object instead of type alone (the panel's "add the chapter accent" fix;
  // paired with the ghost numeral deepened 0.30 → 0.42).
  const kY = H * 0.485;
  for (const side of [-1, 1]) {
    const kx = W / 2 + side * (kw / 2 + 40);
    ctx.save();
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(kx - 7, kY - 12); ctx.lineTo(kx - 7, kY + 12);
    ctx.moveTo(kx - 7, kY + 1); ctx.lineTo(kx + 6, kY - 12);
    ctx.moveTo(kx - 7, kY + 1); ctx.lineTo(kx + 6, kY + 12);
    ctx.stroke();
    ctx.restore();
  }
  // title — v4 (audit §4.3): serif like every scene headline; one family
  // policy for scene titles kills the “brand switches voice” note
  setFont(ctx, 62, 700, FONT_DISPLAY);
  ctx.fillStyle = PALETTE.ink;
  // D-4 (100-judge dossier): fitShrink re-sets the font as it shrinks —
  // without the family it silently swapped the serif display face for the
  // UI face and every chapter title rendered in Inter (verified on frame
  // 20-chaptercard). The family now rides the shrink loop.
  const size = fitShrink(ctx, title, W - 400, 62, FONT_DISPLAY);
  void size;
  ctx.fillText(title, W / 2, H * 0.56);
  // A13 (market visual audit — THE FIVE-LAYER CARD): the dots rail is
  // REMOVED — it repeated the chapter map's information a third time
  // (numerals at 0.76H, the global progress bar, and this rail), and the
  // card carried five stacked systems. The freed 0.63H band takes the
  // open loop (below) — one line of forward pull, the retention device
  // premium chapter transitions use. The film's position still reads from
  // the chapter map + the progress bar.
  void progress;
  // U12 (market visual audit — OPEN LOOPS AT CHAPTER BOUNDARIES): the
  // card carries a one-line promise of the NEXT chapter's question — the
  // researched channels' highest-leverage boundary device ("in 40 seconds:
  // the number that decides recovery"). One line, 30px, inkSoft, gold tick.
  {
    const CHAPTER_LOOPS = [
      'next: why sophisticated investors accept the gate',
      'next: follow one interest payment up the chain',
      'next: default is not the same as loss',
      'next: senior secured is protection, not immunity',
      'next: the covenant is the early-warning system',
      'next: when the statements are the risk',
      'next: the maturity wall is a sequence',
      'next: a stable mark is not a liquid asset',
      'next: what the return evidence really supports',
      'next: the five questions behind the yield',
      'next: the five questions, answered',
    ];
    const loop = CHAPTER_LOOPS[Math.min(index, CHAPTER_LOOPS.length - 1)] ?? '';
    if (loop) {
      const lp = clamp01((t - 340) / 500) * a;
      if (lp > 0) {
        ctx.save();
        ctx.globalAlpha = lp;
        ctx.textAlign = 'center';
        setFont(ctx, 30, 600);
        ctx.fillStyle = PALETTE.inkSoft;
        ctx.fillText(loop, W / 2, H * 0.63);
        const lw2 = ctx.measureText(loop).width;
        ctx.fillStyle = rgba(PALETTE.gold, 0.8);
        roundRect(ctx, W / 2 - lw2 / 2, H * 0.63 + 18, 64, 5, 2.5);
        ctx.fill();
        ctx.restore();
      }
    }
  }
  // P3 (Verdict report — KILL THE WASHES): the card's right half — the 60%
  // the title band never owned — gains the brand K as a MID-GROUND layer:
  // a 20%-alpha gold outline scaled to fill the zone, drawing on with the
  // card. The transition becomes a designed poster with content in every
  // quadrant; the walk-in signpost host (below) owns the left.
  {
    ctx.save();
    ctx.globalAlpha = a * 0.20 * easeOutCubic(clamp01((t - 150) / 600));
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 24;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const kS = H * 0.44;
    const kx = W * 0.74, ky = H * 0.60;
    ctx.beginPath();
    ctx.moveTo(kx - kS * 0.40, ky - kS);
    ctx.lineTo(kx - kS * 0.40, ky + kS);
    ctx.moveTo(kx + kS * 0.30, ky - kS);
    ctx.lineTo(kx - kS * 0.16, ky - kS * 0.04);
    ctx.lineTo(kx + kS * 0.38, ky + kS);
    ctx.stroke();
    ctx.restore();
  }
  // v5 (audit P1-5): the host WALKS IN from the left edge with a signpost
  // pointing at the chapter — a guide arriving IN MOTION, not a decal
  // fading up. P3 (Verdict report): the entrance is a real walkIn (1.25s,
  // eased distance, feet planted) at 0.55 rig. The sign board carries the
  // chapter number and an arrow chevron aimed at the title; the pole
  // plants as the walk reaches it.
  {
    const sy = H * 0.78;
    ctx.save();
    ctx.globalAlpha = a;
    // signpost: pole + tilted board with the chapter number + chevron
    const wp = clamp01(t / 700);
    const px = 196;
    ctx.strokeStyle = rgba('#FFFFFF', 0.5);
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.globalAlpha = a * wp;
    ctx.beginPath();
    ctx.moveTo(px, sy + 6);
    ctx.lineTo(px, sy - 148);
    ctx.stroke();
    ctx.save();
    ctx.translate(px, sy - 148);
    ctx.rotate(-0.05);
    setFont(ctx, 28, 700); // U5: signpost board label rides the readable register
    const label = `CH. ${String(index).padStart(2, '0')}`;
    const bw = ctx.measureText(label).width + 92;
    ctx.fillStyle = PALETTE.card;
    roundRect(ctx, -14, -46, bw, 56, 12);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = PALETTE.gold;
    roundRect(ctx, -14, -46, bw, 56, 12);
    ctx.stroke();
    ctx.fillStyle = PALETTE.goldInk;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, -17);
    // arrow chevron pointing at the title
    ctx.strokeStyle = PALETTE.goldInk;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(bw - 62, -18);
    ctx.lineTo(bw - 42, -18);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(bw - 50, -27);
    ctx.lineTo(bw - 38, -18);
    ctx.lineTo(bw - 50, -9);
    ctx.stroke();
    ctx.restore();
    // the host — walks in, settles into the point at the sign/title
    // P3 (Verdict report): a real walking entrance at 0.55 rig.
    const arrivePose = Stickman.poseAt(t, { gesture: 'pointR', speaking: false, seed: 3 });
    // A13: 0.55 → 0.85 — at 0.55 the guide rendered ~180px tall and read
    // as a smudge at feed scale; 0.85 clears the feed's figure floor while
    // keeping the left lane.
    // REVIEW FIX (B8 — THE WALKER ON THE MAP): the settle point (x170)
    // put the guide's body + shadow over the chapter map's first
    // numeral ("01" at ≈x216). He settles left of it — the left lane
    // stays his, the numeral row is never plated.
    // F-21 (verdict report — THE GUIDE IS A CHARACTER MOMENT): 0.85 → 1.15
    // with the settle nudged to x150 — a ~240px banker on the emptiest
    // frames of the film, still clear of the numeral row (torso ends ~x196
    // vs the numeral at x216) and of the reserved zone.
    // F11 (review — THE GUIDE NEVER ARRIVES): the walk took 1250ms inside
    // a 900ms card window — the guide was still a half-off-frame sliver
    // when the card ended, on every transition. The walk now fits the
    // window (700ms): he plants fully on-frame before the dissolve.
    const w = walkIn(t, -90, 150, 700, arrivePose, 1.15, 3);
    // PART-2 FIX (F-06 — THE TWO-BANKER HAND-OFF): the card rides 900ms into
    // the chapter's first beat while the real host walk-in starts at ~250ms
    // — for ~0.4s TWO bankers were on screen (the card's guide ghosting out
    // beside the arriving presenter, verified 112.3s). The guide now
    // dissolves at the card's 520-680ms mark, BEFORE the real host finishes
    // arriving: one figure per frame at the hand-over, card timing unchanged.
    const walkerFade = clamp01(1 - Math.max(0, t - 520) / 160);
    // F45 (V17 review): ground 900 sat in the caption band; 872 keeps the
    // guide on the card's lower lane, clear of the reserved zone.
    drawStickmanV2(ctx, w.x, sy + 30, 1.15, t, { pose: w.pose, alpha: a * walkerFade, look: 0.9, scarf: true }, 3);
    ctx.restore();
  }
  ctx.restore();
}

function fitShrink(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxW: number,
  size: number,
  family?: string
): number {
  let s = size;
  // D-4 (100-judge dossier): the family must ride every setFont inside the
  // shrink loop, or the measured-then-drawn face silently differs from the
  // caller's chosen face.
  setFont(ctx, s, 700, family);
  while (ctx.measureText(text).width > maxW && s > 30) {
    s -= 2;
    setFont(ctx, s, 700, family);
  }
  return s;
}

/** Corner watermark: channel mark + episode chip. */
export function drawWatermark(
  ctx: CanvasRenderingContext2D,
  W: number,
  channelName: string,
  alpha = 0.85
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  // small gold K mark
  ctx.translate(58, 52);
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -13);
  ctx.lineTo(0, 13);
  ctx.moveTo(0, 1);
  ctx.lineTo(12, -12);
  ctx.moveTo(0, 1);
  ctx.lineTo(12, 12);
  ctx.stroke();
  setFont(ctx, TYPE_FLOOR, 600); // v9 (D-07): TYPE_FLOOR 24→28, now enforced
  // B7 (market review — THE WATERMARK MUST CARRY THE BRAND): the inkSoft
  // 0.9 face dropped the lockup under the transcode's chroma floor — sub-
  // legible at 1080p, invisible at 320. The channel name is the film's
  // signature: it renders at full ink weight.
  ctx.fillStyle = rgba(PALETTE.ink, 0.92);
  ctx.textAlign = 'left';
  const wn = channelName.toUpperCase();
  ctx.fillText(wn, 24, 8);
  // measure while the watermark face is still active (after restore the
  // font is whatever the caller last set — PANEL-10 caught this)
  const tw = ctx.measureText(wn).width;
  ctx.restore();
  // PANEL-10 (guard v2): the watermark is FIXED furniture — it never rides
  // the camera, so scene content that the camera lifts or pushes into its
  // band (the fundSplit title under the ch6 rise did exactly that) is a
  // plating defect the pill-only guard could not see. Measured band: K mark
  // x 46..75, y 39..65; caps-height text from x≈82 (translate 58+24).
  // PHASE-3: the band's width followed the old 92+tw estimate — 50px of
  // empty rect past the drawn text end (82+tw). The trailing phantom edge
  // plated the 2.65 figure's dome apex on two walk beats (11 sweep
  // violations while the drawn head cleared the glyphs). The band now ends
  // at the drawn ink: 42 + tw.
  registerFixed('watermark', 40, 30, Math.max(240, 42 + tw), 46);
  void W;
}

/** Chapter label (top-right, first seconds of each chapter). */
export function drawChapterLabel(
  ctx: CanvasRenderingContext2D,
  W: number,
  label: string,
  t: number,
  showFor = 4200
): void {
  if (t > showFor) return;
  const aIn = clamp01(t / 400);
  const aOut = 1 - clamp01((t - (showFor - 500)) / 500);
  const a = aIn * aOut;
  if (a <= 0) return;
  ctx.save();
  ctx.globalAlpha = a * 0.9;
  setFont(ctx, TYPE_FLOOR, 600); // v9 (D-07): TYPE_FLOOR 24→28
  const tw = ctx.measureText(label).width;
  const x = W - 96 - tw - 40;
  ctx.fillStyle = rgba('#FFFFFF', 0.9);
  roundRect(ctx, x, 44, tw + 44, 44, 22);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = rgba('#FFFFFF', 0.22);
  roundRect(ctx, x, 44, tw + 44, 44, 22);
  ctx.stroke();
  // F-05: inkSoft (#C7CDDD) on the 90%-white pill measured ~1.6:1 — the
  // chapter label read as a blank pill at viewing distance. Ink-deep navy ≈9:1.
  ctx.fillStyle = PALETTE.plateInk;
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 22, 73);
  ctx.restore();
}

/** Thin gold progress bar + chapter ticks (bottom edge). */
export function drawProgressBar(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  progress: number,
  chapterFracs: number[]
): void {
  const y = H - 8;
  ctx.save();
  ctx.fillStyle = rgba(PALETTE.muted, 0.28);
  roundRect(ctx, 0, y, W, 8, 0);
  ctx.fill();
  ctx.fillStyle = PALETTE.upVivid;           // the teal progress
  roundRect(ctx, 0, y, W * clamp01(progress), 8, 0);
  ctx.fill();
  for (const f of chapterFracs) {
    ctx.fillStyle = rgba('#FFFFFF', 0.9);
    ctx.beginPath();
    ctx.arc(f * W, y + 4, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * U-4b — THE MID-ROLL CTA (retention architecture). Two quiet conversion
 * prompts at 40% and 75% of the film (the mid-video points the retention
 * plan calls for — the standalone CTA beats read as the video ending).
 * Screen-space chip, top-right (clear of the left-side scene headlines,
 * the watermark and the caption pill), guarded against chapter cards and
 * the film's first/last 8 seconds. Pure function of t — scrub-safe.
 */
export function drawMidRollCTA(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  t: number,
  durationMs: number,
  chapterCards: { startMs: number; endMs: number }[]
): void {
  const WINDOWS = [0.40, 0.75].map((f) => f * durationMs);
  const HOLD = 4200;
  for (const start of WINDOWS) {
    if (t < start || t > start + HOLD) continue;
    // never during a chapter card or the open/close books
    if (t < 8000 || t > durationMs - 8000) continue;
    if (chapterCards.some((c) => t >= c.startMs - 600 && t <= c.endMs + 600)) continue;
    const aIn = clamp01((t - start) / 320);
    const aOut = 1 - clamp01((t - (start + HOLD - 320)) / 320);
    const a = aIn * aOut * 0.95;
    if (a <= 0.01) continue;
    const label = 'save the five questions — pinned comment';
    ctx.save();
    ctx.globalAlpha = a;
    setFont(ctx, 28, 700, FONT_UI); // U5: mid-roll CTA at the readable register
    const tw = ctx.measureText(label).width;
    const cw = tw + 74, ch = 48;
    // y 94: the chip bottoms at 142 — above every scene headline's cap
    // band (~146) and below the fixed watermark/rail band.
    const cx = W - 48 - cw, cy = 94;
    // U-4b contrast fix (panel): the navy chip ghosted on the navy room.
    // The CTA is the stampCard kicker's sibling — a WHITE plate with
    // ink-deep text and the gold tab: readable on any room state.
    ctx.fillStyle = rgba(PALETTE.shadow, 0.55);
    roundRect(ctx, cx - 4, cy + 8, cw, ch, 28);
    ctx.fill();
    ctx.fillStyle = rgba(PALETTE.white, 0.94);
    roundRect(ctx, cx, cy, cw, ch, 28);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = rgba(PALETTE.gold, 0.85);
    roundRect(ctx, cx, cy, cw, ch, 28);
    ctx.stroke();
    ctx.fillStyle = PALETTE.gold;
    roundRect(ctx, cx + 22, cy + 20, 30, 6, 3);
    ctx.fill();
    ctx.fillStyle = PALETTE.plateInk;
    ctx.textAlign = 'left';
    ctx.fillText(label, cx + 62, cy + 31);
    registerFixed('midroll-cta', cx - 4, cy, cw + 8, ch + 8);
    ctx.restore();
  }
}
