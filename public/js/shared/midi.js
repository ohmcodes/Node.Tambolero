// Minimal Standard MIDI File reader/writer for drums + conversion to Tambolero lesson JSON. No dependencies.
// Only General MIDI percussion (channel 10) is read; every other channel is ignored. Shared by the harvester and the in-app import.
import { normalizeMidi, limbOf, padByMidi } from './kit.js';
import { finalizeLesson } from './lesson.js';

export function parseMidi(buf) {
  const u = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const dv = new DataView(u.buffer, u.byteOffset, u.byteLength);
  let p = 0;
  const tag = () => { const s = String.fromCharCode(u[p], u[p + 1], u[p + 2], u[p + 3]); p += 4; return s; };
  if (tag() !== 'MThd') throw new Error('Not a MIDI file');
  const hlen = dv.getUint32(p); p += 4;
  const ntrks = dv.getUint16(p + 2); const division = dv.getUint16(p + 4); p += hlen;
  if (division & 0x8000) throw new Error('SMPTE timing unsupported');
  const tempos = []; const tracks = []; let timeSig = null;
  for (let t = 0; t < ntrks && p < u.length; t++) {
    if (tag() !== 'MTrk') break;
    const len = dv.getUint32(p); p += 4; const end = p + len;
    let tick = 0, run = 0; const hits = []; let name = '';
    const vlq = () => { let v = 0, b; do { b = u[p++]; v = (v << 7) | (b & 0x7f); } while (b & 0x80); return v; };
    while (p < end) {
      tick += vlq();
      let st = u[p];
      if (st & 0x80) { p++; if (st < 0xf0) run = st; } else st = run;
      if (st === 0xff) {
        const type = u[p++]; const l = vlq();
        if (type === 0x51 && l === 3) tempos.push({ tick, uspq: (u[p] << 16) | (u[p + 1] << 8) | u[p + 2] });
        if (type === 0x58 && l >= 2 && !timeSig) timeSig = [u[p], 2 ** u[p + 1]];
        if (type === 0x03) name = String.fromCharCode(...u.subarray(p, p + l));
        p += l;
      } else if (st === 0xf0 || st === 0xf7) { p += vlq(); }
      else {
        const hi = st & 0xf0, ch = st & 0x0f;
        const a = u[p++]; const b = hi === 0xc0 || hi === 0xd0 ? 0 : u[p++];
        if (ch === 9 && hi === 0x90 && b > 0) hits.push({ tick, midi: a, vel: b });
      }
    }
    p = end;
    if (hits.length) tracks.push({ name, notes: hits });
  }
  tempos.sort((a, b) => a.tick - b.tick);
  return { ppq: division, tempos, timeSig, tracks };
}

const q = (x) => Math.round(x * 96) / 96;

/** Difficulty from hit density (hits per second), simultaneous hits and how many different pads are used. */
export function classifyLevel({ hps, polyphony, pads }) {
  if (hps < 5.5 && polyphony < 1.8 && pads <= 4) return 'beginner';
  if (hps < 9 && polyphony < 2.3) return 'intermediate';
  return 'advanced';
}

/** Recompute level from a stored lesson (used by harvest:reclassify after tuning). */
export function levelOf(l) {
  const all = l.tracks.flatMap((t) => t.notes);
  if (!all.length) return 'beginner';
  const onsets = new Set(all.map((n) => n.t)).size;
  const pads = new Set(all.map((n) => padByMidi(n.midi)?.id)).size;
  const dur = Math.max(1, l.duration || Math.max(...all.map((n) => n.t + n.d)));
  return classifyLevel({ hps: (all.length / dur) * (l.bpm / 60), polyphony: all.length / onsets, pads });
}

/** parsed MIDI -> lesson. meta: {id,title,composer,genre,license,source,attribution,creator}. Returns null if unusable. */
export function midiToLesson(parsed, meta, { maxNotes = 5000 } = {}) {
  const uspq = parsed.tempos[0]?.uspq ?? 500000;
  const bpm = Math.round(Math.min(220, Math.max(30, 60000000 / uspq)));
  const seen = new Set(); const H = [], F = [];
  for (const tr of parsed.tracks) {
    for (const n of tr.notes) {
      const midi = normalizeMidi(n.midi); if (midi == null) continue;
      const t = q(n.tick / parsed.ppq); const key = `${t}|${midi}`;
      if (seen.has(key)) continue; seen.add(key);
      const hit = { t, d: 0.25, midi, ...(n.vel >= 110 ? { acc: 'a' } : n.vel <= 50 ? { acc: 'g' } : {}) };
      (limbOf(midi) === 'F' ? F : H).push(hit);
    }
  }
  const all = [...H, ...F];
  if (all.length < 4 || all.length > maxNotes) return null;
  const tracks = [];
  if (H.length) tracks.push({ limb: 'H', role: 'hands', notes: H });
  if (F.length) tracks.push({ limb: 'F', role: 'feet', notes: F });
  const f = finalizeLesson({ ...meta, bpm, timeSig: parsed.timeSig || [4, 4], tracks, level: 'beginner' });
  f.level = levelOf(f); f.addedAt = new Date().toISOString();
  return f;
}

/** Standard MIDI File (format 1) with every project track on channel 10. project: {bpm, timeSig?, tracks:[{name?, notes:[{t, midi, acc?}]}]}. Returns a Uint8Array. */
export function encodeDrumMidi(project) {
  const ppq = 480; const bytes = [];
  const vlq = (v) => { const o = [v & 0x7f]; while ((v >>= 7)) o.unshift((v & 0x7f) | 0x80); return o; };
  const u32 = (v) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
  const trk = (events) => {
    const d = []; let last = 0;
    for (const [tick, data] of events.sort((a, b) => a[0] - b[0] || (a[1][0] & 0xf0) - (b[1][0] & 0xf0))) { d.push(...vlq(tick - last), ...data); last = tick; }
    d.push(0, 0xff, 0x2f, 0); return [0x4d, 0x54, 0x72, 0x6b, ...u32(d.length), ...d];
  };
  const us = Math.round(60000000 / (project.bpm || 100)); const [num, den] = project.timeSig || [4, 4];
  const tracks = [trk([[0, [0xff, 0x51, 3, (us >> 16) & 255, (us >> 8) & 255, us & 255]], [0, [0xff, 0x58, 4, num, Math.log2(den), 24, 8]]])];
  const text = (s) => [...new TextEncoder().encode(String(s).slice(0, 60))];
  for (const t of project.tracks) {
    const ev = [[0, [0xff, 0x03, ...vlq(text(t.name || 'Drums').length), ...text(t.name || 'Drums')]]];
    for (const n of t.notes) {
      const midi = normalizeMidi(n.midi) ?? n.midi; if (!(midi >= 0 && midi < 128)) continue;
      const a = Math.round(n.t * ppq), vel = n.acc === 'a' ? 118 : n.acc === 'g' ? 45 : 90;
      ev.push([a, [0x99, midi, vel]], [a + Math.round(Math.min(Math.max(n.d || 0.25, 0.05), 0.25) * ppq), [0x89, midi, 0]]);
    }
    tracks.push(trk(ev));
  }
  bytes.push(0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, tracks.length, (ppq >> 8) & 255, ppq & 255);
  for (const t of tracks) bytes.push(...t);
  return new Uint8Array(bytes);
}

