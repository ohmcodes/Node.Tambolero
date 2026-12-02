// Pure lesson helpers shared by the browser (editor, importers) and the server (validation). No DOM, no Node APIs.
// A lesson is a drum groove: tracks hold hits {t, d, midi (General MIDI drum number), acc?: 'a'|'g', sticking?: 'R'|'L'}.
import { normalizeMidi, limbOf, laneSpan } from './kit.js';

export const GENRES = ['rock', 'pop', 'funk', 'blues', 'jazz', 'latin', 'reggae', 'metal', 'hiphop', 'rudiments', 'fills', 'kids', 'other'];
export const LEVELS = ['beginner', 'intermediate', 'advanced'];
export const SHARE_LICENSES = ['CC0', 'CC-BY 4.0', 'CC-BY-SA 4.0', 'Public Domain'];
export const LIMBS = ['both', 'hands', 'feet'];

export function blankLesson() {
  return {
    id: '', title: 'Untitled', composer: '', genre: 'other', level: 'beginner', bpm: 100, timeSig: [4, 4],
    limbs: 'both', tracks: [{ limb: 'H', role: 'hands', notes: [] }, { limb: 'F', role: 'feet', notes: [] }],
    license: 'CC0', source: 'Created in Tambolero', creator: '',
  };
}

const r3 = (x) => Math.round(x * 1000) / 1000;

/** 'both' | 'hands' | 'feet' from the pads a list of hits uses. */
export function limbsOf(notes) {
  const h = notes.some((n) => limbOf(n.midi) === 'H'), f = notes.some((n) => limbOf(n.midi) === 'F');
  return h && f ? 'both' : f ? 'feet' : 'hands';
}

/** Recompute derived metadata (lane span, duration, limbs) and normalize hits. Returns a new object. */
export function finalizeLesson(s) {
  const tracks = s.tracks.map((t) => ({
    ...t,
    notes: t.notes.map((n) => ({
      t: r3(n.t), d: r3(n.d), midi: normalizeMidi(n.midi) ?? n.midi,
      ...(n.acc === 'a' || n.acc === 'g' ? { acc: n.acc } : {}),
      ...(n.sticking === 'R' || n.sticking === 'L' ? { sticking: n.sticking } : {}),
    })).sort((a, b) => a.t - b.t || a.midi - b.midi),
  }));
  const all = tracks.flatMap((t) => t.notes);
  const [minLane, maxLane] = laneSpan(all);
  return {
    ...s, tracks, limbs: all.length ? limbsOf(all) : 'both', minLane, maxLane,
    duration: all.length ? r3(Math.max(...all.map((n) => n.t + n.d))) : 0,
    noteCount: all.length,
  };
}

/** Returns an error string, or null if the lesson is safe to store/share. */
export function validateLesson(s, { share = false } = {}) {
  if (!s || typeof s !== 'object') return 'Not a lesson';
  const str = (v, max) => typeof v === 'string' && v.length <= max;
  if (!str(s.title, 80) || !s.title.trim()) return 'Title is required (max 80 chars)';
  if (!str(s.composer || '', 80)) return 'Composer too long';
  if (!LEVELS.includes(s.level)) return 'Bad level';
  if (!(s.bpm >= 30 && s.bpm <= 240)) return 'BPM must be 30-240';
  if (typeof s.license !== 'string' || !s.license.trim() || s.license.length > 60) return 'A license is required';
  if (s.limbs != null && !LIMBS.includes(s.limbs)) return 'Bad limbs value';
  if (!Array.isArray(s.tracks) || s.tracks.length < 1 || s.tracks.length > 2) return 'Need 1-2 tracks (hands / feet)';
  let count = 0;
  for (const t of s.tracks) {
    if (t.limb !== 'H' && t.limb !== 'F') return 'Bad limb';
    if (!Array.isArray(t.notes)) return 'Bad hits';
    for (const n of t.notes) {
      count++;
      if (!Number.isInteger(n.midi) || normalizeMidi(n.midi) == null) return 'Hit is not a drum pad';
      if (!(n.t >= 0 && n.t <= 4000) || !(n.d >= 0.03 && n.d <= 64)) return 'Bad hit timing';
      if (n.sticking != null && n.sticking !== 'R' && n.sticking !== 'L') return 'Bad sticking';
    }
  }
  if (count < 1) return 'Add at least one hit';
  if (count > 8000) return 'Too many hits (max 8000)';
  if (share && !SHARE_LICENSES.includes(s.license)) return 'Pick a sharing license';
  return null;
}

/** Duration in beats -> nearest printable value [beats, dots]. */
export const NOTE_VALUES = [4, 3, 2, 1.5, 1, 0.75, 0.5, 0.25];
export function nearestValue(d) {
  let best = NOTE_VALUES[0]; let diff = 1e9;
  for (const v of NOTE_VALUES) { const e = Math.abs(v - d / 0.98); if (e < diff) { diff = e; best = v; } }
  return best;
}

/** Copy of a lesson/project for the synth: accents play loud, ghost notes soft (the synth reads `accent` and `v`). */
export function playable(l) {
  return { ...l, tracks: l.tracks.map((t) => ({ ...t, notes: t.notes.map((n) => (n.acc === 'a' ? { ...n, accent: true } : n.acc === 'g' ? { ...n, v: 0.3 } : n)) })) };
}
