// beatmap.mjs — map every beat to its absolute ms (synthetic manifest = offline render timing).
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const BUILD = path.join(new URL('..', import.meta.url).pathname, '.render-check-build');
const { SCRIPT } = require(path.join(BUILD, 'script-data.js'));
const { splitSentences } = require(path.join(BUILD, 'easing.js'));
const { buildTimeline } = require(path.join(BUILD, 'timeline.js'));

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
const manifest = { lines: {} };
SCRIPT.forEach((chapter, ci) => {
  chapter.beats.forEach((beat, bi) => {
    splitSentences(beat.vo).forEach((text, si) => {
      const { words, durMs } = estWords(text);
      manifest.lines[`${ci}-${bi}-${si}`] = { key: `syn-${ci}-${bi}-${si}`, durationMs: durMs, words };
    });
  });
});
const tl = buildTimeline(manifest, 30);
const fmt = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}.${String(Math.floor(ms % 1000)).padStart(3, '0')}`;
for (const b of tl.beats) {
  const s = b.beat.scene;
  console.log(
    `ch${b.chapter + 1} b${b.beatIndex} ${fmt(b.startMs)} (${Math.round(b.startMs)}) dur=${((b.endMs - b.startMs) / 1000).toFixed(1)}s ` +
    `${s.type}/${s.sceneKey}${s.mode ? '/' + s.mode : ''} slot=${s.hostSlot ?? '-'} payoff=${s.dotPayoff ? 'Y' : '-'} ` +
    `| ${b.beat.vo.slice(0, 66)}`
  );
}
console.log('TOTAL', tl.durationMs, 'frames', tl.totalFrames);
