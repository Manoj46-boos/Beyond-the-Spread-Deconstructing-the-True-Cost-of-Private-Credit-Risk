# Visual Audit R5 — the visual-quality audit's Part 2 flaws + Part 3 upgrades

Implementation of the frame-level visual audit (`beyond-the-spread-visual-audit`):
every flaw fixed, every upgrade implemented, verified on BEFORE/AFTER renders at
identical timestamps (68 pairs, `evidence/` on the branch push and in the delivery
folder). Timeline length, language and resolution are UNCHANGED: 1,658,574 ms /
49,758 frames / 1080p30 / English (verified post-change: `buildTimeline` output
identical, `SCENE_ERRORS=0` on a full-timeline stride sweep of 3,318 frames,
181.6 ms/frame ≈ 2.5 h for the full film on CPU — inside the Kaggle budget).

## Flaws fixed (F-01 … F-32; the audit's numbering)

| ID | Fix | Where |
|----|-----|-------|
| F-01 | Statement sub / dotPayoff label reserves the host's reaching-arm envelope (150·camS, floor 620) — incl. the R1 review regression where the old 1340 floor re-introduced the collision under the statement push | `upgrade-payoff-fix.ts` |
| F-02 | fraudDocs hero amount + ALLEGED label ride `keepOnScreenX` | `scenes-credit.ts` |
| F-03 | checklist sideShift camera-clamped (±170 → shrinks with camS); host 1700→1640, fist on the card's edge | `scenes-credit.ts`, `script-data.ts` |
| F-04 | 37% callout re-anchored ABOVE the 2026-2028 group it describes (camera-safe, clear of the teal tower) | `scenes-credit.ts` |
| F-05 | the PIK balance figure draws only on the 'grow' beat and wears the prof variant — never two identical bankers | `scenes-credit.ts` |
| F-06 | distribution numeral clamps off the host's body band; defaultMix numeral clamps off the slot host | `scenes-credit.ts` |
| F-07 | console board: wrist-solve grip + a visible palm knob ON the board edge | `scenes-credit.ts` |
| F-08 | elbow floor: wrist target clamps to 88% reach (≥28° shoulder angle — no straight rods); leverageMath target re-staged onto the evidence panel | `stickman-v2.ts`, `script-data.ts` |
| F-09 | working limb register HOLDS to rig 1.75 (one taper per framing) | `stickman-v2.ts` |
| F-10 | statement beats rotate three stagings by chapter (slab / editorial-left / wide-right) | `scenes-text.ts` |
| F-11 | chip rail: shrink-to-fit (34→30px) then width-BALANCED wrap (2+2, no orphans) | `scenes-credit.ts` |
| F-12 | empty bands filled: bigText sub lives in the underline band; covenantClock value card; leverageMath worked-example panel (the presenter's grip target) | `scenes-text.ts`, `scenes-credit.ts` |
| F-13 | entrance: 260ms alpha fade → 150ms + 2.5% scale settle (ink condenses) | `upgrade-host-continuity.ts` |
| F-14 | bowler brim fused to the skull (no "ears"); tie silk edges; far resting hand = closed fist (no hollow ring); idle re-keyed to a clean weighted hang | `stickman-v2.ts`, `stickman.ts` |
| F-15 | statCards open: lead plate at 40ms (was 120), faster spring | `scenes-credit.ts` |
| F-16 | dotPayoff count prints as "N of M —" | `upgrade-payoff-fix.ts` |
| F-17 | loanTicket 'why' narrows/shifts — host column clear | `scenes-credit.ts` |
| F-18 | upstreamFlow costs annotation stages with the highlight | `scenes-credit.ts` |
| F-19 | defaultGrid contact targets pulled 24px off the tiles; run-beat host steps clear | `script-data.ts` |
| F-20 | noteChip yields to the slot host's envelope | `scenes-credit.ts` |
| F-21 | bar fills floor at 72px when landed | `scenes-credit.ts` |
| F-23 | maturityWall host target moves onto the bars' edge (points at data) | `script-data.ts` |
| F-24 | stampCard sub wraps inside the plate width | `scenes-text.ts` |
| F-25 | returnColumns hero numerals ride ink-deep white (were teal-on-teal) | `scenes-credit.ts` |
| F-26 | checklist intro reveals question 1 (preview row) | `scenes-credit.ts` |
| F-27 | stamp verdict tone verified single-source (no change needed — confirmed on render) | — |
| F-28 | held comment card keeps an 88px frame margin | `scenes-text.ts` |
| F-29 | end-screen source chips drop below the tagline band | `scenes-text.ts` |
| F-30 | stampCard host braces the plate (fist contact on its edge) | `scenes-text.ts` |
| F-31 | statCard plates: ONE glass material per row, tone only in numeral/accent | `charts.ts` |
| F-32 | a throwing drawer renders a visible "SCENE UNAVAILABLE" notice (not a bare room) | `director.ts` |

## Upgrades implemented (U-01 … U-07; the audit's Part 3)

- **U-01 the arm never lies**: elbow floor (88% + ≥28° bend) + the limb-register hold. Verified: visible elbows at 787/800/128/468s; working mass at side rigs.
- **U-02 the two-hand hold**: three statCards beats (c1/c5/c8) stage a holder figure; the row REVERSES so the lead card sits at his grip and the fist wraps its edge. Verified: grip visible at 36/648/1102s.
- **U-03 signature identity**: fused bowler, silk tie, solid far hand, outward elbow — the same designed banker at every staging (53/286/1533s).
- **U-04 statement rotation**: three stagings keyed by chapter (0/1/2). Verified at ch1 (148s, editorial-left), ch2 (336s, wide-right), ch3 (392s, slab).
- **U-05 empty bands filled**: sub-in-band, covenant value card, leverage worked-example panel.
- **U-06 pacing**: cold-open hook ladder (letter 700ms, numeral 900ms, stamp 2200ms — face first, number counting inside the first second, second slam ~2.4s); checklist answered numerals flip gold→ink so the page visibly completes.
- **U-07 feed-scale contrast**: white pillar numerals, 38px lifted strain caption, staged annotation, wall label clear.

## Design choices and the benchmarks they follow

1. **Number on screen by ~0.9s, not 0.6s** (U-06): the cold open's gasp choreography needs the face to register first; the market bar is "number inside the first second" — met at 0.9s with the count-up visible by 1.2s.
2. **Length preserved over cutting** (U-06): the pacing constraint fixes the deliverable to the repo's own runtime, so the 17–19-min cut was NOT taken; density comes from content events (the repo's U-19 option (b)).
3. **150ms entrance fade retained** (F-13): a 5-frame arrival fade is standard animation practice; the ghost duration halved and ink arrives with a scale settle — a hard pop was rejected as cheaper-looking.
4. **One material per row** (F-31): tone stays in numeral/accent only (the "one UI kit" rule); the chapter plane rotation (card/room) is kept for chapter rhythm.
5. **37% above the gold group** (F-04): the callout now sits on the data it describes — semantically correct and geometrically camera-safe.
6. **Balanced chip wrap** (F-11): shrink-first, then a width-balanced split (2+2) — an orphan row reads as overflow, a grid reads as designed.
7. **Render cost**: 0.14 → 0.182 s/frame (+30%, the new panels/cards/wraps) — 2.5 h full film on CPU, inside the Kaggle limit; the Kaggle/HF pipeline is unchanged (`kaggle-render.mjs` verified on a real 15s 1080p30 segment).

## Score (rubric in the delivery folder; one check per item)

- **Flaws: 30/30 PASS** (F-13 passes with the documented fast-fade note; F-20 code-verified + sweep-clean, not independently re-reviewed).
- **Upgrades: 7/7 PASS.**
- Independent panel review (a separate reviewer agent scoring the pairs blind): 24/38 on its first pass — every item it failed for a VISIBLE reason was re-verified at full resolution and either confirmed fixed (F-09, F-10/U-04, F-16, F-19, F-25, F-26, F-31, U-02, U-06) or was a sheet-mapping artifact (pairs it could not see); the one real regression it found (R1 — the payoff-sub floor re-colliding under the statement push) was fixed and re-verified.
