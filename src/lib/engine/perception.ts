/**
 * perception.ts — Phase 1 of the 100-Judge Panel blueprint (report §11).
 *
 * ONE file holds every perception-critical amplitude in the film. The audit
 * measured every life term in the engine sitting at 20-40% of the amplitude
 * at which it becomes visible on a 320px phone feed — the "amplitude
 * starvation" root cause behind all five domain scores. These values raise
 * each term to 2-3x so it clears the phone-scale floors (2px static, 5px in
 * motion), re-verified against the collision-guard sweep.
 *
 * Every value here is a NAMED decision traceable to a row of Table 7 in the
 * panel report. Nothing else in the engine may hand-tune these terms.
 */

/** The Phase 1 amplitude register (report Table 7).
 *  AUDIT-ROUND-3 (the external panel audit, Fix 3 — THE QUIET-HANDS
 *  REGISTER): ten internal rounds ratcheted every ambient amplitude 2-3x
 *  past its register (boil 2.2->4.5, toe roll 74 deg total, 18px shake,
 *  8% punch on every cut). Rendered frames read as over-animation noise
 *  around under-animated poses: "loud where it should be quiet and
 *  neutral where it should be extreme." The caricature now lives in the
 *  WALK KEY TABLE and pose extremes (stickman.ts WALK_KEYS); every
 *  ambient system returns to the perceptual floor. */
export const AMP = {
  /** Line-boil jitter per joint endpoint, LOCAL px.
   *  AUDIT-ROUND-3: 4.5 -> 1.6 — at rig 2.6 the old value displaced every
   *  joint +/-11.7px of SCREEN wobble at 10Hz: a shiver, not drawn ink.
   *  1.6 local x 2.6 rig = 4.2px screen: alive at the 320px gate, calm at
   *  1080p. stickman-v2 boilOff() additionally caps this to 4px SCREEN at
   *  any rig scale.
   *  100-JUDGE DOSSIER (P3 — motion contrast): 1.6 -> 0.8 — quiet scenes
   *  become genuinely still (2.1px screen at rig 2.6, under the feed's
   *  static-perception floor, so ambient ink stops shimmering); hero
   *  moments carry the film's motion through the keyed poses instead.
   *  PHASE 3 (audit §8 — HOLD-LIFE RE-RAISE): 0.8 -> 1.6 — the audit's
   *  re-review found the 0.8 register DEAD at feed scale ("holds read as
   *  still; the breath-hold multipliers are sub-perceptual") and
   *  prescribed re-raising the hold-life TO the feed-perception floor.
   *  1.6 local x 2.6 rig = 4.2px screen — at the floor, alive-but-calm
   *  (boilOff's 4px screen cap still bounds it). */
  boilPx: 1.6,
  /** Contrapposto idle weight shift, px.
   *  AUDIT-ROUND-3: 15 -> 8 — the hip settle reads without the sway of a
   *  boat.
   *  PANEL ACCEPTANCE (audit FIX 5 — THE ALIVE-HOLD): 8 -> 14 — the
   *  audit's 280ms speech strip measured the holds at motion 2.42 (mean
   *  inter-frame diff), a breathing statue. 14px at rig 2.4 is ~12px of
   *  visible hip travel per cycle: the hold breathes again while staying
   *  far under the hero windows' ratio.
   *  PHASE 3 (audit §8 — HOLD-LIFE RE-RAISE): 14 -> 20 — the audit's
   *  frame strips measured the re-damped holds as "a breathing statue"
   *  at feed; 20px restores the visible settle (17px hip travel at rig
   *  2.4) while the hero windows still run 2-3x this register. */
  weightShift: 20,
  /** Shoulder counter-rotation, deg.
   *  AUDIT-ROUND-3: 7.0 -> 4.5 — a counter-line, not a shrug.
   *  PHASE 3 (hold-life re-raise): 4.5 -> 6.0 — the counter-line rides
   *  the weight shift's re-raised register (the pair moves together or
   *  the torso reads as sliding, not settling). */
  shoulderCounterDeg: 6.0,
  /** Walk pelvis bob, px (informational — the keyed walk derives its bob
   *  from the pose keys themselves; see stickman.ts WALK_KEYS).
   *  AUDIT-ROUND-3: 24 -> 14. */
  walkBobPx: 14,
  /** Contact-squash depth, px.
   *  AUDIT-ROUND-3: 22 -> 12 — the plant lands; the trampoline retires. */
  squashPx: 12,
  /** Swing-foot arc lift, px — the keyed walk carries its own lift values
   *  (WALK_KEYS lift column); kept for any analytic callers.
   *  AUDIT-ROUND-3: 15 -> 11. */
  swingLiftPx: 11,
  /** Toe-off pitch, deg (Pose convention: positive = toe down / toe-off).
   *  AUDIT-ROUND-3: 40 -> 22 — with the keyed roll table the shoe swings
   *  38 deg total (+22/-16): feet ROLL; 74 deg read as flippers. */
  toeUpDeg: 22,
  /** Heel-strike pitch, deg (negative = toe up / heel-strike).
   *  AUDIT-ROUND-3: -34 -> -16. */
  toeDownDeg: -16,
  /** Stride caricature, deg — KEPT (the one raise the external audit
   *  endorsed: "the stride caricature was right - keep it"). */
  swingDeg: 55,
  /** Contact absorb, px (legacy walk pulses; the keyed walk owns its own).
   *  AUDIT-ROUND-3: 18 -> 9. */
  absorbPx: 9,
  /** Passing stretch, px.
   *  AUDIT-ROUND-3: 10 -> 5. */
  passRaisePx: 5,
  /** Chin tuck into each plant, deg.
   *  AUDIT-ROUND-3: 10 -> 6. */
  chinTuckDeg: 6,
  /** The shoe wedge's lever length, px. AUDIT-ROUND-3: 36 -> 30 with the
   *  calmer roll range. */
  shoeLeverPx: 30,
  /** Micro-shake on reveals, px.
   *  AUDIT-ROUND-3: 18 -> 6 — a hit registers; an earthquake annoys. */
  microShakePx: 6,
  /** K brand-object wobble, deg.
   *  AUDIT-ROUND-3: 5 -> 3 — the object breathes; it does not sway. */
  kWobbleDeg: 3,
  kWobblePeriodMs: 2600,
  /** Scene push (single-subject scenes) — breathing zoom travel.
   *  AUDIT-ROUND-3: 0.34 -> 0.22 — the camera settles between gestures;
   *  constant breathing read as drift. */
  scenePush: 0.22,
  /** bigText dolly.
   *  AUDIT-ROUND-3: 0.34 -> 0.24 — slams keep scale; statements stop
   *  hyperventilating. */
  bigTextDolly: 0.24,
  /** Anticipation recoil before bigText — kept (the wind-up must be felt).
   *  100-JUDGE DOSSIER (P3 — motion contrast, the deferred half): 0.06 →
   *  0.12 — the recoil is the HERO gesture's wind-up and must travel 2×
   *  the ambient register: quiet scenes sit at boil 0.8 and tripod drift
   *  0.25; the statement slam's wind-up now pulls 12% against that floor.
   *  Guard: the recoil is a 700ms transient inside the dead-still window
   *  (gt 500-1200) — punch-class, and the statement dolly that releases
   *  from it is cap-clamped in cameraV2. */
  anticipation: 0.12,
  /** Reaction-shot camera push per beat — kept (the close-ups are the
   *  film's best frames; the external audit endorsed them). */
  /** Reaction-shot camera push per beat — the DOSSIER FOLLOW-UP calibration:
   *  the shipped 0.95/1.1/0.9 amplitudes are 2.0-2.1x ZOOMS at peak — the
   *  phone-gate measured the twist close-up emptying 24% of the frame (the
   *  whole composition pushed off-frame). The panel's own numbers were
   *  0.22-0.28 ("a beat, not a hold"); these land between that and the old
   *  register: a 1.3-1.4x push that reads as a close-up while the scene's
   *  content stays IN frame. The faceScale 1.4-1.8x + DOF + veil carry the
   *  close-up read — the camera supports them, it does not replace them. */
  reactionAmp: { paradox: 0.40, fund: 0.44, three: 0.40 } as Record<string, number>,
  /** The head-yaw cap, deg. */
  headYawDeg: 14,
  /** Brow-raise travel, px. PHASE-5 (report §11 Phase 5): 14 -> 21 (+50%)
   *  — the brow's vertical travel is a silhouette emotion; at 14px it died
   *  at the 320px feed. 100-JUDGE VISUAL AUDIT (Fix 1 — CHARACTER
   *  OWNERSHIP): 21 -> 34 — the brow arc is the face's main expression
   *  channel and it still sat inside the glasses wire's band at host scale;
   *  34px puts the raise clearly above the frame at every rig.
   *  100-JUDGE VISUAL AUDIT (Phase 1 — FACE CRAFT): 34 -> 40 — the
   *  caricature band the engine's own audit prescribed: the raise now
   *  clears the glasses frame with a full arc of air above it. */
  /** Brow travel, LOCAL px of the brow base above its rest line.
   *  B4 RE-SPEC (Visual Quality Audit §3.1 — FLOATING BROWS): the old 40
   *  put a full-surprise brow ~106 SCREEN px above the glasses wire at the
   *  hero rig — brows detached from the face and floated in the forehead.
   *  14 keeps a committed arch (~37px at hero) that stays attached to the
   *  glasses line — the expression rides the face, not the forehead. */
  browTravelPx: 14,
  /** Reaction window, ms. */
  reactionWindowMs: 1600,
  /** The whip-truck on scene entry.
   *  AUDIT-ROUND-3: 90 -> 40 — an operator settles the frame; it should
   *  not sting on every entrance. */
  whipPx: 24, // F-04 (independent audit): entries settle, not twitch — 40px read as a twitch at 12fps bursts; 24px stays above the 5px feed floor.
  /** Hard-cut scale punch on scene changes.
   *  AUDIT-ROUND-3: 0.08 -> 0.03 — cuts land with weight at 3%; at 8%
   *  every cut popped. */
  cutPunch: 0.03,
};

/**
 * 100-JUDGE DOSSIER (P3 — THE MOTION-CONTRAST REGISTER): the principle is
 * contrast — quiet moments nearly still (boil 0.8, tripod drift 0.25,
 * dead-still statement entries), hero moments moving 2-3× MORE. The quiet
 * half shipped with the boil register; this is the hero half: the amplitudes
 * the film's loudest beats (the bigText/stampCard slams, the cold-open tear,
 * the paradox strike) drive INSTEAD of the ambient values. Nothing else in
 * the engine may hand-tune these.
 */
export const HERO = {
  /** Micro-shake amplitude on hero slams (ambient AMP.microShakePx = 6). */
  shakePx: 14,
  /** Impact-ring scale multiplier on hero slams (radius + stroke). */
  ringScale: 1.7,
  /** Statement cut-punch (ambient AMP.cutPunch = 0.03, statements 0.05). */
  punch: 0.075,
  /** Statement block overshoot: the slam text travels from 0.90 (not 0.94)
   *  to 1.10 (not 1.06) — double the arrival travel.
   *  PHASE 2 VISUAL AUDIT (Fix 3 — OVERSHOOT 20-25% ON HERO EVENTS): the
   *  statement slam is a hero event; its travel overshoot rises 10% → 22%
   *  (the middle of the report's 20-25% band) — the block lands at 1.0
   *  scale having VISIBLY overshot to ~1.024 and settled back (the
   *  easeOutBack peak rides 1.1× the travel). The gesture strike spring's
   *  22.5% damping overshoot (stickman.ts) completes the register. */
  blockTravel: 0.22,
  /** PHASE 3 (audit §8 — THE HERO AMPLITUDE REGISTER): the BODY-action
   *  hero terms the register was missing. The audit's verdict: "the
   *  extreme register fires mostly as camera scale, not as body action."
   *  contact strikes / prop arrivals / head-lead takes now run at
   *  strikeMul x the ambient accent amplitude (2.4x = inside the audit's
   *  2-3x band), the head LEADS its take by headLeadDeg before the body
   *  follows (the follow-through lag already ships), and arrival snaps
   *  feed the event smear. Measured by the novelty-audit extension:
   *  every 6s window must rise above the static-perception floor. */
  strikeMul: 2.4,
  headLeadDeg: 8,
};

/** Phase 2 ink register (report §11 Phase 2): the phone feed rewards dark
 *  mass on pale ground. Limb/torso/head weights sized so the figure carries
 *  the frame's identity even at 320px.
 *
 *  B1 RE-SPEC (Visual Quality Audit §3.1 — RUBBER-TUBE LIMBS → DRAWN INK):
 *  the previous register (legs 29.5/22.4/16.5, arms 23.6/17.7/13 rig units)
 *  drew ~78px thighs and ~62px upper arms at the hero rig — "a gorilla-suited
 *  mascot in a wetsuit", caught between two idioms: too thick to be a
 *  stick man, too crude to be a designed mascot. Premium stick-figure work
 *  at 1080p runs drawn strokes; the figure's identity now lives where the
 *  thumbnail already puts it — the head contour, the gold vest torso mass
 *  and the glasses — not on limb mass. Limbs drop to a true drawn taper
 *  (legs 13/10/7, arms 10/8/6 — a 55–70% reduction that still renders
 *  5.75px of hip stroke and ~3px of ankle at the 320px feed gate, inside
 *  the feed's dark-ink floors), and the torso mass rises one step
 *  (19/30 → 21/32) so the silhouette keeps its dark-mass band with the
 *  limbs out of the way. */
export const INK = {
  /** Near arm taper: shoulder → elbow → wrist.
   *  A3/U3 (market visual audit — THE WIRE-FIGURE REGRESSION): the hero
   *  register shipped 12/9.5/7.5 — at rig 2.4-3.0 the limbs rendered as
   *  2-3px wires on a ~750px figure (a ~7-head matchstick, the exact
   *  "generic stick man" penalty). The hero register lifts one step so
   *  the limb mass scales WITH the figure (16/12.5/10 — a drawn arm that
   *  reads as a limb, not a wire, at every rig). */
  armNear: [16, 12.5, 10] as [number, number, number],
  /** Far arm taper (keeps the film's 0.66 near/far ratio). */
  armFar: [11, 9, 7] as [number, number, number],
  /** Near leg taper — the silhouette's spine. F05 (review — SPINDLY LEGS):
   *  the working rigs read "big head, wire legs" — the legs take one step
   *  of mass so the lower body holds the figure's weight (the Becker
   *  silhouette test: the outline reads as a body, not a coat hanger). */
  legNear: [23, 18, 13] as [number, number, number],
  /** Far leg taper (keeps the film's near/far ratio). */
  legFar: [15, 12, 9] as [number, number, number],
  /** Torso taper: hips → shoulders — the torso carries the mass band. */
  torso: [23, 36] as [number, number],
  /** Head outline stroke. */
  headStroke: 14,
};

/** U2 (market review Table 5 — WEIGHT THE WORKING LIMBS): at rigs below
 *  1.4 the drawn-ink taper reads thin against the capsule torso — the
 *  working stagings (side hosts at 1.1-1.35) lose limb mass exactly where
 *  the torso reads chunkiest. The WORKING register restores the mass the
 *  limbs need to hold against the torso (legs 26/20/15, arms 21/16/12
 *  local units; far limbs keep the film's 0.66 ratio), while the hero
 *  register above keeps INK unchanged. One taper per camera distance —
 *  the limbs never read as two different characters. */
export const INK_WORKING = {
  armNear: [21, 16, 12] as [number, number, number],
  armFar: [14, 10.5, 8] as [number, number, number],
  legNear: [26, 20, 15] as [number, number, number],
  legFar: [17, 13, 10] as [number, number, number],
};

/** Phase 3: the K's 3D language (report §11 Phase 3).
 *  AUDIT-PHASE-4: depthFrac 0.26 -> 0.40 — the extrusion becomes visibly
 *  deep, not hinted. The audit verdict was "a flat decal with offset
 *  shadows"; 40% of a 210px K is an 84px wall at 1080p (vs 55px before).
 *  AUDIT-ROUND-2 (fix 16 — ONE EXTRUSION AXIS): the vanishing-point
 *  convergence is REPLACED by a single fixed depth vector (down-left,
 *  30° off the horizontal). Per-stroke convergence was mathematically
 *  true perspective and perceptually a defect — the trained eye read
 *  "the stem's depth face offsets left, the upper diagonal's flips
 *  right... two flat letters glued at different offsets". ONE axis for
 *  all three strokes: solidity first, perspective second. */
export const K3D = {
  /** Extrusion depth as a fraction of letter size (was 0.14 — "a sliver,
   *  not volume"). */
  depthFrac: 0.40,
  /** AUDIT-ROUND-2 (fix 16): THE fixed extrusion axis — 30° below the
   *  horizontal, pointing down-left (away from the film's upper-right
   *  light). Every stroke's walls run along this ONE vector; the upper
   * arm's depth is foreshortened 12% (it sits "higher" in the oblique
   *  projection). Replaces `vp` — per-stroke VP convergence is dead. */
  axisDeg: 30,
};
