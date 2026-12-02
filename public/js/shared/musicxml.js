// Dependency-free MusicXML (.musicxml / .xml, uncompressed) -> drum lesson. Runs in browser and Node.
// Reads percussion parts: <unpitched> notes (or notes on a percussion-clef staff), mapped to the kit through
// <midi-unpitched> / <instrument> ids, then instrument names, then the staff position and notehead.
// Handles: durations via <divisions>, chords, rests, <backup>/<forward>, tempo, time signature, accents (ghost notes by <notehead>parentheses).
// Not handled: compressed .mxl (see zip.js), repeats, grace notes (skipped), tuplet brackets (durations already include them).
import { finalizeLesson } from './lesson.js';
import { normalizeMidi, limbOf } from './kit.js';

/** Tiny XML tree parser: {tag, attrs, children[], text}. Good enough for well-formed MusicXML. */
export function parseXml(src) {
  src = src.replace(/<\?[\s\S]*?\?>|<!--[\s\S]*?-->|<!DOCTYPE[^>]*>/g, '');
  const root = { tag: '#root', attrs: {}, children: [], text: '' }; const stack = [root];
  const re = /<(\/?)([\w:.-]+)([^>]*?)(\/?)>|([^<]+)/g; let m;
  while ((m = re.exec(src))) {
    if (m[5] !== undefined) { stack[stack.length - 1].text += m[5]; continue; }
    const [, close, tag, attrStr, self] = m;
    if (close) { stack.pop(); continue; }
    const attrs = {}; for (const a of attrStr.matchAll(/([\w:.-]+)\s*=\s*"([^"]*)"/g)) attrs[a[1]] = a[2];
    const node = { tag, attrs, children: [], text: '' }; stack[stack.length - 1].children.push(node);
    if (!self) stack.push(node);
  }
  return root;
}
const kids = (n, tag) => n.children.filter((c) => c.tag === tag);
const kid = (n, tag) => n.children.find((c) => c.tag === tag);
const txt = (n, tag) => kid(n, tag)?.text.trim();
const decode = (s) => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

/** Instrument name -> General MIDI drum number (null when unknown). */
export function midiFromName(name) {
  const n = String(name || '').toLowerCase();
  if (/pedal/.test(n) && /hat/.test(n)) return 44;
  if (/open/.test(n) && /hat|hh/.test(n)) return 46;
  if (/hi.?hat|hh|hat/.test(n)) return 42;
  if (/kick|bass drum|bd\b/.test(n)) return 36;
  if (/snare|rim|side stick|clap/.test(n)) return 38;
  if (/crash|splash|china/.test(n)) return 49;
  if (/ride|bell/.test(n)) return 51;
  if (/floor|low tom|tom 3|tom 4/.test(n)) return 45;
  if (/mid tom|tom 2|low-mid/.test(n)) return 47;
  if (/tom/.test(n)) return 50;
  return null;
}

// Standard percussion staff position (display-step + display-octave) -> GM drum number.
const POSITION = { F4: 36, A4: 45, C5: 38, D5: 47, E5: 50, F5: 51, G5: 42, A5: 49, D4: 44 };

export function musicXmlToLesson(xml, meta = {}) {
  const root = parseXml(xml); const score = kid(root, 'score-partwise');
  if (!score) throw new Error('Only score-partwise MusicXML is supported');
  const title = decode(txt(kid(score, 'work') || { children: [] }, 'work-title') || txt(score, 'movement-title') || meta.title || 'Imported score');
  const composer = decode(kids(kid(score, 'identification') || { children: [] }, 'creator').find((c) => c.attrs.type === 'composer')?.text.trim() || meta.composer || '');
  const insts = new Map(); // instrument id -> {midi, name}
  for (const sp of kids(kid(score, 'part-list') || { children: [] }, 'score-part')) {
    for (const si of kids(sp, 'score-instrument')) insts.set(si.attrs.id, { name: txt(si, 'instrument-name') });
    for (const mi of kids(sp, 'midi-instrument')) { const u = +txt(mi, 'midi-unpitched'); if (u) insts.set(mi.attrs.id, { ...(insts.get(mi.attrs.id) || {}), midi: u - 1 }); }
  }
  const parts = kids(score, 'part'); let bpm = 0; let timeSig = null; const raw = [];
  for (const part of parts) {
    let divisions = 1, t = 0, lastStart = 0, percClef = false; // t in quarter-note beats
    for (const measure of kids(part, 'measure')) {
      let maxT = t;
      for (const el of measure.children) {
        if (el.tag === 'attributes') {
          const d = txt(el, 'divisions'); if (d) divisions = +d;
          if (kids(el, 'clef').some((c) => txt(c, 'sign') === 'percussion')) percClef = true;
          const ts = kid(el, 'time'); if (ts && !timeSig && +txt(ts, 'beats') > 0) timeSig = [+txt(ts, 'beats'), +txt(ts, 'beat-type') || 4];
        }
        else if (el.tag === 'direction') { const s = kid(el, 'sound'); if (s?.attrs.tempo && !bpm) bpm = Math.round(+s.attrs.tempo); }
        else if (el.tag === 'sound' && el.attrs.tempo && !bpm) bpm = Math.round(+el.attrs.tempo);
        else if (el.tag === 'backup') t -= +txt(el, 'duration') / divisions;
        else if (el.tag === 'forward') t += +txt(el, 'duration') / divisions;
        else if (el.tag === 'note') {
          const dur = (+txt(el, 'duration') || 0) / divisions; const chord = !!kid(el, 'chord');
          const start = chord ? lastStart : t;
          const hit = !kid(el, 'rest') && !kid(el, 'grace') ? noteToHit(el, insts, percClef) : null;
          if (hit) raw.push({ t: Math.max(0, start), ...hit });
          if (!chord) { lastStart = t; t += dur; }
        }
        maxT = Math.max(maxT, t);
      }
      t = Math.max(maxT, t);
    }
  }
  if (!raw.length) throw new Error('No drum hits found (this importer reads percussion parts)');
  const seen = new Set(); const H = [], F = [];
  for (const h of raw) {
    const key = `${Math.round(h.t * 96)}|${h.midi}`; if (seen.has(key)) continue; seen.add(key);
    (limbOf(h.midi) === 'F' ? F : H).push({ t: h.t, d: 0.25, midi: h.midi, ...(h.acc ? { acc: h.acc } : {}) });
  }
  const tracks = []; if (H.length) tracks.push({ limb: 'H', role: 'hands', notes: H }); if (F.length) tracks.push({ limb: 'F', role: 'feet', notes: F });
  return finalizeLesson({
    id: '', title, composer, genre: 'other', level: 'intermediate', bpm: Math.min(240, Math.max(30, bpm || 100)), timeSig: timeSig || [4, 4],
    tracks, license: meta.license || 'See source', source: meta.source || 'Imported MusicXML', creator: meta.creator || '',
  });
}

/** One MusicXML <note> -> {midi, acc?} or null when it is not a drum hit we can place on the kit. */
function noteToHit(el, insts, percClef) {
  const un = kid(el, 'unpitched'), pitch = kid(el, 'pitch');
  if (!un && !(pitch && percClef)) return null;
  const pos = un ? `${txt(un, 'display-step')}${txt(un, 'display-octave')}` : `${txt(pitch, 'step')}${txt(pitch, 'octave')}`;
  const inst = insts.get(kid(el, 'instrument')?.attrs.id);
  const head = txt(el, 'notehead') || ''; const ghost = kid(el, 'notehead')?.attrs.parentheses === 'yes';
  const notations = kid(el, 'notations') || { children: [] };
  let midi = inst?.midi != null ? normalizeMidi(inst.midi) : null;
  if (midi == null && inst?.name) midi = normalizeMidi(midiFromName(inst.name));
  if (midi == null) midi = normalizeMidi(POSITION[pos] ?? null);
  if (midi == null) return null;
  if (midi === 42 && (head === 'circle-x' || kid(kid(notations, 'technique') || { children: [] }, 'open'))) midi = 46;
  const art = kid(notations, 'articulations');
  const acc = art && (kid(art, 'accent') || kid(art, 'strong-accent')) ? 'a' : ghost ? 'g' : undefined;
  return { midi, ...(acc ? { acc } : {}) };
}
