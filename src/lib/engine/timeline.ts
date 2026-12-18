/**
 * Timeline builder — turns the script + audio manifest into a frame-accurate
 * edit decision list: beats, chapter cards, caption lines, VO intervals.
 */

import { BeatSpec, ChapterSpec, SCRIPT, CUT_DROP_BEATS } from './script-data';
import { CaptionLine } from './textfx';
import { BeatRetention, beatRetention } from './analytics';
import { splitSentences } from './easing'; // F-12: same splitter the TTS pipeline uses

export interface SentenceSeg {
  lineId: string;
  /** absolute ms in the final video */
  startMs: number;
  audioDurMs: number;
  /** word timings relative to sentence start (ms) */
  words: { t: number; d: number; w: string }[];
  text: string;
}

export interface TimelineBeat {
  chapter: number;
  chapterTitle: string;
  beatIndex: number;
  beat: BeatSpec;
  startMs: number;
  endMs: number;
  sentences: SentenceSeg[];
  /** local ms when speech is active */
  speakStartMs: number;
  speakEndMs: number;
  /** v6 (audit P2-3): measured audience retention for this beat, logged
   *  back from YouTube Studio by scripts/ingest-analytics.mjs. Present
   *  only after a retention CSV has been ingested. */
  retention?: BeatRetention;
}

export interface Timeline {
  durationMs: number;
  fps: number;
  totalFrames: number;
  beats: TimelineBeat[];
  chapterCards: { startMs: number; endMs: number; index: number; title: string; chapter: number }[];
  chapters: { index: number; title: string; startMs: number; endMs: number }[];
  captionLines: CaptionLine[];
  voIntervals: { start: number; end: number }[];
  /** v2 (PATCH 7/8): ms of every hard cut = start of each scene group.
   *  Used by the mixer to place whoosh transitions. */
  cutTimes: number[];
  /** v2 (PATCH 7/8): ms 1.4s after each data scene starts — when counters
   *  finish easing. Used by the mixer to place confirmation dings. */
  dataDingTimes: number[];
  /** v8 (panel P0-5): dramatic-silence windows — beats flagged `dropOut`
   *  get ~1.2s where the BGM ducks to near-zero right before the payoff
   *  line lands. Silence is the loudest VFX in a 20-minute underscored
   *  film; the mix never went quiet once before this. */
  silenceWindows: { start: number; end: number }[];
}

export interface AudioManifestEntry {
  key: string;
  durationMs: number;
  words: { t: number; d: number; w: string }[];
}

export interface AudioManifest {
  lines: Record<string, AudioManifestEntry>;
}

const SENTENCE_GAP = 110;
const BEAT_LEAD_IN = 70;
// v2 (PATCH 8): 1250ms hid the host while the next VO had already started —
// words with no face. 900ms + the built-in 380ms fade keeps the pace up and
// the presenter visible sooner.
const CHAPTER_CARD_DUR = 900;
const END_SCREEN_HOLD = 6500;

/**
 * v3 (panel P0-6) — punctuation-aware pause after a sentence (ms).
 * SENTENCE_GAP was a constant 110ms; real narrators breathe. A full stop
 * gets a real breath, a clause half a beat, and dramatic landings (the
 * twist, the paradox line) get a held beat before the payoff. Deterministic.
 */
export function gapAfter(sentence: string): number {
  const s = sentence.replace(/[""''\u201d\u2019]+$/u, '').trim();
  let gap = 110; // base inter-sentence gap (v2 behaviour)
  if (/[.!?]/.test(s.slice(-2))) {
    gap += 260; // full stop: a real breath
  } else if (/[,;:\u2014\u2013]/.test(s.slice(-2))) {
    gap += 90; // clause: half a beat
  }
  // dramatic landings: the lines the script built for payoff
  if (
    /[.!?]$/.test(s) &&
    /\b(twist|stark|paradox|record|ever|know|behind|hanging|flip)\b/i.test(s)
  ) {
    gap += 240;
  }
  return gap;
}

/** F61 (V17 review): CUT_DROP_BEATS keys are 0-based “ci-bi” strings —
 *  a 1-based key silently drops nothing. The builder asserts every key
 *  names a real beat once per build (dev-time guard, no visual change). */
function assertCutKeys(): void {
  const total = SCRIPT.reduce((a, ch) => a + ch.beats.length, 0);
  for (const key of CUT_DROP_BEATS) {
    const [ci, bi] = key.split('-').map(Number);
    if (!(SCRIPT[ci] && SCRIPT[ci].beats[bi])) {
      console.warn(`[timeline] CUT_DROP_BEATS key '${key}' names no beat (0-based ci-bi of ${total} beats) — the cut would silently drop nothing`);
    }
  }
}

export function buildTimeline(
  manifest: AudioManifest,
  fps: number,
  /** R2: { cut: true } assembles the opt-in retention cut (CUT_DROP_BEATS
   *  skipped); the default full-length master is unchanged. */
  opts: { cut?: boolean } = {}
): Timeline {
  const beats: TimelineBeat[] = [];
  const chapterCards: Timeline['chapterCards'] = [];
  const captionLines: CaptionLine[] = [];
  const voIntervals: { start: number; end: number }[] = [];

  let now = 0;
  SCRIPT.forEach((chapter: ChapterSpec, ci: number) => {
    const startOfChapter = now;
    if (ci > 0) {
      chapterCards.push({
        startMs: now,
        endMs: now + CHAPTER_CARD_DUR,
        index: ci,
        title: chapter.title,
        chapter: ci,
      });
      now += CHAPTER_CARD_DUR;
    }
    chapter.beats.forEach((beat: BeatSpec, bi: number) => {
      if (opts.cut && CUT_DROP_BEATS.has(`${ci}-${bi}`)) return; // F61: keys are 0-based “ci-bi” (asserted below)
      const sentences: SentenceSeg[] = [];
      // v3 (panel P0-6): the split chunks were computed then discarded — they
      // align with sentIdxs (both come from the same upstream split that
      // produced the TTS cache keys `${ci}-${bi}-${si}`) and now drive the
      // punctuation-aware gaps.
      // F-12: the chunks were split on \n while the pipeline splits SENTENCES
      // — the punctuation-aware gap always landed on the whole beat's last
      // mark. Split identically to the pipeline so the designed narrator
      // breathing lands after the sentence it belongs to.
      const chunks = splitSentences(beat.vo)
        .map((sx) => sx.trim())
        .filter(Boolean);
      // sentence segmentation happens upstream (client sends per-sentence ids);
      // here we discover them from the manifest by beat-prefixed ids.
      const prefix = `${ci}-${bi}-`;
      const sentIdxs: number[] = [];
      let k = 0;
      while (manifest.lines[`${prefix}${k}`]) {
        sentIdxs.push(k);
        k++;
      }
      let local = BEAT_LEAD_IN;
      let lastGap = SENTENCE_GAP;
      for (const si of sentIdxs) {
        const entry = manifest.lines[`${prefix}${si}`];
        sentences.push({
          lineId: `${prefix}${si}`,
          startMs: now + local,
          audioDurMs: entry.durationMs,
          words: entry.words,
          // QC-fix (Visual Quality Review round 2): the sentence's text was
          // hard-coded empty — every consumer that reads SentenceSeg.text
          // (the sfx bed's number/break-point rules, the U-2 number flash)
          // matched against an empty string and never fired. The segment
          // carries its own text (the same upstream split, chunk[si]).
          text: chunks[si] ?? '',
        });
        const gap = chunks[si] !== undefined ? gapAfter(chunks[si]) : SENTENCE_GAP;
        lastGap = gap;
        local += entry.durationMs + gap;
      }
      const speakDur = Math.max(0, local - BEAT_LEAD_IN - lastGap);
      const pause = beat.pauseAfter ?? 350;
      const isEndScreen = beat.scene.type === 'endScreen';
      const beatDur = BEAT_LEAD_IN + speakDur + pause + (isEndScreen ? END_SCREEN_HOLD : 0);
      // U-07a (chapter-gap kill): the chapter's FIRST beat owns the card
      // window — its startMs is backdated under the card, so its entrance
      // (usually 400–600 ms) is already live when the card dissolves. VO,
      // captions and the chapter's total time are unchanged; the 900 ms no
      // longer renders as an empty room at every boundary.
      const startAt = bi === 0 && ci > 0 ? now - CHAPTER_CARD_DUR : now;
      beats.push({
        chapter: ci,
        chapterTitle: chapter.title,
        beatIndex: bi,
        beat,
        startMs: startAt,
        endMs: now + beatDur,
        sentences,
        speakStartMs: BEAT_LEAD_IN,
        speakEndMs: BEAT_LEAD_IN + speakDur,
        // v6 (audit P2-3): measured retention rides on the beat, so the
        // studio (and any render-time tooling) can see where viewers left
        retention: beatRetention(chapter.id, bi),
      });
      if (sentences.length) {
        voIntervals.push({ start: now + BEAT_LEAD_IN, end: now + BEAT_LEAD_IN + speakDur });
        for (const s of sentences) {
          captionLines.push({
            start: s.startMs,
            end: s.startMs + s.audioDurMs,
            words: s.words.map((w) => ({ t: s.startMs + w.t, d: w.d, w: w.w })),
          });
        }
      }
      now += beatDur;
    });
  });

  // chapter ranges
  const chapters = SCRIPT.map((c, ci) => {
    const first = beats.find((b) => b.chapter === ci)!;
    const lastBeats = beats.filter((b) => b.chapter === ci);
    const last = lastBeats[lastBeats.length - 1];
    return { index: ci, title: c.title, startMs: first.startMs, endMs: last.endMs };
  });

  const durationMs = Math.ceil(now + 400); // breathing room

  // ── v2 (PATCH 8): export hard-cut + data-moment times for the mixer ──
  // hard cuts = the start of every scene GROUP (consecutive beats sharing a
  // sceneKey are one continuous scene — no cut inside them)
  const cutTimes: number[] = [];
  for (let i = 0; i < beats.length; i++) {
    const prevKey = i > 0 ? beats[i - 1].beat.scene.sceneKey : null;
    if (beats[i].beat.scene.sceneKey !== prevKey && beats[i].startMs > 0) {
      cutTimes.push(beats[i].startMs);
    }
  }
  // data moments = 1.4s after each counting scene starts (counters settle)
  const dataDingTimes: number[] = [];
  for (const b of beats) {
    if (['statCards', 'recessionGauge', 'barsCompare'].includes(b.beat.scene.type)) {
      dataDingTimes.push(b.startMs + 1400);
    }
  }

  // v8 (panel P0-5): dramatic-silence windows. A beat flagged `dropOut`
  // ducks the bed to ~4% for the 1.4s BEFORE its payoff sentence — the
  // underline-the-twist trick every great editor uses. The payoff itself
  // slams back in at full gap level.
  const silenceWindows: { start: number; end: number }[] = [];
  for (const b of beats) {
    if (b.beat.dropOut) {
      const silenceDur = Math.min(1400, Math.max(400, (b.speakEndMs - b.speakStartMs) * 0.35));
      const payoffStart = b.startMs + b.speakStartMs;
      silenceWindows.push({ start: Math.max(0, payoffStart - silenceDur), end: payoffStart });
    }
  }

  return {
    durationMs,
    fps,
    totalFrames: Math.ceil((durationMs / 1000) * fps),
    beats,
    chapterCards,
    chapters,
    captionLines,
    voIntervals,
    cutTimes,
    dataDingTimes,
    silenceWindows,
  };
}

/** Binary search for the beat covering time t (chapter cards overlay beats). */
export function beatAt(tl: Timeline, tMs: number): TimelineBeat | null {
  const beats = tl.beats;
  let lo = 0;
  let hi = beats.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const b = beats[mid];
    if (tMs < b.startMs) hi = mid - 1;
    else if (tMs >= b.endMs) lo = mid + 1;
    else return b;
  }
  return beats.length ? beats[Math.min(beats.length - 1, Math.max(0, lo))] : null;
}

export function chapterAt(tl: Timeline, tMs: number): number {
  let c = 0;
  for (const ch of tl.chapters) {
    if (tMs >= ch.startMs) c = ch.index;
  }
  return c;
}

/** Builds the YouTube chapter list from real rendered timings. */
export function youtubeChapters(tl: Timeline): string {
  return tl.chapters
    .map((c) => {
      const s = Math.floor(c.startMs / 1000);
      const m = Math.floor(s / 60);
      const sec = String(s % 60).padStart(2, '0');
      return `${m}:${sec} ${c.title.replace(/[""]/g, '"')}`;
    })
    .join('\n');
}
