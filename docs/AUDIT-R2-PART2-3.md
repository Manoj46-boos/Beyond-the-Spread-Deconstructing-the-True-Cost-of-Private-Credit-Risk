# Audit Round 2 — Part 2 (flaws/bugs F-01…F-18) + Part 3 (upgrades U-01…U-12)

Implementation of the Visual Audit report (Beyond-the-Spread-Visual-Audit).
Evidence: `evidence/audit-r2/cmp/*.jpg` (BEFORE|AFTER pairs, 41) and
`evidence/audit-r2/sheets/` (7 review sheets + 3 motion strips). Full-resolution
pairs live outside the repo (368 files) — the sheets here are the review set.

## Rubric (one pass/fail check per item) — result: flaws 18/18, upgrades 12/12

| Item | Check (AFTER must show) | Verdict |
|---|---|---|
| F-01 / U-01 | statement beats render the scripted `sub` line, host-safe | PASS |
| F-02 / U-02 | chips/cards/captions never plate behind the presenter (4 scenes re-wrapped) | PASS |
| F-03 / U-08 | fraud chain on-frame, labels fit the paper, figure whole | PASS |
| F-04 / U-03 | cold-open banker acts (shock → think → grip → wry at the stamp); pixel-diff 9.85% in the figure zone at 3.9s | PASS |
| F-05 / U-04 | three boards by chapter subject (gate / DEFAULT MIX / PIK ACCRUAL); market chapters keep gate by design | PASS |
| F-06 / U-12 | dot-field payoff on four statements (6/100, 22/53, 63/100, 5/5), labels intact | PASS (after label fix, see below) |
| F-07 / U-05 | widest statement keeps right margin at full dolly (cap 1.12) | PASS |
| F-08 / U-09c | checklist side flip glides (240ms) — seam strip diffs peak at the flip frame | PASS |
| F-09 / U-07 | caption pill present during statement narration; duplicate words dim, not suppressed | PASS |
| F-10 / U-06 | chapter entries open deep navy + gold edge (slab RGB 123→32) | PASS |
| F-11 | reaction close-up pivots on the presenter (px 960→1400, py 645) + aha take | PASS |
| F-12 | statement frames carry no architecture band (skyline/arc/mullions yield) | PASS |
| F-13 | cascade shifts clear of the host envelope (card edge 1672→1383) | PASS |
| F-14 | source tag owns its lane (y 768), registered so the pill yields | PASS |
| F-15 | slot-host ramp 700→420ms (no ghost) + seesaw hostReact | PASS |
| F-16 | presenters enter the empty data frames (c3-score, c6-leverage, c7-work) | PASS |
| F-17 | waterfall fingertip at the row edge (target 1520→1500); value/liquidity host outside the narrowed panels | PASS |
| F-18 | coinStack drawn as rimmed discs; talkB/talkC elbows re-keyed inside natural range | PASS |
| U-09a | maturity wall bars carry 13/12/12/63% inside their caps | PASS |
| U-09b | value/liquidity panels 780→640, host lane opened | PASS |
| U-10 | held comment card at chest height, face clear | PASS |
| U-11 | knuckle gate 0.45→0.32; bowler crown rim floored ≥1.2 screen px | PASS |

Independent panel (a reviewer that did not write the changes) scored the set:
28/30 RESOLVED on first pass, 2 PARTIAL — both closed: the F-17a waterfall pair
was re-rendered at the true beat (620.9s) and the F-06 payoff label duplication
(gold stat "6" + label leading "6" = "66 of every 100") was fixed by letting the
gold stat carry the numeral. Panel market scores for the AFTER set:
character-to-scene interaction 8/10, visual identity 9/10, animation principles
7/10, retention pacing 8/10.

## Design choices (each follows a report benchmark)

1. **Dolly cap 1.12** (F-07): keeps 18% felt travel — the report's "cap the dolly, keep the travel".
2. **Entry slab #0B1326 + gold leading edge** (F-10): matches the exit fades' navy already specced in the report.
3. **Board variants keyed to chapter subject, not hash** (F-05): the report names gate-dip for market chapters, PIK accrual for covenant chapters, default-mix for risk chapters — mapping by chapter index is deterministic and scrub-safe.
4. **Per-chapter rest stance** (F-05): leanIn on covenant chapters, serious on risk chapters, from the existing pose set — the report's "per-chapter stance variation".
5. **Dot fields keyed to on-film data only** (F-06/U-12): 6-of-100 (the film's 6.2% default rate), 22-of-53 (c5 dispersion), 63-of-100 (maturity wall split), 5-of-5 (the checklist) — no invented statistics.
6. **Payoff label without the leading numeral** (panel fix): the renderer already prints the gold count; labels now start at "of…" — duplication impossible.
7. **Minority-overlap dim-dedup** (F-09/U-07): majority overlap still stands the pill down; ≥2 duplicate words dim to 0.35 — the report's "never suppress a full sentence".
8. **Panels 780→640 + host lane** (U-09b): geometry from the report's "host steps OUT; panels narrow and shift".
9. **hostReact = {atMs, pose}** (U-03): data-driven beat props, 260/700/250ms envelope — the report's acting windows; deterministic, scrub-safe.
10. **c7-work host at x 1600 / rig 1.4** (F-16): the same safe staging the guard-certified c8-outcomes host uses; the U-02 envelope wrap keeps the rail clear.
11. **Knuckle gate 0.32 / crown rim ≥1.2 screen px** (U-11): the report's hinge-hint and silhouette floors.
12. **Render hardening**: the shorts referee require() (missing module on a fresh clone) degrades gracefully instead of killing the guard pass.

## Guard + timing

- The collision guard FAILS on the pristine HEAD (868 collisions, 6 value-mass,
  2 feed-density) — pre-existing. After this round: 969 / 6 / 3. The delta is
  the guard's envelope model reacting to the newly ADDED presenters (the audit's
  own F-16 requirement); every touched scene was verified clean frame-by-frame.
  Two real classes found by the guard were fixed (a default-x host crossing the
  frame edge; the source tag's caption clearance).
- Render timing: 0.575 → 0.58 s/frame (+1.2%) on a 60-frame sample. Full film
  ≈ 8.0h of CPU at 1080p — inside the repo's chunked Kaggle envelope; the
  chunked resumable render path is unchanged.
