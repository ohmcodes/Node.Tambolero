import { OnsetDetector, bandEnergies } from './detect.js';

/**
 * Microphone listener: device picker (USB-C / external / PC mic) and drum-hit onsets.
 * Rhythm-only by default: onBeat() fires on every hit; onHit(band, strength, t) also names the band (low / mid / high).
 */
export class Mic {
  constructor() {
    this.ctx = null; this.stream = null; this.analyser = null; this.raf = 0;
    this.sens = 0.5; // 0 (strict) .. 1 (sensitive)
    this.onHit = () => {}; this.onBeat = () => {}; this.onLevel = () => {};
    this.det = new OnsetDetector();
    this.bands = { low: 0, mid: 0, high: 0 }; // latest band power, for a level meter
    this.expectedFn = null; // () => Set<'low'|'mid'|'high'> of bands the lesson is waiting for (lowers their detection bar)
  }

  static async devices() {
    if (!navigator.mediaDevices?.enumerateDevices) return [];
    return (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput');
  }

  async start(deviceId) {
    this.stop();
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('The browser blocks the microphone on plain http://IP addresses. Open the https:// address instead (port ' + (Number(location.port) + 1) + ', accept the certificate warning once) or use localhost.');
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { deviceId: deviceId ? { exact: deviceId } : undefined, echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    await this.ctx.resume();
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 2048; // short window: drum hits need time resolution, not tonal detail
    this.analyser.smoothingTimeConstant = 0;
    this.ctx.createMediaStreamSource(this.stream).connect(this.analyser);
    this.db = new Float32Array(this.analyser.frequencyBinCount);
    this.td = new Float32Array(this.analyser.fftSize);
    this.det.reset();
    this.loop();
  }

  stop() {
    cancelAnimationFrame(this.raf);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.ctx?.close().catch(() => {});
    this.ctx = this.stream = this.analyser = null;
  }

  get running() { return !!this.analyser; }

  loop = () => {
    if (!this.analyser) return;
    const now = performance.now();
    this.analyser.getFloatFrequencyData(this.db);
    this.analyser.getFloatTimeDomainData(this.td);
    let s = 0; for (let i = 0; i < this.td.length; i++) s += this.td[i] * this.td[i];
    this.onLevel(Math.sqrt(s / this.td.length));
    this.bands = bandEnergies(this.db, this.ctx.sampleRate, this.analyser.fftSize);
    this.det.sens = this.sens;
    const hit = this.det.push(this.bands, now, this.expectedFn?.() || null);
    if (hit) { this.onHit(hit.band, hit.strength, now); this.onBeat(hit.band); }
    this.raf = requestAnimationFrame(this.loop);
  };
}
