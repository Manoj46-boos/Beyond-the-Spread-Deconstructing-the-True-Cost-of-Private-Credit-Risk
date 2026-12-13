/**
 * shorts.ts — the studio's 9:16 Shorts pipeline.
 * (F19, Visual Quality Review: the studio page imported this module and it
 * did not exist. pickShortMoments() ranks the film's own beats into
 * vertical-ready windows; renderShort() composes the 16:9 master into the
 * 1080x1920 frame (fit-width + navy bands, the room's own colors) and
 * renders the exact window through the film encoder's drawOverride hook,
 * with the mix sliced to the window so picture and audio agree.)
 */

import { Timeline } from './timeline';
import { RenderOptions } from './director';
import { PALETTE } from './theme';
import { renderVideo, EncoderStats } from './encode';

export interface ShortSpec {
  id: string;
  title: string;
  startMs: number;
  endMs: number;
  /** the pick's intended duration in ms (capped at 45s). Derived from
   *  start/end when omitted (the SHORT_CUTS manifest omits it). */
  durMs?: number;
}

// R8 (Premium Visual Audit — THE SHORTS FUNNEL): five vertical-ready
// windows cut at the film's own payoff seams — each a self-contained
// payoff with a caption-burned punchline, rendered by the same drawFrame
// through the 9:16 composer. Ids are stable CLI names (kaggle-render
// --short <id>); marginal cost over the master is render time only.
export const SHORT_CUTS: ShortSpec[] = [
  { id: 'gate',       title: 'The gate — 10% asked, 5% returned',        startMs: 0,      endMs: 50_000 },
  { id: 'seesaw',     title: 'The floating-rate seesaw',                 startMs: 353_000, endMs: 390_000 },
  { id: 'defaults',   title: 'Same defaults — different outcomes',       startMs: 472_000, endMs: 495_000 },
  { id: 'covenant',   title: 'The covenant clock',                       startMs: 720_000, endMs: 760_000 },
  { id: 'netquestion',title: 'Does the net justify the risk?',           startMs: 1_425_000, endMs: 1_445_000 },
];

/** Rank the timeline's beats into Short-ready windows: dramatic drop-outs,
 *  urgent/reveal reads and chapter openers score highest; windows cap at
 *  45s (the platform's sweet spot for explainers) and never overlap. */
export function pickShortMoments(tl: Timeline): ShortSpec[] {
  const scored = tl.beats.map((b, idx) => {
    let score = 0;
    const style = (b.beat as { voStyle?: string }).voStyle;
    if ((b.beat as { dropOut?: boolean }).dropOut) score += 3;
    if (style === 'urgent' || style === 'reveal') score += 2;
    if (idx === 0) score += 2;
    if (b.beatIndex === 0) score += 1;
    const cap = Math.min(b.endMs - b.startMs, 45_000);
    return { beat: b, score, cap, idx };
  });
  scored.sort((a, b) => b.score - a.score || a.idx - b.idx);
  const picks: ShortSpec[] = [];
  for (const s of scored) {
    if (s.score <= 0 || picks.length >= 4) break;
    const start = s.beat.startMs;
    const end = Math.min(start + s.cap, tl.durationMs);
    if (picks.some((p) => start < p.endMs && end > p.startMs)) continue;
    picks.push({
      id: `ch${s.beat.chapter + 1}-b${s.beat.beatIndex}`,
      title: `${s.beat.chapterTitle} — ${(s.beat.beat.scene as { type: string }).type}`,
      startMs: start,
      endMs: end,
      durMs: end - start,
    });
  }
  return picks.sort((a, b) => a.startMs - b.startMs);
}

export interface ShortJob {
  timeline: Timeline;
  mixBuffer: AudioBuffer;
  spec: ShortSpec;
  options: RenderOptions;
  canvas: HTMLCanvasElement;
  writable?: FileSystemWritableFileStream | null;
  handle?: FileSystemFileHandle | null;
  onProgress?: (stats: EncoderStats) => void;
  onLog?: (msg: string) => void;
}

/** Render one Short: the window's frames through the film encoder, composed
 *  9:16 (the 16:9 master fits the full width; the room navy fills the
 *  bands), the mix sliced to the window. */
export async function renderShort(job: ShortJob): Promise<void> {
  const { timeline: tl, mixBuffer, spec, options, canvas } = job;
  const startMs = Math.max(0, spec.startMs);
  const endMs = Math.min(spec.endMs, tl.durationMs);
  const durMs = Math.max(1000, endMs - startMs);
  const frames = Math.max(1, Math.round((durMs / 1000) * tl.fps));
  const W = canvas.width, H = canvas.height;
  const bandTop = Math.max(0, Math.round((H - (W * 9) / 16) / 2));

  // the mix sliced to the window (the encoder writes audio from t=0)
  const sr = mixBuffer.sampleRate;
  const off = Math.floor((startMs / 1000) * sr);
  const len = Math.min(mixBuffer.length - off, Math.ceil((durMs / 1000) * sr));
  const OAC: typeof OfflineAudioContext =
    (globalThis as any).OfflineAudioContext ?? (globalThis as any).webkitOfflineAudioContext;
  let sliced = mixBuffer;
  if (OAC && off >= 0 && len > 0) {
    try {
      const oc = new OAC(mixBuffer.numberOfChannels, len, sr);
      const src = oc.createBufferSource();
      src.buffer = mixBuffer;
      src.connect(oc.destination);
      src.start(0, off / sr);
      sliced = await oc.startRendering();
    } catch {
      /* keep the full mix if OfflineAudioContext is unavailable */
    }
  }

  // the 16:9 master composited into the vertical frame
  const stage = document.createElement('canvas');
  stage.width = 1920;
  stage.height = 1080;
  const sctx = stage.getContext('2d', { alpha: false })!;
  let f = 0;
  const drawOverride = (ctx: CanvasRenderingContext2D, _tMs: number): void => {
    const tMs = startMs + Math.min(f++, frames - 1) * (1000 / tl.fps);
    drawFrameOff(sctx, tl, tMs, options);
    // the bands — the room's own navy, never black
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0E1830');
    g.addColorStop(1, PALETTE.floorStop);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(stage, 0, bandTop, W, Math.round((W * 9) / 16));
    // the seam — a hairline gold rule top and bottom of the picture
    ctx.fillStyle = 'rgba(217,169,60,0.55)';
    ctx.fillRect(0, bandTop - 3, W, 3);
    ctx.fillRect(0, bandTop + Math.round((W * 9) / 16), W, 3);
  };

  await renderVideo({
    timeline: { ...tl, totalFrames: frames, durationMs: durMs },
    mixBuffer: sliced,
    canvas,
    options,
    writable: job.writable ?? null,
    handle: job.handle ?? null,
    onProgress: job.onProgress,
    onLog: job.onLog,
    audioDurationMs: durMs,
    drawOverride,
  });
}

import { drawFrame } from './director';
function drawFrameOff(
  ctx: CanvasRenderingContext2D,
  tl: Timeline,
  tMs: number,
  options: RenderOptions
): void {
  drawFrame(ctx, tl, tMs, options);
}
