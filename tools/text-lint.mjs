/**
 * text-lint.mjs — PART-3 R8: the on-screen language/layout QA gate.
 *
 * Deterministic pre-render lint that catches the shipped-defect classes the
 * audit found, BEFORE upload:
 *   1. banned literals in the engine (the "THE COFFON TILT" .replace hack,
 *      TODO/FIXME/XXX markers, ellipsis characters printed by scene code —
 *      the "burned i…" truncation read);
 *   2. every chipsRow beat must declare its own `railLabel` (the hardcoded
 *      "THE UNIVERSE" tab mislabeled three different rails);
 *   3. `.map((s) => s.replace(` string-surgery patterns in script-data
 *      (the mechanism that shipped the typo headline).
 *
 * Usage: node tools/text-lint.mjs [--quiet]
 * Exit 0 = clean, exit 1 = FAIL (CI: run before every render/upload).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ENGINE = path.join(REPO, 'src', 'lib', 'engine');
const SCRIPT = path.join(ENGINE, 'script-data.ts');

const fails = [];
const warns = [];
const add = (list, where, msg) => list.push(`${where}: ${msg}`);

// 1 — banned literals across the engine sources
const BANNED = [
  { re: /COFFON/, why: 'the typo that shipped as "THE COUPON TILT"' },
  { re: /\bTODO\b|\bFIXME\b|\bXXX\b/, why: 'unfinished-work marker that can reach a shipped string' },
];
for (const f of fs.readdirSync(ENGINE).filter((x) => x.endsWith('.ts'))) {
  const src = fs.readFileSync(path.join(ENGINE, f), 'utf8');
  const lines = src.split('\n');
  lines.forEach((ln, i) => {
    for (const b of BANNED) {
      if (b.re.test(ln)) add(fails, `engine/${f}:${i + 1}`, `banned pattern ${b.re} — ${b.why}`);
    }
    // ellipsis printed to canvas (scene code), not a comment ellipsis:
    // flag '…' ONLY inside string literals on draw-call lines, and never
    // on dev-console/typefloor warning lines (they never reach a frame)
    if (/['"`][^'"`]*\u2026/.test(ln) && /(fillText|fitLines|chip\(|wrapText|comment|label|text)/i.test(ln)
        && !/console\.|typeFloorWarn|Warn\(/.test(ln)) {
      add(warns, `engine/${f}:${i + 1}`, "ellipsis inside a drawn string — verify it is not a truncation read");
    }
  });
}

// 2 — string-surgery patterns in the script (the typo headline mechanism)
{
  const src = fs.readFileSync(SCRIPT, 'utf8');
  src.split('\n').forEach((ln, i) => {
    if (/\.map\(\(?s\)?\s*=>\s*s\.replace\(/.test(ln)) {
      add(fails, `engine/script-data.ts:${i + 1}`, 'string-surgery on a scene headline — write the final text literally');
    }
  });

// 3 — every chipsRow beat declares railLabel (scan P('chipsRow'… objects)
const calls = src.match(/P\('chipsRow'[\s\S]*?\}\)/g) ?? [];
for (const c of calls) {
  const keyM = c.match(/'([a-z0-9-]+)'[^)]*\)/i);
  const key = keyM ? keyM[1] : 'chipsRow';
  if (!/railLabel/.test(c)) {
    add(fails, `engine/script-data.ts (${key})`, "chipsRow beat missing railLabel — the rail tab would mislabel");
  }
}
}

// 4 — REVIEW UPGRADE U-04 (report §4.5): the TYPE_FLOOR is 30px and theme.ts
// setFont() enforces it — a DIRECT `ctx.font =` assignment outside theme.ts
// bypasses the enforcement (the DV-5 class: the 14px board labels that
// shipped invisible at feed scale). Rule: any direct ctx.font with a LITERAL
// size below 30px outside theme.ts FAILS the render. Measured-fit shrink
// loops (template-literal sizes) WARN so they stay visible; the two
// documented measured-fit sites (the hostScene board cell values and the
// stickman-v2 rig-unit miniature card) are exempted — their floors are
// deliberate fit-to-pitch registers, commented in-code.
{
  const EXEMPT = new Set([
    'stickman-v2.ts', // rig-unit miniature hold-card (setType floor would inflate past the plate)
  ]);
  for (const f of fs.readdirSync(ENGINE).filter((x) => x.endsWith('.ts') && x !== 'theme.ts' && !EXEMPT.has(x))) {
    const s = fs.readFileSync(path.join(ENGINE, f), 'utf8');
    s.split('\n').forEach((ln, i) => {
      const m = ln.match(/ctx\.font\s*=\s*['"`](?:[a-zA-Z ,]*)?(\d+)px/);
      if (m) {
        const size = Number(m[1]);
        if (size < 30) {
          add(fails, `engine/${f}:${i + 1}`, `direct ctx.font at ${size}px (sub-floor) — use setFont() or raise to the 30px register`);
        } else {
          add(warns, `engine/${f}:${i + 1}`, `direct ctx.font at ${size}px — prefer setFont() so the TYPE_FLOOR owns the register`);
        }
      } else if (/ctx\.font\s*=\s*['"`][^'"`]*\$\{/.test(ln)) {
        add(warns, `engine/${f}:${i + 1}`, 'direct ctx.font with a variable size (measured-fit shrink) — keep its floor documented in-code');
      }
    });
  }
}

// report
const quiet = process.argv.includes('--quiet');
if (!quiet) {
  console.log(`text-lint: ${fails.length} fail · ${warns.length} warn`);
  for (const f of fails) console.log(`  FAIL  ${f}`);
  for (const w of warns) console.log(`  WARN  ${w}`);
}
if (fails.length) {
  console.error(`text-lint FAILED (${fails.length})`);
  process.exit(1);
}
console.log('text-lint PASSED');
