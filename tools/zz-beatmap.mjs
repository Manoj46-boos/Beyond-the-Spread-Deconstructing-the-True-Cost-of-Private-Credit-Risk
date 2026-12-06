/** Dump the beat map (chapter, beat, scene, times) for sample-frame selection. */
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createCanvas, registerFont } from 'canvas';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, '.render-check-build');

for (const [f, family, weight] of [
  ['Inter-400.ttf', 'Inter', 400], ['Inter-600.ttf', 'Inter', 600], ['Inter-700.ttf', 'Inter', 700],
  ['Fraunces-400.ttf', 'Fraunces', 400], ['Fraunces-600.ttf', 'Fraunces', 600], ['Fraunces-700.ttf', 'Fraunces', 700],
]) registerFont(path.join(REPO, 'public', 'fonts', f), { family, weight: String(weight) });
globalThis.document = { createElement: () => createCanvas(192, 192) };
globalThis.OffscreenCanvas = class { constructor(w, h) { return createCanvas(w, h); } };

const { SCRIPT } = require(path.join(BUILD, 'script-data.js'));
const { splitSentences } = require(path.join(BUILD, 'easing.js'));
const { buildTimeline } = require(path.join(BUILD, 'timeline.js'));

const manifest = { lines: {} };
const estWords = (text) => {
  const words = text.split(/\s+/).filter(Boolean);
  const out = []; let t = 0;
  for (const w of words) {
    const d = Math.min(650, 180 + w.length * 38);
    out.push({ t: Math.round(t), d: Math.round(d), w });
    t += d + 45;
  }
  return { words: out, durMs: Math.round(t) };
};
SCRIPT.forEach((chapter, ci) => {
  chapter.beats.forEach((beat, bi) => {
    splitSentences(beat.vo).forEach((text, si) => {
      const { words, durMs } = estWords(text);
      manifest.lines[`${ci}-${bi}-${si}`] = { key: `syn-${ci}-${bi}-${si}`, durationMs: durMs, words };
    });
  });
});
const tl = buildTimeline(manifest, 30);
const out = [];
let lastKey = null;
tl.beats.forEach((b) => {
  const key = b.beat.scene.sceneKey;
  const isGroupStart = key !== lastKey;
  lastKey = key;
  out.push({
    ch: b.chapter, beat: b.beatIndex,
    type: b.beat.scene.type, key,
    s: (b.startMs / 1000).toFixed(1), e: (b.endMs / 1000).toFixed(1),
    dur: ((b.endMs - b.startMs) / 1000).toFixed(1),
    gstart: isGroupStart ? 'G' : '',
    vo: b.beat.vo.slice(0, 60),
  });
});
fs.writeFileSync('/home/z/my-project/work/beatmap.tsv',
  out.map(o => [o.ch, o.beat, o.type, o.key, o.s, o.e, o.dur, o.gstart, o.vo].join('\t')).join('\n'));
console.log(`duration ${(tl.durationMs / 60000).toFixed(2)} min · beats ${tl.beats.length} · scenes ${out.filter(o=>o.gstart).length} groups`);
console.log('wrote /home/z/my-project/work/beatmap.tsv');
