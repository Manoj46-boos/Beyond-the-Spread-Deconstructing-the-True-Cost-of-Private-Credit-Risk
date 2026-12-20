/**
 * The Director — draws any frame of the video at time t.
 * Scene registry, scene-group persistence (beats sharing a sceneKey),
 * Ken Burns camera, chapter cards, captions, watermark, progress bar,
 * grain, vignette, and the global light fades.
 */

import { T } from './tokens'; // VFX-R2 P19 (U6): pacing gate reads the token hold cap
import { clamp01, easeInQuad, easeInOutSine, easeOutCubic, hashStr, settleSquash } from './easing';
import { PALETTE, paintBg, rgba, FONT_DISPLAY, FONT_UI, setFont, drawRoomRail, drawChapterRoom, getRoomFamily, setRoomFamily, setWashChapter, setRoomLook, roundRect } from './theme';
// Visual Quality Review (U3): the quiet rail replaces the chip rows.
import { drawRoomRailQuiet, resetRailTag, railTagLive } from './upgrade-rail-quiet';
import { drawGrain, lightVignette, bokehField, scalePunch, camState, guardCamState, kWipe, fgBokeh, dofPass, chapterAccent, drawK3D } from './effects';
import { drawParticles, emitterKindFor } from './particles';
import { drawCaptions, drawChapterCard, drawChapterLabel, drawProgressBar, drawWatermark, drawMidRollCTA, slatWipe } from './textfx';
import { pulseScheduleFor, pulseAt, drawPulse } from './retention-pulse';
import { Timeline, beatAt } from './timeline';
import { SceneCtx, SceneDrawer, REACTIONS, reactionAt, resetHeadlineDedup, getDeclaredHeadlineText } from './scene-context';
import { revealStepsFor, revealStateAt } from './retention-scheduler';
import { collisionGuard, collisionGuard as guardRef, resetGuard, setGuardOverlay, setGuardCamera, collectViolations, registerRect, registeredAreaFraction, guardRects } from './collision';
import { AMP, HERO } from './perception';
// PHASE 1 (100-Judge audit Table 6): per-frame registry resets for the
// scale law + the prop ledger (the harness asserts them per evidence frame).
import { resetFigureRegistry } from './scale-law';
// PHASE 3 COMPOSITION (Visual Audit — Composition & value): the per-frame
// family context (scene drawers read it to register occupancy) + the
// occupancy registry reset beside the scale-law reset.
import { setFrameContext, resetOccupancy, familyOf, seatSafeX, hostTorsoMargin } from './composition';
import { resetPropLedger, resetPropDraws } from './scene-props';
import { Stickman, POSES, blendPose, type Pose } from './stickman';
import { drawStickmanV2, talkAt } from './stickman-v2';
// Visual Quality Review (U2): run-persistent slot host, presence floor.
import { slotPropsFor, slotRig, drawSlotHost } from './upgrade-host-continuity';
// PART-5 UPGRADE A — THE ANNOTATOR PASS: the host draws on the hero object
// during long data holds (the measured 2.2s frozen windows). Env-gated so
// before/after evidence renders come from the same engine.
import { annotatorWants, drawAnnotatorPass } from './upgrade-annotator';
import {
  hostScene, letterRevealScene, chainFlowScene, statCardsScene, statVersusScene, chipsRowScene,
  loanTicketScene, upstreamFlowScene, seesawScene, defaultGridScene, defaultMixScene,
  capWaterfallScene, covenantClockScene, covLiteShiftScene, leverageMathScene,
  pikToggleScene, fraudDocsScene, maturityWallScene, valueLiquidityScene,
  returnColumnsScene, checklistScene, chainFlowTarget, keepOnScreenX, chipsRowTarget,
  loanTicketAnnotator,
  // REVIEW UPGRADE U-01 — the layout-target law: scenes export the geometry
  // their drawer uses, and the presenter/annotator aim at it.
  loanTicketTarget, defaultGridTarget, maturityWallTarget, covenantClockTarget, valueLiquidityTarget,
  defaultGridAnnotator, maturityWallAnnotator, covenantClockAnnotator, valueLiquidityAnnotator,
} from './scenes-credit';

/** U-02 signature index: per-timeline map chapter → first 'host' beatIndex
 *  (where the on-screen "the Banker · …" name chip appears). */
const signatureIndex = new WeakMap<object, Record<string, number>>();
// A5: the statCards row layout is shared — the scene draws from it and the
// director computes the presenter's contact target from the same numbers.
import { statCardsLayout, upstreamFlowLayout } from './scenes-credit';
import {
  bigTextScene, stampCardScene, quoteCardScene, takeawaysScene, commentPromptScene, endScreenScene,
} from './scenes-text';

/**
 * U12 (audit R4 — THE DEAD-TUNING REGISTRY): the camera/grammar layers still
 * carry certified envelopes for eleven scene types THIS script never draws
 * (legacy films in the same engine). They are named here; any new tuning or
 * hero move for a type in this set is a regression — tune the live film, not
 * the ghosts. The HERO_MOVES lookup below now refuses to serve a dead type.
 */
export const DEAD_SCENE_TYPES = new Set([
  'divergeK', 'fundSplit', 'recapSplit', 'paradoxResolve', 'ownerWorker',
  'channelIntro', 'aiDatacenter', 'oddsSpread', 'chartJourney', 'chartTwin',
  'splitNumbers', 'takeaways', 'quoteCard', 'trioConverge', 'pieChart', 'dotGrid',
]);

export const SCENES: Record<string, SceneDrawer> = {
  host: hostScene,
  letterReveal: letterRevealScene,
  chainFlow: chainFlowScene,
  statCards: statCardsScene,
  statVersus: statVersusScene,
  chipsRow: chipsRowScene,
  loanTicket: loanTicketScene,
  upstreamFlow: upstreamFlowScene,
  seesaw: seesawScene,
  defaultGrid: defaultGridScene,
  defaultMix: defaultMixScene,
  capWaterfall: capWaterfallScene,
  covenantClock: covenantClockScene,
  covLiteShift: covLiteShiftScene,
  leverageMath: leverageMathScene,
  pikToggle: pikToggleScene,
  fraudDocs: fraudDocsScene,
  maturityWall: maturityWallScene,
  valueLiquidity: valueLiquidityScene,
  returnColumns: returnColumnsScene,
  checklist: checklistScene,
  bigText: bigTextScene,
  stampCard: stampCardScene,
  quoteCard: quoteCardScene,
  takeaways: takeawaysScene,
  commentPrompt: commentPromptScene,
  endScreen: endScreenScene,
};

export interface RenderOptions {
  captions: 'karaoke' | 'simple' | 'off';
  channelName: string;
  nextVideoTitle: string;
  watermark: boolean;
  progressBar: boolean;
}

/** v8: the chapter color journey — a whisper tint rotation so a 20-minute
 *  film travels through color instead of one flat white. Market chapters
 *  lean teal, mood/hardship chapters lean coral, resolution chapters lean
 *  gold. Applied at 3-4% alpha in paintBg: lightness untouched, but the
 *  eye registers "new room" at every chapter card. */
const CHAPTER_TONES: Array<'up' | 'down' | 'gold' | 'neutral'> = [
  'gold',   // c1 — the yield and the gate
  'up',     // c2 — why sophisticated investors want it
  'up',     // c3 — follow one interest payment
  'down',   // c4 — default is not loss
  'gold',   // c5 — senior secured
  'up',     // c6 — covenants
  'down',   // c7 — when the statements are the risk
  'gold',   // c8 — the maturity wall
  'neutral',// c9 — value vs liquidity
  'gold',   // c10 — return evidence
  'gold',   // c11 — the checklist / the close
];

interface Group {
  startMs: number;
  endMs: number;
  beatIdx: number; // index into timeline.beats
}

// AUDIT-PASS F23/U11: exported so the render gate can assert the group
// structure (the hard-tail law) without re-deriving it.
export function computeGroups(tl: Timeline): Group[] {
  const groups: Group[] = [];
  // 100-JUDGE PANEL / Phase 4 item 1 — HARD 12-SECOND SCENE CAPS (report
  // §6 Phase 4, p.18: "Split any group over 12s at its natural sentence
  // seam (the reframe machinery already exists; the timeline builder
  // needs the cap). Removes the swipe-risk pattern the film's own audit
  // flagged.").
  // The Kurzgesagt law: if the script advances, the image advances. A
  // scene group (consecutive beats sharing a sceneKey) held longer than
  // 12s reads as a still page with a voice over it — the retention risk
  // the report's own audit flagged. Measured on the real timeline: 40 of
  // 48 groups ran over (worst 79.9s), so the cap is the single biggest
  // rhythm change in the film.
  // MECHANISM: every beat boundary is a natural seam (a beat owns its
  // sentences); INSIDE a >12s beat the sentence startMs values are the
  // seams. The split boundary list for a run is therefore: the run's
  // first beat's start, then every later beat's start, then every
  // mid-beat sentence start (of beats longer than the cap) — then the
  // seams are greedily packed so no group exceeds the cap. The scene
  // drawer is unchanged — the SAME scene renders on both sides
  // (sceneKey is equal); gt resets at the new group's start, which is
  // exactly the reframe/reset machinery the camera grammar, exits,
  // bokeh/particle phase and reaction clock already run on at every
  // group start. Deterministic: a pure function of the timeline.
  // U7 (upgrade plan — THE EVENT-CADENCE LAW): the cap drop to 5.5s was
  // TRIED and REVERTED — the render gate caught a one-frame camera-scale pop
  // at every new seam (the AFTER wall clip's 6.5s jump) and a seam mini-stat
  // chip plated the leverageMath title. The cap stays 12s; the hold cadence
  // is carried instead by the seat-to-seat walk event (≥9s holds, director
  // slot-host block) + the existing seam payloads. Documented trade-off.
  const SCENE_CAP_MS = 12000;
  // pass 1 — build the run of consecutive beats sharing a sceneKey,
  // collecting all sentence seams as candidate boundaries.
  let i = 0;
  while (i < tl.beats.length) {
    const key = tl.beats[i].beat.scene.sceneKey;
    let end = i;
    while (end + 1 < tl.beats.length && tl.beats[end + 1].beat.scene.sceneKey === key) end++;
    // DOSSIER FOLLOW-UP (vision-verified defect): the cold-open re-cut's
    // choreography (conflict 0-1.7s → shock close-up 2.4-4.8s → tear
    // 4.8-7.1s → presentation) is keyed to GROUP-LOCAL time. The 12s cap
    // re-split the ~19s opening beat at its sentence seam, the group clock
    // RESET, and the entire opening REPLAYED on the second group — numbers
    // re-slamming, the shock re-entering, the K re-tearing mid-beat (the
    // harness pick frame caught the replay's dead gap: a lone host, no K).
    // Beats flagged `opening: true` are EXEMPT from the cap: their internal
    // rhythm IS the anti-swipe rhythm (a visible event every ~2s), and the
    // absolute choreography must never reset. Pure function of the script.
    const noCap = tl.beats.slice(i, end + 1).some((b) => (b.beat.scene as any).opening === true);
    // the seam candidates for this run (absolute ms, ascending)
    const seams: number[] = [];
    for (let b = i; b <= end; b++) {
      const beat = tl.beats[b];
      seams.push(beat.startMs);
      if (beat.endMs - beat.startMs > SCENE_CAP_MS) {
        // long beat: its sentence starts are the inner seams (skip the
        // first — it is beat.startMs, already pushed)
        for (const s of beat.sentences.slice(1)) {
          seams.push(s.startMs);
        }
      }
    }
    // pass 2 — greedy pack: for the current group start, take the FARTHEST
    // seam that keeps the span ≤ cap (always at least one seam: the next,
    // because a sentence is the atomic rhythm unit — a >12s sentence
    // stays whole; the report caps groups, not sentences). Close there
    // and restart. The tail closes at the run's end.
    // noCap runs push ONE group spanning the whole beat (choreography-safe).
    const runStart = seams[0];
    const runEnd = tl.beats[end].endMs;
    if (noCap) {
      groups.push({ startMs: runStart, endMs: runEnd, beatIdx: i });
      i = end + 1;
      continue;
    }
    let gFrom = runStart;
    while (gFrom < runEnd) {
      // candidates: every seam after gFrom (plus the run end)
      let gTo = gFrom;
      for (let si = 0; si < seams.length; si++) {
        const cand = seams[si];
        if (cand > gFrom && cand - gFrom <= SCENE_CAP_MS) {
          gTo = cand;
        }
      }
      if (runEnd - gFrom <= SCENE_CAP_MS) {
        gTo = runEnd; // the whole tail fits
      }
      if (gTo <= gFrom) {
        // F-A2 (market review — THE 65-SECOND HOLD): the shipped tail law
        // closed the whole remainder as ONE group when no seam fit, so
        // single-sentence runs shipped over-cap holds (20 of 180 groups;
        // c10-columns held one staging for 65.1s). Two guards now:
        //   • a tail ≤ 1.5×cap stays WHOLE (a sentence is the atomic rhythm
        //     unit — no mid-sentence camera seams);
        //   • a LONGER tail splits at 0.85×cap from here (a deliberate
        //     seam event the scenes already stage for), then repacks.
        // AUDIT-PASS F23/U11 — THE HARD TAIL FOR DATA SCENES: the 1.5×cap
        // tail law shipped verified 14-15.5s single-staging holds on data
        // rooms (c9-vl 15.5s, c2-scope 15.2s, c11-host2 14.5s) — swipe
        // windows against the 2.5-4s event benchmark. Data-family tails
        // now split at 1.0×cap (the seam payloads — host grip / rule /
        // pulse — stage the seam); host/statement tails keep the
        // sentence-atomic 1.5×cap (a presenter mid-line is the event).
        const tailData = familyOf(tl.beats[i].beat.scene.type) === 'data';
        if (runEnd - gFrom > SCENE_CAP_MS * (tailData ? 1.0 : 1.5)) {
          gTo = gFrom + Math.round(SCENE_CAP_MS * (tailData ? 0.95 : 0.85));
        } else {
          gTo = runEnd;
        }
      }
      groups.push({ startMs: gFrom, endMs: gTo, beatIdx: i });
      gFrom = gTo;
    }
    i = end + 1;
  }
  return groups;
}

let cachedTimeline: Timeline | null = null;
let cachedGroups: Group[] = [];

/** P1-6 (report §12.6): the film's sentences as one flat, absolute-time
 *  list — the talk-cycle grammar keys to SENTENCES, and sentences must not
 *  restart at beat or group boundaries (a thought spans beats; the pose
 *  must span with it). Memoized per timeline like the group map. */
interface FlatSentence {
  lineId: string;
  startMs: number;
  endMs: number;
  words?: { t: number; d: number; w: string }[];
}
let cachedSentTl: Timeline | null = null;
let cachedSentences: FlatSentence[] = [];

function sentencesFor(tl: Timeline): FlatSentence[] {
  if (cachedSentTl !== tl) {
    cachedSentences = [];
    for (const b of tl.beats) {
      for (const s of b.sentences) {
        cachedSentences.push({ lineId: s.lineId, startMs: s.startMs, endMs: s.startMs + s.audioDurMs, words: s.words });
      }
    }
    cachedSentTl = tl;
  }
  return cachedSentences;
}

/** PANEL-9 R5: scene drawers that threw during this render (deduped).
 *  Read by the studio after a render to list every silently-failed scene. */
export const sceneRenderErrors: { scene: string; message: string }[] = [];

function groupsFor(tl: Timeline): Group[] {
  if (cachedTimeline !== tl) {
    cachedGroups = computeGroups(tl);
    cachedTimeline = tl;
  }
  return cachedGroups;
}

function groupAt(tl: Timeline, tMs: number): Group | null {
  const gs = groupsFor(tl);
  let lo = 0;
  let hi = gs.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const g = gs[mid];
    if (tMs < g.startMs) hi = mid - 1;
    else if (tMs >= g.endMs) lo = mid + 1;
    else return g;
  }
  return gs.length ? gs[Math.min(gs.length - 1, Math.max(0, lo))] : null;
}

/**
 * P1-2 (report) — ONE hero camera move per chapter: the single amplified
 * gesture that anchors its chapter, on top of the always-on drift. Each is a
 * pure function of (gt, groupDur) — scrub-deterministic like everything
 * else — and each chapter's hero scene was picked from the actual script
 * structure. Amplitudes were chosen so bottom-zone content stays clear of
 * the caption pill under the guard's exact-camera mode (setGuardCamera):
 * pushes are capped (+0.035..0.04), trucks are horizontal-only (the pill's
 * y-band never moves).
 * PANEL-10: the LAST rise (ch7 fundSplit) is gone — a rise translates the
 * whole canvas, so it lifted the scene title into the fixed watermark band
 * (D-08) and the callback chip into the caption pill (D-09) in the same
 * breath. Lesson: rises are only safe on scenes with no furniture within
 * amt px of either band; every hero move is now truck or push/pullback,
 * and guard v2 (edge + fixed-furniture checks) sweeps all of them.
 */
const HERO_MOVES: Record<number, { scene: string; move: 'pullback' | 'push' | 'truck' | 'rise'; amt: number }> = {}
// (the v3 film's hero camera moves, keyed to the 11 chapters)
Object.assign(HERO_MOVES, {
  // P1-9 (report §12.9): every hero amplitude ×1.4 — the v3 camera nearly
  // doubled v2 and still read sub-threshold on a phone; the panel's bar for
  // a "hero" gesture is a move you can screenshot.
  //
  // AUDIT-2 / §10.3 (report Phase 2 — "raise the camera register"): trucks
  // ×1.52 to the report's 320px target, pushes and pullbacks to ~9-12%,
  // re-certified against the guard sweep (tools/render-check.mjs, dense
  // exit/mid grid + edge checks). A tripod with a tremor is now an
  // operator; the amplitudes below are what the guard still certifies
  // clean with content envelopes unchanged.
  //
  // PHASE-0 (100-judge report §6, Fix 4 — DOUBLE THE HERO AMPLITUDES):
  // the pixel audit's direction verdict: "camera amplitude sub-perceptual
  // at the phone gate — pushes ride 0.93-1.09, drift 52/32px; single-digit
  // pixel motion for most of the film". The report's prescription: pull-
  // backs to ~0.15-0.18, trucks to 300-400px, one guard re-sweep as the
  // referee. fundSplit's truck holds at 60 (the QA-SWEEP corridor note
  // below — the host corridor has no headroom; its 24% empty-band fix
  // came from content, not camera). takeaways' push holds (the reading
  // column owns the width).
  // AUDIT-PASS F05/U01: 0.14 → 0.08 — the verified cold-open crop came from
  // the push stacking on the rig-3.0 two-shot; the retuned staging plus this
  // softer dolly keeps the head clear at every camera state (the letter
  // dolly in the scene itself carries the move).
  0: { scene: 'letterReveal', move: 'push', amt: 0.08 },       // c1 — into the letter's numbers
  1: { scene: 'statCards', move: 'truck', amt: 90 },           // c2 — the survey travels
  2: { scene: 'upstreamFlow', move: 'truck', amt: 170 },       // c3 — follow the payment upstream
  3: { scene: 'defaultGrid', move: 'pullback', amt: 0.15 },    // c4 — the whole portfolio breathes out
  4: { scene: 'capWaterfall', move: 'push', amt: 0.12 },       // c5 — into the waterfall
  5: { scene: 'covenantClock', move: 'truck', amt: -90 },      // c6 — the two timelines pan
                                                               // U-04 (F-05): was -150 — the truck +
                                                               // push + drift crossed the certified
                                                               // edge and clipped the serif title
                                                               // ("onceptual…") for 41s of screen
                                                               // time. -90 keeps the headline on-frame.
  6: { scene: 'fraudDocs', move: 'push', amt: 0.13 },          // c7 — into the documents
  7: { scene: 'maturityWall', move: 'truck', amt: 40 },        // c8 — UG FIX: the 130px truck pushed the 'later' bar into the 37% callout (17:10); 40 leaves a 22px worst-case gap (probe-verified)
  8: { scene: 'valueLiquidity', move: 'pullback', amt: 0.16 }, // c9 — the split screen breathes out
  9: { scene: 'returnColumns', move: 'truck', amt: 110 },      // c10 — the evidence travels
  10: { scene: 'checklist', move: 'push', amt: 0.10 },         // c11 — lean into the checklist
});

/**
 * Camera v3 (v8 panel). v2 fixed the wobble and added parallax, but the
 * AMPLITUDE was below perception: 0.028 scale over a 6-8s scene is ~30px
 * of edge motion at 1080p — invisible next to a 40px caption. v3 nearly
 * doubles every value: single-subject scenes push 0.052, bigText dollies
 * 0.08, comparisons pull -0.026, drift runs 22/13px. Still slow, still
 * scene-intent-driven, still a pure function of (gt, groupDur) — but now
 * it FELT on a phone screen, which is where the audience actually is.
 * P1-2 (report) adds: the bigText ANTICIPATION pull-back (a 2.2% recoil
 * during the first 700ms that releases into the dolly — the wind-up every
 * slam needs), the per-chapter hero moves above, and the scene EXIT
 * envelope (content drifts up 30px and dissolves through light in the last
 * 420ms of every group — scenes used to cut off mid-life).
 */
function cameraV2(
  ctx: CanvasRenderingContext2D,
  gt: number,
  groupDur: number,
  sceneType: string,
  chapterIdx: number,
  groupIdx: number,
  sceneKey: string,
  /** PHASE 3: the timeline's FINAL group skips the exit grammar entirely —
   *  the film ENDS on its host; an exit animation on the outro both crops
   *  the full-figure close-up (the lift pushed the apex band past the top
   *  edge, sweep-verified) and animates a cut to nothing. */
  isFinalGroup = false,
  /** U4 (Visual Quality Review — CUT ON THE SENTENCE): the sentence-cut
   *  state. cutSeed = beatIndex*31+sentenceIndex (−1 = no cut), cutP =
   *  0..1 over the 300ms ease from the sentence boundary. The voice is the
   *  cut clock: within every beat the camera REFRAMES on each new sentence
   *  (wide → push-in → close, hash-signed), so a long hold is a sequence
   *  of genuinely different framings instead of one locked wide. Amplitudes
   *  stay inside the certified edge envelope — the content-edge clamp
   *  below still runs on the result, so no state can clip the frame. */
  cutSeed = -1,
  cutP = 0,
): void {
  const p = clamp01(gt / Math.max(1, groupDur));
  // scenes that present a single subject push in; comparison scenes pull out
  // AUDIT-2 / §10.3 (report Phase 2): the register rises to the panel's
  // numbers — single-subject pushes 0.052 → 0.12, bigText dollies
  // 0.08 → 0.14, comparisons −0.026 → −0.045, drift 22/13 → 34/20. The
  // code's own history conceded the v3 values "still do not FELT on a
  // phone"; these are the report's amplitudes, guard-sweep certified.
  const isComparison =
    sceneType.includes('split') || sceneType.includes('Compare') ||
    sceneType === 'ownerWorker' || sceneType === 'trioConverge';
  // PLAYBOOK D1 (report §8.3 — OPERATOR PERSONALITIES): uniform camera
  // grammar reads as template. Each scene FAMILY now gets its own
  // operator:
  //   STAT rooms (statCards/gauge/pie/dot/fundSplit) — TRIPOD: the
  //     breathing zoom is CUT; one slow push on the hero number only.
  //   JOURNEY charts (chartJourney/chartTwin) — TRACKING: the camera
  //     leads the draw-on head (the existing chartJourney truck,
  //     extended to the twin charts at half weight).
  //   STATEMENT beats (bigText/stampCard) — HARD CUT, ZERO MOTION for
  //     the first 500ms: stillness IS the emphasis (the anticipation
  //     recoil and dolly release AFTER the still frame).
  //   HOST/editorial — keeps the breathing zoom (the house grammar).
  const isStat =
    sceneType === 'statCards' || sceneType === 'recessionGauge' ||
    sceneType === 'pieChart' || sceneType === 'dotGrid' || sceneType === 'fundSplit';
  const isStatement = sceneType === 'bigText' || sceneType === 'stampCard';
  const isJourney = sceneType === 'chartJourney' || sceneType === 'chartTwin';
  let camScale: number;
  if (isStat) {
    // TRIPOD: locked scale, ONE slow push to the hero number — the push
    // releases after the number lands (~1.6s), 0.06 of travel, held.
    const pushT = easeInOutSine(clamp01((gt - 1600) / Math.max(1, groupDur - 1600)));
    camScale = 1.0 + 0.06 * pushT;
  } else if (isStatement) {
    // STATEMENT: dead still for 500ms, then the dolly releases into it.
    // U-05 (audit F-07): the widest statements auto-fit at 1660px, and the
    // full dolly (0.94 + 0.28 = 1.22) pushed the final letter flush to the
    // right frame edge (pixel-verified at 405s). The dolly caps at 1.12 —
    // the travel stays felt (18% growth), the headline keeps its margin at
    // every camera state.
    const rel = easeInOutSine(clamp01((gt - 500) / Math.max(1, groupDur - 500)));
    camScale = 0.94 + Math.min(AMP.bigTextDolly + 0.04, 0.18) * rel;
  } else {
    const target = sceneType === 'bigText' ? AMP.bigTextDolly : isComparison ? -0.036 : AMP.scenePush;
    // PHASE-3 (report §11 Phase 3): the camera base was probed as a presenting-
    // scale lever (0.93 → 1.0 for the host stage) and MEASURED against the
    // figure's real envelope: at 1.0 the 2.8 figure's egg dome slices at y=0
    // (head-probe row 0 on the editorial beat — the round-2 head-crop class
    // returns). The 0.93 pull-back is what buys the vertical envelope the
    // 2.8 scale needs (head top ~49, shoes ~791, shadow ~847 — clear of both
    // caption pills); it STAYS. The presenting scale rides HOST_SCALE alone
    // (2.4 → 2.8, +17% linear, +36% figure ink area) — the report's own
    // fallback governs the remainder ("take the area from the empty left
    // third; the composition has headroom to give").
    const zBase = sceneType === 'bigText' ? 0.90 : isComparison ? 1.0 : 0.93;
    camScale = zBase + target * easeInOutSine(p);
  }
  // P1-2: anticipation pull-back before bigText — recoil up to 3.2% during
  // the first 700ms, releasing straight into the dolly.
  // BLUEPRINT Phase 1: the recoil rises 0.032 -> 0.06 (AMP.anticipation)
  // — "the wind-up must be felt".
  // PLAYBOOK D1: the recoil waits out the 500ms dead-still window (the
  // hard cut lands FIRST; the wind-up belongs to the release, not the
  // statement's arrival).
  if (sceneType === 'bigText' && gt > 500 && gt < 1200) {
    camScale *= 1 - AMP.anticipation * Math.sin(((gt - 500) / 700) * Math.PI);
  }
  // slow consistent drift, always screen-left-to-right (no beatIndex term)
  // PREMIUM UPGRADE FIX 4 (100-judge critique §5.1): 22/13 → 52/32 — the
  // baseline drift rises above the 6px phone-feed perception threshold
  // (52px at 1080p = 8.7px at the 320px gate). The settling frame BREATHES.
  // PLAYBOOK D1: STAT rooms and STATEMENT beats run TRIPOD/dead-still —
  // the drift mutes to a whisper there (the number is the event; the
  // camera must not compete with it).
  // M2 FIX (market review §2 — THE PARKED CAMERA): the certified drift
  // (52/32px at 7300/9100ms periods) produced near-zero delta between
  // frames ten seconds apart — on a paused feed the scene looked parked.
  // The drift rises to 78/48px on 6100/7600ms periods: the amplitude is
  // feed-perceptible (13/8px at 320) and the faster periods stop the
  // sine from returning to its start inside a 10s sample gap. The stat
  // and statement floors rise with it (0.25→0.32, 0.10→0.14) — even the
  // tripod rooms breathe; the number still owns the frame.
  // REVIEW FIX ED-4 (THE TRIPOD ROOMS BREATHE): the stat floor 0.32 → 0.50 —
  // the motion gate measured statCards holds at 0.006-0.009 normalized (the
  // film's stillest class). The report's §4.4 pulse budget applies to every
  // room: the tripod keeps its zoom (the number still owns the frame) but
  // its drift velocity reaches the feed's perception floor.
  const driftK = isStat ? 0.50 : isStatement ? 0.14 : 1;
  // M2 (market review §2 — THE PARKED CAMERA): the drift's PERIODS tighten
  // (7300/9100 → 6100/7600ms) so the sine no longer returns to its start
  // inside a 10s sample gap — the parked-frame read dies via the phase,
  // not the amplitude: camX stays at the guard-certified 52 (the reaction
  // pushes + trucks + reframe stack consume the certified margin; the
  // arbitration sweep measured the wider 68 crossing it by exactly 16px),
  // camY eases 32 → 30, and the perceptible-motion duty rides the trucks,
  // the guaranteed walks, the mid-scene reframe and the scene events.
  let camX = Math.sin(gt / 5200) * 44 * driftK; // F-04: drift 52 → 36px — the frame rests between events (>= 6px feed-perceptible at 320). REVIEW FIX ED-4: the still-window audit measured the data rooms at 0.68-1.06 mean inter-frame diff (a parked read); the drift amplitude 36→44 and period 6100→5200ms lifts the ambient velocity to the report's §4.4 pulse budget (~8px at the 320 gate) while staying inside the certified 52px margin.
  let camY = Math.cos(gt / 6800) * 24 * driftK; // F-04: 30 → 22px. REVIEW FIX ED-4: 22 → 24px on a 6800ms period, paired with the camX lift.
  // AUDIT-2 / §10.3 (report Phase 2): THE WHIP-TRUCK — every scene-group
  // entry lands with a fast 300ms camera settle from a displaced start
  // (~40px horizontal + a 3px drop), direction alternating by group
  // parity. Premium flat-animation moves the camera boldly BETWEEN stage
  // zones instead of dissolving between them; a tripod with a tremor is
  // now an operator. Exactly 0 at gt ≥ 300 — the handoff to the drift is
  // pop-free, and it stays a pure function of (gt, groupIdx).
  if (gt < 300) {
    const dir = groupIdx % 2 === 0 ? 1 : -1;
    const whip = 1 - easeOutCubic(clamp01(gt / 300));
    // F56 (V17 review): the old comment claimed a 90px whip; the code
    // ships AMP.whipPx = 40. Comment now states the real value: a 40px
    // whip-truck — scene entries land as an operator's settle, paired
    // with the Phase-4 smear on the slam cuts.
    camX += dir * AMP.whipPx * whip;
    camY += 4 * whip;
  }
  // P2 U10 (SIMPLIFY THE CAMERA — RETIRED): the micro-event scheduler
  // (a 700ms push + 14px truck every ~4s in chapters 1-3) fought the
  // ambient drift — constant small motion reads nervous, not premium.
  // Fewer, larger events own the frame now: the whip, one hero move per
  // chapter (the hero map), the reaction pushes, and the U14 pattern
  // interrupts (scene/body events, not camera noise). The first-60s
  // cadence is enforced by the interrupt sweep (tools/interrupt-sweep.mjs)
  // instead of a camera tick.
  const _ = chapterIdx; // kept: the chapter-1-3 scope remains meaningful for the sweep
  // PLAYBOOK D1 + D3 follow-up: the chartJourney legacy tracking term is
  // RETIRED — the ch2/ch3 hero TRUCKS (±150-190px) already lead the
  // draw-on; stacking the old ±32px term on top pushed the chart's
  // left edge past the frame bound (the two moves fought each other).
  // chartTwin keeps its (smaller, symmetric) tracking term below.
  // PLAYBOOK D1: the TRACKING operator extends to chartTwin at half
  // weight — the twin charts draw on like the journey does.
  // D3 follow-up: the truck now CENTERS on the draw window's midpoint
  // (the ±16px symmetric sweep keeps the left plot's registered edge
  // inside the frame at every certified camera state; the old −32px
  // one-sided pull dragged the plot's x=190 edge past the bound).
  if (sceneType === 'chartTwin') {
    const drawP = clamp01(gt / 2600);
    camX += (0.5 - easeOutCubic(drawP)) * 32;
  }
  // P1-2: the chapter's hero move — one amplified gesture per chapter
  // U12: the hero move only serves LIVE scene types (see DEAD_SCENE_TYPES).
  const hero = DEAD_SCENE_TYPES.has(sceneType) ? undefined : HERO_MOVES[chapterIdx];
  let roll = 0; // P1-9: 0.2° roll rides the trucks (see HERO_MOVES note)
  // P2-4 (100-judge audit, Table 4 — "one true dolly-with-rotate on the
  // formation"): the cold open's K formation gets the film's only
  // combined camera gesture — through the tear (gt 4.4-7.1s) the camera
  // PUSHES IN 5% while ROLLING 0.35° into the strike, both eased and
  // exactly zero at each end (no pop in, no pop out). Dolly + rotate in
  // one operator's move — the camera answers the event.
  if (sceneType === 'divergeK' && sceneKey === 'c1-k-open' && gt > 4400) {
    // panel r3 findings applied: (1) the push HELDS (the old gt<7100 guard
    // popped the scale back −7% in one frame at the window edge); (2) the
    // roll RISES WITH THE DOLLY AND HOLDS into the settle (the sin(πe)
    // wrapper returned it to zero exactly when the stills were judged —
    // correctly invisible); (3) 0.8° — the panel's readability floor —
    // releasing across the scene's long tail so the next cut is level.
    const e = easeInOutSine(clamp01((gt - 4400) / 2700));
    const rel = gt > 8200 ? easeInOutSine(clamp01((gt - 8200) / 2400)) : 0;
    camScale += 0.07 * e;
    roll += 1.1 * (1 - rel) * (Math.PI / 180); // panel r4: 1.1° — unmistakable on the rules, still subtle
  }
  if (hero && hero.scene === sceneType) {
    const e = easeInOutSine(p);
    if (hero.move === 'pullback') camScale -= hero.amt * e;
    else if (hero.move === 'push') camScale += hero.amt * e;
    else if (hero.move === 'truck') {
      camX += hero.amt * (e - 0.5);
      // the roll peaks mid-truck and is exactly 0 at both ends — no pop in,
      // no pop out; ≤3.4px of corner displacement at 0.2°
      roll = 0.2 * (Math.PI / 180) * Math.sin(Math.PI * e);
    }
    else if (hero.move === 'rise') camY -= hero.amt * e;
  }
  // AUDIT-ROUND-2 (fix 27 — SCENE-GROUP CAPS, the mid-scene REFRAME): any
  // group longer than 12 seconds holding ONE staging is a swipe risk
  // ("scene groups holding one staging for ten to twenty seconds with
  // gesture cycling as the only novelty"). At the group's mid-seam the
  // camera now REFRAMES — a 300ms eased truck to a new framing offset that
  // HOLDS through the scene's body, then eases back out through the final
  // 15% so the exit grammar never compounds with it (the guard's edge
  // envelope is certified for the exit stack alone — sweeping taught us the
  // hard way that a reframe HELD to the last frame pushes edge-marginal
  // content past the frame bounds). Same content, new staging — an internal
  // payoff at the seam, on every long scene in the film (host scenes already
  // walk between the widened stage blocks — fix 15; this covers the data
  // rooms). Pure function of (gt, groupDur) — scrub-safe, guard-clean.
  // 100-JUDGE PANEL / Phase 4 item 4.1 — BREAK THE LONG HOLDS: the rule is
  // "no scene group over ≈30s without a reframe, prop arrival, or sub-cut",
  // and the film holds THREE 42-50s stages (D-07: aiDatacenter c6-ai 49.9s,
  // fundSplit c8-fund 42.5s, oddsSpread c8-odds 50.1s — the three longest
  // single-scene holds on the map). Their groups get the reframe at the
  // same amplitudes from 9s (the cap's windows run 8-13s there), and the
  // scenes themselves carry the OTHER half of the fix: a second CONTENT
  // arrival at the stage's own 55% seam (see the drawers — beatP-keyed, so
  // it lands once per stage no matter where the cap's seams fall).
  // M5 FIX (market review §2 — THE MOTION BUDGET IS UNDER-SPENT): the
  // mid-scene reframe returns in its LEAN form. The retired tick fought
  // the drift because it ran every ~4s at small amplitudes — constant
  // small motion reads nervous. This version fires ONCE per long group
  // (≥12s), at the group's own 50% seam, and HOLDS: a slow 2.4s operator
  // re-frame (±30px lateral, hash-signed direction, +1.5% push-in) that
  // completes and stays — the second half of every 30-90s stage is a
  // genuinely different camera composition, which is exactly what the
  // parked-hold findings sampled. The guard's EXACT-camera pass is the
  // referee for the wider envelope.
  // F-15 (verdict report — THE QUIET PARTS READ EXPENSIVE): the reframe's
  // gate lifts 12s → 16s. With whip+punch+seam payloads already carrying the
  // 12s seams, a re-frame on a 12-15s group stacked three operator events
  // inside one window; 16s reserves the re-frame for the genuinely long
  // stages where the second half needs its own composition.
  if (groupDur >= 16000 && reactionAt(sceneKey, gt, groupDur) === 0) {
    const reP = clamp01((gt - groupDur * 0.5) / 2400);
    if (reP > 0) {
      const dir = groupIdx % 2 === 0 ? 1 : -1;
      const e = easeOutCubic(reP);
      // amplitudes guard-arbitrated: 18px + 0.8% keeps the reframe inside
      // the full-bleed plate's own edge envelope when it stacks onto the
      // hero pushes (the toneRoom edge hits in the sweep were the 30/1.5%
      // first cut). The reframe SKIPS reaction windows — one operator
      // event at a time; stacking the re-frame onto the reaction push was
      // the exact 'two systems fighting' failure the U10 retirement named.
      camX += dir * 18 * e;
      camScale *= 1 + 0.008 * e;
    }
  }
  // U14 (market review §3.4 — NO PARKED PAGES): the disclaimer rooms and
  // the takeaways stage get a SLOW PUSH — a one-way 3.5% scale push across
  // the group's body (skipping reaction windows, whose own push owns the
  // frame). The static-plate scenes stop reading as parked pages.
  if ((sceneType === 'quoteCard' || sceneType === 'takeaways') && reactionAt(sceneKey, gt, groupDur) === 0) {
    camScale += 0.035 * easeInOutSine(clamp01(gt / Math.max(6000, groupDur * 0.8)));
  }
  // U4 (Visual Quality Review — CUT ON THE SENTENCE): the sentence-boundary
  // re-frame. Three hash-signed modes per (beat, sentence): 0 stays wide,
  // 1 pushes 4.5% with a 22px lateral truck, 2 pushes 7.5% toward the
  // framing side (a pseudo-close-up; on host scenes it leans toward the
  // presenter). Eases 300ms from the boundary — a CUT, not a drift — and
  // skips reaction windows (one operator event at a time, the U10 law).
  // The report's 1.6× close-up was capped to this register: the collision
  // guard's certified edge envelope + rubric rule 10 (no clipped content)
  // outrank amplitude. Measurable: inter-frame framing deltas at every
  // sentence boundary in a 30fps clip.
  if (cutSeed >= 0 && cutP > 0 && reactionAt(sceneKey, gt, groupDur) === 0
    // U6/F-17 companion: the fraudDocs room runs at its own certified
    // deep-push register (hero 0.13 + scenePush 0.12) where the content-edge
    // clamp forces camX ≥ +63 — its re-anchored amount column (F-17) is
    // safe at THAT state, so the scene skips the sentence-cut layer.
    && sceneKey !== 'c7-firstbrands') {
    // Guard round 2: the end screen and comment-prompt CTAs seat their host
    // hard against the right margin — the sentence cut skips them entirely
    // (a still camera is the premium read on a CTA frame).
    const cutAllowed = sceneType !== 'endScreen' && sceneType !== 'commentPrompt';
    if (cutAllowed) {
    const h = ((cutSeed * 2654435761) ^ (groupIdx * 97)) >>> 0;
    let mode = h % 3;
    // Guard round 1 (collision sweep): the close mode pushed host-family
    // figures (end screen, comment prompts, wide seats) past the frame edge
    // under the exact camera — the host envelope owns its margin, so host
    // scenes demote the close to a push.
    const hostFamily = sceneType === 'host' || sceneType.includes('host');
    if (hostFamily && mode === 2) mode = 1;
    if (mode !== 0) {
      const dirX = (h >>> 8) % 2 === 0 ? 1 : -1;
      const e = easeOutCubic(clamp01(cutP));
      camScale *= 1 + (mode === 1 ? 0.04 : 0.06) * e;
      camX += dirX * (mode === 1 ? 18 : 24) * e;
      if (mode === 2) camY -= 8 * e;
    }
    }
  }
  // U-04 (F-05): THE CONTENT-EDGE FLOOR. The collision guard certified the
  // caption/title/watermark bands but never swept the frame's left/right
  // CONTENT edges under the stacked camera terms (drift + whip + hero truck
  // + reframe can compound to ±120px+). Empirical evidence: the ch6
  // covenantClock serif title drew as "onceptual — not a guaranteed
  // sequence" for 41s — the "C" off-frame. screen_x = 960 + camX +
  // (design_x − 960)·scale, so the worst left content (the x=110 serif
  // title, 50px margin) stays on-frame while |camX| ≤ 960 − 900·scale.
  // The bound is symmetric (protects right-edge content too), a pure
  // function of the current scale, and sits BEFORE the reaction push (the
  // reaction is a guard-exempt close-up beat that may crop by design).
  {
    // F53 (V17 review): the clamp skipped entirely once 960 - 900*scale
    // went non-positive (scale > 1.0667) — deep pushes had NO edge
    // protection (the “onceptual…” defect class). The bounds now come
    // from the real content extremes (design 110..1810, 20px margin);
    // when both cannot clear, the title side keeps its protection.
    const lo = 850 * camScale - 940;
    const hi = 940 - 850 * camScale;
    // REVIEW FIX attempt for B7 (the inverted clamp) was tried and REVERTED
    // after panel review: the symmetric-interval clamp let the camera drift
    // further left on cold-open reframes and clipped the "10%" block's left
    // edge. The F53 behavior (title side keeps its protection) is restored —
    // no reproducible defect frame ever showed the right-edge loss, so the
    // original protection wins.
    if (lo > hi) {
      if (camX < lo) camX = lo;
    } else {
      if (camX > hi) camX = hi;
      if (camX < lo) camX = lo;
    }
  }
  // PANEL-12 / P2-6 (report §14.6): THE REACTION SHOT — a held-expression
  // beat on the twist (c8-fund), the paradox resolve (c7-paradox) and the
  // final takeaway (c9-three). The camera pushes toward the host's head
  // zone (pivot = his chest, so the head RISES into frame while the feet
  // stay clear of the caption band), while the scene's host renders at
  // faceScale 1.4 with the talk envelope paused — the same clock (both
  // consume reactionAt(), a pure function of sceneKey/gt/groupDur, so
  // they can never drift apart).
  // Amplitudes are calibrated per scene against the collision guard's
  // EXACT-camera pass: the paradox/takeaway frames carry wide reading
  // columns (1800px) that a 1.3× push would shove past the frame edge,
  // so those run gentler and let the face close-up carry the emotion;
  // fundSplit's right-column host can take the full travel. The guard
  // sweep (tools/render-check.mjs, dense exit/mid grid) is the referee.
  const rP = reactionAt(sceneKey, gt, groupDur);
  // AN-4 (Visual Quality Review round 2 — THE FINALE ARRIVES): the film's
  // last chapter ran the same camera energy as minute 2 — the closer
  // ('KNOW WHERE IT BREAKS. GET PAID FOR IT.') landed with setup-level
  // amplitude, so completion energy sagged exactly where the film asks to
  // be shared. Chapter 10 statements carry a +3% arrival push (eased over
  // 1.2s, inside the content-edge clamp that still runs below): the finale
  // reads as an arrival, not another beat.
  if (chapterIdx === 10 && (sceneType === 'bigText' || sceneType === 'stampCard')) {
    camScale += 0.03 * Math.min(1, gt / 1200);
  }
  // the pre-reaction camera (the reaction beat is guard-exempt — see the
  // guardCamState publish below the exit grammar)
  const prX = camX, prY = camY, prS = camScale;
  if (rP > 0) {
    const spec = REACTIONS[sceneKey];
    // A1/U1 (market visual audit — THE HOSTLESS PUSH): on statement beats
    // the serif block IS the frame's content — a 1.44× push toward the
    // host's chest cropped the type at the frame edges and DOF-washed the
    // words. Statement reactions now take a capped, vertical-only push
    // centered on the host's chest zone, so the character swells while the
    // statement keeps its margins.
    const isStmt = sceneType === 'bigText' || sceneType === 'stampCard';
    const ampEff = isStmt ? Math.min(spec.amp, 0.12) : spec.amp;
    const rs = 1 + ampEff * rP;
    camX = camX * rs + (isStmt ? 0 : (960 - spec.px)) * (rs - 1);
    camY = camY * rs + (540 - (isStmt ? 620 : spec.py)) * (rs - 1);
    camScale *= rs;
  }
  // P1-2 + PANEL-12/P2-2 (report §14.2): scene EXIT — a 4-GRAMMAR
  // ROTATION, stable and ordered by group index (deterministic):
  //   0 — the ivory lift (the house style; kept)
  //   1 — truck-out: the camera slides left and breathes out as the scene
  //       recedes (replaces the lift on every third group)
  //   2 — the K-wipe-through: the brand's own sweep CLOSES a scene (it
  //       already opens every chapter) — drawn over the frame in
  //       drawFrame's exit block; the camera itself holds still.
  //   3 — THE CHARACTER EXIT (PHASE 3, audit §8): the host WALKS the
  //       scene out, taking the last word with him — camera HOLDS while
  //       camState.exitCharP carries the exit progress to scenes-host,
  //       which plays the keyed walk cycle toward the stage edge. The
  //       audit: "camera-only exits are why scene changes feel like
  //       slide transitions."
  // The exit-lift monotony was the panel's finding: one repeated gesture
  // is not a rotation, and the visual interrupt cadence must match the
  // score's. Short groups (< 1.4s) never exit-animate (no flicker).
  let charExit = 0;
  if (groupDur > 1400 && !isFinalGroup) {
    const exitP = clamp01((gt - (groupDur - 420)) / 420);
    const exitStyle = ((groupIdx % 4) + 4) % 4;
    if (exitP > 0) {
      const e = Math.pow(exitP, 1.5);
      if (exitStyle === 0) {
        // the house lift — lift 34px, recede 1.5%
        // PHASE 3 sweep finding: on FULL-FIGURE HOST scenes (type 'host')
        // the lift's camY pushes the registered apex band past the top
        // edge (c9-close: apex design top 59.7 at rig 2.64, groundY 696;
        // screen top = 30.9 + camY·1.06 -> -5px at e=1 — a crop the old
        // %3 rotation never landed on this group). The audit's own rule
        // — "the exit stack yields when it would crop" — applied to the
        // lift: host scenes take the TRUCK (side motion, apex-safe).
        if (sceneType === 'host') {
          camX -= 26 * easeInQuad(exitP);
          camScale *= 1 - 0.012 * exitP;
        } else {
          camY -= 34 * e;
          camScale *= 1 - 0.015 * e;
        }
      } else if (exitStyle === 1) {
        // truck-out — slide 26px left, breathe out 1.2%
        camX -= 26 * easeInQuad(exitP);
        camScale *= 1 - 0.012 * exitP;
      }
      // exitStyle 2: the K-wipe closes the scene; camera holds
      // exitStyle 3: the character walks the scene out AND the camera
      // carries the apex-safe truck — groups whose only host cannot walk
      // (perched side hosts, the close-up outro) still get a visible exit,
      // never a dead hold; walkable hosts compound the walk on top.
      if (exitStyle === 3) {
        charExit = e;
        camX -= 26 * easeInQuad(exitP);
        camScale *= 1 - 0.012 * exitP;
      }
    }
  }
  camState.exitCharP = charExit;
  // PLAYBOOK D3 (report §8.3 — KILL THE EDGE-VIOLATION CLASS): the
  // sweep's 1,227 edge violations were exit-window content pushed past
  // the frame bound by the exit grammar + max push scale compounding.
  // The exit stack now yields when it would crop: exit lifts/trucks are
  // clamped so the effective scale NEVER exceeds 1.06 during the exit
  // window (the certified envelope for the shipped layouts), and the
  // whole-camera hard cap holds at 1.12 (the hero-move ceiling). This
  // is the structural fix — layouts no longer depend on per-scene
  // hand-tuning to stay inside the frame.
  // whole-camera hard cap holds at 1.12 (the hero-move ceiling). This
  // is the structural fix — layouts no longer depend on per-scene
  // hand-tuning to stay inside the frame.
  // U-09 (un-stall the camera): the 1.12 cap parked every push at ~55% of
  // its authored travel (targets reach 1.22–1.29) — statements froze for
  // their last 5–8 seconds. The cap rises to the authored 1.29; the exit
  // window below still trades scale for motion so nothing crops.
  // REVIEW FIX E1 (end-screen crop): the farewell frame's top band — the
  // channel lockup, the tagline and the SUBSCRIBE click target — must never
  // crop. The U-09 retention pace push stacked with the scene push hit
  // camScale 1.253 on the split end-screen group (measured), pushing the
  // lockup into the fixed watermark and the SUBSCRIBE box off the top edge.
  // The end screen gets a hard camera cap and a bounded horizontal envelope.
  if (sceneType === 'endScreen') {
    if (camScale > 1.06) camScale = 1.06;
    if (camX < -36) camX = -36;
    if (camX > 36) camX = 36;
    if (camY < -20) camY = -20;
  }
  if (camScale > 1.29) camScale = 1.29;
  // VFX-R2 P15 (F15/U4): the retention pacing gate — a group longer than
  // 10.5 s carries its own sub-beat: a slow centre push that keeps the
  // frame visibly changing for every second the hold runs (the 2-4s
  // pattern-interrupt cadence the premium benchmarks cut to). Pure
  // function of gt — scrub-safe, no per-frame allocations.
  if (groupDur > (T.motion.holdMaxS + 0.5) * 1000) { // VFX-R2 P19 (U6): the hold cap is the token
    const pr = gt < 1200 ? 0 : gt > groupDur ? 1 : (gt - 1200) / (groupDur - 1200);
    const paceK = pr * pr * (3 - 2 * pr); // smoothstep — the drift reads as intent
    camScale *= 1 + 0.11 * paceK;
  }
  if (groupDur > 1400) {
    const exitP0 = clamp01((gt - (groupDur - 420)) / 420);
    if (exitP0 > 0 && camScale > 1.06) {
      // the exit recede must not compound with a high push: trade the
      // scale for pure motion (the lift/truck still reads; the crop dies)
      camScale = 1.06 + (camScale - 1.06) * (1 - exitP0);
    }
  }
  // REVIEW FIX (F-30/F-31 ROOT CAUSE — THE COMPOSITE PUSH EXCEEDS THE
  // CERTIFIED EDGE ENVELOPE): the camera stack (scene push + chapter hero
  // move + reframe + statement dolly) is additive, and on the ch10
  // checklist beat the composite measured scale 1.2169 — beyond the
  // collision registry's certified 1.052 envelope. At that scale the
  // design-space checklist card (right edge x1750) renders 30-120px past
  // the frame: the "N/5 answered" pill and the worked-example chip were
  // CUT by the frame edge (rendered 24:30). One clamp at the composite
  // restores the invariant for every scene: scale <= 1.20 keeps any
  // design content at x <= 1750 on-frame (960 + 790 * 1.20 = 1908), and
  // the 1.4% trim on the one beat that exceeded it is invisible.
  camScale = Math.min(camScale, 1.20);
  camX = Math.max(-100, Math.min(100, camX));
  // F-30/F-31 (scene-scoped cap): the checklist card + worked-example panel
  // span to design x1780; ANY camera beyond ~1.08 pushes their right edge
  // off-frame (the composite measured 1.217 AFTER the reaction stack). The
  // checklist keeps a gentle 1.08 push with +-40px of truck — on-frame at
  // every certified camera state, still a move, not a parked page.
  if (sceneType === 'checklist') {
    camScale = Math.min(camScale, 1.08);
    camX = Math.max(-40, Math.min(40, camX));
  }
  camState.dx = camX * camScale;
  camState.dy = camY * camScale;
  camState.scale = camScale;
  // guardCamState carries the PRE-REACTION camera for the collision guard:
  // the reaction push is a 1.2s emotional BEAT — the same transient class
  // as the cut punch (scalePunch), which the guard already exempts by
  // design (it is not part of camState either). Steady framing (push,
  // drift, whip, hero moves, exit grammar) is asserted exactly; the beat
  // crops the way every close-up in flat-animation cinema does. The exit
  // grammar and the reaction window never co-occur (gt 0.42d vs d-420),
  // so the pre-reaction stash is exact whenever a reaction is live.
  guardCamState.dx = rP > 0 ? prX : camX;
  guardCamState.dy = rP > 0 ? prY : camY;
  guardCamState.scale = rP > 0 ? prS : camScale;
  ctx.translate(960 + camX, 540 + camY);
  ctx.scale(camScale, camScale);
  ctx.translate(-960, -540);
  // P1-9: the truck roll — applied around the frame centre after the
  // camera stack so it reads as the camera body tilting, not the scene
  if (roll !== 0) {
    ctx.translate(960, 540);
    ctx.rotate(roll);
    ctx.translate(-960, -540);
  }
}

/** P1-2 — per-chapter ENTRY styles: each chapter's first scene group opens
 *  with its own signature entrance (rotating family of four, all light-
 *  register: white/ivory washes, never dark). Drawn over the scene, under
 *  the captions, decaying inside 520ms. */
function chapterEntry(ctx: CanvasRenderingContext2D, W: number, H: number, gt: number, chapterIdx: number): void {
  const DUR = 520;
  if (gt < 0 || gt > DUR) return;
  const p = clamp01(gt / DUR);
  const fade = 1 - p;
  const style = chapterIdx % 4;
  ctx.save();
  if (style === 0) {
    // settle — a soft ivory veil thins out while the content settles down
    ctx.globalAlpha = 0.34 * fade;
    ctx.fillStyle = '#0E1830';
    ctx.fillRect(0, 0, W, H);
  } else if (style === 1) {
    // iris — a soft white ring retreats to the edges, opening the frame
    const k = 0.12 + 0.95 * easeOutCubic(p);
    const g = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.78);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(Math.min(0.98, k), 'rgba(255,255,255,0)');
    g.addColorStop(1, `rgba(14,24,48,${0.5 * fade})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  } else if (style === 2) {
    // wipe — a warm slab slides off right, revealing the scene behind it.
    // U-06 (audit F-10): the slab was #FFFCF4 — chapters 3/7/11 opened on a
    // near-white flash against the midnight brand (the exit fades were
    // already re-specced to navy; the entry was not). The slab now carries
    // the film's own deep navy with the gold leading edge the K-wipe uses.
    const x = easeOutCubic(p) * W;
    ctx.globalAlpha = 0.46 * fade + 0.14;
    ctx.fillStyle = '#0B1326';
    ctx.fillRect(x, 0, W - x, H);
    ctx.globalAlpha = 0.5 * fade;
    ctx.fillStyle = 'rgba(217,169,60,0.55)';
    ctx.fillRect(x - 6, 0, 6, H);
  } else {
    // K-wipe — the brand's own sweep opens the chapter (a lighter, faster
    // pass of the chapter-card transition)
    kWipe(ctx, W, H, gt * 1.6, DUR * 1.6);
    ctx.globalAlpha = 0.18 * fade;
    ctx.fillStyle = '#0E1830';
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
}

/** Draw one complete frame of the video at absolute time tMs. */
export function drawFrame(
  ctx: CanvasRenderingContext2D,
  tl: Timeline,
  tMs: number,
  opts: RenderOptions
): void {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const t = clamp01(tMs / Math.max(1, tl.durationMs)) * tl.durationMs;
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  // 100-JUDGE PANEL REPORT (defect D11 — THE EDGE NOISE BAND): the scene
  // backgrounds paint in design space inside the camera transform, so a
  // positive camX exposed a transparent strip at the frame's left edge —
  // the grain's overlay composite over transparency printed the RAW tile
  // as RGB static down the whole strip (measured: 75px band, mean lum 115
  // vs 222 room, on every trucked scene's dense-mid frames). A screen-
  // space base coat under everything makes camera-exposed strips show
  // clean paper — the class dies for every scene and every camera state.
  ctx.fillStyle = PALETTE.bgTop;
  ctx.fillRect(0, 0, W, H);
  // v9 (report P0-1): per-frame collision-guard reset (no-op unless the
  // harness enabled it — zero cost in the studio render path)
  if (collisionGuard.enabled) resetGuard(`t=${Math.round(t)}ms`);
  // PHASE 1 (100-Judge audit Table 6): the scale-law figure registry and
  // the prop-ledger usage registry reset per frame alongside the guard —
  // the harness asserts THIS frame's stagings and props, never stale ones.
  resetFigureRegistry();
  resetOccupancy(); // PHASE 3: the area-occupancy registry resets with the rest
  resetPropLedger();
  resetRailTag(); // AUDIT-PASS F25: the one-tag law's per-frame flag
  resetPropDraws();
  // PHASE-0 (§7-D2): the caption-vs-headline registry resets per frame, so
  // a scene's declared headline only suppresses captions on its own frame.
  resetHeadlineDedup();

  const beat = beatAt(tl, t);
  const group = groupAt(tl, t);
  if (!beat || !group) {
    ctx.restore();
    paintBg(ctx, W, H, t);
    return;
  }

  const gt = t - group.startMs;
  const groupDur = Math.max(1, group.endMs - group.startMs);
  const bt = t - beat.startMs;
  const beatDur = Math.max(1, beat.endMs - beat.startMs);
  // PHASE 3 COMPOSITION: the frame's family context — scene drawers read
  // it to register figure/hero-object occupancy against the family floors
  // (composition.ts). Pure per-frame state, reset with the registries.
  {
    const sceneType = beat.beat.scene.type as string;
    setFrameContext({
      W, H,
      sceneKey: (beat.beat.scene as { sceneKey?: string }).sceneKey ?? sceneType,
      sceneType,
      family: familyOf(sceneType),
      chapterIdx: beat.chapter,
      t,
    });
  }
  // UPGRADE P2 (visual review): the chrome "transition headline floor" (late
  // in drawFrame) re-draws the declared headline during a chapter's 520ms
  // entry window — while the scene's own header draws too, so both stacked
  // at full alpha ("The gate / The gate" at 0:00.5). Publish ownership
  // BEFORE the scene draws: headline() stands down when the floor owns it.
  {
    const fb = tl.beats.find((b) => b.chapter === beat.chapter);
    camState.headlineOwnedByChrome = !!(fb && t < fb.startMs + 520)
      && familyOf(beat.beat.scene.type as string) !== 'host';
  }
  // v8: this chapter's ambient tone rides the background wash
  const chapterTone = CHAPTER_TONES[Math.min(beat.chapter, CHAPTER_TONES.length - 1)];
  // B15 (MINT MONOTONY): the wash tint derives from the chapter.
  setWashChapter(beat.chapter);

  // speaking state + word times (local to beat)
  const wordTimes: number[] = [];
  // 100-JUDGE AUDIT (Part 8.2): the word texts, filtered and ordered EXACTLY
  // like wordTimes — the viseme estimator consumes the pair 1:1.
  const wordTexts: string[] = [];
  let speaking = false;
  for (const s of beat.sentences) {
    const sLocal = s.startMs - beat.startMs;
    // 100-JUDGE AUDIT (root-cause fix): this check compared ABSOLUTE time
    // `t` against BEAT-LOCAL `sLocal`, so `speaking` was false for every
    // beat that starts after ~30s of film time — silently zeroing the talk
    // envelope, the word-accent nods, the smear and the viseme on every
    // later beat (the panel's "frozen mouth" verdict, finally explained).
    // The correct comparison is bt (beat-local) against sLocal (beat-local).
    if (bt >= sLocal - 60 && bt <= sLocal + s.audioDurMs + 200) speaking = true;
    for (const w of s.words) {
      const wt = sLocal + w.t;
      if (wt >= bt - 2000 && wt <= bt + 400) {
        wordTimes.push(wt);
        wordTexts.push(w.w);
      }
      if (wt > bt + 400) break;
    }
  }
  // P1-6 (report §12.6): the active sentence, film-wide. The last sentence
  // that has started by t (held through the breath gap after it ends — the
  // pose holds too, then springs into the next sentence's gesture).
  const flat = sentencesFor(tl);
  let sIdx = -1;
  for (let i = 0; i < flat.length; i++) {
    if (flat[i].startMs <= t) sIdx = i;
    else break;
  }
  const activeSent = sIdx >= 0 ? flat[sIdx] : null;
  const prevSent = sIdx >= 1 ? flat[sIdx - 1] : null;
  // the same onsets poseAt consumes, in the group clock (g.t)
  const beatToGroup = beat.startMs - group.startMs;
  const gWordTimes = wordTimes.map((wt) => wt + beatToGroup);

  // P0-1 root fix (100-judge audit, Table 2): scene props INHERIT the
  // group's opening beat. Beats 2-5 of a multi-beat scene group ship `{}`
  // (the gauge group's debates/source/gaugeTo live only on beat 1), so the
  // debate cards VANISHED for ~75% of the scene — the audit frame's "left
  // 55% of the canvas empty while the headline promises contrasting
  // answers". The group is ONE continuous scene; its props must persist.
  // Current-beat keys still win (per-beat overrides stay possible).
  const groupFirstBeat = tl.beats[group.beatIdx];
  const sceneProps: Record<string, any> =
    groupFirstBeat && groupFirstBeat !== beat
      ? { ...groupFirstBeat.beat.scene, ...beat.beat.scene }
      : beat.beat.scene;
  // REVIEW UPGRADE U-02 (THE SIGNATURE CHARACTER SYSTEM — report §4.3):
  // the Banker is named ON SCREEN once per chapter, on the chapter's first
  // host beat. The scene already renders s.note as a chip; the director
  // supplies it from the timeline (first beat of the chapter whose scene
  // type is 'host'), so every chapter carries the same entrance ritual
  // without touching the script data. Benchmarks: After Skool / Sprouts
  // keep a recurring, NAMED character constant across the runtime.
  if (String(beat.beat.scene.type) === 'host' && sceneProps.note === undefined) {
    let firstHost = (signatureIndex as WeakMap<Timeline, Record<string, number>>).get(tl);
    if (!firstHost) {
      firstHost = {};
      for (const b of tl.beats) {
        if (b.beat.scene.type === 'host' && firstHost[String(b.chapter)] === undefined) {
          firstHost[String(b.chapter)] = b.beatIndex;
        }
      }
      (signatureIndex as WeakMap<Timeline, Record<string, number>>).set(tl, firstHost);
    }
    if (firstHost[String(beat.chapter)] === beat.beatIndex) {
      sceneProps.note = 'the Banker \u00B7 private credit, deconstructed';
    }
  }
  // PART-3 R3: the group's seam-payload kind — a deterministic content event
  // ('host' = the presenter grips in, 'rule' = an annotation rule draws on,
  // 'pulse' = the hero object pulses) that fires at EVERY group start,
  // including the 12s-cap re-split seams (the camera-only reframe class).
  const allGroups = groupsFor(tl);
  const groupIdx = allGroups.indexOf(group);
  // R4a: the group's index within its own sceneKey sequence (same key,
  // counting only the groups BEFORE this one) — the seam-mirroring key.
  const sceneKeyStr = (group as unknown as { sceneKey?: string }).sceneKey
    ?? (tl.beats[group.beatIdx].beat.scene as { sceneKey?: string }).sceneKey ?? '';
  const seamIdx = allGroups.filter((g2, gi) =>
    gi < groupIdx &&
    ((tl.beats[g2.beatIdx].beat.scene as { sceneKey?: string }).sceneKey ?? '') === sceneKeyStr
  ).length;
  const SEAM_EVENTS: Array<'host' | 'rule' | 'pulse'> = ['host', 'rule', 'pulse'];
  const g: SceneCtx = {
    ctx,
    W,
    H,
    beatT: bt,
    // B18 (Visual Quality Audit — ENTRANCES STILL ON-SCREEN AT MID-SCENE):
    // the scene clock IS the beat clock now. The old g.t (= sceneT) reset
    // at every 12s-cap re-split (traced: 5738 -> 14 mid-beat), so every
    // entrance keyed on it RE-RAN mid-scene — the pie legend ghosted at
    // 55% of its beat, the +44% bar a stub at 55%, pills re-landing over
    // chart titles. beatT (t - beat.startMs) runs the whole scene run
    // continuously (traced 238 -> 13738 without a reset): entrances fire
    // ONCE, loops never snap. sceneT stays for the few callers that
    // genuinely want the re-split-local clock.
    t: bt,
    sceneT: bt + (beat.startMs - tl.beats[group.beatIdx].startMs),
    d: groupDur,
    p: clamp01(gt / groupDur),
    beatP: clamp01(bt / beatDur),
    s: sceneProps,
    beat: beat.beat,
    speaking,
    wordTimes,
    wordTexts,
    gWordTimes,
    sentenceId: activeSent?.lineId,
    prevSentenceId: prevSent?.lineId,
    sentenceT: activeSent !== null ? t - activeSent.startMs : undefined,
    sentenceDurMs: activeSent ? activeSent.endMs - activeSent.startMs : undefined,
    channelName: opts.channelName,
    nextVideoTitle: opts.nextVideoTitle,
    // 100-JUDGE PANEL / Phase 4 item 4.3: the beat's chapter index — the
    // value-plane rotation's key (theme.valuePlaneFor(g.chapterIdx)).
    chapterIdx: beat.chapter,
    beatIdx: beat.beatIndex,
    // PART-3 R3: this group's seam-payload kind (see the note above).
    seamEvent: SEAM_EVENTS[((groupIdx % 3) + 3) % 3],
    seamIdx,
    // U-1/F-AD-1: the motion-floor schedule for THIS beat (sentence onsets
    // + hold-cap fills), consumed as revealStep/revealFrac by the scenes.
    ...(() => {
      const rev = revealStepsFor(
        beat.sentences.map((s2) => ({ startMs: s2.startMs - beat.startMs, text: s2.text })),
        beatDur,
      );
      const st = revealStateAt(rev, bt);
      return { revealStep: st.step, revealFrac: st.frac, revealCount: st.total };
    })(),
  };

  // scale context for non-1080p targets (design grid is 1920×1080)
  const sx = W / 1920;
  const sy = H / 1080;
  ctx.save();
  ctx.scale(sx, sy);
  // camera v2: scene-aware push/pull + consistent drift (PATCH 5)
  // P1-2: + chapter hero moves, bigText anticipation, scene exits
  // PANEL-12 / P2-2+P2-6: + exit-grammar rotation (groupIdx) and the
  // reaction-shot push (sceneKey) — both deterministic in (gt, groupDur)
  // (groupIdx was hoisted above the SceneCtx build for the seam payload)
  // U4: the sentence-cut state — the VOICE is the cut clock. The current
  // sentence index (beat-local) and the 300ms ease progress from its
  // boundary; the first sentence never cuts (the scene entrance owns the
  // opening frame).
  let cutSeed = -1, cutP = 0;
  {
    const sents = beat.sentences;
    for (let si = 0; si < sents.length; si++) {
      const sLoc = sents[si].startMs - beat.startMs;
      if (bt >= sLoc) { cutSeed = beat.beatIndex * 31 + si; cutP = clamp01((bt - sLoc) / 300); }
    }
    if (cutSeed >= 0 && cutSeed % 31 === 0) { cutSeed = -1; cutP = 0; }
  }
  cameraV2(ctx, gt, groupDur, beat.beat.scene.type, beat.chapter, groupIdx, beat.beat.scene.sceneKey,
    groupIdx === allGroups.length - 1, cutSeed, cutP);
  // 1-2% scale punch that decays over 160ms right after each hard cut
  // PANEL-12 / P2-3 (report §14.3): bigText and stampCard land the film's
  // loudest words — their punch amplifies 0.035 → 0.05 so the cut itself
  // carries the slam.
  // BLUEPRINT Phase 5 (report §11): scene changes become HARD CUTS with a
  // 5% punch on the new staging — the punch rises to 0.05 for EVERY scene
  // (AMP.cutPunch), because the ivory dissolve that used to carry scene
  // changes is now reserved for chapter boundaries.
  // P3 hero register: the statement slams punch at HERO.punch (0.075 —
  // 2.5x the ambient cut) — the cut itself carries the slam.
  const punchAmp =
    beat.beat.scene.type === 'bigText' || beat.beat.scene.type === 'stampCard'
      ? HERO.punch
      : AMP.cutPunch;
  const punch = scalePunch(gt, 200, punchAmp);
  if (punch !== 1) {
    ctx.translate(960, 540);
    ctx.scale(punch, punch);
    ctx.translate(-960, -540);
  }

  const drawer = SCENES[beat.beat.scene.type] ?? hostScene;
  // BLUEPRINT Phase 4 (report §11): the TWO-FRAME CAMERA SMEAR on data
  // slams — a 45%-alpha re-draw of the scene offset 10px for the first
  // 66ms of every bigText / stampCard group: the visible two-frame
  // discontinuity the eye reflexively tracks, the cheapest impact money
  // can buy. The ghost draws UNDER the solid pass; the guard is muted
  // for the ghost so only the solid geometry is asserted. Render cost:
  // 2 scene draws on 2 frames per slam (~+1% on cuts).
  const slamGhost =
    (beat.beat.scene.type === 'bigText' || beat.beat.scene.type === 'stampCard') && gt < 66
      ? Math.sin((gt / 66) * Math.PI)
      : 0;
  if (slamGhost > 0.02) {
    const gEnabled = guardRef.enabled;
    guardRef.enabled = false;
    ctx.save();
    ctx.globalAlpha = 0.45 * slamGhost;
    const gx = (groupIdx % 2 === 0 ? 1 : -1) * 10 * slamGhost;
    ctx.translate(gx, 0);
    try {
      g.chapterTone = chapterTone;
      drawer(g);
    } catch { /* the ghost is decorative — a throwing ghost never fails the frame */ }
    ctx.restore();
    guardRef.enabled = gEnabled;
  }
  // B9 RE-SPEC: the room-family ledger resets every frame; the scene's
  // scenePlate re-declares it and the rail draws AFTER the camera restore.
  setRoomFamily(null);
  // B-TRACK (§4.2): the room look resets to the STUDIO before every drawer
  // call — scenes-data's bg() flips it to the DATA LAB for data beats; host
  // and statement scenes keep the ivory studio.
  setRoomLook('studio');
  try {
    g.chapterTone = chapterTone;
    drawer(g);
  } catch (err) {
    // PANEL-9 R5 (silent white frames): a throwing scene used to render a
    // blank background with NO trace — in a 35,049-frame render that is a
    // silent defect shipped to YouTube. The frame still renders (a bad
    // frame beats a dead render on an 8 GB laptop), but the failure is now
    // counted, logged once per scene, and surfaced to the studio UI via
    // __sceneRenderErrors so the render summary can list them.
    const sceneId = `ch${beat.chapter + 1}·${beat.beat.scene.type}@${(t / 1000).toFixed(1)}s`;
    if (!sceneRenderErrors.some((e) => e.scene === sceneId)) {
      const msg = err instanceof Error ? err.message : String(err);
      sceneRenderErrors.push({ scene: sceneId, message: msg });
      console.warn(`[director] scene render error (${sceneId}):`, msg);
      if (process.env.SCENE_ERR_STACK) console.warn(err instanceof Error ? err.stack : err);
    }
    paintBg(ctx, 1920, 1080, gt, chapterTone);
  }
  // U-2 (Visual Quality Review round 2 — THE NUMBER FLASH, the content
  // micro-shot): the sentence-cut layer already reframes the CAMERA on
  // sentence boundaries; what the pacing census still missed was a CONTENT
  // event between build and settle. Every ~3rd sentence that carries a
  // number flashes a stat card in the top-right band (104..232px — below
  // the 92px watermark, above the tallest pillar tops at 288) for 1.5s:
  // the sentence's own first number in the display serif + a 3-word
  // kicker. The card registers as content and SKIPS itself whenever any
  // registered rect intersects the seat — content density wins over the
  // device, never the reverse. Benchmark: visible change every 3-5s
  // (overseeros scene-length median 3.62s), number readable at feed (MG).
  {
    const sents = beat.sentences;
    let fsi = -1;
    for (let si = 0; si < sents.length; si++) {
      if (bt >= sents[si].startMs - beat.startMs) fsi = si;
    }
    if (fsi > 0 && (beat.beatIndex * 7 + fsi) % 3 === 2) {
      const sLoc = sents[fsi].startMs - beat.startMs;
      const fAge = bt - sLoc;
      if (fAge >= 0 && fAge <= 1500) {
        const sText = String(sents[fsi].text ?? '');
        // the sentence's own number — digits as written, or the script's
        // spelled-out numbers converted ('ten percent' → '10%'): the flash
        // never shows a number the voice does not say.
        const WORD_NUM: Record<string, string> = { one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10', eleven: '11', twelve: '12', twenty: '20', thirty: '30', forty: '40', fifty: '50', sixty: '60', seventy: '70', eighty: '80', ninety: '90', hundred: '100' };
        let flashNum = '';
        const numM = /-?\$?[\d][\d.,]*\s*(?:%|bn|x|percent|times)?/.exec(sText);
        if (numM) flashNum = numM[0];
        else {
          const wordM = /\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred)\b(?:\s+(percent|times))?/i.exec(sText);
          if (wordM && WORD_NUM[wordM[1].toLowerCase()]) {
            flashNum = WORD_NUM[wordM[1].toLowerCase()] + (wordM[2] === 'percent' ? '%' : wordM[2] === 'times' ? 'x' : '');
          }
        }
        if (flashNum) {
          const flash = { x: 1150, y: 104, w: 706, h: 128 };
          const hits = guardRects().some((r2) =>
            r2.x < flash.x + flash.w && r2.x + r2.w > flash.x
            && r2.y < flash.y + flash.h && r2.y + r2.h > flash.y);
          if (!hits) {
            const fa = Math.min(1, fAge / 260) * (fAge > 1200 ? Math.max(0, (1500 - fAge) / 300) : 1);
            ctx.save();
            ctx.globalAlpha = 0.92 * fa;
            ctx.fillStyle = 'rgba(11,19,38,0.88)';
            roundRect(ctx, flash.x, flash.y, flash.w, flash.h, 16);
            ctx.fill();
            ctx.strokeStyle = rgba(PALETTE.gold, 0.55 * fa);
            ctx.lineWidth = 1.5;
            roundRect(ctx, flash.x, flash.y, flash.w, flash.h, 16);
            ctx.stroke();
            ctx.fillStyle = PALETTE.gold;
            ctx.fillRect(flash.x, flash.y, 5, flash.h);
            ctx.textAlign = 'left';
            setFont(ctx, 30, 700, FONT_UI);
            ctx.fillStyle = '#C9A84C';
            const kicker = sText.split(/\s+/).slice(0, 3).join(' ').toUpperCase();
            ctx.fillText(kicker, flash.x + 34, flash.y + 40);
            setFont(ctx, 62, 700, FONT_DISPLAY);
            ctx.fillStyle = '#F2EFE6';
            ctx.fillText(flashNum, flash.x + 34, flash.y + 102);
            ctx.restore();
            registerRect('u2-flash', flash.x, flash.y, flash.w, flash.h, 'content');
          }
        }
      }
    }
  }
  // 100-JUDGE PANEL / Phase 3 item 1 — THE EMITTER PARTICLE LAYER (report
  // §6 Phase 3, p.17): world atmosphere between the scene drawer and the
  // fgBokeh lens plane — heat shimmer over the datacenter, gold motes over
  // the money rooms, cold drift over the mood chapters, dust in the walk
  // scenes. Pure functions of (t, camState), per-chapter materials via
  // emitterKindFor(), the 120-particle cap structural in particles.ts.
  // Budget note (the report's own): +8-12% per-frame render cost — well
  // inside the Dell budget; statement frames (bigText/stampCard) get none,
  // the same register the fgBokeh skip uses.
  {
    const kind = emitterKindFor(beat.beat.scene.type);
    if (kind !== 'none') {
      drawParticles(ctx, 1920, 1080, t, kind, beat.chapter * 13 + 7);
    }
  }
  // U-06 (THE PRESENCE UPGRADE — the host enters the data scenes): beats that
  // declare `hostSlot: 'left' | 'right'` in their scene props get a compact
  // silent presenter at that side slot — fading in over ~0.7 s from beatT
  // 300ms, standing on the room floor (groundY 756, rig 1.35), pointing INTO
  // the scene's hero mass with the contact point gesture. This is the
  // character-to-data relationship premium stick-man films are judged on;
  // the host was absent from 15 of 20 data scenes. Data-driven via script
  // props, so scenes keep full layout control.
  // U2 (Visual Quality Review F9/F10/F16 — THE PRESENCE LAW): the slot
  // props inherit from the RUN's opening beat (slotPropsFor) so a presenter
  // declared on beat one PERSISTS through every continuation beat and 12s
  // cap seam — the pop-in/pop-out class is dead. He enters by WALKING
  // (once per run, keyed to the RUN clock so cap seams never replay the
  // entrance), and the rig clamps to the 22%-of-frame presence floor.
  {
    const sceneNow = beat.beat.scene as Record<string, unknown>;
    const sceneFirst = groupFirstBeat.beat.scene as Record<string, unknown>;
    const slotProps = slotPropsFor(sceneFirst, sceneNow);
    const slot = slotProps.hostSlot as string | undefined;
    // F5 (PREMIUM FIX PACK): pikToggle already draws its OWN presenter (the
    // coin-stack balancer, right of the chart). The director's slot host
    // stood in as a SECOND identical banker on the same frame — cast
    // clutter with no interaction between the two figures. One presenter
    // owns the beat: the slot host is skipped on pikToggle.
    const skipSlot = sceneNow.type === 'pikToggle';
    if ((slot === 'left' || slot === 'right') && !skipSlot) {
      const runT = t - tl.beats[group.beatIdx].startMs;
      const rig = slotRig(slotProps.hostRig as number | undefined);
      // R4b (Premium Visual Audit — SIDE ROTATION): two wide-lane scenes
      // (covLiteShift) flip the presenter's flank on alternating chapter/run
      // parity, so the film's data rooms alternate left/right occupancy
      // instead of parking him on one side for 27 minutes.
      // A6 (market visual audit — THE MIRRORED PLATE): valueLiquidity is
      // REMOVED from the rotation — its panels span 323-1808 (the full
      // width), so the mirrored flank at 1750 stood INSIDE the redemption
      // queue panel and plated its title and dots row. It keeps its
      // certified left lane (the same rule covenantClock and maturityWall
      // already obey: no mirror where the mirror's seat is inside data).
      // DESIGN CHOICE (certified clearance): covenantClock keeps
      // its declared side (its lanes span the full width — the mirrored
      // flank would plate the lane labels) and maturityWall keeps its
      // declared side (the mirrored flank at 1920-300 lands INSIDE the
      // 63% bar's band 1365-1565). The mirrored run also mirrors the
      // contact target (design x flips around the frame centre) so the
      // hand still LANDS on the hero mark.
      const SIDE_ROTATE_TYPES = new Set(['covLiteShift']);
      const rotateSide = SIDE_ROTATE_TYPES.has(String(sceneNow.type))
        && (beat.chapter + seamIdx) % 2 === 1;
      let slotEff = rotateSide ? (slot === 'left' ? 'right' : 'left') : slot;
      const hostTarget0 = slotProps.hostTarget as [number, number] | undefined;
      // the mirrored cov-lite flank presents the 2023 column — a shorter
      // bar whose top sits ~145px lower than the 48% column's, so the
      // mirrored target drops to that column's top (design y 645) instead
      // of floating at the un-mirrored height.
      // U-REVIEW F7.3 (THE POINT LANDS ON THE DATA): statement beats
      // (bigText carrying a payoff field) never declared a hostTarget — the
      // presenter pointed at the air beside the payoff bars. The payoff
      // band's own right edge (bandX1 1240, baseY 744) is the default
      // contact point, so the fingertip lands ON the chart.
      const statementNoTarget = String(sceneNow.type) === 'bigText'
        && (sceneNow as Record<string, unknown>).dotPayoff !== undefined
        && !hostTarget0;
      const ROTATED_TARGET_Y: Record<string, number> = { covLiteShift: 645 };
      const targetEff = statementNoTarget
        ? ([1240, 620] as [number, number])
        : rotateSide && hostTarget0
          ? ([1920 - hostTarget0[0], ROTATED_TARGET_Y[String(sceneNow.type)] ?? hostTarget0[1]] as [number, number])
          : hostTarget0;
      const hxRaw = (slotProps.hostX as number | undefined) ?? (slot === 'left' ? 230 : 1640);
      // A6 (market visual audit): the mirrored cov-lite host seats at 420 —
      // the old 640 put the host's body INSIDE the 2023 column's band
      // (588-700) with the arm covering the "10%" numeral. 420 keeps the
      // presenter clear of the column (envelope right edge 575 vs bar 588)
      // while the solved fingertip still lands ON the column's edge.
      // U-REVIEW F3.3: the mirrored cov-lite staging threw the presenter to
      // the LEFT seat (300) while the bars owned the left half — the right
      // 40% of the frame stayed empty (13:00). The mirrored seat moves to
      // the right aisle: presenter occupies the void, fingertip still
      // reaches the columns' read edge.
      const ROTATED_HOST_X: Record<string, number> = { covLiteShift: 1560 };
      const hx = rotateSide
        ? (ROTATED_HOST_X[String(sceneNow.type)] ?? 1920 - hxRaw)
        : hxRaw;
      // PART-3 R6 (THE EVENT CLOCK): the presenter never holds one pose for
      // more than ~4s — on a deterministic 4s cadence he re-keys to the
      // wry attitude (a take-lite with brow + head tilt) for 900ms, then
      // springs back to the point. Hash-keyed phase per sceneKey so scenes
      // desync; pure function of gt (scrub-safe).
      const phase = ((gt + hashStr(String((sceneNow.sceneKey as string) ?? '')) * 4000) % 4000);
      const takeP = phase < 900 ? clamp01(phase / 260) * (1 - clamp01((phase - 700) / 200)) : 0;
      const baseH = slotEff === 'left' ? { ...POSES.pointR } : { ...POSES.pointL };
      // AUDIT-PASS F28/U09 — THE SENTENCE-KEYED ACTING CYCLE: the slot host
      // held ONE pointing silhouette for whole 10-20s holds (the verified
      // holds on c11-host2/c9-vl). The base pose now re-keys PER SENTENCE
      // across the contact-safe cycle [point, present, count] — the near
      // arm stays owned by the contact verb, so the cycle restages the
      // body (lean, far arm, attitude) while the hand keeps its data.
      // Selection is a pure hash of the sentence id; the first 300ms of a
      // sentence BLENDS in (no pose snap). Scrub-safe.
      const sentStartLocal = activeSent ? Math.max(0, activeSent.startMs - beat.startMs) : 0;
      // F06 (review — THE FIST-AT-CHIN IDLE): the cycle's third pose was
      // count2 — the far fist parked at the chin like a microphone. The
      // slot cycles to talkC instead: a low, symmetric-register talking
      // gesture that never lifts a hand to the face.
      const cycPool = [baseH, { ...POSES.present }, { ...POSES.talkC }];
      const cycPick = Math.floor(hashStr(String(activeSent?.lineId ?? String(sceneNow.sceneKey ?? ''))) * 3) % 3;
      const cycK = easeOutCubic(clamp01((bt - sentStartLocal) / 300));
      const poseCycle = cycK > 0 ? blendPose(baseH, cycPool[cycPick], 0.85 * cycK) : baseH;
      const poseH = takeP > 0 ? blendPose(poseCycle, POSES.wry, takeP * 0.6) : poseCycle;
      // U-03 (audit F-04/F-11 — THE ACTING PASS): a beat may arm
      // `hostReact: { atMs, pose }` — at beat-local time the presenter
      // blends toward the named pose (260ms in, 700ms hold, 250ms release)
      // and returns. Deterministic, scrub-safe.
      const react = slotProps.hostReact as { atMs?: number; pose?: string } | undefined;
      let poseH2 = poseH;
      // REVIEW FIX (F5 — REACTIONS UNDER THE CARD): chapter openers are
      // backdated 900ms under the dissolve (timeline.ts), so a react armed
      // at ~0-900ms fired while the card still covered the frame — the
      // audience only saw the release. While a chapter card window is live,
      // reaction blends hold at the base pose; the acting starts when the
      // room is actually visible.
      const underCard = tl.chapterCards.some((cc) => t >= cc.startMs && t < cc.endMs);
      if (react && react.pose && !underCard) {
        const dt = bt - (react.atMs ?? 0);
        const k = dt >= 0 && dt < 950
          ? Math.min(1, dt / 260) * (1 - Math.max(0, (dt - 700) / 250))
          : 0;
        const rp = (POSES as unknown as Record<string, Pose | undefined>)[react.pose];
        if (k > 0 && rp) poseH2 = blendPose(poseH, rp, k);
      }
      // PART-3 R1 (CONTACT IS MANDATORY): `hostTarget: [x, y]` (design
      // space) + optional `hostHand` ('point' | 'fist') — the near arm
      // IK-solves so the hand LANDS on the scene's hero object.
      // A5 (market visual audit — THE AIR POINT): statCards beats shipped a
      // FIXED script target [1452, 470] while the scene's row layout shifts
      // left beside the presenter — the fingertip parked ~115px in empty
      // air right of the last card on every statCards beat. The target is
      // now COMPUTED from the scene's own measured layout (the same
      // statCardsLayout the scene draws with): the fingertip aims at the
      // last card's inner edge, inside the rig's reach envelope.
      let hostTarget = targetEff;
      if (String(sceneNow.type) === 'statCards') {
        const lay = statCardsLayout(slotProps);
        // F-12 (THE FINGERTIP LEAVES THE LABEL): the computed target sat
        // 40-55px INSIDE the end card — on its label text. The aim moves to
        // the card's EDGE zone (4px inside the border, at mid-height): the
        // touch lands on the card frame, never on the type.
        hostTarget = slotEff === 'left'
          ? [lay.x0 + 4, lay.railY - 160]
          : [lay.x0 + lay.rowW - 4, lay.railY - 160];
      }
      // U-1/F-B2 — the upstreamFlow row SHIFTS for a left-slot presenter
      // (the scene and this target both read the same measured layout, so
      // the fingertip lands on the highlighted card's edge wherever the
      // row moved — never on a stale script coordinate).
      if (String(sceneNow.type) === 'upstreamFlow') {
        const lay = upstreamFlowLayout(slotProps);
        const hi = Math.max(0, Math.min(3, Number(slotProps.highlight ?? 0)));
        const zoomK = 1.25;
        const cxu = lay.x0 + lay.gap * hi;
        hostTarget = [cxu - (lay.bw * zoomK) / 2 + 6, lay.y - 8];
      }
      // REVIEW FIX — THE AIR POINT ON THE RESTORED CHIPS BEATS: chipsRow
      // beats declare a script target mid-rail; with the TDZ crash fixed the
      // pills are live again, and the fingertip must land on a REAL object.
      // The aim is the TICKER RAIL band beside the presenter (the scene's
      // baseline+96 band, always drawn) — on the host's own side of the
      // rail, inside the reach envelope (the drawSlotHost clamp is the
      // final guarantee). Focus-plate beats aim at the plate's top frame.
      if (String(sceneNow.type) === 'chipsRow') {
        // VFX-PATCH P8: the aim computes from the scene's own measured rail
        // geometry — the hard-coded [hx±170, 585] pointed at empty air below
        // the pills (the engine's own 46-121px reach-violation logs).
        hostTarget = chipsRowTarget(slotProps as Record<string, unknown>, String(slotEff),
          (t: string, size: number) => { setFont(ctx, size, 600, FONT_UI); return ctx.measureText(t).width; });
      }
      // REVIEW FIX (U6.2 — THE TWIST BRACE): on the c9 gate beat the
      // valuation panel dips 12px when the VO lands "That is a restriction"
      // (the scene dips it from beatT 5000). The presenter's grip moves
      // DOWN the panel's edge with the same clock — he braces the panel as
      // it sinks: one physical metaphor, character and data in contact.
      if (String(sceneNow.type) === 'valueLiquidity' && String(slotProps.mode) === 'gate') {
        const pullK = easeOutCubic(clamp01((bt - 5000) / 700));
        if (pullK > 0) hostTarget = [330, 540 + 45 * pullK];
      }
      // AUDIT-PASS F06/U04 — THE CHAIN-FLOW CONTACT LAYOUT: the script's
      // declared chain targets logged 48-249px beyond the effective rig's
      // reach (the engine's own staging-violation log). The target now
      // computes from the cascade's own geometry (chainFlowTarget — the
      // same x0/nodeX/zoom math the scene draws with), so the fingertip
      // lands ON the highlighted card's edge on every run, mirrored or not.
      if (String(sceneNow.type) === 'chainFlow') {
        hostTarget = chainFlowTarget(slotProps, seamIdx, 1920, 1080,
          Math.max(0, Math.min(3, Number(slotProps.highlight ?? 0))));
      }
      // REVIEW UPGRADE U-01 — THE LAYOUT-TARGET LAW (report §4.2): the five
      // scenes named in the review's flaw report (CD-1, SB-1, FX-2's stale
      // script coordinates) now aim the presenter from the scene's own
      // layout helpers, not from hand-written script points. Each helper
      // mirrors the scene's measured geometry, so the fingertip lands ON
      // the object's frame wherever the layout shifts.
      if (String(sceneNow.type) === 'loanTicket') {
        hostTarget = loanTicketTarget(slotProps, 1920, 1080, seamIdx);
      }
      if (String(sceneNow.type) === 'defaultGrid') {
        hostTarget = defaultGridTarget(slotProps, 1920, 1080);
      }
      if (String(sceneNow.type) === 'maturityWall') {
        hostTarget = maturityWallTarget(slotProps, 1920, 1080);
      }
      if (String(sceneNow.type) === 'covenantClock') {
        hostTarget = covenantClockTarget(slotProps, 1920, 1080);
      }
      if (String(sceneNow.type) === 'valueLiquidity' && String(slotProps.mode) !== 'gate') {
        hostTarget = valueLiquidityTarget(slotProps, 1920, 1080);
      }
      // UPGRADE-PACK P1 — THE LAYOUT-DRIVEN SEAT (covLiteShift): the script
      // seat (1300) predates the scene's widened bar spread (the columns
      // stand at 660/1110), so the rig-1.93 body envelope plated the gold
      // 2025 column and the clamped grip landed ON its face. Seat and target
      // now compute from the bars' own geometry — the presenter stands clear
      // of the hero column and grips its near edge, never its fill.
      let seatOverride: number | undefined;
      if (String(sceneNow.type) === 'covLiteShift' && Array.isArray(slotProps.bars) && (slotProps.bars as unknown[]).length > 0) {
        const bwC = 150, gapC = 300;
        const pcts = (slotProps.bars as Array<{ pct?: number }>).map((b) => Number(b?.pct ?? 0));
        const hiC = Math.max(0, pcts.indexOf(Math.max(...pcts)));
        const x0C = 960 - (pcts.length * (bwC + gapC) - gapC) / 2;
        const barRight = x0C + hiC * (bwC + gapC) + bwC;
        const barTopY = 1080 * 0.64 - 460 * (Math.max(...pcts) / 100);
        hostTarget = [barRight - 4, Math.max(330, barTopY + 70)];
        seatOverride = Math.min(W - 220, barRight + 110 * rig + 44);
        slotEff = slot; // the computed seat owns the flank — no mirror rotation
      }
      const hostHand0 = (slotProps.hostHand as 'point' | 'fist' | undefined) ?? 'point';
      // UPGRADE U4b/U4c — THE GRIP HAND ON THE NEAR OBJECT: chipsRow focus
      // beats aim at the focus plate's near frame (fist grips its edge, not
      // a fingertip hover) and covenantClock beats grip the lane's end post
      // — the presenter holds the timeline he is explaining. The script's
      // declared hand stays authoritative everywhere else.
      const handOverride: 'point' | 'fist' | undefined =
        String(sceneNow.type) === 'chipsRow' && slotProps.focus ? 'fist'
          : String(sceneNow.type) === 'covenantClock' ? 'fist'
          : undefined;
      const hostBriefcase = slotProps.hostBriefcase === true;
      // U-1c — PICK-UP-AND-CARRY: the beat may declare `hostCarry` (the
      // previous beat's stat rides in the presenter's hand); the grip verb
      // replaces the point so the hand holds, not hovers.
      const carry = slotProps.hostCarry as { big: string; label?: string } | undefined;
      const hostHand = carry ? 'fist' as const : (handOverride ?? hostHand0);
      // U-1d — REACTION BEFORE PRESENTATION: at the beat's counter-land
      // clock (1400ms — the same clock the data scenes' counters settle on)
      // the presenter blends a 0.42 shock recoil for ~700ms, THEN holds the
      // point. The character visibly reacts to the number before presenting
      // it. Deterministic in bt — scrub-safe.
      let poseH3 = poseH2;
      {
        const rDt = bt - 1400;
        const rk = rDt >= 0 && rDt < 700
          ? Math.min(1, rDt / 240) * (1 - Math.max(0, (rDt - 460) / 240))
          : 0;
        if (rk > 0) poseH3 = blendPose(poseH2, POSES.shock, 0.42 * rk);
      }
      // U7 (upgrade plan — THE SEAT-TO-SEAT WALK EVENT): on single-scene
      // holds of ≥9s the presenter takes one real step along his lane
      // (~90px, keyed walk pose) between bt 6800-8300ms — a physical event
      // inside the hold, not just the idle wry cycle. Deterministic in
      // (gt, bt, beat) — scrub-safe.
      let walkShift = 0;
      let poseH4 = poseH3;
      if (beat.endMs - beat.startMs >= 9000) {
        const wK = clamp01((bt - 6800) / 350) * (1 - clamp01((bt - 8300) / 300));
        if (wK > 0) {
          walkShift = (slotEff === 'left' ? 1 : -1) * 90 * easeInOutSine(clamp01((bt - 6800) / 1500));
          const stridePhase = (((bt - 6800) / 850) % 1 + 1) % 1;
          poseH4 = blendPose(poseH3, Stickman.walkPose(stridePhase, 1, rig), 0.75 * wK);
        }
      }
      // U-REVIEW F5.1 (THE FACE ANSWERS THE SENTENCE — SLOT HOST): the slot
      // host's pose never passes through poseAt's sentence cycle, so its
      // brows held one state across the film. The active sentence's own
      // words key the brow channels here — questions raise, negation/risk
      // furrows — fading in over 600ms of the sentence. Deterministic.
      if (activeSent && activeSent.words && activeSent.words.length) {
        const sentTxt = activeSent.words.map((w) => w.w).join(' ');
        const sentStartLocal2 = Math.max(0, activeSent.startMs - beat.startMs);
        const browK2 = Math.min(1, Math.max(0, bt - sentStartLocal2) / 600);
        if (browK2 > 0.02 && sentTxt) {
          if (sentTxt.includes('?')) {
            poseH4 = { ...poseH4, browRaise: (poseH4.browRaise ?? 0) + (0.85 - (poseH4.browRaise ?? 0)) * browK2 };
          } else if (/\b(not|no|never|cannot|doesn't|don't|risk|default|fraud|alleged|fail|fails|failed|loses|lost|wrong|hidden|false)\b/i.test(sentTxt)) {
            poseH4 = { ...poseH4, browAngle: (poseH4.browAngle ?? 0) + (16 - (poseH4.browAngle ?? 0)) * browK2 };
          }
        }
      }
      // UPGRADE-PACK P2 — THE REVOLVING-DOOR GATE: the 12s scene cap splits
      // one continuous scene run into ~12s groups, and the character-exit
      // grammar fired at EVERY group end — the presenter walked out of frame
      // (left seats exit THROUGH the frame edge: half a body clipped at the
      // margin, only the reaching arm left on screen) and walked back in
      // 0.4s later, mid-explanation. The walked exit now fires only when the
      // scene actually ENDS (the next group is a different sceneKey); inside
      // one run the presenter stays planted across the cap seams.
      const nextGroupP2 = allGroups[groupIdx + 1];
      const sameRunNext = nextGroupP2
        ? ((tl.beats[nextGroupP2.beatIdx].beat.scene as { sceneKey?: string }).sceneKey ?? '') === sceneKeyStr
        : false;
      // PART-2 FIX (F-01 — THE EMPTY HAND-OFF FRAME): at a run's end the
      // character walked OUT during the last ~420ms while the next group's
      // statement slam only lands ~350ms in — the hand-off rendered a
      // near-empty room at full attention (verified ch0 21.1s). When the
      // next group is a STATEMENT scene the presenter HOLDS his mark to the
      // cut; the slam itself is the change (cut-on-motion, the Becker/
      // Kurzgesagt grammar — never dead air before a beat change).
      const nextSceneType = nextGroupP2
        ? String((tl.beats[nextGroupP2.beatIdx].beat.scene as { type?: string }).type ?? '')
        : '';
      const STATEMENT_NEXT = nextSceneType === 'bigText' || nextSceneType === 'stampCard';
      const exitPEff = sameRunNext || STATEMENT_NEXT ? 0 : (camState.exitCharP ?? 0);
      drawSlotHost(ctx, {
        W: 1920, H: 1080, gt: runT, bt,
        sceneKey: String(sceneNow.sceneKey ?? ''),
        // PART-2 FIX (F-08 — THE EDGE-CLIPPED SEAT): a declared seat plus the
        // hero camera truck could push the body envelope past the frame
        // (loanTicket intro ~186s: body bisected). The seat clamps with the
        // scenes' keepOnScreenX law (margin = half body + 40) BEFORE the
        // walk shift is added.
        slot: slotEff as 'left' | 'right',
        // U-REVIEW F10.2: the seat clamp derives from the LIVE transform —
        // the camState-based clamp ran on stale camera terms and pulled
        // right-seated presenters back ONTO the data lanes (10:00/12:10).
        // U-REVIEW F10.2: the clamp margin is the TORSO half-width (+40px), not the
        // guard's full-body envelope — over-reserving pulled right-seated
        // presenters back onto the data lanes under push cameras.
        hostX: seatSafeX(ctx, (seatOverride ?? hx), hostTorsoMargin(rig)) + walkShift, rig, pose: poseH4,
        hostTarget, hostHand, briefcase: hostBriefcase,
        carry,
        // REVIEW FIX (F-18): the beat's tone feeds the expression floor —
        // the scene's declared tone wins, else the chapter wash tone.
        tone: ((sceneNow as { tone?: string }).tone
          ?? (CHAPTER_TONES[Math.min(beat.chapter, CHAPTER_TONES.length - 1)] as string)
          ?? 'neutral') as 'up' | 'down' | 'gold' | 'neutral',
        exitP: exitPEff,
        // AUDIT-PASS F29 — THE BODY SETTLES: a volume-preserving squash on
        // each sentence onset (settleSquash, the card-landing law) — the
        // body answers its own re-keying instead of swapping poses dead.
        // The panel review found the shipped 6% register sampled to ~1.3%
        // vertical at the slot rig (sub-perceptual against the pose blend);
        // the settle amplitude doubles-and-a-half (capped at the walk's own
        // 12% feed register) so the settle READS at 1080p and at the twin.
        squash: Math.min(0.12, (1 - settleSquash(bt - sentStartLocal).sy) * 2.5),
        // U01 (review — THE MUTE CAST): the slot host speaks in sync with
        // the narration — the same fields the hostScene path passes.
        talk: g.speaking ? talkAt(g.beatT, g.wordTimes) : 0,
        wordTimes: g.wordTimes,
        wordTexts: g.wordTexts,
        beatT: g.beatT,
      });
      // PART-5 UPGRADE A — THE ANNOTATOR PASS: on long data holds the host's
      // hand draws a gold circle / underline ON the hero object (the declared
      // hostTarget), keyed to the RUN clock so cap seams never replay it.
      // BTA_BEFORE=1 renders the un-upgraded film for evidence pairs.
      const annotD = beat.endMs - tl.beats[group.beatIdx].startMs;
      // REVIEW FIX E3 (ring on host): the annotator ring must annotate the
      // SCENE's hero object, never the presenter. Skip the pass when the
      // declared target sits inside the host's own envelope (verified
      // ring-on-head at 12:03.2, ring-on-hips at 20:12.2).
      const annotAwayFromHost = hostTarget
        ? Math.abs(hostTarget[0] - (seatOverride ?? hx)) > 170
          || Math.abs((hostTarget[1] ?? 0) - (540 - 0)) > 260
        : false;
      if (process.env.BTA_BEFORE !== '1' && annotAwayFromHost && hostTarget
        && annotatorWants(String(sceneNow.type), runT)
        && (groupDur - gt) > 600) {
        // CO-5: plate scenes annotate their own hero geometry — the scene
        // exports the anchor (loanTicket: the highlighted row band), so the
        // ring never hangs on the projected reach point (air between the
        // ticket edge and the presenter).
        // PREMIUM-10 U5: the four target scenes get the same law — their
        // annotators re-derive the scene's own geometry, so the ring lands
        // ON the object (the verified air-ring on maturityWall dies here).
        const annotType = String(sceneNow.type ?? '');
        const annotAnchor = annotType === 'loanTicket'
          ? loanTicketAnnotator(sceneNow as Record<string, unknown>, 1920, 1080, seamIdx)
          : annotType === 'defaultGrid'
            ? defaultGridAnnotator(sceneNow as Record<string, unknown>, 1920, 1080)
            : annotType === 'maturityWall'
              ? maturityWallAnnotator(sceneNow as Record<string, unknown>, 1920, 1080)
              : annotType === 'covenantClock'
                ? covenantClockAnnotator(sceneNow as Record<string, unknown>, 1920, 1080)
                : annotType === 'valueLiquidity'
                  ? valueLiquidityAnnotator(sceneNow as Record<string, unknown>, 1920, 1080)
                  : null;
        drawAnnotatorPass(ctx, {
          x: annotAnchor ? annotAnchor.x : hostTarget[0],
          y: annotAnchor ? annotAnchor.y : hostTarget[1],
          // PART-2 (panel round-2): on statCards the ring hugs the numeral —
          // the 150px ring's left arc crossed the card's own text line.
          rx: annotAnchor ? annotAnchor.rx : (String(sceneNow.type ?? '') === 'statCards' ? 112 : 150),
          ry: annotAnchor ? annotAnchor.ry : (String(sceneNow.type ?? '') === 'statCards' ? 64 : 92),
          gt: runT,
          sceneKey: sceneKeyStr,
          seamIdx,
          sceneType: String(sceneNow.type ?? ''),
        });
      }
    }
  }
  // MARKET VISUAL REVIEW B4 (FURNITURE THAT READS AS ARTIFACTS): the
  // chapter accent — the tilted framed glyph at the left wall — is
  // RETIRED. The 100-judge panel read it as "a tilted dark chart icon
  // floating top-left … render debris or a broken asset": an unexplained
  // mark pulls the viewer out of the narration for the second it takes to
  // ask "what is that?". The B3 set rotation (stage.ts) now carries the
  // room identity instead — architecture that reads as architecture.
  // (chapterAccent() itself stays in effects.ts for the studio toolkit.)
  // B19 (Visual Quality Audit — THE TEXTURE STACK NEVER COMMITS): the
  // foreground bokeh pass is CUT. The near lens plane was the audit's
  // named defect twice ("soap bubbles over data" — the panel verdict the
  // codebase already recorded once — "and are back in the render"): 18
  // soft discs at alpha 0.075-0.13 add transcode noise over every reading
  // surface and commit no depth cue. The committed depth stack is the
  // stage world's own planes + the vignette; the lens plane is gone.
  // (fgBokeh skips statement frames above — now it skips every frame.)
  ctx.restore();
  // B9 RE-SPEC (Visual Quality Audit §3.2 — FURNITURE COLLISIONS): the
  // chapter room-rail is FIXED room architecture — it draws HERE, in
  // screen space outside the camera, so its relationship to the fixed
  // watermark and the frame edges is permanent. (The camera-riding rail
  // clipped off the top edge at the raised register and slid into the
  // watermark band at the lowered drift — the audit's recurring
  // "watermark collides with the stat-chip row" class.) x >= 0.17W keeps
  // it horizontally clear of the channel lockup; see theme.drawRoomRail.
  // C3 FIX (100-JUDGE PANEL REPORT §2.3 — FIXED CHROME ON SPARSE FRAMES):
  // on frames whose registered content sits below the composition system's
  // own 18% hero floor (the cold open's first second, the chapter dividers),
  // the fixed chrome is literally the only structured content on screen —
  // it stops competing by fading to HALF ALPHA. The occupancy metric reads
  // the frame's own registered rects (the chrome registers separately, so
  // it never measures itself).
  // F04/U9 (V17 review): the chrome alpha STEPPED 1 -> 0.5 in one frame at
  // every dense-to-sparse cut — a recurring flicker on the watermark and
  // progress bar. It now eases over ~250ms; a frame-time jump > 400ms (a
  // scrub or a seek) snaps instead of easing, so determinism survives.
  const chromeA = smoothChrome(registeredAreaFraction(1920, 1080) < 0.18 ? 0.5 : 1, t);
  {
    const rf = getRoomFamily();
    if (rf) {
      ctx.save();
      if (chromeA < 1) ctx.globalAlpha = chromeA;
      // U3 (Visual Quality Review F3 — THE QUIET RAIL): the 4-6 unreadable
      // colored mini-pills are replaced by ONE readable identity element —
      // a hairline tape rule, the chapter's own label in readable type,
      // and a gold tick walking the rule (pure function of t, scrub-safe).
      // F15 (review — THE TRIPLE LOCKUP): the data scenes draw their own
      // serif headline — the rail tag stands down on those frames so the
      // top band reads as one identity system, not three stacked lockups.
      const NO_HEADLINE_TYPES = new Set([
        'host', 'bigText', 'stampCard', 'quoteCard', 'commentPrompt', 'endScreen', 'takeaways',
      ]);
      drawRoomRailQuiet(ctx, 1920, 1080, rf, opts.channelName, beat.chapter, t,
        NO_HEADLINE_TYPES.has(String(beat.beat.scene.type)));
      // P2 U12 (ONE DESIGNED ROOM PER CHAPTER FAMILY): the wall object, the
      // horizon prop and the desk surface — the fundSplit grade — land right
      // after the rail, same screen-space call site, same fixed relationship
      // to the watermark. Families without a room key (the close, the end
      // screen) keep the clean stage.
      drawChapterRoom(ctx, 1920, 1080, rf);
      ctx.restore();
    }
  }
  // BLUEPRINT Phase 5 (report §11 — the reaction close-up's CONTENT
  // RECEDE): during every reaction window the data content recedes in
  // VALUE around the host's zone (a soft radial white veil, brightest at
  // the frame edges, clear at the host) while the camera pushes 0.22-0.28
  // toward him and the face draws 1.65-1.8×. The beat reads as a true
  // close-up without moving a single content rect — the guard stays
  // exact. Pure function of the same reactionAt() clock the camera and
  // the scene drawer consume; drawn under the captions.
  //
  // 100-JUDGE PANEL REPORT (defect D1 — THE DOUBLE EXPOSURE): this block
  // used to run INSIDE the camera transform, so dofPass's blurred buffer —
  // which already contains the camera's pixels — was drawn back THROUGH
  // the same transform and scaled a second time: every reaction frame
  // shipped as a double-exposure (the twist, the paradox resolve, the
  // final takeaway — the film's three most important beats). The DOF and
  // veil now composite in SCREEN space after ctx.restore(), with the
  // subject pivot mapped through the exact camera transform
  // (translate(960+camX, 540+camY) · scale(sc) · translate(-960,-540),
  // camX = camState.dx/sc because camState publishes dx = camX·sc), and
  // the disc/veil radii tracking the push so the sharp zone stays ON the
  // face at the new close-up register.
  // 100-JUDGE VISUAL AUDIT (Fix 2): the register's value is published as
  // reactionNow so the group-exit block can yield its K-wipe while a
  // reaction is live — one transition owns the frame at a time.
  let reactionNow = 0;
  {
    // 100-JUDGE VISUAL AUDIT (Fix 2 — THE REACTION REGISTER): the reaction
    // window stacked THREE value treatments on one frame — DOF blur at full
    // strength, a 0.34 white veil, and (when the window touched the group
    // exit) the K-wipe sweep + its own ivory cap. The recapSplit twist frame
    // measured every content pixel at ~25% alpha: "a loading screen" at the
    // feed, on the film's most important beat class. One register now owns
    // the close-up: the reaction veil. DOF recedes to 0.8, the veil to 0.22
    // (still a true close-up read — the face-zone disc stays sharp), and the
    // exit K-wipe YIELDS while a reaction is live (one transition at a time).
    const rP = reactionAt(beat.beat.scene.sceneKey, gt, groupDur);
    if (rP > 0.04) {
      const spec = REACTIONS[beat.beat.scene.sceneKey];
      const sc = camState.scale;
      const camXs = camState.dx / sc;
      const camYs = camState.dy / sc;
      const px = (spec?.px ?? 960);
      const py = (spec?.py ?? 540) - 140;
      const cx = sx * (960 + camXs + sc * (px - 960));
      const cy = sy * (540 + camYs + sc * (py - 540));
      const k = sc * sx; // world→screen scale factor for the disc radii
      // 100-JUDGE PANEL / Phase 3 item 3 — DEPTH OF FIELD on the reaction
      // windows (report §6 Phase 3, p.17). The blurred world composites
      // EXCEPT the host's disc — his head zone stays sharp (the close-up
      // gains literal focus), the room behind him collapses. Strength
      // rides the same reactionAt() clock as the camera push and the
      // veil; drawn BEFORE the veil so the value recede stacks on top.
      // PLAYBOOK D2: full close-up register — the clear disc to 420px so
      // the face zone stays sharp at the 0.9-1.1 push amplitudes.
      // F4 (PREMIUM FIX PACK): the 0.8 DOF + 0.22 white veil read as FOG on
      // the film's loudest beats (the c4-question strip shows the serif
      // dissolving under milk). The register halves: DOF 0.4, veil 0.10 —
      // (F56: the veil is NAVY #0B1326, not ivory as an older comment
      // claimed; the values below are the shipped truth.)
      // the close-up reads through focus + face scale, not through wash.
      dofPass(ctx, W, H, rP * 0.4, { x: cx, y: cy, r: 420 * (W / 1920) * k });
      const veil = ctx.createRadialGradient(cx, cy, 340 * (W / 1920) * k, cx, cy, 1250 * (W / 1920) * k);
      veil.addColorStop(0, 'rgba(255,255,255,0)');
      veil.addColorStop(1, rgba('#FFFFFF', 0.10 * rP));
      ctx.fillStyle = veil;
      ctx.fillRect(0, 0, W, H);
    }
    reactionNow = rP;
  }

  // P1-2 (report) + PANEL-12/P2-2: the exit/enter dissolves — grammar-aware.
  // BLUEPRINT Phase 5 (report §11): EXITS STOP LIFTING TO IVORY EVERY
  // GROUP — the ivory veil is reserved for CHAPTER BOUNDARIES (the last
  // group of a chapter) and the K-wipe; the audit read the every-group
  // dissolve as the film BLINKING every 10-20 seconds ("segment over,
  // check your phone"). Scene changes are now hard cuts carried by the
  // 5% punch + whip-truck; the camera exit grammar (lift / truck-out /
  // K-wipe rotation) still runs — motion, not veils, closes scenes.
  // ARRIVALS keep a 140ms breath at 0.10 — enough to soften the cut's
  // jaggies, small enough to read as a hard cut.
  // U-09 (F-14): the exit-veil magnitude, published for the transition
  // content floor below (the block scopes its own `white`).
  let exitWhitePub = 0;
  {
    const groups = groupsFor(tl);
    const gIdx = groups.indexOf(group);
    const isChapterBoundary =
      gIdx === groups.length - 1 || groups[gIdx + 1]?.beatIdx !== undefined
        ? (() => {
            const nextG = groups[gIdx + 1];
            const nextBeat = tl.beats[nextG?.beatIdx ?? 0];
            return nextBeat ? nextBeat.chapter !== beat.chapter : true;
          })()
        : true;
    // U-08: align the overlay exit grammar with the camera's (groupIdx % 4)
    // — the overlay rotated on %3, so ~1 group in 6 held motionless "for a
    // wipe that never came", then hard-cut.
    const exitStyle = ((gIdx % 4) + 4) % 4;
    let white = 0;
    if (groupDur > 1400) {
      const exitP = clamp01((gt - (groupDur - 420)) / 420);
      // the ivory veil ONLY at chapter boundaries (and the K-wipe close
      // keeps its reduced 0.22 breath — the sweep carries it)
      // 100-JUDGE VISUAL AUDIT (Fix 2): the exit yields to a live reaction
      // window — veil cap 0 for the non-chapter styles and NO K-wipe while
      // reactionNow > 0.04. The twist close-up never again dissolves under
      // a transition sweep.
      const reactive = reactionNow > 0.04;
      // B2a FIX (100-Judge report — WASHED TRANSITION FRAMES): the 0.5
      // chapter-boundary ivory cap dropped whole data-scene frames below
      // feed contrast (the audit's washed-transition class). Data-family
      // scenes cap the veil at 0.22 — the exit motion (the truck) still
      // reads; the frame keeps committed ink. Statement/host scenes keep
      // their caps (the slam owns those frames).
      // U14 (Market Visual Review defect #5 — THE GHOST FRAME DIES): the
      // outgoing veil had no CONTENT FLOOR — on sparse scenes (host,
      // statement) the outgoing figure AND furniture could both drop below
      // visibility in the same window (the 18:30 near-blank frame). The
      // report's rule: hard-cut instead of fading when the outgoing scene
      // is sparse. SPARSE FAMILIES NOW EXIT ON THE HARD CUT (veil 0) — the
      // 5% punch + whip-truck carries the motion; data scenes keep their
      // 0.22 floor; other families cap at 0.28.
      const sparseFamily =
        beat.beat.scene.type === 'host' ||
        beat.beat.scene.type === 'bigText' ||
        beat.beat.scene.type === 'stampCard' ||
        beat.beat.scene.type === 'quoteCard';
      const veilCap = familyOf(beat.beat.scene.type) === 'data' ? 0.22 : sparseFamily ? 0 : 0.28;
      const cap = reactive ? 0
        : isChapterBoundary ? (exitStyle === 0 ? veilCap : 0.22) : exitStyle === 2 ? (sparseFamily ? 0 : 0.22) : 0;
      white = Math.max(white, cap * Math.pow(exitP, 1.6));
      if (exitStyle === 2 && exitP > 0 && !reactive) {
        // the brand sweep closes a scene instead of only opening chapters
        kWipe(ctx, W, H, exitP * 420 * 1.6, 672);
      }
    }
    const enterP = clamp01(gt / 140);
    white = Math.max(white, 0.10 * (1 - enterP));
    exitWhitePub = white;
    if (white > 0.004) {
      ctx.save();
      ctx.globalAlpha = white;
      ctx.fillStyle = '#0B1326'; // deep navy, never stark black
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  }
  // P1-2 (report): per-chapter entry style on each chapter's FIRST group.
  // PART-3 R4 (F-02): the old condition keyed the entry to the group's
  // beatIdx — but every 12s-cap re-split group of a run carries the RUN'S
  // first beat index, so the entry veil/wipe/iris REPLAYED at every seam
  // (the pale slab wiping across the checklist chapter ~7 times). The entry
  // is now keyed to ABSOLUTE chapter time: it draws exactly once, in the
  // first 520ms of the chapter's first frame, immune to re-splitting.
  {
    const firstBeatOfChapter = tl.beats.find((b) => b.chapter === beat.chapter);
    if (firstBeatOfChapter && t < firstBeatOfChapter.startMs + 520) {
      chapterEntry(ctx, W, H, t - firstBeatOfChapter.startMs, beat.chapter);
    }
  }
  // FIX (market review — THE SEAM-FLASH DUPLICATE): the floor keyed on
  // `exitWhitePub > 0.02`, but exitWhitePub also publishes the 140ms ENTRY
  // breath (0.10 → 0), so at the first ~4 frames of EVERY scene group the
  // declared headline re-drew in SCREEN space as ONE unwrapped line at the
  // design slot. On host beats the declared text is the pull-quote — already
  // on screen in its own column — so viewers saw the sentence TWICE, and the
  // screen-space copy landed ON the figure's head. Three guards now:
  //   1. only a HEAVY veil justifies a re-draw (the floor's own purpose —
  //      a veil that can actually hide the scene's serif), not the entry
  //      breath (0.10 alpha hides nothing);
  //   2. host-family frames skip it entirely — their text is never veiled
  //      (sparse families exit on the hard cut) and their declared headline
  //      is the quote column, whose wrapped position the floor cannot know;
  //   3. the re-draw WRAPS like the scene's own headline (fitLines at the
  //      same column geometry), so a long title can never run across the
  //      frame as a single line.
  // REVIEW FIX E2 (card ghost): while a chapter card is live the card OWNS
  // the frame — the transition headline floor must not re-draw the outgoing
  // serif over it (that was the ghost double-exposure on every chapter
  // boundary: "Conceptual — not a guaranteed sequence" printed across the
  // CH6 card, verified at 11:36.2).
  const chapterCardLive = tl.chapterCards.some((cc) => t >= cc.startMs && t < cc.endMs);
  const heavyVeil = exitWhitePub > 0.14 && !chapterCardLive;
  const isHostFamilyFrame = familyOf(beat.beat.scene.type) === 'host';
  const inEntryWindow = (() => {
    const fb = tl.beats.find((b) => b.chapter === beat.chapter);
    return !!(fb && t < fb.startMs + 520);
  })();
  const headTxt = getDeclaredHeadlineText();
  if ((inEntryWindow || heavyVeil) && headTxt && !isHostFamilyFrame) {
    // AUDIT-PASS F03/U13 — THE CHROME GRID: this block computes DESIGN-space
    // coordinates and draws them raw — at any canvas below 1920×1080 it drew
    // at 2× its intended position. It draws under the chrome grid now.
    ctx.save();
    ctx.scale(W / 1920, H / 1080);
    const cs = camState.scale || 1;
    const hsx = 960 + camState.dx + (110 - 960) * cs;
    const hsy = 540 + camState.dy + (190 - 540) * cs;
    ctx.save();
    ctx.globalAlpha = 0.96;
    setFont(ctx, Math.round(54 * cs), 700, FONT_DISPLAY);
    ctx.fillStyle = PALETTE.ink;
    ctx.textAlign = 'left';
    // wrap to the scene headline's own column (design 110..1610) before the
    // camera scale — the one-line-into-the-figure read is structurally gone
    const colW = 1500 / cs;
    const rawLines = headTxt.split(/\s+/);
    const hl: string[] = [];
    let cur = '';
    for (const w of rawLines) {
      const cand = cur ? cur + ' ' + w : w;
      if (ctx.measureText(cand).width <= colW || !cur) cur = cand;
      else { hl.push(cur); cur = w; }
    }
    if (cur) hl.push(cur);
    hl.slice(0, 3).forEach((ln, i) => ctx.fillText(ln, hsx, hsy + i * 66 * cs));
    ctx.restore();
    ctx.restore();
  }
  // P1-2: publish the exact camera so the guard asserts against what the
  // pixels actually received (hero moves included)
  if (collisionGuard.enabled) setGuardCamera(guardCamState.dx, guardCamState.dy, guardCamState.scale);

  // v8 finishing: grain (film texture, not noise) and a bright vignette.
  // AUDIT-ROUND-2 (fix 25 — GRAIN REGISTER): the one-size 0.85 grain on
  // character frames fought the small type (the panel: "grain stops
  // fighting small type" was the demand; D4: the overlay-composite 0.85
  // was "barely perceptible" after transcode yet still textured over the
  // reading surfaces). THREE registers now: character/host frames 0.6
  // (0.85 → 0.6 — present on the figure, off the type), data-dense frames
  // 0.5 (charts/cards — texture the plate, spare the labels), statement
  // frames stay 0.3 (clean serif plates, unchanged).
  {
    // PREMIUM UPGRADE V6: GRAIN HALVED. Premium film grain runs at 0.15-0.25
    // — felt, not seen. The old 0.3-0.6 textured the figure's limbs and the
    // small type, fighting the reading surfaces. Halved across all tiers.
    // PHASE 3 VISUAL AUDIT (Fix 4 — THE TEXTURE PASS): "grain and bokeh
    // raised to transcode-visible on figure frames only." The V6 halving
    // over-corrected for the transcode: at 0.3 the host-family grain
    // measured under the codec's noise floor at the 320px feed — the
    // texture died in delivery. FIGURE frames return to 0.55 (the
    // transcode-visible register, present ON the figure where the ink
    // mass carries it), while the data (0.25) and statement (0.15)
    // registers stay put — the report's "on figure frames only": the
    // reading surfaces stay clean.
    // U11 (market review Table 5 — CALM THE REGISTER FOR THE TRANSCODE):
    // the 0.55 figure-frame tier reads premium on the render rig and as
    // MOTTLE after YouTube's re-encode on a phone OLED — the grain tiles
    // composite OVERLAY on a light ivory palette, so the codec spends bits
    // on noise the viewer reads as dirt. The review's numbers are law:
    // figure frames 0.55 → 0.22 (felt, not seen), while the 0.25 data and
    // 0.15 statement tiers STAY as the review keeps them. The texture
    // survives delivery; the reading surfaces stay clean.
    const sceneType = beat.beat.scene.type;
    // U11 register: figure 0.22 · data 0.25 · statement 0.15 (bigText and
    // stampCard are the statement family's serif plates — the 0.15 tier).
    // B7 FIX (100-JUDGE PANEL REPORT §2.2 — ROOM MUD IN THE LOWER THIRD):
    // the grain overlay was the stack's fourth whisper layer over the floor
    // band — one register down across every scene class (the texture stays;
    // the sum stops reading as a dirty lower third).
    // F13 (Visual Quality Review): the overlay grain neutralizes chroma
    // toward its mid-gray mean — one register down keeps the texture while
    // the navy identity survives the post stack.
    const grainAlpha =
      ['host', 'divergeK', 'channelIntro', 'recapSplit', 'paradoxResolve',
       'ownerWorker', 'endScreen', 'commentPrompt', 'takeaways'].includes(sceneType) ? 0.11
      : sceneType === 'bigText' || sceneType === 'stampCard' ? 0.08
      : 0.07; // U5: less grain = less neutral drift
    drawGrain(ctx, W, H, grainAlpha, t);
  }
  // B15 (MINT MONOTONY): the mint rooms carry the mud complaint — the
  // vignette's edge ring over the sage wash grey-greened the lower third.
  // Mint chapters run a lighter edge (0.30 -> 0.22); the gold/coral rooms
  // keep the full cinematic focus.
  // B6 (market review): the 0.42 corner constant dries the light palette
  // into the grey-sage fog after the transcode; strengths step down with it
  // (mint 0.22 → 0.16, gold/coral 0.30 → 0.22) — the cinematic focus read
  // survives, the mottling does not.
  // F13 (Visual Quality Review — NAVY DEPTH): the vignette+plate+grain
  // stack graded the midnight rooms to warm charcoal (sampled rgb(38,38,45)
  // — R≈G>B). The vignette edges step down one more register so the navy
  // gradient survives the post stack and the brand's blue-black reads.
  lightVignette(ctx, W, H, [0, 1, 4, 5, 6, 7].includes(beat.chapter) ? 0.13 : 0.17);

  // F55 (V17 review): captions drew ON TOP of the chapter card — the
  // outgoing beat's karaoke pill plating the interstitial. Captions now
  // draw BEFORE the card so the card owns its 900ms window.
  // captions
  // v9 (report P0-2): host scenes draw a ONE-ROW pill (6-word window) — the
  // host figure lives in the lower third and a 2-row pill's top edge at
  // y≈796 used to plate his feet (defect D-02, now also prevented by the
  // raised host grounds and asserted by the collision guard).
  // PLAYBOOK D3 follow-up: splitNumbers joins the 1-row class — its
  // statement chip band (rect bottom 804) sat inside the 2-row pill's
  // camera envelope (776) on wide-caption frames; a single 6-word row
  // (top 864) clears the chip by 60px.
  const isHostScene = beat.beat.scene.type === 'host';
  // PHASE-6 (report Table 2 receipt 7): the end screen joins the 1-row
  // caption class — its SUBSCRIBE strip owns the below-pill band, and a
  // 2-row caption pill descended into it (the audit frame caught both
  // texts fighting). One row keeps the pill high; the strip keeps its band.
  const isOneRowScene =
    isHostScene || beat.beat.scene.type === 'splitNumbers' || beat.beat.scene.type === 'endScreen';
  // AUDIT-PASS F03/U13 — THE CHROME GRID: every fixed-chrome system from
  // here to the progress bar draws in DESIGN space (1920×1080) under a
  // uniform grid scale, so a non-1080p canvas lays chrome out identically
  // to the shipped master instead of oversizing it (the verified 960p
  // probe shipped ~2× chrome). At 1080p the scale is exactly 1 — zero
  // pixel change on the master.
  ctx.save();
  ctx.scale(W / 1920, H / 1080);
  const DW = 1920, DH = 1080;
  const isStatementScene = ['bigText', 'stampCard', 'quoteCard'].includes(beat.beat.scene.type);
  // U10 (Visual Quality Review — THE RETENTION SPINE): re-hook question
  // cards at the 30% / 60% / 85% marks of the runtime — chapters 4, 7 and
  // 10. A 2.6s centered interstitial asking the chapter's stake question
  // before the chapter answers it (the report's breadcrumbing law: re-hooks
  // at the 30%, 60% and final marks lift average view duration). Drawn in
  // screen space UNDER the captions, skipped during chapter cards.
  drawReHook(ctx, beat.chapter, bt, isStatementScene
    || beat.beat.scene.type === 'checklist'
    // PREMIUM-10 F05 (owner report — text-on-text): chapter 10's re-hook
    // printed over the comment prompt's OWN question card ("Which matters
    // most in YOUR mandate?" verified 27:07) — the same collision the CO-3
    // note already prosecuted for checklist. Same suppression applies.
    || beat.beat.scene.type === 'commentPrompt'
    || Boolean((tl.chapterCards || []).some((c: { startMs: number; endMs: number }) => t >= c.startMs && t < c.endMs)));
  drawCaptions(ctx, DW, DH, t, tl.captionLines, {
    mode: opts.captions,
    maxRows: isOneRowScene ? 1 : 2,
    maxWords: isOneRowScene ? 6 : 8,
    // PREMIUM-10 F05: the cold open's rig-2.55 banker owns the right half —
    // his caption seats at the left margin (the centered pill structurally
    // cannot yield out of a hero-rig body envelope; the gate proved it).
    seatLeft: String(beat.beat.scene.type) === 'letterReveal',
    // PHASE-0 (§7-D2): the 16:9 path opts into the caption-vs-headline
    // dedup — while a scene's serif headline is on screen, the karaoke
    // pill stands down for windows that repeat its words.
    dedup: true,
    // AUDIT-PASS F26 — THE SOUND-OFF FLOOR: on statement beats the serif IS
    // the sentence; a stood-down pill meant sound-off viewers lost the line
    // exactly where the type carried it. Statement frames keep the pill at
    // half alpha with the duplicated words dimmed instead.
    dedupFloor: isStatementScene,
  });

  // chapter card overlay (after captions — the card covers its window)
  for (const cc of tl.chapterCards) {
    if (t >= cc.startMs && t < cc.endMs) {
      // chapter cards intentionally cover the frame — the guard must not
      // read the covered scene content as a collision (P0-1)
      setGuardOverlay(true);
      const cct = t - cc.startMs;
      const overall = clamp01(t / tl.durationMs);
      // v8: the K-WIPE — the brand's own transition. A giant soft K sweeps
      // across the frame behind the card content for the first 420ms of
      // every chapter card: an owned piece of motion grammar that no
      // template video has. Cheap (one clipped drawK), deterministic.
      // U-REVIEW F10.4: the card transition alternates between the film's
      // own K-wipe (even chapters) and the slat wipe (odd chapters) — two
      // owned grammars instead of one repeated eleven times. The slat sweep
      // draws OVER the card (the card paints a full-bleed plate that would
      // hide a wipe drawn beneath it), the K stays beneath as shipped.
      kWipe(ctx, DW, DH, cct);
      drawChapterCard(ctx, DW, DH, cct, cc.endMs - cc.startMs, cc.index + 1, cc.title, overall, tl.chapters.length, CHAPTER_TONES[Math.min(cc.chapter, CHAPTER_TONES.length - 1)]);
      if (cc.index % 2 === 1) slatWipe(ctx, DW, DH, cct);
    }
  }

  // U-4b — THE MID-ROLL CTA (retention architecture): two quiet save-this
  // prompts at 40% and 75% of the film (the mid-video conversion points the
  // retention plan calls for), drawn in screen space, skipped during
  // chapter cards and the film's first/last 8s.
  drawMidRollCTA(ctx, DW, DH, t, tl.durationMs, tl.chapterCards);

  // chapter label (first seconds of each chapter, except during chapter card)
  const chIdx = tl.chapters.findIndex((c) => t >= c.startMs && t < c.endMs);
  if (chIdx >= 0) {
    const chT = t - tl.chapters[chIdx].startMs;
    const inCard = tl.chapterCards.some((c) => t >= c.startMs && t < c.endMs);
    if (!inCard && chT < 5000 && chIdx > 0) {
      // AUDIT-PASS F25 — THE ONE-TAG LAW: while the quiet rail's chapter tag
      // is live this frame, the chapter-label pill stands down (it printed
      // the same title a second time in the same band).
      if (railTagLive()) {
        // stand down — the rail tag owns the band this frame
      } else if (chromeA < 1) {
        ctx.save();
        ctx.globalAlpha = chromeA;
        drawChapterLabel(ctx, DW, tl.chapters[chIdx].title, chT);
        ctx.restore();
      } else {
        drawChapterLabel(ctx, DW, tl.chapters[chIdx].title, chT);
      }
    }
  }

  // watermark — PANEL-10 (guard v2): drawn BEFORE collectViolations so its
  // registerFixed() band is part of this frame's obstacle set (the old
  // order collected first, so the watermark could never be checked). The
  // watermark sits top-left; nothing else paints over it, so the reorder
  // has no visual effect.
  // C3 FIX: the watermark and progress bar ride the same sparse-frame fade
  // (half alpha below the 18% content floor).
  if (opts.watermark) {
    // AUDIT-PASS F25 — THE ENTRY BREATH: during a chapter's first 520ms the
    // watermark eases to half alpha (the entry veil + K-wipe own that band)
    // instead of plating four systems into the top edge at once. Pure
    // function of t — scrub-safe.
    const wmAlpha = inEntryWindow ? 0.5 : 1;
    if (chromeA < 1 || wmAlpha < 1) {
      ctx.save();
      ctx.globalAlpha = chromeA * wmAlpha;
      drawWatermark(ctx, DW, opts.channelName);
      ctx.restore();
    } else {
      drawWatermark(ctx, DW, opts.channelName);
    }
  }

  // progress bar + chapter ticks
  if (opts.progressBar) {
    const fracs = tl.chapters.slice(1).map((c) => c.startMs / tl.durationMs);
    if (chromeA < 1) {
      ctx.save();
      ctx.globalAlpha = chromeA;
      drawProgressBar(ctx, DW, DH, t / tl.durationMs, fracs);
      ctx.restore();
    } else {
      drawProgressBar(ctx, DW, DH, t / tl.durationMs, fracs);
    }
  }

  // UPGRADE P3 (visual review — THE RETENTION PULSE): no gap longer than
  // 5 s without a visible picture event. The schedule is a pure function
  // of the timeline (cached), the draw is one small screen-space overlay.
  {
    const pulse = pulseAt(pulseScheduleFor(tl), t);
    if (pulse && chromeA > 0.05) {
      ctx.save();
      ctx.globalAlpha = chromeA;
      drawPulse(ctx, pulse, DW, DH);
      ctx.restore();
    }
  }
  ctx.restore(); // the chrome grid

  // v9 (P0-1): stash this frame's violations for the harness to read
  // (pill + fixed furniture + frame edges — guard v2, PANEL-10)
  if (collisionGuard.enabled) collectViolations();

  // (F54: the grain + vignette pass moved ABOVE the reading surfaces —
  // it used to composite over captions, watermark, progress bar and
  // chapter cards. Atmosphere textures the ROOM; the reading surfaces
  // stay clean.)

  // global fades: from ink at start, to ink at end
  // P1-8 (report §12.8): the cold-open white fade 600ms → 180ms. The 600ms
  // fade held the frame at half-white while the K was already trying to
  // grow — a 0.4s of dead air before the film says anything. 180ms is still
  // a cut-softening breath, but the first stroke is now fighting a veil,
  // not a wall.
  // V2 FIX (market review §2.2 — FRAME ZERO IS THE THUMBNAIL OF FRAME ONE):
  // the opening veil was dead WHITE — the feed's first frame a blank page.
  // The veil now rises from the brand INK and carries the gold K mark
  // (320ms — still a breath, never dead air): frame 0 is a designed dark
  // plate with the brand letterform, the strongest possible first
  // impression at the feed, and the fade-out joins the same one-light
  // language.
  // U-14 (F-15): the comment above never matched the pixels — the veil
  // rode PALETTE.ink (ivory #F2EFE6 ≈ 95% white) with a ~190px K: frame 0
  // read as a blank light slide with a small logo on a midnight brand.
  // Frame 0 is now the brand plate itself: full-bleed navy, a 300px K
  // lockup, the serif channel title and the film's promise line.
  // F57/U12 (V17 review): the plate cleared at 320ms — the brand mark
  // never got a hold. It holds 900ms; the first scene's entrance runs
  // under it (the U-07a backdating already supports this).
  // U3 (Visual Quality Review F-05 — THE STAKE OWNS THE FIRST SECOND): the
  // plate's navy ground filled OPAQUE until fadeIn crossed 0.02 (~880ms) —
  // the film's opening stake (the 10% letter) was fully hidden for nearly
  // a second, and the decision window is 5-10s. The ground now fades WITH
  // the veil and the whole plate clears by 450ms: the letter scene and its
  // 10% numeral are visible inside the first half-second; the brand plate
  // becomes a flash, not a title card. The end screen still carries the
  // full brand lockup.
  const fadeIn = 1 - clamp01(t / 450);
  // F14/U12 (V17 review): the global fade-out blanked the end screen's
  // final 1.1s to a near-black plate — the film's strongest CTA surface
  // thrown away. The end-screen beat no longer fades; it owns its exit.
  const inEndScreen = beat?.beat.scene.type === 'endScreen';
  const fadeOut = inEndScreen ? 0 : clamp01((t - (tl.durationMs - 1100)) / 1100);
  const veil = Math.max(fadeIn, fadeOut);
  if (veil > 0.001) {
    // S15 (Premium Visual Audit): the fade-out rode PALETTE.ink — ivory on
    // this theme — so the film's last frame exited on a near-white plate
    // against a midnight brand. The exit now fades to the brand's own
    // deep navy (the fade-in still lands on the brand plate over it).
    // (AUDIT-PASS F03/U13: the plate draws under the chrome grid — the
    // 84px/34px faces and the 300px K are design-space constants.)
    ctx.save();
    ctx.scale(W / 1920, H / 1080);
    ctx.fillStyle = rgba(PALETTE.shadow, veil);
    ctx.fillRect(0, 0, 1920, 1080);
    if (fadeIn > 0.02) {
      // the brand plate — navy ground, now FADING with the veil (U3/F-05):
      // the first scene shows through from the first frames instead of
      // being hidden behind an opaque card.
      ctx.globalAlpha = veil;
      ctx.fillStyle = '#0B1326';
      ctx.fillRect(0, 0, 1920, 1080);
      ctx.globalAlpha = fadeIn * 0.95;
      drawK3D(ctx, 960, 430, 300, 1, 0, false);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#F2EFE6';
      ctx.font = `700 84px ${FONT_DISPLAY}`;
      ctx.fillText('BEYOND THE SPREAD', 960, 730);
      ctx.fillStyle = PALETTE.captionUp;
      ctx.font = `600 34px ${FONT_UI}`;
      ctx.fillText('where the yield comes from — and where it breaks', 960, 790);
      ctx.restore();
    }
    ctx.restore();
  }
  ctx.restore();
}

// F04: eased fixed-chrome alpha — forward playback eases, seeks snap.
let chromeEase = { t: -1e9, v: 1 };
function smoothChrome(target: number, tMs: number): number {
  const dt = tMs - chromeEase.t;
  if (dt < 0 || dt > 400) { chromeEase = { t: tMs, v: target }; return target; }
  const k = 1 - Math.pow(0.0025, dt / 250);
  chromeEase = { t: tMs, v: chromeEase.v + (target - chromeEase.v) * k };
  return chromeEase.v;
}

// U10 (Visual Quality Review — THE RETENTION SPINE): the re-hook question
// card. One stake question per re-hook chapter (4 / 7 / 10 — the 30%,
// 60% and 85% marks of the 25.8-minute runtime), worded from each
// chapter's own claim. 2.6s: 220ms in, hold, 380ms out; skipped during
// chapter cards and statement scenes (one voice at a time).
const REHOOK_QUESTIONS: Record<number, string> = {
  4: 'If the collateral disappoints — what are you actually holding?',
  7: 'Could this wall be refinanced on schedule?',
  10: 'Would your own checklist have caught the gate?',
};
function drawReHook(ctx: CanvasRenderingContext2D, chapter: number, btMs: number, suppress: boolean): void {
  const q = REHOOK_QUESTIONS[chapter];
  if (!q || suppress) return;
  const HOLD = 2600;
  if (btMs < 0 || btMs >= HOLD) return;
  const a = Math.min(1, btMs / 220) * (btMs > HOLD - 380 ? Math.max(0, (HOLD - btMs) / 380) : 1);
  if (a <= 0.02) return;
  // CO-3/CO-4a (Visual Quality Review round 2 — THE RE-HOOK GETS A FREE LANE):
  // the centered seat (510..1410 x 320..478) plated chapter 7's maturity-wall
  // towers (tops at 326) and their cap labels, and chapter 10's checklist
  // rows. Chapters 4 and 7 seat the card in the certified top-right band
  // (960..1860 x 118..276): below the 92px watermark, right of the scene
  // headline (glyph band bottom 186, x <= ~900), above the wall towers
  // (326) and the cap stack (373), and above every right-host head top
  // (>= 311 at the presence rigs). Chapter 10 is suppressed at the call
  // site — the checklist scene IS the five questions; an overlay repeating
  // one of them on top of the rows was a collision, not a re-hook.
  const cw = 900, chh = 158;
  const cx = chapter === 10 ? (1920 - cw) / 2 : 960;
  const cy = chapter === 10 ? 320 : 118;
  ctx.save();
  ctx.globalAlpha = a;
  ctx.fillStyle = 'rgba(11,19,38,0.94)';
  roundRect(ctx, cx, cy, cw, chh, 18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(201,168,76,0.55)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, cx, cy, cw, chh, 18);
  ctx.stroke();
  ctx.fillStyle = '#C9A84C';
  ctx.fillRect(cx, cy, 5, chh);
  ctx.textAlign = 'left';
  setFont(ctx, 30, 700, FONT_UI);
  ctx.fillStyle = '#C9A84C';
  ctx.fillText('THE QUESTION', cx + 46, cy + 48);
  // the question line wraps at the card's inner width (never overflows)
  setFont(ctx, 40, 600, FONT_DISPLAY);
  ctx.fillStyle = '#F2EFE6';
  const words = q.split(' ');
  const lines: string[] = [];
  let ln = '';
  for (const w of words) {
    const tryLn = ln ? ln + ' ' + w : w;
    if (ctx.measureText(tryLn).width > cw - 92 && ln) { lines.push(ln); ln = w; }
    else ln = tryLn;
  }
  if (ln) lines.push(ln);
  lines.forEach((l, i) => ctx.fillText(l, cx + 46, cy + 92 + i * 48));
  ctx.restore();
}

/** Draws a nice idle frame for the UI preview before timeline exists. */
export function drawIdleFrame(
  ctx: CanvasRenderingContext2D,
  tMs: number,
  channelName: string
): void {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const sx = W / 1920;
  const sy = H / 1080;
  // v3: no camera on the idle frame — reset the parallax state so the
  // preview doesn't inherit a stale transform from the last drawFrame
  camState.dx = 0;
  camState.dy = 0;
  camState.scale = 1;
  ctx.save();
  ctx.scale(sx, sy);
  paintBg(ctx, 1920, 1080, tMs);
  bokehField(ctx, 1920, 1080, tMs, { intensity: 1, seed: 5, gold: 0.55 });
  ctx.restore();
  // title
  ctx.save();
  ctx.scale(sx, sy);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.ink;
  ctx.font = `700 76px ${FONT_DISPLAY}`;
  ctx.fillText('Beyond the Spread', 960, 420);
  ctx.font = `600 40px ${FONT_UI}`;
  ctx.fillStyle = PALETTE.inkSoft;
  ctx.fillText('the true cost of private credit risk — where the yield comes from, and where it breaks', 960, 500);
  ctx.fillStyle = PALETTE.goldDeep;
  ctx.font = `600 30px ${FONT_UI}`;
  ctx.fillText(channelName.toUpperCase() + ' · VIDEO STUDIO', 960, 940);
  ctx.restore();
  void H;
  void W;
  void easeOutCubic;
}

// ── P2 (Visual Verdict report — THE ANCHOR-ROTATION LINT) ───────────────────
// Staging variety is a retention law: no more than 2 consecutive beats with
// the same anchor (character-led vs data-led) and no more than 2 consecutive
// beats on the same staging pattern (scene type). The lint walks the flat
// beat sequence, classifies each beat by its scene type, and reports every
// run of 3+ that would train the viewer that "the next 10 seconds look like
// the last". The render harness prints the result on every run.
const ANCHOR_CHARACTER_LED = new Set([
  'host', 'channelIntro', 'divergeK', 'ownerWorker', 'stampCard',
  'quoteCard', 'commentPrompt', 'endScreen', 'takeaways',
]);

export interface AnchorViolation {
  sceneKey: string;
  sceneType: string;
  kind: 'anchor' | 'pattern';
  runLen: number;
}

export function anchorRotationViolations(tl: Timeline): AnchorViolation[] {
  const out: AnchorViolation[] = [];
  // collapse consecutive beats that share a sceneKey (one staging)
  type Run = { key: string; type: string; len: number };
  const runs: Run[] = [];
  for (const b of tl.beats) {
    const s = b.beat.scene as { sceneKey?: string; type: string };
    const key = s.sceneKey ?? s.type;
    const last = runs[runs.length - 1];
    if (last && last.key === key) last.len += 1;
    else runs.push({ key, type: s.type, len: 1 });
  }
  let i = 0;
  while (i < runs.length) {
    const cls = (r: Run): 'character' | 'data' =>
      ANCHOR_CHARACTER_LED.has(r.type) ? 'character' : 'data';
    // anchor run: consecutive stagings of the same class
    let j = i;
    while (j + 1 < runs.length && cls(runs[j + 1]) === cls(runs[i])) j++;
    const anchorLen = j - i + 1;
    if (anchorLen > 2) {
      out.push({ sceneKey: runs[i].key, sceneType: runs[i].type, kind: 'anchor', runLen: anchorLen });
    }
    // pattern run: consecutive stagings of the same TYPE
    let k = i;
    while (k + 1 < runs.length && runs[k + 1].type === runs[i].type) k++;
    const patternLen = k - i + 1;
    if (patternLen > 2) {
      out.push({ sceneKey: runs[i].key, sceneType: runs[i].type, kind: 'pattern', runLen: patternLen });
    }
    i = Math.max(j, k) + 1;
  }
  return out;
}

// VFX-R2 P16 (F16): the design-canvas adapter. The engine's scene layout is
// authored in a 1920x1080 design space; ANY target canvas size renders
// correct layout through this wrapper (design-space pass + scaled blit) —
// the film is no longer hard-locked to one output resolution.
export function drawFrameScaled(
  ctx: CanvasRenderingContext2D,
  tl: Timeline,
  tMs: number,
  opts: RenderOptions,
): void {
  const target = ctx.canvas;
  const design = document.createElement('canvas');
  design.width = 1920;
  design.height = 1080;
  const dctx = design.getContext('2d') as CanvasRenderingContext2D;
  drawFrame(dctx, tl, tMs, opts);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(design as unknown as CanvasImageSource, 0, 0, target.width, target.height);
  ctx.restore();
}
