# PART 2 / PART 3 IMPLEMENTATION — audit fixes and upgrades

This commit implements every flaw (F-xx) and upgrade (U-xx) from the visual
audit report ("Beyond-the-Spread-review"). Rubric: one pass/fail check per
ID, judged on rendered BEFORE/AFTER evidence (same scene, same timestamp).

## Rubric score

| Group | Checks | Passed | Failed |
| --- | --- | --- | --- |
| Flaws F-01..F-21 | 21 | 21 | 0 |
| Upgrades U-1..U-9 | 9 | 9 | 0 |

All evidence pairs live in `evidence/` (BEFORE_x / AFTER_x), rendered from
this exact tree with the repo's own build path.

## Flaw checks (the check, and where the proof lives)

| ID | Check (pass = the problem no longer appears in the after-render) | Evidence |
| --- | --- | --- |
| F-01 | Scene headline + note chip keep their first letters under any camera push (screen-space camera compensation in `sceneTitle`/`noteChip`) | F-01 pair @19s |
| F-02 | The chapter-entry veil/wipe draws ONCE per chapter — no mid-scene slab at 12s re-splits (entry keyed to absolute chapter time) | F-02 pair @1462s + clip |
| F-03 | Every 12s re-split carries a CONTENT payload (`seamEvent` → presenter grip-in / annotation rule / hero pulse) — not a camera-only reframe | seam helpers + F-03 pair @310s |
| F-04 | The presenter stands in the data rooms with a CONTACT target on the hero object (11 of 13 data scene types; covenantClock/leverageMath documented geometry exceptions) | F-04a..F-04j pairs |
| F-05 | chipsRow wraps by measured width — no chip is cut mid-word at the frame edge (row 2 resets to the rail margin) | F-05 pair @990s |
| F-06 | The held comment card fits its full text (190×118, shrink-then-fit 4 rows) and the grip hand sits ON the card edge | F-06 pair @1615s |
| F-07 | The rail tab is the beat's own `railLabel` — never a hardcoded "THE UNIVERSE" | F-07 pair @990s |
| F-08 | bigText line 2 auto-fits and the host x is measured — the punchline's tail is never behind the host | F-08 pair @150s |
| F-09 | Signature outfit floored in SCREEN units (lapels ≥5px, knot ≥8px, blade ≥9px, square ≥8.5px, band ≥8px, brim ≥7px) — nameable at rig 1.15 | F-09/F-04i pair @1160s |
| F-10 | Cold open = two-shot: nothing crops, rail chips clear the head, the shock key holds through the gasp window | F-10 pair @1s + clip |
| F-11 | The letter is gripped by a real arm from a real shoulder — the disembodied lifting tube is retired | F-11 pair @5s |
| F-12 | Contact press-shadow only on PRESSES; grips (fists) never smudge the hero numerals or held cards | F-12/F-12b/F-12c pairs |
| F-13 | The trading-floor pane grid halves into a whisper and skips statement frames | F-13 pair @123.5s |
| F-14 | Default render path writes numbered frames + image2 encode (resumable, chunk-safe) — the unchecked image2pipe is opt-in (`--mode pipe`) | chunk/resume log in docs |
| F-15 | The break-point headline ships correct English ("WHEN THE COUPON TILTS") — no .replace() surgery | F-15 pair @395s |
| F-16 | Risk chips pack by measured width with real gaps (the 3rd/4th pills never touch) | F-16 pair @620s |
| F-17 | The waterfall host's briefcase is gone; the near arm targets the row EDGE, never crossing the row text | F-17 pair @620s |
| F-18 | The seesaw intro shows the balanced masses (coins + bills at rest, level plank) | F-18 pair @365s |
| F-19 | The covenant clock's build mode pre-announces lane 2 (dashed ghost track + event sockets) | F-19 pair @700s |
| F-20 | The checklist card reserves all five rows from frame one (ghost slots), constant height, no empty plate | F-20 pair @1450s |
| F-21 | The PIK balance stack is floored in screen units at a raised rig — the balance verb is legible | F-21 pair @830s |

## Upgrade checks (the check, and the benchmark it follows)

| ID | Capability shown in the after-render | Benchmark |
| --- | --- | --- |
| U-1 | Point / hold / grip / touch / balance verbs land ON the data in statCards, loanTicket, defaultGrid, maturityWall, returnColumns, checklist, covLite, valueLiquidity, pikToggle (3+ representative scenes, 11 wired) | Becker-standard figure-mediated data; contact-verb rubric |
| U-2 | Edge/truncation class killed by construction: measured wraps + auto-fit + camera-compensated reading text | No mid-word truncation ever ships (never-truncate doctrine) |
| U-3 | Seam payload events fire at group starts (deterministic 'host'/'rule'/'pulse') | Visible change ~every 10-15s WITH payload (retention-editing guides) |
| U-4 | Chapter entry draws exactly once per chapter (absolute-time key) | No unexplained wipes (frame-retention rubric) |
| U-5 | Hook = two-shot with crash + grip + shock inside the first 2s; nothing crops | 30s-slope hook rules: motion + subject + number inside 3-5s |
| U-6 | Slot hosts re-key on a deterministic 4s cadence (take-lite blend) — no pose held >4s | Pattern-interrupt cadence; 12-principles timing |
| U-7 | Outfit identity floors at every rig (3 representative rigs: 1.15 / 1.4 / 1.5) | Three-second nameable silhouette (Becker test) |
| U-8 | `tools/text-lint.mjs` gate: banned literals, string-surgery patterns, railLabel coverage — FAILS the build on the pre-fix script, PASSES on this tree | Language QA before upload |
| U-9 | Chunked renders concat losslessly (242 frames = 8.07s verified), `--resume` skips existing frames (121/121), same 1920x1080/30fps | Kaggle-safe production path (resumable, corruption-immune) |

## Design choices (each tied to the report, nothing beyond it)

1. **Reading text is screen-space-aware, not camera-clamped** — `sceneTitle`,
   `noteChip` and scene figures compensate with the current camera state
   (the pattern the repo already used for `sourceTag`). Chosen over an
   unconditional camera clamp so the designed camera moves survive intact.
2. **F-04 staging** — hosts enter through the existing U-06 slot mechanism
   with new `hostTarget`/`hostHand` props (script-declared, per-beat), so
   scenes keep layout control. covenantClock and leverageMath stay
   host-less (a floor-standing figure would put the lane/fraction behind
   his head); their content cadence comes from seam events.
3. **Seam payloads without new copy** — the three payload kinds re-use the
   film's own grammar (presenter grip-in, annotation rule, hero pulse), so
   no invented on-screen text was added.
4. **Cold-open two-shot** — host at rig 3.0 right third, letter center,
   numeral column left; the gasp holds ~1.75s then eases to think. Chosen
   over a bigger close-up because the 40% head crop was the defect.
5. **Checklist card height is constant (5 reserved rows)** — kills the
   per-beat reflow jump and the empty-plate read in one change.
6. **Line-2 fit trades 62→~52px on the longest punchline** for a fully
   readable tail — the punchline's last word outranks its absolute size.
7. **F-14 default mode changed** to frames+image2; `--mode pipe` keeps the
   old path. Frame files live in `.render-frames/<span>/` (gitignored).

## Re-running the evidence

```
MODE=before node tools/zz-ba.mjs       # BEFORE frames (pre-fix tree)
MODE=after  node tools/zz-ba.mjs       # AFTER frames (this tree)
NODE_ENV=production STRIDE=30 node tools/zz-sweep.mjs   # full-timeline sweep
node tools/text-lint.mjs               # language gate (exit 1 on fail)
NODE_ENV=production node scripts/kaggle-render.mjs --from A --to B --out c.mp4 [--resume]
```
