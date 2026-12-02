import { assignSticking } from './sticking.js';
import { laneOf, padByMidi } from '../shared/kit.js';

/**
 * Lesson clock + judging. Modes: 'wait' (clock stops until the required hits are played) and 'follow' (play-along).
 * Judging is timing only (Perfect / Good / Bad / Missed). settings.check decides what counts as "a hit":
 *   'rhythm' (default) any sound at the right time counts, 'pad' the struck pad must be the right one (touch / PC keys),
 *   'band' a mic hit must land in the right frequency band (low = kick, mid = snare / toms, high = hats / cymbals).
 */
export const GRADES = { perfect: 100, good: 60, bad: 20 };
const BAND_OF = { kick: 'low', pedal: 'low', snare: 'mid', tom1: 'mid', tom2: 'mid', floor: 'mid', hihat: 'high', crash: 'high', ride: 'high' };
export const bandOf = (midi) => BAND_OF[padByMidi(midi)?.id] || 'mid';

export class Player {
  constructor(synth) {
    this.synth = synth;
    this.settings = { speed: 1, mode: 'wait', limbs: 'both', backing: true, check: 'rhythm', lookahead: 4 };
    this.sheet = null; this.events = []; this.loop = null; this.demo = false; // loop = {a,b} in beats; demo = whole sheet plays itself, no judging
    this.onGrade = () => {}; this.onFinish = () => {}; this.onKey = () => {}; this.onBeat = () => {}; this.lastBeat = -99;
    this.reset();
  }

  reset() {
    this.pos = -2; this.running = false; this.finished = false; this.waiting = false;
    this.heard = new Map(); this.heardBand = new Map(); this.lastAny = 0; this.waitStart = 0;
    this.stats = { perfect: 0, good: 0, bad: 0, missed: 0, wrong: 0, score: 0, combo: 0, maxCombo: 0 };
    for (const e of this.events) { e.state = 'pending'; e.grade = null; }
  }

  load(sheet) {
    this.sheet = sheet;
    this.events = sheet.tracks.flatMap((tr) => tr.notes.map((n) => ({ ...n, limb: tr.limb || (padByMidi(n.midi)?.limb ?? 'H'), state: 'pending', grade: null })))
      .sort((a, b) => a.t - b.t || laneOf(a.midi) - laneOf(b.midi));
    assignSticking(this.events, { pattern: typeof sheet.sticking === 'string' ? sheet.sticking : undefined });
    this.applySettings({});
    this.reset();
  }

  /** Settings apply live. limbs: 'both' | 'hands' | 'feet' (the limbs you play; the rest sound as backing). */
  applySettings(patch) {
    Object.assign(this.settings, patch);
    const l = this.settings.limbs;
    for (const e of this.events) e.req = l === 'both' || (l === 'hands' ? e.limb === 'H' : e.limb === 'F');
    // Switching limbs mid-song: hits of the limb you now have to play that were already auto-played as backing
    // (at the hit line, or just inside the follow-mode timing window) become playable again instead of being skipped.
    if (this.sheet && this.events.length) {
      const margin = this.settings.mode === 'follow' ? 0.4 * (this.sheet.bpm / 60) * this.settings.speed : 0;
      for (const e of this.events) if (e.state === 'auto' && e.req && e.t >= this.pos - margin - 1e-6) { e.state = 'pending'; e.grade = null; }
      this.waiting = false; // re-evaluated on the next frame
    }
  }

  get total() { return this.events.filter((e) => e.req).length; }
  get accuracy() {
    const s = this.stats; const t = this.total || 1;
    return (s.perfect + s.good * 0.7 + s.bad * 0.3) / t;
  }
  get stars() { const a = this.accuracy; return a >= 0.95 ? 5 : a >= 0.85 ? 4 : a >= 0.7 ? 3 : a >= 0.5 ? 2 : a > 0 ? 1 : 0; }
  get bps() { return (this.sheet.bpm / 60) * this.settings.speed; }

  /** Set (or clear with null) the practice loop, in beats. */
  setLoop(a, b) { this.loop = a != null && b != null && b - a >= 1 ? { a, b } : null; }
  start() { if (this.finished) { this.reset(); } this.running = true; this.synth?.resume(); }
  pause() { this.running = false; }
  restart() { this.reset(); this.running = true; }

  update(dt) {
    if (!this.running || !this.sheet) return;
    const adv = dt * this.bps; const before = this.pos;
    const wait = this.settings.mode === 'wait' && !this.demo;
    if (this.demo) { this.pos += adv; this.autoplay(); }
    else if (wait) {
      const next = this.events.find((e) => e.req && e.state === 'pending');
      if (next && this.pos + adv >= next.t) {
        this.pos = next.t;
        if (!this.waiting) { this.waiting = true; this.waitStart = performance.now(); }
        this.autoplay();
        this.checkWait(next.t);
      } else { this.waiting = false; this.pos += adv; this.autoplay(); }
    } else {
      this.pos += adv; this.autoplay();
      const win = 0.4 * this.bps;
      for (const e of this.events) {
        if (e.req && e.state === 'pending' && this.pos - e.t > win) this.grade(e, 'missed');
      }
    }
    if (this.loop && this.pos >= this.loop.b) { // A-B loop: jump back and make the section playable again
      this.pos = this.loop.a; this.waiting = false; this.lastBeat = -99;
      for (const e of this.events) if (e.t >= this.loop.a && e.t < this.loop.b) { e.state = 'pending'; e.grade = null; }
    }
    if (Math.floor(this.pos) > Math.floor(before) && this.pos !== before) this.onBeat(Math.floor(this.pos), Math.floor(this.pos) % (this.sheet.timeSig?.[0] || 4) === 0); // metronome tick on each beat that actually advanced
    if (this.pos > this.sheet.duration + 1) { this.running = false; this.finished = true; this.onFinish(this); }
  }

  // Hits you are not asked to play (other limb / backing) sound by themselves; required ones are the player's job.
  autoplay() {
    for (const e of this.events) {
      if (e.t > this.pos) break;
      if (e.state !== 'pending') continue;
      if (!e.req || this.demo) {
        e.state = 'auto';
        if (this.settings.backing || this.demo) this.synth?.noteOn(e.midi, this.demo ? 0.8 : 0.6, e.d / this.bps);
        this.onKey(e.midi, 'auto');
      }
    }
  }

  grade(e, g) {
    e.state = g === 'missed' ? 'missed' : 'hit'; e.grade = g;
    const s = this.stats; s[g]++;
    if (g === 'missed' || g === 'bad') s.combo = 0; else s.combo++;
    if (g !== 'missed') s.score += Math.round(GRADES[g] * (1 + Math.floor(s.combo / 10) * 0.1));
    s.maxCombo = Math.max(s.maxCombo, s.combo);
    this.onGrade(e, g);
  }

  /**
   * A hit from the mic, a pad tap or a PC key.
   * @param midi pad (General MIDI drum number) when known, otherwise null (mic hit)
   * @param source 'mic' | 'held' | 'touch' | 'keys' ...
   * @param band mic only: 'low' | 'mid' | 'high' from the 3-band classifier
   */
  noteOn(midi, source = 'mic', band = null) {
    if (!this.sheet || this.demo) return;
    const now = performance.now();
    const lane = midi != null ? laneOf(midi) : -1;
    if (midi != null) { this.heard.set(lane, now); if (source !== 'mic' && source !== 'held') this.synth?.noteOn(midi, 0.8, 0.2); this.onKey(midi, source); }
    if (band) this.heardBand.set(band, now);
    this.lastAny = now;
    if (!this.running) return;
    if (this.settings.mode === 'wait') { if (this.waiting) this.checkWait(this.pos); return; }
    // follow mode: match the nearest pending required hit in time
    let best = null; let bestDt = 1e9;
    for (const e of this.events) {
      if (!e.req || e.state !== 'pending' || !this.accepts(e, lane, band)) continue;
      const dt = Math.abs(this.pos - e.t) / this.bps;
      if (dt < bestDt) { best = e; bestDt = dt; }
    }
    if (best && bestDt <= 0.4) this.grade(best, bestDt <= 0.1 ? 'perfect' : bestDt <= 0.22 ? 'good' : 'bad');
    else if (midi != null) this.stats.wrong++;
  }

  /** Does an input (pad lane and/or mic band) count for this hit under the current check mode? */
  accepts(e, lane, band) {
    const c = this.settings.check;
    if (c === 'pad' && lane >= 0) return laneOf(e.midi) === lane;
    if (c === 'band' && band) return bandOf(e.midi) === band;
    return true;
  }

  /** Mic bands the lesson wants right now (wait: the current group; follow: inside the timing window). The mic lowers its bar for these. */
  expectedNow() {
    if (!this.running || this.demo || !this.sheet) return null;
    const lo = this.pos - 0.5 * this.bps, hi = this.pos + 0.5 * this.bps; const s = new Set();
    for (const e of this.events) { if (e.t > hi) break; if (e.req && e.state === 'pending' && e.t >= lo) s.add(bandOf(e.midi)); }
    return s;
  }

  checkWait(t) {
    const group = this.events.filter((e) => e.req && e.state === 'pending' && Math.abs(e.t - t) < 0.02);
    if (!group.length) return;
    const since = this.waitStart - 700; // two limbs rarely land together and onset detection lags a little
    const c = this.settings.check;
    const heardAt = (e) => (c === 'pad' ? this.heard.get(laneOf(e.midi)) : c === 'band' ? this.heardBand.get(bandOf(e.midi)) ?? this.heard.get(laneOf(e.midi)) : this.lastAny) ?? 0;
    const heardN = group.filter((e) => heardAt(e) >= since).length;
    const ok = c === 'rhythm' ? this.lastAny >= since : heardN === group.length || (group.length >= 4 && heardN >= group.length - 1 && performance.now() - this.waitStart > 1500);
    if (!ok) return;
    const lat = performance.now() - this.waitStart;
    const g = lat < 1500 ? 'perfect' : lat < 4000 ? 'good' : 'bad';
    for (const e of group) this.grade(e, g);
    this.waiting = false;
  }
}
