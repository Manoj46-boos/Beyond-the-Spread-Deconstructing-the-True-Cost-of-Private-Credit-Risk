/** Shared scene drawing context. */
import { BeatSpec } from './script-data';
import { window4 } from './easing';
import { AMP } from './perception';

export interface SceneCtx {
  ctx: CanvasRenderingContext2D;
  W: number;
  H: number;
  /** ms since the start of this beat */
  beatT: number;
  /** ms since the start of the scene group (beats sharing sceneKey) */
  t: number;
  /** PHASE-4 (report §11 Phase 4): ms since the start of the sceneKey run
   *  (every beat sharing this sceneKey, from its first beat). The 12s cap
   *  re-splits long runs into new groups whose gt resets by design (camera,
   *  exit, bokeh machinery) — entrance alphas keyed to the group clock
   *  replayed the host's fade mid-scene at every such seam. The scene clock
   *  never resets inside the run: a character arrives ONCE per scene. */
  sceneT: number;
  /** scene group duration ms */
  d: number;
  /** scene group progress 0..1 */
  p: number;
  /** current beat progress 0..1 */
  beatP: number;
  /** current beat's scene props */
  s: Record<string, any>;
  beat: BeatSpec;
  speaking: boolean;
  /** word onset times local to the beat (ms) */
  wordTimes: number[];
  /** 100-JUDGE AUDIT (Part 8.2): the word TEXTS aligned 1:1 with wordTimes
   *  (same filter, same order) — the viseme estimator consumes the pair to
   *  shape the mouth per the active word. Beat-local, like wordTimes. */
  wordTexts: string[];
  /** P1-6 (report §12.6): word onset times local to the SCENE GROUP (ms) —
   *  the same onsets as wordTimes, in the g.t clock that poseAt consumes. */
  gWordTimes: number[];
  /** P1-6: the film-wide sentence currently being spoken (or last started):
   *  its manifest line id, the previous sentence's id, and ms since it began.
   *  poseAt keys the talk cycle to SENTENCES, not the wall clock. */
  sentenceId?: string;
  prevSentenceId?: string;
  sentenceT?: number;
  /** P2 U14: the active sentence's total duration — the long-hold
   *  interrupt's key (sentences >= 3.2s in chapters 1-3 fire the take). */
  sentenceDurMs?: number;
  /** U-1/F-AD-1 (review round 1 — THE MOTION FLOOR): the retention
   *  scheduler's consumed state at this beat-local ms — how many hold-cap
   *  steps have fully passed, the eased fraction inside the current step,
   *  and the step count. Scene drawers key staged reveals to these so no
   *  composition holds unchanged longer than ~2.5s. */
  revealStep?: number;
  revealFrac?: number;
  revealCount?: number;
  channelName: string;
  nextVideoTitle: string;
  /** v8: this chapter's ambient wash tone (the chapter color journey).
   *  Scenes pass this to paintBg() so a 20-minute film travels through
   *  color instead of one flat white. Optional for backward compat. */
  chapterTone?: 'up' | 'down' | 'gold' | 'neutral';
  /** 100-JUDGE PANEL / Phase 4 item 4.3 — the beat's chapter index (0-based).
   *  The value-plane rotation keys to it (theme.valuePlaneFor), so a scene's
   *  material alternates with the chapter rhythm without per-beat script
   *  changes. */
  chapterIdx: number;
  /** R4c (Premium Visual Audit): the beat index inside its chapter — the
   *  value-plane rotation now keys to the BEAT (glass card / desk rule
   *  alternate beat by beat) instead of chapter parity. */
  beatIdx: number;
  /** PART-3 R3 (seam payload): a deterministic payload kind for THIS scene
   *  group — 'host' | 'rule' | 'pulse'. Every 12s-cap re-split group carries
   *  one, so a seam lands a CONTENT event (the presenter grips in / an
   *  annotation rule draws on / the hero pulses), not a camera-only reframe.
   *  Pure function of the group index. */
  seamEvent: 'host' | 'rule' | 'pulse';
  /** R4a (Premium Visual Audit — BREAK THE STAGING MONOCULTURE): this
   *  group's index within its own sceneKey sequence (0 = the run's first
   *  12s-cap group). Scenes that repeat across a film (chain cascade,
   *  loan ticket, fraud exhibits) mirror their content anchoring on odd
   *  seams so frames minutes apart stop rendering as the same composition. */
  seamIdx: number;
}

export type SceneDrawer = (g: SceneCtx) => void;

// ── PHASE-0 (panel report §7-D2): the caption-vs-headline dedup registry ────
// The scene drawer DECLARES the big on-screen headline text the moment it
// draws it (hostSceneV2); drawCaptions consults this registry and stands
// down for any karaoke window whose words already sit on screen in the
// serif. The director resets the registry per frame, so a headline only
// ever suppresses captions on ITS OWN frame — scrub-safe, deterministic.
const DEDUP_THRESHOLD = 0.6; // ≥60% of the window's words on screen = duplicate

let headlineWords: string[] = [];
// U-09 (F-14 — TRANSITION CONTENT FLOOR): the director re-draws the
// declared serif headline above the entry/exit veils, so every transition
// frame carries at least one readable element. The raw text (not just the
// normalized words) is needed for that re-draw.
let headlineText = '';

const normWord = (w: string): string => w.toLowerCase().replace(/[^a-z0-9%]/g, '');

export function resetHeadlineDedup(): void {
  headlineWords = [];
}

export function declareOnScreenHeadline(text: string): void {
  headlineText = text;
  const words = text.split(/\s+/).map(normWord).filter(Boolean);
  if (words.length) headlineWords = words;
}

/** U-09 (F-14): the scene headline's raw text, for the director's
 *  transition-content floor. Empty when the frame declares none. */
export function getDeclaredHeadlineText(): string {
  return headlineText;
}

export function captionDuplicatesHeadline(windowWords: string[]): boolean {
  if (!headlineWords.length || !windowWords.length) return false;
  const ws = windowWords.map(normWord).filter(Boolean);
  if (!ws.length) return false;
  const head = new Set(headlineWords);
  let hits = 0;
  for (const w of ws) if (head.has(w)) hits++;
  return hits / ws.length >= DEDUP_THRESHOLD;
}

/** U-07 (audit F-09): is this single word already on screen in the serif
 *  headline? The minority-overlap caption window keeps the pill and dims
 *  only these words (0.35 alpha) instead of standing the whole window
 *  down — sound-off viewers keep the sentence on statement beats. */
export function wordInHeadline(word: string): boolean {
  if (!headlineWords.length) return false;
  const n = normWord(word);
  return !!n && headlineWords.includes(n);
}

// ── PANEL-12 / P2-6 (report §14.6): REACTION SHOTS ───────────────────────────
// The missing emotional grammar: three held-expression beats per film — on
// the twist (c8-fund), the paradox resolve (c7-paradox) and the final
// takeaway (c9-three). The camera pushes toward the host's head zone while
// faceScale renders at 1.4 and the talk envelope pauses. Keyed by sceneKey
// (NOT type — the takeaways chapters have four groups and only the payoff
// one gets the beat).
//
// `amp` is the camera push (calibrated per scene so the collision guard's
// exact-camera pass stays clean — see the tuning notes in director.ts).
// `px/py` is the push pivot: the host's chest zone, chosen so the head
// RISES into frame while the feet stay clear of the caption band.
export interface ReactionSpec {
  atFrac: number;
  durMs: number;
  amp: number;
  px: number;
  py: number;
}
export const REACTIONS: Record<string, ReactionSpec> = {
  // U-05 (F-06): the reaction registry now keys to sceneKeys that EXIST in
  // this film's script (script-data.ts). The original three specs pointed
  // at c7-paradox / c8-fund / c9-three — keys from a previous film that no
  // beat carries, so the film's designed twist close-ups never fired. They
  // land on this film's twist beats: the paradox resolve (c4-question),
  // the alleged-fraud reveal (c7-fundamental) and the patience payoff
  // (c9-balance). c2-host / c10-host keep their working windows.
  // AUDIT F-11: these three are bigText beats — the old pivot (960,560)
  // aimed at EMPTY composition (the camera pushed into the space between
  // the type and the floating host, the DOF washed the lower half, and the
  // underline's end-cap visually speared his wrist). The pivots retarget
  // to the measured presenter head: hostX2 ≈ 1400, face ≈ 505 design px.
  // (The director's register subtracts 140 from spec py, so py 645 ≈ 505
  // effective.) The close-up now lands ON the character.
  'c4-question': { atFrac: 0.30, durMs: AMP.reactionWindowMs, amp: AMP.reactionAmp.paradox, px: 1400, py: 645 },
  'c7-fundamental': { atFrac: 0.32, durMs: AMP.reactionWindowMs, amp: AMP.reactionAmp.fund, px: 1400, py: 645 },
  'c9-balance': { atFrac: 0.35, durMs: AMP.reactionWindowMs, amp: AMP.reactionAmp.three, px: 1400, py: 645 },
  // U25 (Market Visual Review §4.4.5 — REACTION CLOSE-UPS AT THE REVEALS):
  // the reaction register was staged on three scenes; the report asks for
  // the film's six REVEAL beats. Two more host-keyed reveals join: the c2
  // premium reveal (why the asset class earns its spread) and the c10
  // evidence reveal (the distribution-rate proof). hostScene keys its face
  // scale to reactionAt(), so these fire the 1.3 face register + the
  // camera push together — the highest-retention character frames the
  // engine can produce, now on six beats.
  'c2-host': { atFrac: 0.38, durMs: AMP.reactionWindowMs, amp: 0.16, px: 430, py: 560 },
  'c10-host': { atFrac: 0.40, durMs: AMP.reactionWindowMs, amp: 0.18, px: 430, py: 560 },
};

/**
 * The reaction envelope 0..1 for this frame — a pure function of
 * (sceneKey, group time, group duration), so the camera push in
 * director.cameraV2 and the face/talk changes in the scene drawer key off
 * the SAME clock and can never drift apart. 320ms ease in / hold / 320ms
 * ease out; the window clamps to stay inside the group.
 */
export function reactionAt(sceneKey: string, gt: number, d: number): number {
  const spec = REACTIONS[sceneKey];
  if (!spec) return 0;
  const dur = Math.min(spec.durMs, Math.max(900, d * 0.3));
  let start = Math.max(1400, d * spec.atFrac);
  start = Math.min(start, Math.max(800, d - dur - 250));
  return window4(gt, start, start + 320, start + dur - 320, start + dur);
}

/**
 * 100-JUDGE PANEL / Phase 1 item 3 — TAKE GRAMMAR (report §6 Phase 1):
 * the reaction window's absolute start time on the SAME clock
 * reactionAt() consumes — so the take() helper (the 2-frame hold +
 * 20% overshoot + blink + double-bounce) can fire at the window's own
 * start and the two envelopes can never drift apart. Returns -1 when
 * the scene has no reaction window (the caller skips the take).
 */
export function reactionStart(sceneKey: string, gt: number, d: number): number {
  const spec = REACTIONS[sceneKey];
  if (!spec) return -1;
  const dur = Math.min(spec.durMs, Math.max(900, d * 0.3));
  let start = Math.max(1400, d * spec.atFrac);
  start = Math.min(start, Math.max(800, d - dur - 250));
  // the take fires only while the window is actually live at this gt
  return gt >= start && gt <= start + dur ? start : -1;
}
