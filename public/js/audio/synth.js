/** Built-in acoustic drum kit (WebAudio, no samples). SoundFont engines plug in via setEngine(). Works on a live or Offline context. */
import { normalizeMidi } from '../shared/kit.js';

/** Kit presets (the per-track "instrument" in the composer). */
export const INSTRUMENTS = { rock: 'Rock kit', jazz: 'Jazz kit', studio: 'Studio kit' };

// kick/snare/hat/tom/cym = tuning multipliers, kickDecay/decay = ring-out multipliers, snap = attack click, wire = snare rattle, gain = level.
const PRESETS = {
  rock: { kick: 1, kickDecay: 1, snap: 1, snare: 1, wire: 1, hat: 1, tom: 1, cym: 1, decay: 1, gain: 1 },
  jazz: { kick: 1.35, kickDecay: 0.7, snap: 0.5, snare: 1.15, wire: 0.7, hat: 1.15, tom: 1.25, cym: 1.1, decay: 1.25, gain: 0.9 },
  studio: { kick: 0.9, kickDecay: 0.85, snap: 1.3, snare: 0.95, wire: 1.2, hat: 0.95, tom: 0.9, cym: 0.95, decay: 0.7, gain: 1 },
};
// Hit frequencies of the three toms; other GM tom numbers fold onto these via normalizeMidi.
const TOM_HZ = { 50: 210, 47: 160, 45: 112 };
// Inharmonic partials of a cymbal / hi-hat (the classic six-square-wave metallic stack).
const METAL = [205.3, 304.4, 369.6, 522.7, 540, 800];

export class Synth {
  /** @param ctx optional existing context (OfflineAudioContext for exporting) */
  constructor(ctx = null) { this.ctx = ctx; this.offline = !!ctx; this.engine = null; this.volume = 0.8; this.out = null; this.preset = 'rock'; this.openHat = null; if (ctx) this.init(); }

  init() {
    if (this.master) return;
    this.ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    this.master = this.ctx.createGain(); this.master.gain.value = this.muted ? 0 : this.volume;
    const comp = this.ctx.createDynamicsCompressor();
    this.master.connect(comp).connect(this.ctx.destination);
    const n = Math.floor(this.ctx.sampleRate * 1.5); this.noise = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  }

  async resume() { this.init(); if (!this.offline && this.ctx.state !== 'running') await this.ctx.resume(); }
  setVolume(v) { this.volume = v; this.applyGain(); }
  /** Hard mute for 'hear only my own playing': silences every sound the app makes. */
  setMuted(m) { this.muted = !!m; this.applyGain(); }
  applyGain() { if (this.master) this.master.gain.value = this.muted ? 0 : this.volume; }
  setEngine(engine) { this.engine = engine; } // engine: {noteOn(midi, vel, dur, when, instrument)}
  /** Default kit sound: 'rock' | 'jazz' | 'studio'. */
  setPreset(name) { if (PRESETS[name]) this.preset = name; }

  /**
   * Hit one drum. midi = General MIDI drum number (see shared/kit.js), vel 0..1 (above ~0.9 = accent), when = seconds from now
   * (or from 0 on an offline context). dur is accepted for call compatibility and ignored: drums ring out on their own.
   * instrument = a preset name, or 'click' for the metronome (midi >= 90 = strong beat). A 6th argument `true` also means click.
   */
  noteOn(midi, vel = 0.8, dur = 0.2, when = 0, instrument = null, metro = false) {
    this.init();
    if (!this.offline && this.ctx.state !== 'running') this.ctx.resume();
    if (metro || instrument === 'click') return this.click(midi >= 90, when, vel);
    if (this.engine) return this.engine.noteOn(midi, vel, dur, when, instrument);
    const pad = normalizeMidi(midi); if (pad == null) return;
    const ctx = this.ctx; const t0 = (this.offline ? 0 : ctx.currentTime) + when;
    const p = PRESETS[instrument] || PRESETS[this.preset];
    const v = Math.max(0.05, Math.min(1, vel)); const lvl = (0.2 + 0.8 * v * v) * p.gain;
    const g = ctx.createGain(); g.gain.value = 1; g.connect(this.out || this.master);
    if (pad === 36) this.kick(g, t0, lvl, p);
    else if (pad === 38) this.snare(g, t0, lvl, p);
    else if (pad === 42) this.hat(g, t0, lvl, p, 'closed');
    else if (pad === 44) this.hat(g, t0, lvl, p, 'pedal');
    else if (pad === 46) this.hat(g, t0, lvl, p, 'open');
    else if (pad === 49) this.cymbal(g, t0, lvl, p, 'crash');
    else if (pad === 51) this.cymbal(g, t0, lvl, p, 'ride');
    else this.tom(g, t0, lvl, p, TOM_HZ[pad] || 150);
  }

  /** Metronome / count-in tick (not a drum): a short woodblock-like click. */
  click(strong = false, when = 0, vel = 0.5) {
    this.init(); const ctx = this.ctx; const t0 = (this.offline ? 0 : ctx.currentTime) + when;
    const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = strong ? 1800 : 1200;
    const e = ctx.createGain(); e.gain.setValueAtTime(0.0001, t0); e.gain.exponentialRampToValueAtTime(0.35 * vel + 0.05, t0 + 0.002); e.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.05);
    o.connect(e).connect(this.out || this.master); o.start(t0); o.stop(t0 + 0.06);
  }

  /** Drums have no hold: a pad press just triggers the hit. Kept so touch / PC-key callers can release uniformly. */
  hold(midi, vel = 0.85, instrument = null) {
    this.noteOn(midi, vel, 0.2, 0, instrument);
    return { release() {} };
  }

  // ---- voices -------------------------------------------------------------------------------------------------
  env(node, t0, peak, attack, decay) {
    node.gain.setValueAtTime(0.0001, t0); node.gain.linearRampToValueAtTime(peak, t0 + attack); node.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);
  }
  noiseSrc(t0, dur, type, freq, q = 0.7) {
    const s = this.ctx.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; s.connect(f);
    s.start(t0, Math.random() * 0.5); s.stop(t0 + dur); return f;
  }
  osc(type, f0, f1, t0, dur, to) {
    const o = this.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t0);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t0 + dur * 0.35);
    o.connect(to); o.start(t0); o.stop(t0 + dur + 0.05); return o;
  }

  kick(out, t0, lvl, p) {
    const body = this.ctx.createGain(); body.connect(out); const dec = 0.32 * p.kickDecay;
    this.env(body, t0, 0.95 * lvl, 0.002, dec);
    this.osc('sine', 150 * p.kick, 48 * p.kick, t0, dec, body);
    const click = this.ctx.createGain(); click.connect(out); this.env(click, t0, 0.35 * lvl * p.snap, 0.001, 0.025);
    this.noiseSrc(t0, 0.04, 'highpass', 2500).connect(click);
    this.osc('triangle', 220, 90, t0, 0.04, click);
  }

  snare(out, t0, lvl, p) {
    const dec = 0.2 * p.decay;
    const body = this.ctx.createGain(); body.connect(out); this.env(body, t0, 0.55 * lvl, 0.001, 0.12 * p.decay);
    this.osc('triangle', 190 * p.snare, 150 * p.snare, t0, 0.12, body);
    this.osc('sine', 330 * p.snare, 250 * p.snare, t0, 0.08, body);
    const wires = this.ctx.createGain(); wires.connect(out); this.env(wires, t0, 0.6 * lvl * p.wire, 0.001, dec);
    this.noiseSrc(t0, dec + 0.1, 'highpass', 1700 * p.snare).connect(wires);
    const crack = this.ctx.createGain(); crack.connect(out); this.env(crack, t0, 0.3 * lvl * p.snap, 0.0005, 0.03);
    this.noiseSrc(t0, 0.05, 'bandpass', 4500, 0.9).connect(crack);
  }

  tom(out, t0, lvl, p, hz) {
    const f = hz * p.tom; const dec = 0.45 * p.decay + 0.1;
    const body = this.ctx.createGain(); body.connect(out); this.env(body, t0, 0.85 * lvl, 0.002, dec);
    this.osc('sine', f * 1.5, f, t0, dec, body); this.osc('triangle', f * 2.3, f * 1.6, t0, dec * 0.3, body);
    const stick = this.ctx.createGain(); stick.connect(out); this.env(stick, t0, 0.25 * lvl * p.snap, 0.001, 0.02);
    this.noiseSrc(t0, 0.03, 'bandpass', 3000).connect(stick);
  }

  metal(to, t0, dur, mul = 1) {
    for (const f of METAL) { const o = this.ctx.createOscillator(); o.type = 'square'; o.frequency.value = f * mul; o.connect(to); o.start(t0); o.stop(t0 + dur); }
  }

  hat(out, t0, lvl, p, kind) {
    const dec = (kind === 'open' ? 0.55 : kind === 'pedal' ? 0.05 : 0.07) * p.decay; const dur = dec + 0.05;
    const env = this.ctx.createGain(); env.connect(out);
    this.env(env, t0, (kind === 'pedal' ? 0.28 : 0.4) * lvl, 0.001, dec);
    const hp = this.ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7000 * p.hat; hp.connect(env);
    const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 10000 * p.hat; bp.Q.value = 0.8; bp.connect(hp);
    this.metal(bp, t0, dur, p.hat * (kind === 'pedal' ? 0.8 : 1));
    this.noiseSrc(t0, dur, 'highpass', 8000).connect(hp);
    if (kind === 'open') { this.openHat = { env, t: t0 }; return; }
    // a closing hi-hat chokes a ringing open hat
    const o = this.openHat?.env.gain;
    if (o && this.openHat.t <= t0 && o.cancelAndHoldAtTime) { o.cancelAndHoldAtTime(t0); o.setTargetAtTime(0.0001, t0, 0.012); this.openHat = null; }
  }

  cymbal(out, t0, lvl, p, kind) {
    const crash = kind === 'crash'; const dec = (crash ? 1.9 : 1.1) * p.decay + 0.3;
    const env = this.ctx.createGain(); env.connect(out); this.env(env, t0, (crash ? 0.45 : 0.32) * lvl, crash ? 0.002 : 0.001, dec);
    const hp = this.ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = (crash ? 3200 : 5000) * p.cym; hp.connect(env);
    this.metal(hp, t0, dec + 0.1, (crash ? 0.7 : 1.05) * p.cym);
    this.noiseSrc(t0, dec + 0.1, 'highpass', crash ? 4500 : 7000).connect(hp);
    if (!crash) { // ride bell ping: a short tonal ring on top of the wash
      const bell = this.ctx.createGain(); bell.connect(out); this.env(bell, t0, 0.2 * lvl, 0.001, 0.5 * p.decay + 0.1);
      this.osc('sine', 760 * p.cym, 760 * p.cym, t0, 0.5 * p.decay + 0.1, bell);
    }
  }
}

const trackInstrument = (t) => t.instrument || null;

/** Scheduled playback of a lesson/project (preview). Honors per-track kit preset/volume/mute/solo. */
export function playLesson(synth, lesson, fromBeat = 0) {
  synth.init(); synth.resume();
  const ctx = synth.ctx; const bus = ctx.createGain(); bus.connect(synth.master);
  const bps = lesson.bpm / 60; const t0 = ctx.currentTime + 0.1;
  const prev = synth.out; synth.out = bus;
  scheduleTracks(synth, lesson, fromBeat, 0.1);
  synth.out = prev;
  return { ctx, t0, fromBeat, bps, stop() { bus.gain.cancelScheduledValues(0); bus.gain.setTargetAtTime(0, ctx.currentTime, 0.03); setTimeout(() => bus.disconnect(), 300); }, beat() { return fromBeat + (ctx.currentTime - t0) * bps; } };
}

export function scheduleTracks(synth, lesson, fromBeat = 0, lead = 0) {
  const bps = lesson.bpm / 60; const solo = lesson.tracks.some((t) => t.solo);
  for (const tr of lesson.tracks) {
    if (tr.mute || (solo && !tr.solo)) continue;
    const vol = tr.vol ?? 0.8;
    for (const n of tr.notes) {
      if (n.t < fromBeat - 1e-6) continue;
      const v = n.accent ? 1 : n.v ?? 0.75;
      synth.noteOn(n.midi, v * vol, 0.2, Math.max(0, (n.t - fromBeat) / bps) + lead, trackInstrument(tr));
    }
  }
}
