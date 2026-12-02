import test from 'node:test';
import assert from 'node:assert/strict';
import { padToMidi, parseTrack, parseTrackLen, compileSheet } from '../functions/notation.js';
import src from '../scripts/sheets-src.js';
import { validateLesson, finalizeLesson, blankLesson, nearestValue } from '../public/js/shared/lesson.js';

test('padToMidi accepts labels, ids and names', () => {
  assert.equal(padToMidi('K'), 36); assert.equal(padToMidi('sn'), 38); assert.equal(padToMidi('HH'), 42); assert.equal(padToMidi('HHO'), 46);
  assert.equal(padToMidi('crash'), 49); assert.equal(padToMidi('FT'), 45); assert.throws(() => padToMidi('banjo'), /Bad pad/);
});

test('parseTrack handles stacked pads, rests, fractions and dynamics', () => {
  const n = parseTrack('HH+K:1/2 R:1 SN>:1 HP~:1');
  assert.deepEqual(n.map((x) => [x.t, x.midi, x.acc]), [[0, 42, undefined], [0, 36, undefined], [1.5, 38, 'a'], [2.5, 44, 'g']]);
  assert.equal(parseTrackLen('K:1 R:3').length, 4);
});

test('compileSheet splits hands / feet and repeats bar-aligned', () => {
  const c = compileSheet({ id: 'g', title: 'g', genre: 'rock', level: 'beginner', bpm: 100, license: 'CC0', H: 'HH:1 SN:1 HH:1 SN:1', F: 'K:2 K:2', repeat: 2 });
  assert.equal(c.noteCount, 12); assert.equal(c.limbs, 'both'); assert.deepEqual(c.tracks.map((t) => t.limb), ['H', 'F']);
  assert.equal(c.tracks[1].notes[2].t, 4); assert.equal(c.duration, 7.25); assert.equal(validateLesson(c), null);
});

test('all starter sheets are valid and licensed', () => {
  for (const s of src) { assert.equal(validateLesson(s), null, s.id); assert.ok(s.license && s.source, s.id); }
});

test('lesson validation + finalize', () => {
  const l = { title: 'x', level: 'beginner', bpm: 100, license: 'CC0', tracks: [{ limb: 'H', notes: [{ t: 0, d: 1, midi: 38 }, { t: 1, d: 0.25, midi: 40 }] }] };
  assert.equal(validateLesson(l), null);
  assert.ok(validateLesson({ ...l, bpm: 5 })); assert.ok(validateLesson({ ...l, tracks: [{ limb: 'X', notes: [] }] }));
  assert.ok(validateLesson({ ...l, license: '' }), 'license required'); assert.ok(validateLesson({ ...l, license: 'Personal use' }, { share: true }));
  assert.ok(validateLesson({ ...l, tracks: [{ limb: 'H', notes: [{ t: 0, d: 1, midi: 60 }] }] }), 'not a drum pad');
  assert.ok(validateLesson({ ...l, tracks: [{ limb: 'H', notes: [] }] }), 'needs a hit');
  const f = finalizeLesson({ ...l, tracks: [...l.tracks, { limb: 'F', notes: [{ t: 0, d: 0.25, midi: 36 }] }] });
  assert.deepEqual([f.duration, f.noteCount, f.limbs], [1.25, 3, 'both']); assert.equal(f.tracks[0].notes[1].midi, 38, 'GM 40 folds onto the snare');
  assert.ok(f.minLane <= f.maxLane); assert.equal(finalizeLesson(blankLesson()).noteCount, 0);
  assert.equal(nearestValue(0.98), 1); assert.equal(nearestValue(1.47), 1.5);
});

import { engrave, printHtml } from '../public/js/editor/engrave.js';

test('engraver: percussion staff with x heads, oval heads, beams, rests, accents; escapes text', () => {
  const hat = (i) => ({ t: i * 0.5, d: 0.25, midi: i === 3 ? 46 : 42 });
  const l = { title: '<b>', composer: 'c', bpm: 90, level: 'beginner', license: 'CC0', timeSig: [4, 4],
    tracks: [{ limb: 'H', notes: [...Array.from({ length: 8 }, (_, i) => hat(i)), { t: 2, d: 0.25, midi: 38, acc: 'a' }, { t: 0, d: 0.25, midi: 49 }] }, { limb: 'F', notes: [{ t: 0, d: 0.25, midi: 36 }, { t: 2, d: 0.25, midi: 36 }] }] };
  const sys = engrave(l); assert.equal(sys.length, 1);
  assert.ok(sys[0].startsWith('<svg')); assert.equal((sys[0].match(/<ellipse/g) || []).length, 3, 'snare + two kicks');
  assert.ok(sys[0].includes('stroke-width="3.6"'), 'beam'); assert.ok(sys[0].includes('&gt;'), 'accent'); assert.ok(sys[0].includes('<circle'), 'open hat circle');
  assert.ok(sys[0].includes('<rect'), 'percussion clef / rests');
  assert.ok(engrave(l, { letters: true })[0].includes('>HH<'), 'pad labels');
  const html = printHtml(l); assert.ok(!html.includes('<b>') && html.includes('&lt;b&gt;') && html.includes('Made with Tambolero'));
  assert.deepEqual(engrave({ ...l, tracks: [] }), []);
  assert.equal(engrave({ ...l, tracks: [{ limb: 'H', notes: [{ t: 0, d: 0.25, midi: 42 }, { t: 9, d: 0.25, midi: 42 }] }] }).length, 1 + 0, 'three bars fit one system');
});

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { liveIndex } from '../functions/notation.js';

test('liveIndex notices sheets another container adds to a shared volume', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'Tambolero-idx-'));
  const sheet = (id) => JSON.stringify({ id, title: id, license: 'CC0', limbs: 'both', tracks: [{ limb: 'H', notes: [] }] });
  fs.mkdirSync(path.join(dir, 'starter')); fs.writeFileSync(path.join(dir, 'starter', 'a.json'), sheet('a'));
  assert.equal(JSON.parse(liveIndex(dir)).count, 1);
  fs.mkdirSync(path.join(dir, 'live')); fs.writeFileSync(path.join(dir, 'live', 'b.json'), sheet('b'));
  assert.equal(JSON.parse(liveIndex(dir)).count, 2);
  fs.writeFileSync(path.join(dir, 'live', 'c.json'), sheet('c'));
  assert.equal(JSON.parse(liveIndex(dir)).count, 3);
  fs.rmSync(dir, { recursive: true, force: true });
});
