// Pure drum-hit detection, shared by the mic and the tests (no DOM, no audio context).
// Design (see docs/GUIDELINES.md): we do not recognise individual drums, we listen for TIMING. Every analysis frame is reduced to
// three band energies (low 40-150 Hz = kick, mid 150-2000 Hz = snare / toms, high 2-12 kHz = hats / cymbals). A hit is a sudden
// rise of that energy; the band that rose most names the hit. Rhythm-only checking just uses "a hit happened".
export const BANDS = { low: [40, 150], mid: [150, 2000], high: [2000, 12000] };
export const BAND_NAMES = ['low', 'mid', 'high'];

/**
 * Sum the power of an FFT magnitude spectrum (dB, as from AnalyserNode.getFloatFrequencyData) into the three bands.
 * @returns {{low:number, mid:number, high:number}} linear power per band
 */
export function bandEnergies(db, sampleRate, fftSize) {
  const binHz = sampleRate / fftSize; const out = { low: 0, mid: 0, high: 0 };
  for (const name of BAND_NAMES) {
    const [f0, f1] = BANDS[name]; const lo = Math.max(1, Math.floor(f0 / binHz)), hi = Math.min(db.length - 1, Math.ceil(f1 / binHz));
    let sum = 0; for (let i = lo; i <= hi; i++) sum += 10 ** (db[i] / 10);
    out[name] = sum;
  }
  return out;
}

/**
 * Name the band a hit belongs to from the energy that just appeared in each band (the rise, not the steady level).
 * Hats and cymbals are almost all high; a kick is almost all low; a snare or tom has a strong mid body, whatever noise rides on top.
 * @param {{low:number, mid:number, high:number}} rise
 * @returns {'low'|'mid'|'high'|null} null when there is no energy at all
 */
export function classifyBands(rise) {
  const total = rise.low + rise.mid + rise.high; if (!(total > 0)) return null;
  const fl = rise.low / total, fm = rise.mid / total, fh = rise.high / total;
  if (fh >= 0.6 && fm < 0.3) return 'high';
  if (fl >= 0.45) return 'low';
  return 'mid';
}

/** Stateful onset detector: feed one band-energy frame at a time, get a hit (or null) back. */
export class OnsetDetector {
  /** @param o {sens?:number 0..1 (higher = more sensitive), minGapMs?:number (same band), crossGapMs?:number (other band)} */
  constructor(o = {}) { this.sens = o.sens ?? 0.5; this.minGapMs = o.minGapMs ?? 90; this.crossGapMs = o.crossGapMs ?? 35; this.reset(); }

  reset() { this.prev = { low: 0, mid: 0, high: 0 }; this.avg = 1e-9; this.last = { low: -1e9, mid: -1e9, high: -1e9 }; this.frames = 0; }

  /**
   * @param e {low, mid, high} linear band power for this frame
   * @param now time of the frame in ms
   * @param expected optional Set of bands the lesson wants right now (they get a lower bar)
   * @returns {{band:string, strength:number, t:number}|null}
   */
  push(e, now, expected = null) {
    const total = e.low + e.mid + e.high;
    const rise = { low: Math.max(0, e.low - this.prev.low), mid: Math.max(0, e.mid - this.prev.mid), high: Math.max(0, e.high - this.prev.high) };
    const r = rise.low + rise.mid + rise.high;
    const ratio = 3 + (1 - this.sens) * 7; // a hit must beat the recent average by this factor
    const gate = 10 ** ((-60 - 25 * this.sens) / 10); // absolute floor so room noise never triggers
    const warm = this.frames++ >= 3;
    let hit = null;
    const band = warm && r > gate ? classifyBands(rise) : null;
    if (band) {
      const bar = expected?.has(band) ? 0.7 : 1;
      const sinceSame = now - this.last[band];
      const sinceAny = now - Math.max(this.last.low, this.last.mid, this.last.high);
      if (r > this.avg * ratio * bar && sinceSame >= this.minGapMs && sinceAny >= this.crossGapMs) {
        this.last[band] = now; hit = { band, strength: Math.min(1, Math.log10(1 + r / this.avg) / 3), t: now };
      }
    }
    this.avg = this.avg * 0.9 + Math.max(total, 1e-12) * 0.1;
    this.prev = { low: e.low, mid: e.mid, high: e.high };
    return hit;
  }
}

/**
 * Run the detector over a list of frames (each {low, mid, high} linear power). Handy for tests and offline analysis.
 * @param frames array of band-energy frames
 * @param opt {sens?, hopMs? (time between frames, default 10), minGapMs?, expected?}
 * @returns {{frame:number, band:string, strength:number, t:number}[]}
 */
export function detectOnsets(frames, opt = {}) {
  const hop = opt.hopMs ?? 10; const det = new OnsetDetector({ sens: opt.sens, minGapMs: opt.minGapMs, crossGapMs: opt.crossGapMs }); const out = [];
  frames.forEach((f, i) => { const h = det.push(f, i * hop, opt.expected); if (h) out.push({ frame: i, ...h }); });
  return out;
}
