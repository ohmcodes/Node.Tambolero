import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMidi, midiToLesson, encodeDrumMidi, levelOf } from '../functions/midi.js';

// Build a tiny format-0 MIDI: 480 ppq, tempo 120, two bars of rock groove on channel 10 plus one melodic note on channel 1 (must be ignored).
function smf() {
  const ev = [0x00, 0xff, 0x51, 0x03, 0x07, 0xa1, 0x20, 0x00, 0xff, 0x58, 0x04, 0x03, 0x02, 0x18, 0x08];
  ev.push(0x00, 0x90, 60, 80, 0x00, 0x80, 60, 0); // not a drum: ignored
  const step = 240; let at = 0; const events = [];
  for (let i = 0; i < 16; i++) {
    const t = i * step; events.push([t, 42, 70 + (i % 2 ? 0 : 50)]);
    if (i % 8 === 0) events.push([t, 36, 90]); if (i % 8 === 4) events.push([t, 38, 100]); if (i === 6) events.push([t, 37, 40]);
  }
  for (const [t, n, v] of events.sort((a, b) => a[0] - b[0])) {
    let d = t - at; at = t; const vl = [d & 0x7f]; while ((d >>= 7)) vl.unshift((d & 0x7f) | 0x80);
    ev.push(...vl, 0x99, n, v);
  }
  ev.push(0x00, 0xff, 0x2f, 0x00);
  const hdr = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0x01, 0xe0];
  const len = ev.length;
  return Uint8Array.from([...hdr, 0x4d, 0x54, 0x72, 0x6b, 0, 0, len >> 8, len & 255, ...ev]);
}

test('parseMidi reads channel 10 only; midiToLesson builds hand + feet tracks', () => {
  const p = parseMidi(smf());
  assert.equal(p.ppq, 480); assert.deepEqual(p.timeSig, [3, 4]);
  assert.equal(p.tracks.length, 1); assert.ok(p.tracks[0].notes.every((n) => [36, 37, 38, 42].includes(n.midi)), 'the melodic note is ignored');
  const l = midiToLesson(p, { id: 'x', title: 'Groove', composer: 'T', genre: 'rock', license: 'CC0', source: 's' });
  assert.equal(l.bpm, 120); assert.equal(l.noteCount, 16 + 2 + 2 + 1); assert.deepEqual(l.timeSig, [3, 4]);
  assert.deepEqual(l.tracks.map((t) => t.limb), ['H', 'F']); assert.equal(l.limbs, 'both');
  const hands = l.tracks[0].notes, feet = l.tracks[1].notes;
  assert.equal(hands[0].midi, 42); assert.equal(hands[0].acc, 'a'); assert.equal(hands[1].t, 0.5);
  assert.deepEqual(feet.map((n) => [n.t, n.midi]), [[0, 36], [4, 36]]);
  assert.ok(hands.some((n) => n.midi === 38 && n.t === 3), 'side stick folds onto the snare');
  assert.ok(['beginner', 'intermediate', 'advanced'].includes(l.level)); assert.equal(levelOf(l), l.level);
  assert.equal(midiToLesson(parseMidi(smf()), { id: 'y' }, { maxNotes: 3 }), null);
});

test('encodeDrumMidi round-trips through parseMidi on channel 10', () => {
  const proj = { bpm: 90, timeSig: [6, 8], tracks: [{ name: 'Hats', notes: [{ t: 0, d: 0.25, midi: 42, acc: 'a' }, { t: 2, d: 0.25, midi: 46 }] }, { name: 'Feet', notes: [{ t: 0, d: 0.25, midi: 36, acc: 'g' }] }] };
  const p = parseMidi(encodeDrumMidi(proj));
  assert.equal(p.tracks.length, 2); assert.equal(p.ppq, 480); assert.deepEqual(p.timeSig, [6, 8]);
  assert.equal(Math.round(60000000 / p.tempos[0].uspq), 90);
  assert.deepEqual(p.tracks[0].notes.map((n) => [n.tick, n.midi, n.vel]), [[0, 42, 118], [960, 46, 90]]);
  assert.equal(p.tracks[0].name, 'Hats');
  assert.deepEqual(p.tracks[1].notes.map((n) => [n.midi, n.vel]), [[36, 45]]);
});

import { encodeWav } from '../public/js/audio/export.js';
test('encodeWav header', async () => {
  const buf = { numberOfChannels: 1, length: 4, sampleRate: 8000, getChannelData: () => new Float32Array([0, 0.5, -0.5, 1]) };
  const b = new Uint8Array(await encodeWav(buf).arrayBuffer()); assert.equal(String.fromCharCode(...b.slice(0, 4)), 'RIFF'); assert.equal(b.length, 44 + 8);
});
