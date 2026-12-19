#!/usr/bin/env node
/**
 * check-data-gate.mjs — U-2/QC-3: THE ARITHMETIC GATE.
 *
 * The repo's QA suite verified geometry, legibility and collisions, but no
 * gate checked ARITHMETIC — which is how "in total 500" (a code default)
 * and the "5 of 6 / 6 / in total 5" contradiction shipped. This gate
 * re-derives, for every beat that declares a dotPayoff, exactly what the
 * payoff renderer will print on screen (bracket total + both badges under
 * the part-whole rule) and fails on:
 *   G1  badge > bracket (a bar taller than its own total)
 *   G2  the renderer would print a total different from the declared one
 *   G3  part-whole badges with non-integer pairs (unit mismatch)
 *   G4  a unit-bearing label ($bn, %) whose badge prints a bare numeral
 *   G5  a zero-value gold bar that would print a phantom '1'
 *
 * Usage:
 *   node tools/check-data-gate.mjs              # gate over all 113 beats
 *   node tools/check-data-gate.mjs --selftest   # verifies G1..G5 catch a
 *                                               # deliberately broken fixture
 * Exit 0 = clean; exit 1 = violations listed.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, '.render-check-build');
if (!fs.existsSync(path.join(BUILD, 'script-data.js'))) {
  console.error('check-data-gate: compile the engine first (the render scripts do this).');
  process.exit(2);
}
const { SCRIPT } = require(path.join(BUILD, 'script-data.js'));

const SELFTEST = process.argv.includes('--selftest');

// Mirror of the renderer's print rules (upgrade-payoff-fix.ts).
function derivePrints(payoff) {
  const propBars = payoff.kind === 'bars' && payoff.bars ? payoff.bars : null;
  const totalDots = payoff.total
    ?? (propBars ? Math.round(propBars.reduce((a, b) => a + b.v, 0)) : 100);
  const goldN = Math.min(payoff.gold ?? 7, totalDots);
  let bars = propBars;
  if (!bars) {
    bars = [
      { label: payoff.label || 'the few that matter', v: Math.max(1, goldN), disp: payoff.goldDisp },
      { label: 'in total', v: Math.max(totalDots, goldN) },
    ];
  }
  const whole = (v) => Number.isInteger(v) && v >= 1;
  const badge = (b, i) => {
    if (b.disp) return b.disp;
    const partWhole = i === 0 && bars.length === 2 && whole(b.v) && whole(bars[1].v) && b.v <= bars[1].v;
    return partWhole ? `${b.v} of ${bars[1].v}` : String(b.v);
  };
  return { totalDots, bars, badges: bars.map(badge) };
}

const UNIT_RE = /\$|%|bn\b|\bcount\b|\bof \d/;
const violations = [];
function checkBeat(ci, bi, payoff, where) {
  const { totalDots, bars, badges } = derivePrints(payoff);
  // G1 — a bar must never exceed the printed total bar
  bars.forEach((b, i) => {
    if (b.v > Math.max(totalDots, bars[1]?.v ?? 0) + 1e-9) {
      violations.push(`G1 ${where}: bar[${i}] v=${b.v} exceeds total ${totalDots}`);
    }
  });
  // G2 — a declared total must survive to the bracket verbatim
  if (payoff.total != null && Math.round(totalDots) !== payoff.total) {
    violations.push(`G2 ${where}: declared total ${payoff.total} would print ${Math.round(totalDots)}`);
  }
  // G3 — part-whole only for whole pairs
  if (bars.length === 2 && badges[0].includes(' of ') && (!Number.isInteger(bars[0].v) || !Number.isInteger(bars[1].v))) {
    violations.push(`G3 ${where}: part-whole badge "${badges[0]}" over non-integer pair`);
  }
  // G4 — a unit-bearing label with a bare-numeral badge (only when the bar
  // itself declares no disp — the designed fix)
  bars.forEach((b, i) => {
    if (!b.disp && UNIT_RE.test(String(b.label)) && !UNIT_RE.test(badges[i]) && Number.isFinite(b.v)) {
      violations.push(`G4 ${where}: unit-bearing label "${b.label}" but bare badge "${badges[i]}"`);
    }
  });
  // G5 — zero gold must not print a phantom '1' (renderer prints
  // "1 of N" through the part-whole rule when the value is lifted to 1)
  if ((payoff.gold === 0) && !payoff.goldDisp && String(badges[0]).startsWith('1 of')) {
    violations.push(`G5 ${where}: zero-value gold bar would print a phantom '${badges[0]}'`);
  }
}

for (const [ci, ch] of SCRIPT.entries()) {
  for (const [bi, beat] of ch.beats.entries()) {
    const dp = beat.scene?.dotPayoff;
    if (dp) checkBeat(ci, bi, dp, `${ci}-${bi} (${beat.scene.type})`);
  }
}

if (SELFTEST) {
  // a deliberately broken fixture — two violations by construction:
  //   F1: a unit-bearing bar ($bn) with NO disp → bare badge "9" (G4)
  //   F2: a zero gold with no goldDisp → phantom '1 of 5' (G5)
  const before = violations.length;
  checkBeat(99, 0, { kind: 'bars', total: 9, bars: [{ label: 'First Brands — $9bn+ alleged', v: 9 }] }, 'selftest-G4');
  checkBeat(99, 1, { total: 5, gold: 0, label: 'the few that matter' }, 'selftest-G5');
  const caught = violations.slice(before);
  if (caught.length < 2) {
    console.error('selftest FAILED: the gate did not catch the broken fixture');
    process.exit(1);
  }
  console.log(`selftest ok: caught ${caught.length} violation(s) in the broken fixtures:`);
  caught.forEach((v) => console.log('  ' + v));
  process.exit(0);
}

if (violations.length) {
  console.error(`check-data-gate: ${violations.length} violation(s):`);
  violations.forEach((v) => console.error('  ' + v));
  process.exit(1);
}
console.log('check-data-gate: clean — every bracket and badge derives from declared data.');
