// Automatic sticking: R / L for every hand hit, 'F' for foot hits (kick, hi-hat pedal; the stage does not draw the F).
// Sheets rarely carry sticking, so it is computed. A hit's own `sticking` ('R' or 'L') always wins and later hits keep
// alternating from it. Rules for the rest (see docs/GUIDELINES.md):
//   - hits that sound together (a crash with the kick-side snare, a flam) go to both hands: ride / hi-hat / crash = R, drums = L
//   - a phrase (gaps <= 2 beats) that mixes timekeeping (hi-hat / ride) with drums is played "lead hand": cymbals R, drums L
//   - everything else alternates R L R L (single strokes)
//   - { pattern: 'RLRRLRLL' } cycles an explicit pattern (paradiddle, doubles ...) over the single hand hits instead
import { padByMidi, limbOf } from '../shared/kit.js';

export const STICKING_PATTERNS = { single: 'RL', double: 'RRLL', paradiddle: 'RLRRLRLL', triplet: 'RLRLRL' };
const TIMEKEEPING = new Set(['hihat', 'ride']);
const CYMBALS = new Set(['hihat', 'ride', 'crash']);
const opposite = (h) => (h === 'R' ? 'L' : 'R');
const isLimb = (e) => (e.limb || limbOf(e.midi)) === 'F' ? 'F' : 'H';
const padId = (e) => padByMidi(e.midi)?.id;

/** Sets `sticking` ('R' | 'L' | 'F') on every event of {t, midi, limb?, sticking?}. Returns the events. */
export function assignSticking(events, opts = {}) {
  const pattern = typeof opts.pattern === 'string' && /^[RL]+$/.test(opts.pattern) ? opts.pattern : null;
  for (const e of events) if (e.stickingAuto) { e.sticking = undefined; e.stickingAuto = false; }
  const hands = events.filter((e) => isLimb(e) === 'H').sort((a, b) => a.t - b.t);
  for (const e of events) if (isLimb(e) === 'F') { e.sticking = 'F'; e.stickingAuto = false; }
  const groups = [];
  for (const e of hands) {
    const g = groups[groups.length - 1];
    if (g && Math.abs(g.t - e.t) < 0.02) g.evs.push(e); else groups.push({ t: e.t, evs: [e] });
  }
  const phrases = [];
  for (const g of groups) {
    const ph = phrases[phrases.length - 1];
    if (ph && g.t - ph[ph.length - 1].t <= 2) ph.push(g); else phrases.push([g]);
  }
  let last = 'L'; let pi = 0;
  const set = (e, h) => { if (!e.sticking) { e.sticking = h; e.stickingAuto = true; } };
  for (const ph of phrases) {
    const ids = ph.flatMap((g) => g.evs.map(padId));
    const keep = ids.filter((id) => TIMEKEEPING.has(id)).length;
    const lead = !pattern && keep > 0 && keep < ids.length && keep / ids.length >= 0.4;
    for (const g of ph) {
      if (g.evs.length > 1) {
        const ordered = g.evs.slice().sort((a, b) => (CYMBALS.has(padId(b)) ? 1 : 0) - (CYMBALS.has(padId(a)) ? 1 : 0));
        ordered.forEach((e, k) => set(e, k % 2 === 0 ? 'R' : 'L'));
      } else {
        const e = g.evs[0];
        let h;
        if (e.sticking === 'R' || e.sticking === 'L') h = e.sticking;
        else if (pattern) h = pattern[pi++ % pattern.length];
        else if (lead) h = CYMBALS.has(padId(e)) ? 'R' : 'L';
        else h = opposite(last);
        set(e, h);
      }
      const used = g.evs[g.evs.length - 1].sticking;
      last = used === 'R' || used === 'L' ? used : last;
    }
  }
  return events;
}
