/**
 * THE EMITTER PARTICLE LAYER — MIDNIGHT VAULT materials.
 *
 * Pure functions of (t, camState): deterministic emitters whose positions
 * are closed forms of the clock (scrub-determinism survives exactly). The
 * layer composites as WORLD ATMOSPHERE — after the scene drawer, under
 * every reading surface. On the midnight room the materials read as lit
 * dust in a dark hall: gold embers over the money scenes, cool ash over
 * the risk chapters, warm server heat over the data rooms, kicked dust at
 * foot level in the walk scenes.
 */

import { clamp01, hash01, hashRange, drift } from './easing';
import { PALETTE, rgba } from './theme';
import { camState } from './effects';
import { guardRects } from './collision';

export const PARTICLE_CAP = 120;

export type EmitterKind = 'heat' | 'gold' | 'cold' | 'dust' | 'none';

/** Scene-type → material map for the private-credit film. */
const SCENE_KIND: Record<string, EmitterKind> = {
  letterReveal: 'gold',
  chainFlow: 'gold',
  loanTicket: 'gold',
  upstreamFlow: 'gold',
  defaultGrid: 'cold',
  defaultMix: 'cold',
  capWaterfall: 'gold',
  covenantClock: 'cold',
  covLiteShift: 'gold',
  fraudDocs: 'cold',
  maturityWall: 'gold',
  valueLiquidity: 'cold',
  returnColumns: 'gold',
  checklist: 'gold',
  host: 'dust',
  statCards: 'gold',
  bigText: 'none',
  stampCard: 'none',
  quoteCard: 'cold',
  takeaways: 'gold',
  endScreen: 'gold',
};

export function emitterKindFor(sceneType: string): EmitterKind {
  return SCENE_KIND[sceneType] ?? 'none';
}

interface ParticleSpec {
  x: number;
  y: number;
  r: number;
  alpha: number;
  color: string;
}

function particle(
  i: number,
  t: number,
  W: number,
  H: number,
  kind: EmitterKind,
  seed: number
): ParticleSpec | null {
  const band = i % 3;
  const depth = band === 0 ? 0.95 : band === 1 ? 0.6 : 0.3;
  const camX = camState.dx * 0.55 * depth;
  const camY = camState.dy * 0.55 * depth;
  const h1 = hash01(i * 3.7 + seed);
  const h2 = hash01(i * 7.1 + seed * 5);
  const h3 = hash01(i * 11.3 + seed * 9);

  if (kind === 'heat') {
    // heat shimmer over the data rooms: rises slow, warm, wobbling
    const life = 7000;
    const ph = ((t / life) + h1) % 1;
    const y = H * (0.92 - ph * 0.55) - camY + Math.sin(t / 2600 + i * 2.1) * 14 * depth;
    const x = (h2 * W + drift(t / 4000 + i * 3, i) * 26 * depth - camX + W) % W;
    const fade = Math.sin(ph * Math.PI);
    return { x, y, r: (2.2 + h3 * 3.0) * (0.5 + depth * 0.5), alpha: 0.30 * fade * (0.4 + depth * 0.6), color: '#E8963B' };
  }
  if (kind === 'gold') {
    // GOLD EMBERS over the money scenes: rising sparks with a slow
    // sparkle flicker — dust in a shaft of key light
    const life = 5600;
    const ph = ((t / life) + h1) % 1;
    const y = H * (0.85 - ph * 0.6) - camY;
    const x = (h2 * W + drift(t / 5000 + i * 2, i) * 20 * depth - camX + W) % W;
    const sparkle = 0.55 + 0.45 * Math.sin(t / 700 + i * 4.7);
    const fade = Math.sin(ph * Math.PI);
    const isGold = band !== 0 || h3 < 0.3;
    return {
      x, y,
      r: (band === 0 ? 2.4 : band === 1 ? 1.8 : 1.2) * (0.7 + h3 * 0.6),
      alpha: 0.38 * fade * sparkle * (0.35 + depth * 0.65),
      color: isGold ? PALETTE.goldDisplay : '#D9C79A',
    };
  }
  if (kind === 'cold') {
    // COLD ASH over the risk chapters: slow falling drift, cool blue-grey
    const life = 9000;
    const ph = ((t / life) + h1) % 1;
    const y = (ph * (H + 80) - 40) + camY;
    const x = (h2 * W + Math.sin(t / 3400 + i * 1.9) * 34 * depth - camX + W) % W;
    const fade = Math.sin(ph * Math.PI);
    return { x, y, r: (2.4 + h3 * 3.0) * (0.5 + depth * 0.5), alpha: 0.24 * fade * (0.4 + depth * 0.6), color: '#8FA6C4' };
  }
  if (kind === 'dust') {
    // kicked dust at foot level in the walk scenes
    const life = 640;
    const cycle = 2200 + Math.floor(h1 * 500);
    const kick = (t + i * 911) % cycle;
    if (kick > life) return null;
    const p = kick / life;
    const side = i % 2 === 0 ? 1 : -1;
    const baseX = W * (0.22 + h2 * 0.5);
    const x = baseX + side * p * (30 + h3 * 46) + Math.sin(p * Math.PI) * 8 - camX;
    const y = H * (0.9 + 0.02) - p * p * (26 + h3 * 30) + camY;
    const fade = Math.sin(p * Math.PI);
    return { x, y, r: (3.2 + h3 * 2.2) * (0.5 + depth * 0.5), alpha: 0.34 * fade, color: '#B7AE9C' };
  }
  return null;
}

export function drawParticles(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  t: number,
  kind: EmitterKind,
  seed: number
): void {
  if (kind === 'none') return;
  const budget = kind === 'dust' ? 64 : kind === 'heat' ? 48 : kind === 'gold' ? 56 : 44;
  const n = Math.min(budget, PARTICLE_CAP);
  // F15b (V17 review): the layer's own header promises “under every
  // reading surface”, but the draw call sits OVER the data panels. The
  // motes now skip the frame's registered content rects (the panels,
  // cards and pills — 12px pad) so atmosphere textures the ROOM, never
  // the data.
  const rects = guardRects().filter((r) => r.cls !== 'host' && r.cls !== 'contact');
  const overContent = (x: number, y: number): boolean =>
    rects.some((r) => x > r.x - 12 && x < r.x + r.w + 12 && y > r.y - 12 && y < r.y + r.h + 12);
  ctx.save();
  for (let i = 0; i < n; i++) {
    const p = particle(i, t, W, H, kind, seed);
    if (!p || p.alpha < 0.01) continue;
    if (overContent(p.x, p.y)) continue;
    // on the dark room every mote is LIT: a soft glow under the disc
    ctx.fillStyle = rgba(p.color, p.alpha * 0.35);
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r * camState.scale * 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = rgba(p.color, p.alpha);
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r * camState.scale, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
