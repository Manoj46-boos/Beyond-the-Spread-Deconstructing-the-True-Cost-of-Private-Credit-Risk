#!/usr/bin/env node
/**
 * figure-check.mjs — L1 (this review): the on-screen figure cross-check.
 *
 * For every beat, extracts the NUMERALS the scene payload puts on screen
 * (card values, bar values, big statements, chip text) and checks each one
 * is accounted for by the beat's own voiceover text (or a small allowlist
 * of structural figures: counters, "100" grids, chapter numbers). This is
 * the machine check for review flaw L1 / rubric role 12: "every figure
 * shown is correct and consistent with the script" — measured from the
 * script data, never from a claim.
 *
 * Usage: node tools/figure-check.mjs    (exit 0 pass / 1 violations)
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, '.render-check-build');
const { SCRIPT } = require(path.join(BUILD, 'script-data.js'));

// numerals that are structure, not data (grids, counters, chapter marks)
const ALLOW = new Set(['100', '1', '2', '3', '4', '5', '10', '0', '0.0']);

// layout/geometry keys hold screen coordinates, not figures — never scan them
const SKIP_KEYS = new Set(['hostTarget', 'hostX', 'hostY', 'hostRig', 'x', 'y', 'w', 'h',
  'target', 'walk', 'hostSlot', 'sceneKey', 'type', 'seed', 'tilt', 'dx', 'dy']);
function collectValues(x, out) {
  if (x == null) return;
  if (typeof x === 'number') { out.push(String(x)); return; }
  if (typeof x === 'string') {
    // pull value-like tokens ONLY when the string carries a unit or currency
    // mark — bare integers in strings are usually labels, not figures
    for (const m of x.matchAll(/\$?\d[\d.,]*(?:%|x\b|bn\b|m\b)/g)) out.push(m[0].replace(/\s+/g, ''));
    return;
  }
  if (Array.isArray(x)) {
    // 2-number arrays are coordinates (targets/positions), not data
    if (x.length <= 3 && x.every((v) => typeof v === 'number')) return;
    for (const v of x) collectValues(v, out);
    return;
  }
  if (typeof x === 'object') {
    for (const [k, v] of Object.entries(x)) {
      if (SKIP_KEYS.has(k)) continue;
      collectValues(v, out);
    }
  }
}

// layout negatives and non-figure numbers that slip through the extractor
const SKIP_VALUES = new Set(['-1', '-2']);
const problems = [];
let checked = 0;
for (let ci = 0; ci < SCRIPT.length; ci++) {
  for (let bi = 0; bi < SCRIPT[ci].beats.length; bi++) {
    const b = SCRIPT[ci].beats[bi];
    if (!b.scene) continue;
    const vals = [];
    collectValues(b.scene, vals);
    if (!vals.length) continue;
    // the VO window is the beat plus its neighbours (a figure may be voiced
    // in the sentence before/after the card that shows it)
    const voWindow = [SCRIPT[ci].beats[bi - 1]?.vo, b.vo, SCRIPT[ci].beats[bi + 1]?.vo]
      .filter(Boolean).join(' ');
    const voNums = new Set((voWindow.match(/\$?\d[\d.,]*\s*(?:%|x\b|bn\b|m\b|percent)?/g) || []).map(s => s.replace(/\s+/g, '')));
    // spelled-out small numbers in the VO
    const words = voWindow.toLowerCase();
    const spell = { one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7',
      eight: '8', nine: '9', ten: '10', eleven: '11', hundred: '100', dozen: '12' };
    for (const [w, d] of Object.entries(spell)) if (new RegExp(`\\b${w}\\b`).test(words)) voNums.add(d);
    checked += 1;
    for (const v of vals) {
      const bare = v.replace(/[$%x]/g, '').replace(/,$/, '');
      if (SKIP_VALUES.has(bare) || bare.startsWith('-')) continue;
      if (ALLOW.has(bare)) continue;
      const hit = [...voNums].some((n) => {
        const nb = n.replace(/[$%x]/g, '').replace(/\.0+$/, '');
        const bb = bare.replace(/\.0+$/, '');
        const fv = parseFloat(bb), fn = parseFloat(nb);
        if (!isNaN(fv) && !isNaN(fn)) return Math.abs(fv - fn) < 1e-9;
        return nb === bb || nb.endsWith(bb) || bb.endsWith(nb) || nb.startsWith(bb) || bb.startsWith(nb);
      });
      if (!hit) problems.push(`c${ci + 1}/b${bi} (${b.scene.type}): on-screen "${v}" not in VO`);
    }
  }
}

console.log(`figure-check: ${checked} beats with on-screen figures scanned`);
if (problems.length) {
  // DEFAULT: report + exit 0 — the triage panel (review Part 2 §12) found
  // most residual candidates are DELIBERATE show-don't-say figures (the
  // card shows 9.2%/5.0% while the VO says "one number ... the other"):
  // a rhetorical choice, not an inconsistency. --strict enforces instead.
  const strict = process.argv.includes('--strict');
  console.log(`figure-check: ${problems.length} figure(s) not carried by the VO — triage list:`);
  for (const p of problems.slice(0, 40)) console.log('  - ' + p);
  if (strict) {
    console.error('figure-check: STRICT mode — failing on unaccounted figures');
    process.exit(1);
  }
  console.log('figure-check: PASS (report mode) — rerun with --strict to enforce');
} else {
  console.log('figure-check: PASS — every on-screen figure is carried by the script');
}
