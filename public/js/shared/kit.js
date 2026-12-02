// The traditional acoustic drum kit: the single source of truth for pads, lanes, labels, limbs and PC keys.
// Shared by the browser and the server (pure ES module, no DOM). `midi` is a General MIDI percussion number
// (kick 36, snare 38, closed hat 42, pedal hat 44, open hat 46, floor tom 45, low tom 47, high tom 50, crash 49, ride 51).
// Lessons store these numbers in `notes[].midi` so MIDI import/export and validation keep working; user-facing text says "hits".

/** One entry per pad, in lane order (left -> right on the falling-hits stage). limb: 'H' = hands, 'F' = feet. */
export const KIT = [
  { id: 'crash', label: 'CR', name: 'Crash', midi: 49, limb: 'H', color: '#f5c542', key: 'q' },
  { id: 'hihat', label: 'HH', name: 'Hi-hat', midi: 42, limb: 'H', color: '#ffe14d', key: 'w', open: 46 },
  { id: 'snare', label: 'SN', name: 'Snare', midi: 38, limb: 'H', color: '#ff5d73', key: 'a' },
  { id: 'tom1', label: 'T1', name: 'High tom', midi: 50, limb: 'H', color: '#4cc9f0', key: 's' },
  { id: 'tom2', label: 'T2', name: 'Low tom', midi: 47, limb: 'H', color: '#4895ef', key: 'd' },
  { id: 'floor', label: 'FT', name: 'Floor tom', midi: 45, limb: 'H', color: '#7b6cff', key: 'f' },
  { id: 'ride', label: 'RD', name: 'Ride', midi: 51, limb: 'H', color: '#5ee6c4', key: 'e' },
  { id: 'kick', label: 'K', name: 'Kick', midi: 36, limb: 'F', color: '#ff9f43', key: ' ' },
  { id: 'pedal', label: 'HP', name: 'Hi-hat pedal', midi: 44, limb: 'F', color: '#c3a6ff', key: 'z' },
];

/** Kit sizes (the "key range" of the old app): which pads are shown. */
export const KIT_SIZES = {
  5: ['crash', 'hihat', 'snare', 'tom1', 'floor', 'kick'],
  7: ['crash', 'hihat', 'snare', 'tom1', 'tom2', 'floor', 'ride', 'kick'],
  9: KIT.map((p) => p.id),
};
export const DEFAULT_KIT_SIZE = 7;

const byId = new Map(KIT.map((p) => [p.id, p]));
const byMidi = new Map();
for (const p of KIT) byMidi.set(p.midi, p);
byMidi.set(46, byId.get('hihat')); // open hat plays on the hi-hat lane

// Other General MIDI percussion numbers fold onto the nearest pad so any drum MIDI file maps cleanly.
const GM_ALIAS = {
  35: 36, 36: 36, 37: 38, 38: 38, 39: 38, 40: 38,
  41: 45, 43: 45, 45: 45, 47: 47, 48: 50, 50: 50,
  42: 42, 44: 44, 46: 46,
  49: 49, 52: 49, 55: 49, 57: 49, 51: 51, 53: 51, 59: 51, 56: 51,
};

/** Map any GM percussion number to a pad midi (or null when it is not a drum sound we play). */
export function normalizeMidi(m) { return GM_ALIAS[m] ?? null; }
export function padById(id) { return byId.get(id) || null; }
export function padByMidi(m) { const n = normalizeMidi(m); return n == null ? null : byMidi.get(n) || null; }
export function laneOf(m) { const p = padByMidi(m); return p ? KIT.indexOf(p) : -1; }
export function limbOf(m) { const p = padByMidi(m); return p ? p.limb : 'H'; }
export function isCymbal(m) { return [49, 51, 42, 46, 44].includes(normalizeMidi(m)); }
export function isOpenHat(m) { return m === 46; }
export function padsForSize(size) { const ids = KIT_SIZES[size] || KIT_SIZES[DEFAULT_KIT_SIZE]; return KIT.filter((p) => ids.includes(p.id)); }
/** Lowest/highest lane index used by a list of notes (replaces minMidi/maxMidi range logic). */
export function laneSpan(notes) { let lo = 99, hi = -1; for (const n of notes) { const l = laneOf(n.midi); if (l < 0) continue; lo = Math.min(lo, l); hi = Math.max(hi, l); } return hi < 0 ? [0, KIT.length - 1] : [lo, hi]; }
/** PC key -> pad (lowercase key name). */
export function padByKey(k) { return KIT.find((p) => p.key === k) || null; }
