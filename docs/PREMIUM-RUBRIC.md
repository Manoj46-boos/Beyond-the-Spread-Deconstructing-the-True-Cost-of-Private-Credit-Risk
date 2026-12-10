# Premium Audit — Implementation Rubric

One pass/fail check per flaw (S-xx) and upgrade (R-xx). A flaw **passes** when the
defect no longer appears in the AFTER render at the same scene + timestamp as the
BEFORE render. An upgrade **passes** when the AFTER render/proof shows the new
capability working. Checks are pixel-verified programmatically where possible and
all pairs are scored by an independent reviewer.

| ID | Item | Pass/fail check |
|----|------|-----------------|
| S1 | Host pull-quote clips off the right frame edge | At the quote beats (c1-host 115.0s, c10-host 1302.4s) no text ink within 6px of the right frame edge in the quote band; full sentence visible |
| S2 | Gold stamp verdicts washed out (1.63:1) | Measured contrast of stamp-word ink vs the white plate ≥ 4.5:1 on the gold-verdict beats (c0-words 59.5s, c9-both 1245.9s) |
| S3 | Reaction close-ups fog the frame | Mid-reaction frame (559.9s): background-region mean luminance drops from BEFORE; punchline region readable |
| S4 | upstreamFlow first card clips off the left edge | At c2-upstream (297.7s): leftmost content ink x ≥ 40px |
| S5 | Grid host stands on the leftmost cells | At c4-grid (423.1s): zero luminous body ink in the grid's leftmost cell band |
| S6 | pikToggle stages two bankers | At c6-pik (829.8s): exactly one figure silhouette (no body ink in the left slot band above the caption strip) |
| S7 | Staging repetition (chain cascade identical 3×) | chainFlow / loanTicket odd seams show the mirrored composition — pixel-diff vs BEFORE ≥ threshold on seam-1 beats, ≈ 0 on seam-0 beats |
| S8 | statCards 'room' slab material | Odd-chapter stat rows (c2-survey, c4-indexes, c8-software) render glass/desk material, not the brown slab |
| S9 | chipsRow row-2 chip collides with focus plate | At c8-outcomes (1035s): the plate's top-left corner region shows room background, not chip glass |
| S10 | Checklist worked-example type under the floor | Panel text renders at the 28/36px floors and the plate grows to fit (verified on the render + code floors) |
| S11 | letterReveal distribution sub behind the host | Numeral right edge ≤ 1440 (clear of the 1485 envelope); sub column right edge ≤ envelope − 26 |
| S12 | Statement descriptor under the label floor | Descriptor renders at the 30px register (code floor + render) |
| S13 | End screen top band crowding | Source-chip row slims (dates dropped, 22px register); rightmost chip pixel clear of YouTube's reserved zone |
| S14 | Sparse springing-chips beat | Mid-band non-background share rises vs BEFORE (44px pills + full-width tape + 28px rail label) |
| S15 | Film fades to ivory | Mid-fade frame mean luminance lands in the navy range, not near-white; fade-late drops ≥ 60 from BEFORE |
| R1 | Fix pack lands (F1–F6 + end fade) | All S1–S6 + S15 checks pass with `upgrade-premium-fixes.ts` in the tree |
| R2 | Opt-in retention cut | `buildTimeline({cut:true})` runs 15–17 min; default build stays 27.64 min; `kaggle-render --cut` renders |
| R3 | Contact ON the hero marks | Fist/hand ink lands within ~26px of: seesaw plank end (548,556), covenant breach dot (1373,454), waterfall First-Lien edge (1528,419), cov-lite column top (1146,500) |
| R4 | Break the staging monoculture | chainFlow/loanTicket/fraudDocs mirror on odd seams; covLiteShift/valueLiquidity presenter flips flank on alternating parity with certified clearance (clock/wall keep sides — documented) |
| R5 | Close-up craft at the peaks | Reaction amps 0.44–0.50 (code), host face scale 1.8 + hero take visible mid-window |
| R6 | Type floors on statement furniture | Payoff label 34px / descriptor 30px (code) + S10 crop |
| R7 | Thumbnail formula | Face register 1.6 (head ink grows vs BEFORE), numeral pair + ≤4-word kicker preserved; PNG renders offline |
| R8 | Shorts funnel | `--short <id>` renders a 1080×1920 MP4 of the window (ffprobe dims + duration match) |
| R9 | Retention loop | `retention-report.mjs --csv` runs, prints worst-10 queue + per-chapter averages, writes JSON |
| R10 | Delivery gate | `--gate` samples 8 frames, prints GATE PASS/FAIL, fails the run on regression |

Benchmarks followed (from the audit's Part 3 research): pattern-interrupt cadence
≈ every 3–5s with the first 30s deciding churn (livecounts.io case study);
20-min benchmark 35–50% AVP with ~70% at 0:30 (influencernotes.com, retti.ai);
finance CPM $15–50 / RPM $8–22 US-heavy long-form (fourthwall.com, retales.in,
fluxnote.io); character-first stick-figure standard (Alan Becker); contact-verbs
on data (the audit's own scene-by-scene findings S1–S15).
