#!/usr/bin/env node
// VFX-R2 P18 (U5): the phone-legibility gate — a static audit over the
// engine sources: every literal setFont size below the 16px UI floor is a
// finding. The render fails only when a scene REGRESSES past the recorded
// baseline (new sub-floor sizes), so the gate cannot brick a working tree
// while it still blocks new violations.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(REPO, 'src', 'lib', 'engine');
const BASELINE = path.join(REPO, 'tools', 'legibility-baseline.json');

const findings = [];
for (const f of fs.readdirSync(DIR)) {
  if (!f.endsWith('.ts')) continue;
  const src = fs.readFileSync(path.join(DIR, f), 'utf8');
  const lines = src.split('\n');
  lines.forEach((ln, i) => {
    const m = ln.match(/setFont\([^,]+,\s*(\d+)\s*,/);
    if (m && Number(m[1]) < 16) findings.push(`${f}:${i + 1} ${m[1]}px`);
  });
}
const base = fs.existsSync(BASELINE) ? JSON.parse(fs.readFileSync(BASELINE, 'utf8')) : { count: findings.length, findings };
if (findings.length > base.count) {
  console.error('LEGIBILITY REGRESSION:', findings.length, '>', base.count);
  console.error(findings.filter((x) => !base.findings.includes(x)).join('\n'));
  process.exit(1);
}
console.log(`legibility audit OK — ${findings.length} sub-16px literals (baseline ${base.count})`);
