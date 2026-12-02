import test from 'node:test';
import assert from 'node:assert/strict';
import { transcribe, guessBpm, notesToLesson } from '../public/js/shared/transcribe.js';
import { musicXmlToLesson } from '../public/js/shared/musicxml.js';

const sr = 22050;
let seed = 12345; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2147483648 - 1; };
// Synthetic drum voices: kick = low sine thump, snare = noise burst + body tone, hat = short high-passed noise.
function voice(kind) {
  const secs = kind === 'hat' ? 0.07 : kind === 'kick' ? 0.25 : 0.2; const x = new Float32Array(Math.floor(secs * sr)); let prev = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / sr, w = rnd();
    if (kind === 'kick') x[i] = 0.8 * Math.sin(2 * Math.PI * (55 + 40 * Math.exp(-t / 0.03)) * t) * Math.exp(-t / 0.07);
    else if (kind === 'snare') x[i] = (0.45 * w + 0.4 * Math.sin(2 * Math.PI * 190 * t)) * Math.exp(-t / 0.05);
    else { x[i] = 0.5 * (w - prev) * Math.exp(-t / 0.015); prev = w; }
  }
  return x;
}
function pattern(list, secs) { const x = new Float32Array(Math.floor(secs * sr)); for (const [t, kind] of list) { const v = voice(kind), o = Math.floor(t * sr); for (let i = 0; i < v.length && o + i < x.length; i++) x[o + i] += v[i]; } return x; }

test('transcribes kick, snare and hi-hat from synthetic audio (low / mid / high bands)', async () => {
  const list = [[0.3, 'kick'], [0.8, 'hat'], [1.3, 'snare'], [1.8, 'hat'], [2.3, 'kick'], [2.8, 'snare']];
  const hits = await transcribe(pattern(list, 3.6), sr);
  const want = [36, 42, 38, 42, 36, 38];
  assert.deepEqual(hits.map((h) => h.midi), want, JSON.stringify(hits.map((h) => [h.midi, +h.t.toFixed(2)])));
  hits.forEach((h, i) => assert.ok(Math.abs(h.t - list[i][0]) < 0.08, `hit ${i} at ${h.t}`));
});

test('silence gives no hits', async () => { assert.equal((await transcribe(new Float32Array(sr * 2), sr)).length, 0); });

test('guessBpm finds a steady grid and notesToLesson quantizes into hand / feet tracks', () => {
  const notes = Array.from({ length: 16 }, (_, i) => ({ t: i * 0.5, d: 0.1, midi: i % 4 === 0 ? 36 : 42 })); // 120 bpm quarters
  const bpm = guessBpm(notes); assert.ok(bpm === 120 || bpm === 60, String(bpm));
  const l = notesToLesson(notes, 120); assert.equal(l.noteCount, 16);
  assert.deepEqual(l.tracks.map((t) => t.limb), ['H', 'F']); assert.equal(l.tracks[0].notes[0].t, 1); assert.equal(l.tracks[1].notes[1].t, 4);
});

const DRUMS = `<?xml version="1.0"?><score-partwise><work><work-title>Test &amp; Groove</work-title></work><part-list><score-part id="P1"><part-name>Drums</part-name>
  <score-instrument id="P1-I36"><instrument-name>Bass Drum</instrument-name></score-instrument><score-instrument id="P1-I39"><instrument-name>Snare</instrument-name></score-instrument><score-instrument id="P1-I43"><instrument-name>Hi-hat</instrument-name></score-instrument>
  <midi-instrument id="P1-I36"><midi-channel>10</midi-channel><midi-unpitched>36</midi-unpitched></midi-instrument>
  <midi-instrument id="P1-I39"><midi-channel>10</midi-channel><midi-unpitched>39</midi-unpitched></midi-instrument>
  <midi-instrument id="P1-I43"><midi-channel>10</midi-channel><midi-unpitched>43</midi-unpitched></midi-instrument></score-part></part-list><part id="P1">
  <measure number="1"><attributes><divisions>2</divisions><time><beats>3</beats><beat-type>4</beat-type></time></attributes><direction><sound tempo="90"/></direction>
    <note><unpitched><display-step>G</display-step><display-octave>5</display-octave></unpitched><duration>1</duration><instrument id="P1-I43"/><notehead>x</notehead></note>
    <note><chord/><unpitched><display-step>F</display-step><display-octave>4</display-octave></unpitched><duration>1</duration><instrument id="P1-I36"/></note>
    <note><unpitched><display-step>G</display-step><display-octave>5</display-octave></unpitched><duration>1</duration><instrument id="P1-I43"/><notehead>circle-x</notehead></note>
    <note><rest/><duration>2</duration></note>
    <backup><duration>4</duration></backup>
    <note><unpitched><display-step>C</display-step><display-octave>5</display-octave></unpitched><duration>2</duration><instrument id="P1-I39"/><notations><articulations><accent/></articulations></notations></note></measure></part></score-partwise>`;

test('MusicXML import: percussion parts, instrument mapping, chords, backup, tempo, time signature', () => {
  const l = musicXmlToLesson(DRUMS);
  assert.equal(l.title, 'Test & Groove'); assert.equal(l.bpm, 90); assert.deepEqual(l.timeSig, [3, 4]); assert.equal(l.limbs, 'both');
  const H = l.tracks.find((t) => t.limb === 'H').notes, F = l.tracks.find((t) => t.limb === 'F').notes;
  assert.deepEqual(H.map((n) => [n.t, n.midi]), [[0, 38], [0, 42], [0.5, 46]]);
  assert.equal(H.find((n) => n.midi === 38).acc, 'a'); assert.deepEqual(F.map((n) => [n.t, n.midi]), [[0, 36]]);
  assert.throws(() => musicXmlToLesson('<score-partwise><part-list/><part id="P1"><measure number="1"><note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration></note></measure></part></score-partwise>'), /No drum hits/);
});

import { sniff, recognize, readMusicXml } from '../functions/omr.js';
import { fileURLToPath } from 'node:url';
const fake = fileURLToPath(new URL('./fixtures/fake-omr.mjs', import.meta.url));

test('OMR: sniffs file types by magic bytes', () => {
  assert.equal(sniff(Buffer.from('%PDF-1.7 xxxxxxxx')), 'pdf');
  assert.equal(sniff(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0, 0, 0])), 'png');
  assert.equal(sniff(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])), 'jpg');
  assert.equal(sniff(Buffer.from('MZ this is an exe......')), null);
});

test('OMR: runs the engine, unpacks .mxl to MusicXML, feeds the importer; rejects bad input', async () => {
  const args = (i, o) => [fake, '-output', o, i];
  const xml = await recognize(Buffer.from('%PDF-1.4 fake pdf bytes'), { cmd: process.execPath, args });
  const l = musicXmlToLesson(xml); assert.equal(l.tracks[0].notes[0].midi, 36);
  await assert.rejects(recognize(Buffer.from('not a sheet at all, sorry'), { cmd: process.execPath, args }), { status: 415 });
  await assert.rejects(recognize(Buffer.from('%PDF-1.4 x x x x x'), { cmd: 'C:/definitely/missing' }), { status: 501 });
  assert.equal(typeof readMusicXml, 'function');
});

import { mxlToXml } from '../public/js/shared/zip.js';
import AdmZip from 'adm-zip';
test('.mxl: unzips container.xml root file (deflate) in the browser reader', async () => {
  const z = new AdmZip(); z.addFile('META-INF/container.xml', Buffer.from('<container><rootfiles><rootfile full-path="s/score.xml"/></rootfiles></container>')); z.addFile('s/score.xml', Buffer.from(DRUMS)); z.addFile('other.xml', Buffer.from('<x/>'));
  const b = z.toBuffer(); const out = await mxlToXml(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  assert.equal(musicXmlToLesson(out).tracks[0].notes[0].midi, 38);
  await assert.rejects(mxlToXml(new TextEncoder().encode('not a zip at all, definitely not').buffer), /Not a zip/);
});
