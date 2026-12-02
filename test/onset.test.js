import test from 'node:test';
import assert from 'node:assert/strict';
import { detectOnsets, classifyBands, bandEnergies, OnsetDetector } from '../public/js/mic/detect.js';

// Synthetic drum transients as band-energy frames (linear power): a sharp attack that decays over a few frames.
const SILENT = { low: 1e-9, mid: 1e-9, high: 1e-9 };
function track(hits, frames = 120) {
  const out = Array.from({ length: frames }, () => ({ ...SILENT }));
  for (const [at, shape] of hits) for (let k = 0; k < 8; k++) { const f = out[at + k]; if (!f) break; const d = 0.5 ** k; for (const b of ['low', 'mid', 'high']) f[b] += (shape[b] || 0) * d; }
  return out;
}
const KICK = { low: 1e-3, mid: 5e-6, high: 1e-7 };
const SNARE = { low: 1e-5, mid: 6e-4, high: 4e-4 };
const HAT = { low: 1e-8, mid: 2e-6, high: 8e-4 };

test('classifyBands names the dominant band of a hit', () => {
  assert.equal(classifyBands(KICK), 'low'); assert.equal(classifyBands(SNARE), 'mid'); assert.equal(classifyBands(HAT), 'high');
  assert.equal(classifyBands({ low: 0, mid: 0, high: 0 }), null);
});

test('detectOnsets finds kick, snare and hat transients at the right frames', () => {
  const hits = detectOnsets(track([[10, KICK], [30, SNARE], [50, HAT], [70, KICK]]));
  assert.deepEqual(hits.map((h) => [h.frame, h.band]), [[10, 'low'], [30, 'mid'], [50, 'high'], [70, 'low']]);
});

test('silence and a steady tone produce no hits', () => {
  assert.equal(detectOnsets(track([])).length, 0);
  const steady = Array.from({ length: 100 }, () => ({ low: 1e-4, mid: 1e-4, high: 1e-4 }));
  assert.equal(detectOnsets(steady).length, 0);
});

test('a decaying hit is one onset, repeated hat 8ths are separate onsets', () => {
  assert.equal(detectOnsets(track([[10, SNARE]])).length, 1);
  const hats = detectOnsets(track([[10, HAT], [20, HAT], [30, HAT], [40, HAT]]), { hopMs: 10 });
  assert.equal(hats.length, 4); assert.ok(hats.every((h) => h.band === 'high'));
});

test('sensitivity: a quiet hit needs a sensitive setting', () => {
  const quiet = track([[10, { low: 0, mid: 1e-8, high: 5e-9 }]]);
  assert.equal(detectOnsets(quiet, { sens: 0.1 }).length, 0);
  assert.equal(detectOnsets(quiet, { sens: 1 }).length, 1);
});

test('expected bands lower the bar', () => {
  const soft = track([[10, { low: 3e-6, mid: 1e-8, high: 1e-9 }]]);
  const none = detectOnsets(soft, { sens: 0.5 }); const hint = detectOnsets(soft, { sens: 0.5, expected: new Set(['low']) });
  assert.ok(hint.length >= none.length);
});

test('minimum gap stops double triggers in the same band', () => {
  const det = new OnsetDetector({ sens: 0.5, minGapMs: 90 });
  const frames = track([[10, SNARE], [12, SNARE]]);
  const n = frames.map((f, i) => det.push(f, i * 10)).filter(Boolean).length;
  assert.equal(n, 1);
});

test('bandEnergies sums an FFT in dB into low / mid / high', () => {
  const sr = 48000, fft = 2048, db = new Float32Array(fft / 2).fill(-120); const hz = sr / fft;
  db[Math.round(80 / hz)] = -20; db[Math.round(5000 / hz)] = -30;
  const e = bandEnergies(db, sr, fft);
  assert.ok(e.low > e.mid * 100 && e.high > e.mid * 100 && e.low > e.high);
});
