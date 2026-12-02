// Live recording into a pattern track, shared by Create and Compose.
// Two modes: 'mic' = hit a REAL drum (or a practice pad) near the microphone (hits and their band come from the onset detector:
//                    low = kick, mid = snare, high = hi-hat),
//            'keys' = hit the pads (PC keys or touch; callers forward their pad events to hit() or noteOn / noteOff).
// A 4-beat count-in with clicks starts it; hits are quantized to the grid snap.
import { Mic } from '../mic/mic.js';

const BAND_PAD = { low: 36, mid: 38, high: 42 };

export class Recorder {
  /** @param o {synth, getBpm(), getSnap(), getTrack() -> {notes:[]}, onFrame(beat, counting), onChange(), onState(active)} */
  constructor(o) { this.o = o; this.state = null; }
  get active() { return !!this.state; }
  get mode() { return this.state?.mode ?? null; }
  get capturing() { return !!this.state && !this.state.counting; }

  async start(mode) {
    if (this.state) return;
    const { synth } = this.o; const bpm = this.o.getBpm(); const beatMs = 60000 / bpm; const open = new Map(); const track = this.o.getTrack();
    const st = { mode, open, track, counting: true, t0: performance.now() + beatMs * 4, raf: 0, mic: null };
    this.state = st;
    if (mode === 'mic') {
      try { st.mic = new Mic(); st.mic.sens = 0.6; st.mic.onHit = (band) => this.hit(BAND_PAD[band] ?? 38); await st.mic.start(); }
      catch (e) { st.mic?.stop(); this.state = null; throw e; }
      st.t0 = performance.now() + beatMs * 4; // restart the clock after the permission prompt
    }
    for (let i = 0; i < 4; i++) setTimeout(() => this.state === st && synth.click(i === 0, 0, 0.6), i * beatMs);
    const loop = () => { if (this.state !== st) return; const b = this.beat(); st.counting = b < 0; this.o.onFrame?.(b, st.counting); st.raf = requestAnimationFrame(loop); };
    this.o.onState?.(true); loop();
  }

  beat() { return this.state ? ((performance.now() - this.state.t0) / 60000) * this.o.getBpm() : 0; }

  /** Record one hit of pad `m` (General MIDI drum number) right now. */
  hit(m) { const s = this.state; if (!s || s.counting) return; this.#push(s.track, m, this.beat()); this.o.onChange?.(); }
  /** Pad pressed / released (for callers that track both): the hit is written on press, release is a no-op. */
  noteOn(m) { this.hit(m); }
  noteOff() {}

  #push(track, m, start) {
    const snap = this.o.getSnap(); const t = Math.max(0, Math.round(start / snap) * snap);
    if (track.notes.some((n) => n.midi === m && Math.abs(n.t - t) < 1e-6)) return;
    track.notes.push({ t, d: snap, midi: m });
  }

  stop() {
    const s = this.state; if (!s) return 0;
    cancelAnimationFrame(s.raf); s.mic?.stop(); this.state = null; this.o.onState?.(false); this.o.onChange?.();
    return s.track.notes.length;
  }
}
