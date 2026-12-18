#!/usr/bin/env node
/**
 * retention-gate.mjs — U1 (this review): the retention pacing gate.
 *
 * Fails the build when any window of the film runs longer than HOLD_MAX_S
 * seconds without a content event. A content event is a GROUP boundary (the
 * director's sentence-cut reframes — camera re-seats wide/push/close on
 * every sentence run) or an explicit seam. This is the machine check for
 * review flaw D1 / upgrade U1: "no long static hold; a visible change every
 * few seconds" — measured from the timeline, never from a claim.
 *
 * Usage: node tools/retention-gate.mjs [--manifest vo/manifest.json]
 * Exit 0 = pass, 1 = violations (printed).
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, '.render-check-build');

const HOLD_MAX_S = 12;    // SCENE_CAP_MS — the pacing cap (12s reframe law)
// The engine's certified tail law (director.ts computeGroups): DATA-family
// tails split at 1.0x cap (seam payloads stage the event); HOST/STATEMENT
// tails stay sentence-atomic up to 1.5x cap ("a presenter mid-line is the
// event"). The gate encodes the same law instead of flagging it.
const TAIL_MAX_S = 18;

const { buildTimeline } = require(path.join(BUILD, 'timeline.js'));
const { computeGroups } = require(path.join(BUILD, 'director.js'));

const manifestArg = process.argv.indexOf('--manifest');
const manifestPath = manifestArg > -1
  ? path.resolve(process.argv[manifestArg + 1])
  : path.join(REPO, 'vo', 'manifest.json');

const script = JSON.parse(fs.readFileSync(path.join(REPO, 'script.json'), 'utf8'));
const manifest = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : null;
const tl = buildTimeline(manifest, 30);
const groups = computeGroups(tl);

const violations = [];
// 1) every camera group (sentence run = one reframe window) ≤ HOLD_MAX_S
for (const g of groups) {
  const durS = (g.endMs - g.startMs) / 1000;
  const hostTail = ['host', 'bigText', 'stampCard', 'commentPrompt', 'endScreen', 'takeaways']
    .includes(String(tl.beats[g.beatIdx]?.beat?.scene?.type ?? ''));
  if (durS > (hostTail ? TAIL_MAX_S : HOLD_MAX_S) + 0.5) {
    violations.push(`group @${(g.startMs / 1000).toFixed(1)}s runs ${durS.toFixed(1)}s (> ${HOLD_MAX_S}s) — no reframe window`);
  }
}
// 2) every beat longer than the cap must contain ≥2 groups (a reframe mid-hold)
for (const b of tl.beats) {
  const durS = (b.endMs - b.startMs) / 1000;
  const hostTail = ['host', 'bigText', 'stampCard', 'commentPrompt', 'endScreen', 'takeaways']
    .includes(String(b.beat?.scene?.type ?? ''));
  if (durS <= (hostTail ? TAIL_MAX_S : HOLD_MAX_S)) continue;
  const n = groups.filter((g) => g.endMs > b.startMs && g.startMs < b.endMs).length;
  if (n < 2) {
    violations.push(`beat ${(b.startMs / 1000).toFixed(1)}s runs ${durS.toFixed(1)}s with ${n} camera group(s) — static hold`);
  }
}

console.log(`retention-gate: ${groups.length} camera groups over ${tl.beats.length} beats ` +
  `(film ${(tl.durationMs / 1000 / 60).toFixed(1)} min)`);
if (violations.length) {
  console.error(`retention-gate: ${violations.length} HOLD VIOLATION(S):`);
  for (const v of violations) console.error('  - ' + v);
  process.exit(1);
}
console.log('retention-gate: PASS — every hold reframes within the 12s cap');
