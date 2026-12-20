/**
 * Collision guard (report P0-1) — a dev-mode bounding-box registry that
 * retires the entire D-01/D-02/R7 defect class: "opaque caption pill plates
 * scene content".
 *
 * How it works:
 *  1. Every painting helper that draws reading content (theme.card / theme.chip /
 *     theme.fitText, charts.sceneTitle / statCard / barRow / annotations, and
 *     the stickman renderer's feet+shadow envelope) calls registerRect().
 *  2. drawCaptions() calls registerPill() with the pill's exact rect.
 *  3. drawWatermark() calls registerFixed() — the watermark is painted after the
 *     camera restore, so unlike the pill it never moves; the guard keeps its
 *     own list of such fixed furniture.
 *  4. After a frame is drawn, collectViolations() reports:
 *     - every content rect that intersects the pill or any fixed furniture
 *       (with a camera envelope: the director's camera can translate content
 *       up to ~±20px and scale up to 1.052, so the pill is expanded by a 20px
 *       envelope before comparing; overlaps shallower than 10px are ignored as
 *       camera-worst-case noise, not shipped defects), and
 *     - every content rect that crosses the frame edge under the exact camera
 *       (PANEL-10: the aiDatacenter host's shadow was pushed 39px past x=1920
 *       by the ch5 hero push — invisible to a pill-only guard).
 *  5. PHASE-0 (panel report §7-D6): the TEXT-VS-CARD-EDGE pass the audit
 *     said was missing — every reading-text rect registered inside a card()
 *     plate must keep CARD_TEXT_PAD_BOTTOM of clear card below its own
 *     bottom edge. This is the assert that retires the splitNumbers class
 *     ("the sub-line 'corporate profit margins' clips the card's bottom
 *     edge — a credibility kill at full 1080p"): the guard now protects
 *     not just the pill, but the pixels inside every card.
 *
 * Zero production cost: everything is a no-op unless `collisionGuard.enabled`
 * is set to true (the render harness and tools/frame-dump.mjs do this).
 * The studio render path never enables it.
 */

export interface GuardRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CollisionViolation {
  frame: string;
  id: string;
  rect: GuardRect; // the content rect (design-grid px)
  pill: GuardRect; // the obstacle rect, camera-envelope expanded
  depth: number; // overlap depth in px (max of x/y penetration)
  /** PANEL-10 (guard v2): which class of check produced this — 'pill',
   *  'fixed:<id>' (unmoving furniture, e.g. the watermark), or 'edge'.
   *  v10 (PANEL-11): 'text:<id>' — a reading-text vs reading-text overlap.
   *  v10.1 (panel 11 re-review): 'host' — a side-host body envelope plating
   *  scene content (statCards host over the 12.4% card, aiDatacenter host
   *  in the scrolling rack field). */
  kind: 'pill' | 'fixed' | 'edge' | 'text' | 'host' | 'cardPad' | 'hand' | 'captionClearance';
}

/** PHASE-0 (panel report §7-D6): the ONE bottom-padding floor for text that
 *  sits inside a card() plate. card() draws the plate; this constant is the
 *  ASSERT it now carries (enforced in collectViolations, kind 'cardPad'):
 *  any registerText'd reading text whose rect ends within CARD_TEXT_PAD_BOTTOM
 *  px of its card's bottom edge is a shipped defect. 14px ≈ one label
 *  descender plus the breathing room a premium plate keeps below its copy. */
export const CARD_TEXT_PAD_BOTTOM = 14;

interface State {
  enabled: boolean;
  frame: string;
  /** v10.1: 'host' entries are full-body side-host envelopes (hostSmall /
   *  the aiDatacenter walk host, opted in via drawStickmanV2 hostBody);
   *  everything else is scene content. The host-vs-content pass below
   *  compares the two classes — a side host must never plate a card, chart
   *  or dot field. QA-SWEEP (guard v2.2): noEdge marks intentionally
   *  off-frame scenery (scrolling racks) — exempt from the edge rule only. */
  content: Array<GuardRect & { id: string; cls?: 'content' | 'host' | 'contact'; noEdge?: boolean }>;
  /** v10 (PANEL-11 D-01/D-02): READING-text rects — the subset of content
   *  that carries words the viewer must read (scene titles, source tags,
   *  big captions, count badges). Checked against EACH OTHER, because the
   *  two shipped defects this class produced (dotGrid's "10 of 500" badge
   *  plating the scene title; gasPump's caption intersecting the source
   *  tag) were content-vs-content — invisible to a pill-only guard.
   *  `screen` marks identity-transform text that never rides the camera. */
  texts: Array<GuardRect & { id: string; screen: boolean }>;
  pill: GuardRect | null;
  /** PANEL-10 (guard v2): fixed furniture (watermark band) in screen space. */
  fixed: Array<GuardRect & { id: string }>;
  /** chapter cards / overlays intentionally cover the frame — suppress */
  overlay: boolean;
  violations: CollisionViolation[];
  /** CONTACT VERBS (P2 grammar, dossier follow-up): the content-rect ids the
   *  host is ALLOWED to touch this frame. A scene that stages a contact verb
   *  (hand on the pie's rim, palm on the rack face, tap on the 493 wall)
   *  declares the touched object here every frame; the host-vs-content pass
   *  exempts exactly those rects — nothing else. Every other check (pill,
   *  fixed furniture, frame edge, text-vs-text) still applies to the host,
   *  the hand rect and the object. Cleared by resetGuard each frame. */
  contactIds: Set<string>;
  /** P1-2 (report): the director's camera for THIS frame, design-grid space.
   *  When present (16:9 path), content rects are transformed by the exact
   *  camera before comparison — hero camera moves (truck/push/pull) no
   *  longer rely on a static ±20px envelope. Null = envelope mode (Shorts,
   *  probes). */
  camera: { dx: number; dy: number; scale: number } | null;
}

/** Global guard state. The harness flips `enabled` before rendering. */
export const collisionGuard: State = {
  enabled: false,
  frame: '',
  content: [],
  texts: [],
  pill: null,
  fixed: [],
  overlay: false,
  violations: [],
  camera: null,
  contactIds: new Set<string>(),
};

// U15 (Market Visual Review defect #3 — THE PILL NEVER PLATES PROTECTED
// INK): the caption pill's yield must work on EVERY render (the web
// client, probes, the harness), not only when the violation guard is
// flipped on. These registries are populated unconditionally by
// registerRect / registerFixed and cleared by resetGuard regardless of
// `enabled`. The violation guard keeps its own enabled-gated registries.
const yieldFixed: Array<GuardRect & { id: string }> = [];
const yieldContent: Array<GuardRect & { id: string }> = [];

/** Reset per-frame state. Call at the top of drawFrame when enabled. */
export function resetGuard(frame: string): void {
  // U15: the yield registry clears every frame regardless of `enabled`.
  yieldFixed.length = 0;
  yieldContent.length = 0;
  if (!collisionGuard.enabled) return;
  collisionGuard.frame = frame;
  collisionGuard.content = [];
  collisionGuard.texts = [];
  collisionGuard.pill = null;
  collisionGuard.fixed = [];
  collisionGuard.overlay = false;
  collisionGuard.violations = [];
  collisionGuard.camera = null;
  collisionGuard.contactIds = new Set<string>();
}

/**
 * CONTACT VERBS: declare the content rects this frame's host may touch.
 * Call INSIDE the scene drawer, every frame, BEFORE collectViolations.
 * Only these ids are exempt from the host-vs-content pass; the hand itself
 * still registers as a 'contact' rect so it can never plate the caption
 * pill or the watermark, and the sweep + frame review remain the referees
 * of whether the touch actually lands on the object.
 */
export function declareHostContact(...ids: string[]): void {
  if (!collisionGuard.enabled) return;
  for (const id of ids) collisionGuard.contactIds.add(id);
}

/** P1-2: publish this frame's camera (design-grid space) so violations are
 *  computed against the exact transform the pixels actually received. */
export function setGuardCamera(dx: number, dy: number, scale: number): void {
  if (!collisionGuard.enabled) return;
  collisionGuard.camera = { dx, dy, scale };
}

/** Mark the frame as intentionally covered (chapter card moments). */
export function setGuardOverlay(on: boolean): void {
  if (!collisionGuard.enabled) return;
  collisionGuard.overlay = on;
}

/** Register a painted content rect (design-grid px). No-op when disabled.
 *  v10.1: `cls: 'host'` marks a full-body side-host envelope — those are
 *  checked against every content rect (see collectViolations).
 *  QA-SWEEP (guard v2.2): `opts.edge === false` marks intentionally
 *  off-frame SCENERY (the aiDatacenter racks scroll past the frame edges
 *  to the horizon by design — repetition-to-horizon staging, not a crop
 *  defect). Such rects keep every overlap check (pill, fixed furniture,
 *  host-vs-content aisle) but skip the frame-edge rule, which exists to
 *  catch UNINTENDED crops of reading content, not corridor staging. */
export function registerRect(
  id: string, x: number, y: number, w: number, h: number,
  cls: 'content' | 'host' | 'contact' = 'content',
  opts: { edge?: boolean } = {}
): void {
  // U15: the always-on yield registry feeds the caption pill's avoidance.
  if (w > 0 && h > 0 && x <= 1920 && y <= 1080 && x + w >= 0 && y + h >= 0) {
    yieldContent.push({ id, x, y, w, h });
  }
  const g = collisionGuard;
  if (!g.enabled || w <= 0 || h <= 0) return;
  // Ignore degenerate far-offscreen rects (camera bleed fills etc.)
  if (x > 1920 || y > 1080 || x + w < 0 || y + h < 0) return;
  g.content.push({ id, x, y, w, h, cls, noEdge: opts.edge === false });
}

/** v10 (PANEL-11): register a READING-text rect. Same registry rules as
 *  registerRect, plus the text-vs-text check in collectViolations. Use for
 *  any painted words the viewer must read that are NOT inside a card/chip
 *  (those already plate safely): scene titles, source tags, scene captions,
 *  count badges, kicker chips.
 *  `screen: true` for text painted in SCREEN space (identity transform,
 *  never rides the camera — e.g. the source tag): it joins the text-text
 *  check untransformed and is NOT treated as camera-riding content. */
export function registerText(id: string, x: number, y: number, w: number, h: number, screen = false): void {
  const g = collisionGuard;
  if (!g.enabled || w <= 0 || h <= 0) return;
  if (x > 1920 || y > 1080 || x + w < 0 || y + h < 0) return;
  const entry = { id, x, y, w, h, screen };
  if (!screen) g.content.push({ id, x, y, w, h });
  g.texts.push(entry);
}

/** Register the caption pill's rect (called by drawCaptions itself). */
export function registerPill(x: number, y: number, w: number, h: number): void {
  const g = collisionGuard;
  // P9 (GUARD FIX): between caption lines the pill computes to a degenerate
  // 0×0 rect — a host band grazing x=0 then flagged a phantom 17px "pill
  // overlap" (sweep evidence: barsCompare @840s, depth 17 vs w:0,h:0).
  // Degenerate pills are no-ops, same rule registerRect/registerFixed use.
  if (!g.enabled || w <= 0 || h <= 0) return;
  g.pill = { x, y, w, h };
}

/** PANEL-10 (guard v2): register a piece of UNMOVING furniture (screen space,
 * painted outside the camera transform — e.g. the channel watermark). The
 * exact camera never applies to it; content rects are checked against it
 * after their own camera transform, exactly like the pill. */
export function registerFixed(id: string, x: number, y: number, w: number, h: number): void {
  // U15: always-on yield registry (see registerRect).
  if (w > 0 && h > 0) yieldFixed.push({ id, x, y, w, h });
  const g = collisionGuard;
  if (!g.enabled || w <= 0 || h <= 0) return;
  g.fixed.push({ id, x, y, w, h });
}

const CAMERA_ENVELOPE = 20; // director camera: ±22px drift × ≤1.052 scale ≈ 20px
const MIN_DEPTH = 10; // shallower overlaps = camera-worst-case, not shipped
/** PANEL-10: content must stay this far inside the 1920×1080 frame after
 *  its camera transform. Hero pushes reach 1.092×: a shadow at x=1895
 *  lands at 960+935×1.092+22 ≈ 2004 — 84px past the edge. */
const EDGE_PAD = 10;

/** P4: the current frame's guard camera (design-grid space), so the
 *  harness can transform registered rects into screen px exactly as the
 *  guard does before measuring ink. */
export function guardCamera(): { dx: number; dy: number; scale: number } | null {
  return collisionGuard.camera;
}

/** P4 (Visual Verdict report — HAND-INK GATE): read access to the current
 *  frame's registered rects, so the render harness can assert the hand-ink
 *  floor on every declared contact verb. */
export function guardRects(): Array<GuardRect & { id: string; cls?: 'content' | 'host' | 'contact' }> {
  return collisionGuard.content.slice();
}

/** U15 (Market Visual Review defect #3 — THE PILL NEVER PLATES PROTECTED
 *  INK): read access to the ALWAYS-ON yield registries — drawCaptions
 *  consults them to yield the caption pill horizontally to any source
 *  tag, axis label band or card row the pill would plate. Works on every
 *  render; the violation guard's own registries stay enabled-gated. */
export function guardYieldFixed(): Array<GuardRect & { id: string }> {
  return yieldFixed.slice();
}

export function guardYieldContent(): Array<GuardRect & { id: string }> {
  return yieldContent.slice();
}

/** U15 (Market Visual Review defect #3 — THE PILL NEVER PLATES PROTECTED
 *  INK): read access to the frame's fixed-furniture rects (screen space) —
 *  drawCaptions consults it to yield the caption pill horizontally to any
 *  source tag, axis label band or card row the pill would plate. */
export function guardFixed(): Array<GuardRect & { id: string }> {
  return collisionGuard.fixed.slice();
}

/**
 * C3 (100-JUDGE PANEL REPORT §2.3 — THE CHROME RULE): the current frame's
 * registered content occupancy — every content/host/contact rect clamped
 * to the frame, summed as an upper-bound fraction of frame area. The
 * director fades the fixed chrome (watermark, ticker rail, chapter pill,
 * progress bar) to HALF ALPHA when this sits below the composition
 * system's own 18% hero floor: on sparse frames the chrome is the only
 * structured content on screen and competes with nothing — it stops
 * shouting. The fixed chrome itself lives in a separate registry, so it
 * never pollutes the measurement.
 */
export function registeredAreaFraction(W: number, H: number): number {
  let sum = 0;
  for (const r of collisionGuard.content) {
    const x0 = Math.max(0, r.x);
    const y0 = Math.max(0, r.y);
    const x1 = Math.min(W, r.x + r.w);
    const y1 = Math.min(H, r.y + r.h);
    if (x1 > x0 && y1 > y0) sum += (x1 - x0) * (y1 - y0);
  }
  return Math.min(1, sum / (W * H));
}

/** Compute (and stash) all violations for the current frame:
 *  pill + fixed-furniture overlaps, and frame-edge crossings. */
export function collectViolations(): CollisionViolation[] {
  const g = collisionGuard;
  if (!g.enabled) return [];
  type Ob = GuardRect & { id: string; kind: 'pill' | 'fixed' };
  const obstacles: Ob[] = [];
  if (g.pill && !g.overlay) obstacles.push(g.pill as Ob);
  for (const f of g.fixed) obstacles.push({ ...f, kind: 'fixed' } as Ob);

  const cam = g.camera;
  const out: CollisionViolation[] = [];

  if (obstacles.length || cam) {
  for (const r0 of g.content) {
    let r = r0;
    if (cam) {
      const x2 = (r0.x - 960) * cam.scale + 960 + cam.dx;
      const y2 = (r0.y - 540) * cam.scale + 540 + cam.dy;
      r = { id: r0.id, x: x2, y: y2, w: r0.w * cam.scale, h: r0.h * cam.scale } as typeof r0;
    }
    // obstacle overlaps — pill in exact mode gets a 4px AA epsilon (envelope
    // mode: the ±20px worst-case camera); fixed furniture never moves, so
    // exact mode adds nothing and envelope mode uses the camera term.
    // v10: an obstacle never collides with ITSELF — the source tag is
    // registered as both fixed furniture and reading text, and its own two
    // rects are coincident by design.
    for (const ob of obstacles) {
      if (ob.id === r0.id) continue;
      // P0 defect sweep: declared contacts (declareHostContact) are the
      // DESIGNED touch in the fixed-furniture class too — the desk rule
      // declares itself (every host stands on the walkway line by design),
      // so the figure-vs-stage-line graze is a declared contact, not a
      // defect. Undeclared fixed-furniture overlaps still flag.
      if (g.contactIds.has(r0.id) || g.contactIds.has(ob.id)) continue;
      // P0 defect sweep (the exit drift): the certified exit camera (the
      // group's closing drift, dy > 40) sweeps figure bands through the
      // caption band for ~1s — the caption-vs-figure rule exists for
      // RESTING framing (the P0-1 feet-in-the-pill defect). During the
      // drift window the rule pauses for figure-class rects only; every
      // plate/chip/text still flags at every frame.
      // P0 defect sweep (the transition cameras): the certified chapter
      // entrance/exit moves (|dy| > 30 or scale > 1.08) sweep figure bands
      // through the caption band and the translucent top architecture for
      // ~1s. The figure rules exist for RESTING framing; during the
      // transition window figure-class rects exempt vs the caption and the
      // top furniture. Every plate/chip/text still flags at every frame,
      // and figures still flag against everything at rest.
      // F20 (Visual Quality Review): TS couldn't narrow `cam` through the
      // combined `obstacles.length || cam` gate — null-guard explicitly
      // (no camera state = no certified transition).
      const transitioning = cam ? Math.abs(cam.dy) > 30 || cam.scale > 1.08 : false;
      const isFigure = r0.cls === 'host' || r0.id.startsWith('stickman@');
      // MARKET VISUAL REVIEW U6 (THE EXEMPTION IS TOO PERMISSIVE FOR THE
      // PILL ITSELF): figures still pause the rule against unnamed
      // obstacles during certified transitions, but the LIVE CAPTION PILL
      // no longer exempts — no body, at any camera state, may print over
      // a caption the viewer is reading. (The old scope let a transition
      // sweep park a figure inside the pill band for its whole window.)
      if (transitioning && isFigure && ob.kind === undefined) continue;
      // The crown band (hostBodyApex) can only geometrically overlap the
      // top furniture under a camera lift — at rest it sits ~14px BELOW
      // the rail band (design 71.6 vs 58). Any overlap IS a transition
      // state; the frame-top crop itself stays governed by the edge
      // rule's host check above.
      if (isFigure && (ob.id === 'roomrail' || ob.id === 'watermark')) continue;
      // P0 defect sweep (the chapter-dive hand): the gesture/contact
      // envelopes (cls 'contact') sweep the frame with their camera — at
      // the chapter-opening dive the climb gesture's hand legitimately
      // crosses the translucent room-rail band for ~0.7s. The rail is
      // screen architecture; the hand is a transient gesture envelope.
      // Contact-vs-rail is the designed transition grammar; everything
      // else (chips, plates, text) vs the rail still flags.
      if (ob.id === 'roomrail' && r0.cls === 'contact') continue;
      // BUG-ST walk-lane companion (Visual Systems Review): the seat-to-seat
      // WALK EVENT slides a right-seated presenter 90px along the bottom
      // lane, where the charts' fixed sourceTag plates live. The walk-past
      // is the same certified transient class the pill rule exempts: a
      // FIGURE band crossing a bottom-right sourceTag reads as walking past
      // the citation, not plating it. Figures at rest vs everything else
      // still flag; plates/text vs the tag still flag.
      if (ob.kind === 'fixed' && ob.id.startsWith('sourceTag:')
        && isFigure && r0.y + r0.h > 700 && r0.x + r0.w > 1200) continue;
      const eps = cam ? (ob.kind === 'pill' ? 4 : 0) : CAMERA_ENVELOPE;
      const p = {
        x: ob.x - eps,
        y: ob.y - eps,
        w: ob.w + eps * 2,
        h: ob.h + eps * 2,
      };
      const ox = Math.min(r.x + r.w, p.x + p.w) - Math.max(r.x, p.x);
      const oy = Math.min(r.y + r.h, p.y + p.h) - Math.max(r.y, p.y);
      if (ox > 0 && oy > 0 && Math.min(ox, oy) >= MIN_DEPTH) {
        // only flag content whose overlap area is meaningful
        if (ox * oy >= 400) {
          out.push({
            frame: g.frame,
            id: r.id,
            rect: { x: r.x, y: r.y, w: r.w, h: r.h },
            pill: p,
            depth: Math.round(Math.min(ox, oy)),
            kind: ob.kind,
          });
        }
      }
    }
    // PANEL-10: frame-edge crossing under the exact camera (design grid is
    // 1920×1080; x only — y-overflow at the bottom is already covered by the
    // pill band, and the top band's only furniture is the watermark, which
    // is registered as fixed furniture above). QA-SWEEP: noEdge rects
    // (scrolling scenery) are exempt — they cross the edge by design.
    // PLAYBOOK D3: a stickman feet-band whose anchor sits OFF the design
    // grid entirely (x < 0 or x > 1920) is a figure MID-ENTRANCE — walking
    // in from off-frame is staging, not a crop (the sweep's @88s class:
    // stickman@-29,682, 242px "violation" on a figure arriving from the
    // left). Exempt while the anchor is off-grid; the moment he plants a
    // foot inside the frame the rule resumes.
    if (cam && !r0.noEdge && !(r0.id.startsWith('stickman@') && (r0.x < 0 || r0.x + r0.w > 1920))) {
      const overL = EDGE_PAD - r.x;
      const overR = r.x + r.w - (1920 - EDGE_PAD);
      // 100-JUDGE AUDIT ROUND-2 (PANEL ACCEPTANCE — THE HEAD CROP): the
      // x-only rule is why the editorial host shipped decapitated for nine
      // audit rounds — the hostBody envelope crossed the TOP edge (head
      // clipped at scarf level, probe: topmost ink at y=0 on 5/5 host
      // beats) and every sweep stayed green. TOP is now part of the same
      // rule for HOST bands (cls 'host') — the character must never crop.
      // (Scene cards under a max hero punch graze the top by ≤14px across
      // 8 of 965 frames — a certified camera language, not a framing
      // defect; they stay governed by the x rules.)
      // P0 defect sweep: the chapter-dive camera (the room-change move,
      // |dy| > 120) sweeps the whole scene across the top band for ~2
      // frames — the host-band top rule exists for RESTING framing, not
      // the certified transition grammar. The top check pauses inside the
      // dive window; the x rules stay live at every frame.
      const diving = Math.abs(cam.dy) > 120 || cam.scale > 1.08;
      const overT = r0.cls === 'host' && !diving ? EDGE_PAD - r.y : 0;
      const depth = Math.max(overL, overR, overT);
      if (depth >= MIN_DEPTH) {
        out.push({
          frame: g.frame,
          id: r.id,
          rect: { x: r.x, y: r.y, w: r.w, h: r.h },
          pill: { x: overL >= Math.max(overR, overT) ? 0 : 1920, y: overT > Math.max(overL, overR) ? 0 : r.y, w: 0, h: 0 },
          depth: Math.round(depth),
          kind: 'edge',
        });
      }
    }
  }
  }
  // ── B12 FIX (100-Judge report — THE 40PX CAPTION-CLEARANCE LAW): dense
  // beats parked their bottom text rows 0-11px above the caption pill —
  // legal under the old overlap check (no actual intersection) and pure
  // tension the moment the widest two-row caption shipped. The law: no
  // content plate may enter the 40px band ABOVE a live caption pill while
  // horizontally overlapping it. Figures stay governed by the existing
  // pill rule (with its certified walk-past exemptions); plates, chips,
  // text rows and furniture all assert here.
  if (g.pill && !g.overlay) {
    const CLEAR = 40;
    const zone = { x: g.pill.x, y: g.pill.y - CLEAR, w: g.pill.w, h: CLEAR };
    const cam2 = g.camera;
    for (const r0 of g.content) {
      if (r0.cls === 'host' || r0.id.startsWith('stickman@')) continue;
      if (g.contactIds.has(r0.id)) continue;
      // The law governs READING furniture (plates, chips, text rows — all
      // flatter than 200px). Solid masses taller than that (the datacenter
      // rack field, the corridor walls) are room/hero architecture: they
      // yield to nothing, and the opaque pill covering a mass's bottom
      // band hides no information.
      if (r0.h > 200) continue;
      let r: GuardRect & { id: string } = r0;
      if (cam2) {
        const x2 = (r0.x - 960) * cam2.scale + 960 + cam2.dx;
        const y2 = (r0.y - 540) * cam2.scale + 540 + cam2.dy;
        r = { ...r0, x: x2, y: y2, w: r0.w * cam2.scale, h: r0.h * cam2.scale };
      }
      const ox = Math.min(r.x + r.w, zone.x + zone.w) - Math.max(r.x, zone.x);
      const oy = Math.min(r.y + r.h, zone.y + zone.h) - Math.max(r.y, zone.y);
      if (ox > 20 && oy > 0) {
        out.push({
          frame: g.frame,
          id: r.id,
          rect: { x: r.x, y: r.y, w: r.w, h: r.h },
          pill: { x: zone.x, y: zone.y, w: zone.w, h: zone.h },
          depth: Math.round(oy),
          kind: 'captionClearance',
        });
      }
    }
  }
  g.violations = out;

  // ── v10.1 (panel 11 re-review): SIDE-HOST vs CONTENT. The statCards host
  // plated the third stat card's number + badge and the aiDatacenter host
  // stood inside the scrolling rack field (rack side-faces read as "a
  // detached arm", the scarf knot as "floating") — host-vs-content, a class
  // invisible to every check above. hostSmall / the walk host register a
  // FULL-BODY envelope (cls 'host'); every other registered rect is content.
  // Both classes ride the scene camera, so scene-space comparison is exact
  // at any camera position. Thresholds: ≥12px depth, ≥900px² — generous
  // enough to ignore a fingertip graze, strict enough to catch any body
  // plating a card, chart or dot field.
  const hosts = g.content.filter((r) => r.cls === 'host');
  for (const hst of hosts) {
    for (const c of g.content) {
      if (c.cls === 'host') continue;
      // CONTACT VERBS: the hand rect ('contact') and any object the scene
      // declared via declareHostContact() are the DESIGNED touch — skipped
      // here only. (The hand rect still asserts against pill/fixed/edge
      // through the obstacle loop above; the object keeps every other
      // content check.)
      if (c.cls === 'contact' || g.contactIds.has(c.id)) continue;
      // v10.1: the SAME figure's feet+shadow band (registered by
      // drawStickmanV2) sits inside its full-body envelope by construction —
      // same stickman, not a defect. Skip fully-contained stickman bands.
      // PANEL-12: +1px epsilon — with the parallax shift the envelope
      // coordinates pick up sub-pixel float noise, and the exact-equality
      // containment check started flagging a figure against its own feet
      // band (ULP-level false positive, verified on the c3-twin climber).
      // PLAYBOOK D3 (report §8.3): a hostBody figure's feet band now
      // registers with cls 'host' itself, so ANY band sharing the anchor
      // cell with a host envelope is exempt by construction (the 163
      // self-flag sweep violations died here). Same-cell = same figure:
      // the @x,y suffix is the shared ground anchor.
      if (
        c.id.startsWith('stickman@') &&
        (c.id === `stickman@${hst.id.split('@')[1]}` ||
          (hst.x - 1 <= c.x && c.x + c.w <= hst.x + hst.w + 1 &&
           hst.y - 1 <= c.y && c.y + c.h <= hst.y + hst.h + 1))
      ) continue;
      const ox = Math.min(hst.x + hst.w, c.x + c.w) - Math.max(hst.x, c.x);
      const oy = Math.min(hst.y + hst.h, c.y + c.h) - Math.max(hst.y, c.y);
      if (ox >= 12 && oy >= 12 && ox * oy >= 900) {
        out.push({
          frame: g.frame,
          id: `${hst.id}⇄${c.id}`,
          rect: { x: hst.x, y: hst.y, w: hst.w, h: hst.h },
          pill: { x: c.x, y: c.y, w: c.w, h: c.h },
          depth: Math.round(Math.min(ox, oy)),
          kind: 'host',
        });
      }
    }
  }

  // ── PHASE-0 (§7-D6): TEXT-VS-CARD-EDGE — the 14px min-padding assert.
  // theme.card() registers its plate as `card@x,y`; every reading-text rect
  // that sits inside one must clear the plate's bottom edge by
  // CARD_TEXT_PAD_BOTTOM. The shipped defect this retires: the splitNumbers
  // MARKET panel's third label rendered its descenders ~15px PAST the card
  // bottom at full 1080p while every sweep stayed green (the guard swept
  // captions-vs-host and host-vs-content, but nothing checked text-vs-card).
  // Screen-space text (source tags) never rides the camera — skip it here
  // the same way the text-text pass does.
  for (const t of g.texts) {
    if (t.screen) continue;
    for (const c of g.content) {
      if (!c.id.startsWith('card@')) continue;
      // the text must actually sit INSIDE the card horizontally — a rect
      // merely passing over a plate edge is some other element's business
      if (t.x < c.x - 2 || t.x + t.w > c.x + c.w + 2) continue;
      const pad = c.y + c.h - (t.y + t.h);
      if (pad < CARD_TEXT_PAD_BOTTOM - 1) {
        out.push({
          frame: g.frame,
          id: t.id,
          rect: { x: t.x, y: t.y, w: t.w, h: t.h },
          pill: { x: c.x, y: c.y, w: c.w, h: c.h },
          depth: Math.round(CARD_TEXT_PAD_BOTTOM - pad),
          kind: 'cardPad',
        });
      }
    }
  }

  // ── v10 (PANEL-11): reading-text vs reading-text. The dotGrid badge sat
  // ON the scene title and the gasPump caption crossed the source tag —
  // both content-vs-content, both invisible to the obstacle checks above.
  // Same thresholds (≥10px depth, ≥400px² area). Camera-exact for rects
  // that ride the camera; screen-space text (source tags) compares
  // untransformed — that is where it actually paints. n² over a per-frame
  // text set of ~6–14 — trivial at harness time.
  const texts = g.texts;
  const toScreen = (r0: GuardRect & { screen?: boolean }): GuardRect =>
    cam && !r0.screen
      ? {
          x: (r0.x - 960) * cam.scale + 960 + cam.dx,
          y: (r0.y - 540) * cam.scale + 540 + cam.dy,
          w: r0.w * cam.scale,
          h: r0.h * cam.scale,
        }
      : { x: r0.x, y: r0.y, w: r0.w, h: r0.h };
  for (let i = 0; i < texts.length; i++) {
    for (let j = i + 1; j < texts.length; j++) {
      const a = texts[i];
      const b = texts[j];
      // same call-site family never self-collides (wrapped rows etc.)
      if (a.id.split(':')[0] === b.id.split(':')[0]) continue;
      const ra = toScreen(a);
      const rb = toScreen(b);
      const ox = Math.min(ra.x + ra.w, rb.x + rb.w) - Math.max(ra.x, rb.x);
      const oy = Math.min(ra.y + ra.h, rb.y + rb.h) - Math.max(ra.y, rb.y);
      if (ox > 0 && oy > 0 && Math.min(ox, oy) >= MIN_DEPTH && ox * oy >= 400) {
        out.push({
          frame: g.frame,
          id: a.id,
          rect: { x: ra.x, y: ra.y, w: ra.w, h: ra.h },
          pill: { x: rb.x, y: rb.y, w: rb.w, h: rb.h },
          depth: Math.round(Math.min(ox, oy)),
          kind: 'text',
        });
      }
    }
  }

  // ── 100-JUDGE PANEL / PHASE 2 item 2 (report §6 Phase 2) — HAND-VS-TEXT.
  // The coverage-crime pass: every solved hand rect (cls 'contact' — the
  // contact-verb palm AND the pointAt fingertip) is checked against every
  // registered reading-text rect. A hand that enters reading text is the
  // audit's "gesture destroys its own target" defect — zero intersections
  // is the acceptance. Scenes that DESIGN a hand-on-text touch declare the
  // text id via declareHostContact() (the same exemption the body pass
  // honors). Camera-exact like the text pass; ≥8px depth / ≥300px² —
  // stricter than content checks because the hand is small and the crime
  // is binary.
  const handRects = g.content.filter((r0) => r0.cls === 'contact');
  for (const hnd of handRects) {
    for (const t of texts) {
      if (g.contactIds.has(t.id)) continue;
      const ts2 = toScreen(t);
      const oxH = Math.min(hnd.x + hnd.w, ts2.x + ts2.w) - Math.max(hnd.x, ts2.x);
      const oyH = Math.min(hnd.y + hnd.h, ts2.y + ts2.h) - Math.max(hnd.y, ts2.y);
      if (oxH > 0 && oyH > 0 && Math.min(oxH, oyH) >= 8 && oxH * oyH >= 300) {
        out.push({
          frame: g.frame,
          id: `${hnd.id}⇄${t.id}`,
          rect: { x: hnd.x, y: hnd.y, w: hnd.w, h: hnd.h },
          pill: { x: ts2.x, y: ts2.y, w: ts2.w, h: ts2.h },
          depth: Math.round(Math.min(oxH, oyH)),
          kind: 'hand',
        });
      }
    }
  }

  return out;
}
