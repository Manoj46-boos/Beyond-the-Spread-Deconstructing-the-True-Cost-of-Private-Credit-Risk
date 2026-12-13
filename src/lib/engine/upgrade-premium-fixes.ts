/**
 * PREMIUM FIX PACK — verified-defect repairs for the Beyond the Spread engine.
 * Each fix targets a defect confirmed on rendered frames (see report Part 2).
 * Apply to src/lib/engine/ then recompile the .render-check-build bundle.
 *
 * F1  hostScene pull-quote clips off the right frame edge under the camera
 *     push (c1-host 1:58, c2-host 1:55, c10-host strip). Reading text must
 *     never crop: the quote column now camera-compensates its width the way
 *     sceneTitle/keepOnScreenX already do.
 *
 * F2  stampCard gold-verdict words render champagne #F0C568 on the WHITE
 *     knockout plate (~1.4:1 — washed out; c1-words 0:58, c9-both 20:52,
 *     c10-survives 23:20). Stamp ink now picks a computed >=4.5:1 tone per
 *     verdict (goldNumeral on the light plate; darkened teal/coral).
 *
 * F3  upstreamFlow first card clips off the LEFT frame edge in some camera
 *     states ("E BUSINESS", c3-upstream 4:56/4:58). The row origin is now
 *     camera-compensated like every other camera-reading layout.
 *
 * F4  Reaction close-up register washes the frame (DOF 0.8 + 0.22 white veil
 *     reads as fog on the film's loudest beats; the c4-question strip shows
 *     the type dissolving). Veil halves, DOF halves — the close-up reads
 *     through focus and face scale, not through milk.
 *
 * F5  pikToggle stages TWO identical bankers on one frame (left pointer from
 *     the director's slot system + right coin balancer from the scene).
 *     One presenter owns the beat: the slot host is skipped on pikToggle.
 *
 * F6  defaultGrid: the left slot host's body overlaps the grid's leftmost
 *     cells (c4-grid 6:44-7:52). The grid shifts right of the declared host
 *     envelope.
 */
import { camState } from './effects';
import { PALETTE } from './theme';

/** Camera-aware safe right edge for a design-space span. */
export function fitSpanToCamera(x: number, w: number, margin = 70): number {
  const camS = camState.scale || 1;
  const camDX = camState.dx || 0;
  const rightScreen = 960 + camDX + (x + w - 960) * camS;
  const leftScreen = 960 + camDX + (x - 960) * camS;
  let wEff = w;
  const overR = rightScreen - (1920 - margin);
  if (overR > 0) wEff -= overR / camS;
  const overL = margin - leftScreen;
  if (overL > 0) wEff -= overL / camS;
  return Math.max(240, wEff);
}

/** Stamp ink with computed WCAG contrast on the white knockout plate. */
const _lum = (hex: string): number => {
  const h = hex.replace('#', '');
  const f = (i: number) => {
    let c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(0) + 0.7152 * f(2) + 0.0722 * f(4);
};
export function contrastRatio(a: string, b: string): number {
  const l1 = _lum(a), l2 = _lum(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}
export function stampInk(verdict: string): string {
  // on the white knockout plate the vivid/goldDisplay ramps FAIL contrast;
  // each verdict maps to its dark, plate-safe register (>= 4.5:1, measured
  // by contrastRatio in the proof harness).
  switch (verdict) {
    case 'gold': return '#6E531F'; // goldNumeral — the theme's on-light gold
    case 'up':   return '#0C6E60'; // deep teal
    case 'down': return '#A63232'; // deep coral
    default:     return PALETTE.plateInk;
  }
}
