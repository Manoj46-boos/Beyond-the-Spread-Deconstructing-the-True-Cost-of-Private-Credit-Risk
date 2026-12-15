// VFX-R2 P19 (U6): the style tokens — the single source of truth for the
// film's design system (the report's U6 spec, values taken from the film's
// own best scenes). Scenes import T instead of scattering literals; palette
// or spacing drift becomes a compile-time choice instead of a review finding.
export const T = {
  color: {
    bg: '#0B1C33',
    ink: '#F2F5FA',
    gold: '#D4A548',
    teal: '#2FB9A2',
    panel: '#12253E',
    panelLine: '#23406A',
    faint: 'rgba(240,244,250,.55)',
  },
  type: {
    display: '700 {size}px "Fraunces", serif',
    ui: '600 {size}px "Inter", sans-serif',
  },
  stroke: { hair: 2, main: 4, figure: 5 },
  space: { margin: 110, gutter: 26, captionZone: 800 },
  motion: { slamMs: 400, slideMs: 650, dollyMs: 1200, holdMaxS: 10 },
  host: { envelope: 110, minClear: 44 },
} as const;
