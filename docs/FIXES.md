# Beyond the Spread — Market Visual Review: Fix Receipt

Every defect in the Market Visual Review (§3 Systemic Defect Index + §4 Upgrade
Plan) is implemented in this commit and verified on rendered frames. Each fix
ships a BEFORE/AFTER render pair (rendered by `tools/frame-dump.mjs` and
`tools/walk-strip.mjs` from the pre-fix and post-fix engine respectively — the
BEFORE set was captured from the unmodified checkout before any edit).

Evidence naming: `<BEFORE|AFTER>_FIX-<n>_<desc>.png` — every fix is checkable
by name. `FIX-xx` numbers below reference the same names.

## §3 Root-cause defects — 12 of 12

| # | Defect (review) | Fix shipped | Code |
|---|---|---|---|
| 1 | Host staging never wires contact verbs — figure acts on nothing | Every host beat now gets an object: a numeral in the beat's line → a held stat card carrying that number (grip contact, progressive wipe + count-up); no numeral → the near hand braces on a lit glass console. `declareHostContact` + guard registration included. | `scenes-credit.ts hostScene` (FIX-01) |
| 2 | Brand spread-mark floats as stray wall glyph at 84%/72%, α 0.24 | The accent is a real wall element: thin champagne frame + mat line on the LEFT wall among the mullions, tilted to the room's one-point perspective, alpha ≤ 0.10. It can never again be the host's only pointing target. | `effects.ts chapterAccent` (FIX-02) |
| 3 | Caption pill plates chart labels, source lines, card rows | The pill now YIELDS: an always-on registry (`guardYieldFixed` / `guardYieldContent`) feeds drawCaptions; the pill shifts horizontally when it would plate any protected rect >35% of that rect's own area (or >22% of the pill). Source tag, axis labels, card rows survive. | `collision.ts`, `textfx.ts drawCaptions` (FIX-03) |
| 4 | Host occludes the chapter title (bigText staging) | Count host restaged right (1310→1400, body core clear of the kicker's right edge), supportive rule extended 480→620 and the contact retargeted to the rule's end-cap — the fingertip LANDS, the title never occludes. | `scenes-text.ts bigTextScene` (FIX-04) |
| 5 | Near-blank ghost frame during scene transitions | Sparse families (host / bigText / stampCard / quoteCard) now exit on the HARD CUT — veil 0; the exit motion (5% punch + whip-truck) carries the transition. Data scenes keep the 0.22 floor; other families cap at 0.28. | `director.ts` exit veil (FIX-05) |
| 6 | Character construction (beanie hair, mid-face squiggle, mittens, hourglass) | Mid-face "nose hint" tick retired (the drawn side-profile nose is the only nose); EAR bump + drawn JAW corners added; BROWLINE glasses (thick gold top bar + thin rim, survives rig 1.0); warm contour family (#B9BDCE cool grey retired); mitten capped at 45% of head width + knuckle scallops at every scale (rig ≥ 0.85). | `stickman-v2.ts` (FIX-06/07/08) |
| 7 | Walk has no weight | The keyed walk (contact/down/pass/push extremes, root bob, chin counter, pelvis/shoulder tilt, ±47° contralateral arms, walkAmp squash floor) verified on the 13-frame walk strip; walk-out staging re-verified at 26:00. | `stickman.ts walkPose`, `walkIn` (FIX-09) |
| 8 | Cut cadence ~19.8s; one layout held ~87s | The 12s scene cap (sentence-seam re-split) governs runs; mid-run restage added: the host camera distance alternates on the run clock (rig 2.4 ↔ 2.15 every ~12s of scene time). | `director.ts computeGroups`, `scenes-credit.ts hostScene` |
| 9 | Figure dissolves at 320px in wide host shots | Host rig 2.0 → 2.4 (face clears the readable band at 1080p; the 320 twins ship with every host evidence frame), ground raised to keep the feet band clear of the caption zone. | `scenes-credit.ts hostScene` (FIX-10) |
| 10 | Chapter wash drifts the navy to murky green | Wash blob strength clamped 17–22% → ≤ 8% over the base navy; the midnight-vault identity holds across all 11 chapters. | `theme.ts paintBg` (FIX-11) |
| 11 | Dark-on-dark cards and rows | `card` #1B2A4C→#22335B, `cardBorder` #43588B→#5870AC, description ink #8B93A9→#9FA9C0 — chain cards, waterfall rows and fraud docs survive the 320 twin as shapes with soft-ivory text. The host's own props (stat card, console) follow the same law. | `theme.ts`, `scenes-credit.ts` (FIX-12) |
| 12 | Grumpy rest face; gestures snap without anticipation | Rest mouth = soft filled crescent (warm default), brows ride the glasses at a calm register; the accent envelope's anticipation windup lengthened 80→120ms (the panel's number) with the recoil + velocity-tapered settle kept. | `stickman-v2.ts`, `stickman.ts accentEnv` (FIX-13) |

## §4 Upgrade plan

- **4.1 Character premium** — head silhouette, jacket torso (shoulders 1.12× chest,
  hips 0.95× waist, warm-navy lapels, tie wedge widened + knot breaking the collar),
  hand cap + knuckles, walk weight: `stickman-v2.ts`, `stickman.ts` (pose sheet pair:
  `BEFORE/AFTER_FIX-06-07-08_pose-sheet.png`).
- **4.2 Wire the character into the data** — host objects (above), brand mark wall
  treatment, 120ms gesture anticipation (FIX-14 evidence: accent envelope).
- **4.3 Frame integrity** — title keep-out (FIX-04), caption guard extension (FIX-03),
  transition content floor (FIX-05), wash clamp (FIX-11), dark-on-dark lift (FIX-12).
- **4.4 Retention structure** — 12s cap + mid-run camera restage; first 60s rebuilt
  (the cold-open host steps in beside the letter and his fingertip lands ON the 10%
  numeral the moment it settles — `letterRevealScene`, FIX-20); feed-proof host
  frames (rig 2.4 + 320 twins, FIX-10); chips get gold icon dots + two-line pills
  (FIX-12 evidence at 05:00); numbers DRAW ON (statCard content wipes left→right
  across the 700ms reveal + count-up — FIX-22 pair at 00:35); reaction close-ups
  extended to the reveal beats (`c2-host`, `c10-host` join the registry; hostScene
  keys faceScale 1.12→1.30 to `reactionAt()` — FIX-21 pair).
- **4.5 Polish** — one warm contour family on the figure; the LOAN VALUATION curve
  gains a drawn baseline, marked endpoints (origin + live head dot) and a protected
  period label (FIX-15); encode master stays at the 12 Mbps 1080p band; a shipped
  `public/thumbnail.png` rendered from the fixed engine.

## Verification

- `node tools/frame-dump.mjs --at <t> --guard` — collision guard CLEAN on the
  restaged frames (gate host 3.5s/4s/6s, c2 host, reaction, bigText, captions,
  wash, walk-out).
- All pairs in the repo's evidence run were rendered from the same deterministic
  estimated-word timeline (27.4 min), so BEFORE/AFTER differ only by the fixes.

## Market Visual Upgrade — full pass (December 2026)

Implements every Part 2 defect fix and Part 3 upgrade from the premium visual
audit. 28 rubric items (F-01..F-17 flaws, U-01..U-11 upgrades), each verified
with a BEFORE/AFTER render pair before commit. Highlights:

- Layout integrity: statCards/covLite/valueLiquidity centering, waterfall
  label/sub measure-and-drop, captionSafeY() guard for all bottom callouts,
  fitLines() shrink-then-fit replacing six silent slice() truncations.
- Contrast: chapter-label and stampCard kicker pills (#253356 on white),
  gold tokens darkened on white pills and glass cards, board label goldDisplay.
- Character: vertical gaze (gazeY), real take blink (full closure), hip-scoped
  idle weight shift (feet pinned), walk anchor matched to the drawn rig
  (50/46 + pure ground anchor), static ground shadow outside the squash.
- Presence: hostSlot/hostX/hostRig scene props put a silent presenter into
  upstreamFlow, seesaw and capWaterfall (contact point pose).
- Retention: chapter card window owned by the chapter's first beat (no more
  empty-room gaps), exit grammar %4 aligned with the camera, camera cap raised
  to the authored 1.29, caption pill vertical escape for full-width obstacles.
- Data honesty: gauge readout clamps to 100, barRow zero-values draw no stub,
  bar value text fits inside long bars, chartDebug arrays capped.

Timeline: 1,658,574 ms (27.6 min) — +15.9 s vs the previous cut, the designed
punctuation-aware narrator breathing (F-12) landing per sentence. QA helpers:
tools/probe-z.mjs (frame probe), tools/synth-z.mjs + tools/synth-blink-z.mjs
(synthetic evidence), tools/validate-z.mjs (full-timeline validation render).
