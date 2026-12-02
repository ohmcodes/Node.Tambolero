import test from 'node:test';
import assert from 'node:assert/strict';
import { KIT, KIT_SIZES, normalizeMidi, laneOf, padByKey, padsForSize, padByMidi, isOpenHat, laneSpan } from '../public/js/shared/kit.js';

test('normalizeMidi folds General MIDI drum numbers onto pads', () => {
  assert.equal(normalizeMidi(35), 36); assert.equal(normalizeMidi(40), 38); assert.equal(normalizeMidi(37), 38);
  assert.equal(normalizeMidi(41), 45); assert.equal(normalizeMidi(48), 50); assert.equal(normalizeMidi(57), 49); assert.equal(normalizeMidi(59), 51);
  assert.equal(normalizeMidi(46), 46, 'open hat is kept distinct');
  assert.equal(normalizeMidi(60), null, 'not a drum sound we play');
});

test('laneOf follows the kit order and open hat shares the hi-hat lane', () => {
  assert.equal(laneOf(49), 0); assert.equal(laneOf(42), 1); assert.equal(laneOf(46), 1); assert.equal(laneOf(38), 2);
  assert.equal(laneOf(36), KIT.findIndex((p) => p.id === 'kick')); assert.equal(laneOf(60), -1);
  assert.equal(laneOf(40), laneOf(38)); assert.ok(isOpenHat(46) && !isOpenHat(42));
});

test('padByKey maps PC keys to pads', () => {
  assert.equal(padByKey('a').id, 'snare'); assert.equal(padByKey(' ').id, 'kick'); assert.equal(padByKey('w').id, 'hihat'); assert.equal(padByKey('1'), null);
  assert.equal(new Set(KIT.map((p) => p.key)).size, KIT.length, 'every pad has its own key');
});

test('padsForSize returns 5 / 7 / 9 pad kits, unknown sizes fall back to the default', () => {
  assert.equal(padsForSize(5).length, KIT_SIZES[5].length); assert.equal(padsForSize(7).length, 8); assert.equal(padsForSize(9).length, 9);
  assert.equal(padsForSize(123).length, padsForSize(7).length);
  assert.ok(padsForSize(5).every((p) => KIT.includes(p)));
  assert.deepEqual(padsForSize(9).map((p) => p.id), KIT.map((p) => p.id), 'lane order is preserved');
});

test('padByMidi + laneSpan', () => {
  assert.equal(padByMidi(46).id, 'hihat'); assert.equal(padByMidi(99), null);
  assert.deepEqual(laneSpan([{ midi: 38 }, { midi: 36 }]), [2, KIT.findIndex((p) => p.id === 'kick')]);
  assert.deepEqual(laneSpan([]), [0, KIT.length - 1]);
});
