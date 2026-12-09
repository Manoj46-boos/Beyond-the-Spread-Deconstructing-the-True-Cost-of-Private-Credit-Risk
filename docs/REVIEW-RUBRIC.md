# Visual Quality Review — Implementation Rubric

One pass/fail check per report item. A flaw passes when the problem no longer appears in the after-render at the same scene/timestamp; an upgrade passes when the after-render shows the new capability working. Evidence pairs: `download/before-after/BEFORE_*|AFTER_*`.

## Flaws

| ID | Check (pass condition) | Evidence |
|----|------------------------|----------|
| F1 | At 9:17 no sentence clipped mid-word at any frame edge; payoff label does not overlap the dot field; gold numeral on-frame | BEFORE/AFTER_F01 |
| F2 | At 0:09 the stamp caption and the disclosures chip no longer share pixels (≥8px clearance) | BEFORE/AFTER_F02 |
| F3 | Top rail = rule + ONE readable chapter label + tick; no unreadable mini-pill row | BEFORE/AFTER_F17 (any frame), F01, F10 |
| F4 | At 26:36 the five-question payoff renders as a legible count block (no corner smudge in a 500-grid) | BEFORE/AFTER_F04 |
| F5 | Statement beats show lower-band content (payoff field and/or host ≥ 0.22H) | BEFORE/AFTER_F05 |
| F6 | Checklist question beats carry a worked-example panel with the question's own numbers | BEFORE/AFTER_F06 |
| F7 | At 8:24 bars ≥ 30px tall; no host/label/note-chip overlap | BEFORE/AFTER_F07 |
| F8 | Letter disclosure rows carry no dash-like prefix glyph | BEFORE/AFTER_F02 |
| F9 | Continuation beats of a scene group keep the presenter on screen (5:13 frame) | BEFORE/AFTER_F09 |
| F10 | Working hosts draw ≥ 22% frame height (fraudDocs prof ≥ ~238px body at 15:18) | BEFORE/AFTER_F10 |
| F11 | bigText host ≥ 0.28H and fist lands on the rendered underline end-cap | BEFORE/AFTER_F01 |
| F12 | fraudDocs: prof ≥ presence floor; no element-class overlap | BEFORE/AFTER_F10 |
| F13 | Room top band blue-dominant: B − R ≥ 8 (sampled programmatically) vs BEFORE warm gray | BEFORE/AFTER_F13 + pixel log |
| F14 | Two sampled chapters' sets differ structurally (mullion count/alpha), not only darkness | BEFORE/AFTER_F14a/b |
| F15 | ≥3 distinct arrival registers; stamp settle ≈ 2× faster than evidence rows (strip motion) | BEFORE/AFTER_F15 strips |
| F16 | Parked slot host shows visible secondary motion at raised rig (weight-shift ≥ 6px sweep) | BEFORE/AFTER_F16 |
| F17 | MITIGATION: card-row frames gain a ≥ 0.22H host presence (full re-composition out of report scope) | BEFORE/AFTER_F17 |
| F18 | No fix assigned in the report — expected UNRESOLVED; check documents the gap honestly | BEFORE_F18 only |
| F19 | `tsc --noEmit` reports zero missing-export errors from src/app/page.tsx | compile log |
| F20 | `tsc --noEmit` reports zero errors repo-wide | compile log |

## Upgrades

| ID | Check | Evidence |
|----|-------|----------|
| U1 | F01 + F04 pass; sub renders wrapped ≤ 2 lines inside safe margins | F01, F04 pairs |
| U2 | (a) slot host WALKS in once per run (strip shows locomotion, not fade); (b) three scenes host ≥ floor; (c) host persists on continuation beat | U2 strip + F09/F10/F16 pairs |
| U3 | Rail = rule + chapter tag + tick on three sampled scenes | F17, F01, F10 pairs |
| U4 | Checklist panel: ≥ 2 numeric rows per question beat, clear of the card and safe margins | F06 pair |
| U5 | Three statement scenes: host ≥ 0.28H, grip on rendered cap, jaw2x reaction | F01, U5b, F04 pairs |
| U6 | (a) 3 spring registers exist and are used; (b) navy depth (F13 pixel check); (c) letter tick (F8); (d) typecheck zero errors; (e) end-screen wave — N/A (no wave exists; the grip already reads — reported, not forced) | code + strips + compile log |
