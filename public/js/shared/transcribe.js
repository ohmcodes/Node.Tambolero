// Audio -> drum hits: a dependency-free, offline "beta" transcriber for clean acoustic-kit recordings.
// Method: short-time FFT -> spectral flux in three bands (low = kick, mid = snare / toms, high = hats / cymbals) -> peak picking per band
// -> each onset is labelled from the band energies after it (noise in the high band = snare wires, ring length = hat / crash).
// Heuristic: busy mixes, bleed and very fast fills need cleanup in the editor. Self-contained on purpose (no mic/ imports).
import { finalizeLesson } from './lesson.js';
import { levelOf } from './midi.js';
import { limbOf } from './kit.js';

/** In-place radix-2 FFT. */
export function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
      }
    }
  }
}

const BANDS = { low: [30, 160], mid: [160, 3000], high: [5000, 14000] };
const FLUX_FLOOR = 0.12; // minimum average log-magnitude jump per bin that counts as a hit

/** Local peaks of a flux series: above an adaptive threshold and the biggest within +-gap frames. */
function pickPeaks(flux, gap, sens) {
  const n = flux.length; let g = 0; for (let i = 0; i < n; i++) g = Math.max(g, flux[i]);
  if (g < FLUX_FLOOR / sens) return [];
  const pre = new Float64Array(n + 1); for (let i = 0; i < n; i++) pre[i + 1] = pre[i] + flux[i];
  const W = 20, out = [];
  for (let f = 1; f < n - 1; f++) {
    const v = flux[f]; if (v < flux[f - 1] || v < flux[f + 1]) continue;
    const a = Math.max(0, f - W), b = Math.min(n, f + W + 1); const mean = (pre[b] - pre[a]) / (b - a);
    if (v < Math.max(FLUX_FLOOR / sens, (0.18 * g) / sens, 1.8 * mean)) continue;
    let top = true; for (let k = Math.max(0, f - gap); k <= Math.min(n - 1, f + gap); k++) if (flux[k] > v || (flux[k] === v && k < f)) { top = false; break; }
    if (top) out.push({ f, v });
  }
  return out;
}

/** Mono samples (Float32Array) -> [{t, d, midi, s}] in seconds (s = relative strength). Async + yields so the UI stays alive. */
export async function transcribe(x, sr, o = {}) {
  const sens = Math.max(0.2, o.sens ?? 1);
  let N = 512; while (N < sr * 0.04) N <<= 1;
  const hop = Math.max(64, Math.round(sr * 0.008)), half = N / 2;
  const frames = Math.floor((x.length - N) / hop) + 1; if (frames < 3) return [];
  const range = (b) => [Math.max(1, Math.ceil((BANDS[b][0] * N) / sr)), Math.min(half - 1, Math.floor((BANDS[b][1] * N) / sr))];
  const R = { low: range('low'), mid: range('mid'), high: range('high') };
  const win = new Float32Array(N); for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1));
  const re = new Float32Array(N), im = new Float32Array(N), prev = new Float32Array(half);
  const flux = { low: new Float32Array(frames), mid: new Float32Array(frames), high: new Float32Array(frames) };
  const energy = { low: new Float32Array(frames), mid: new Float32Array(frames), high: new Float32Array(frames) };
  const centroid = new Float32Array(frames);
  const norm = 4 / N;
  for (let f = 0; f < frames; f++) {
    const off = f * hop; for (let i = 0; i < N; i++) { re[i] = x[off + i] * win[i]; im[i] = 0; }
    fft(re, im);
    for (const b of ['low', 'mid', 'high']) {
      const [k0, k1] = R[b]; let fl = 0, en = 0, wsum = 0, msum = 0;
      for (let k = k0; k <= k1; k++) {
        const m = Math.hypot(re[k], im[k]) * norm, lm = Math.log(1 + 200 * m);
        fl += Math.max(0, lm - prev[k]); prev[k] = lm; en += m * m; wsum += m * k; msum += m;
      }
      flux[b][f] = f ? fl / (k1 - k0 + 1) : 0; energy[b][f] = en;
      if (b === 'mid') centroid[f] = msum > 1e-9 ? (wsum / msum) * (sr / N) : 0;
    }
    if (f % 400 === 0) { o.onProgress?.(f / frames); await new Promise((r) => setTimeout(r, 0)); }
  }
  const gap = Math.max(2, Math.round((0.05 * sr) / hop)), near = Math.max(2, Math.round((0.03 * sr) / hop));
  const ev = { low: pickPeaks(flux.low, gap, sens), mid: pickPeaks(flux.mid, gap, sens), high: pickPeaks(flux.high, gap, sens) };
  const peakE = (b, f) => Math.max(energy[b][f], energy[b][Math.min(frames - 1, f + 1)], energy[b][Math.min(frames - 1, f + 2)], energy[b][Math.min(frames - 1, f + 3)]);
  const close = (list, f) => list.some((e) => Math.abs(e.f - f) <= near);
  const tOf = (f) => (f * hop + 0.25 * N) / sr;
  const hits = [];
  for (const e of ev.low) { // log-domain flux also fires on quiet leakage, so a kick needs real low-band energy
    if (peakE('low', e.f) >= 0.25 * Math.max(peakE('mid', e.f), peakE('high', e.f))) hits.push({ f: e.f, midi: 36, s: e.v });
  }
  const snareAt = [];
  for (const e of ev.mid) {
    const eL = peakE('low', e.f), eM = peakE('mid', e.f), eH = peakE('high', e.f);
    if (close(ev.low, e.f) && eM < 0.5 * eL) continue; // kick click leaking into the mid band
    if (eH > 6 * eM) continue; // mostly high band: a hat / cymbal, not a mid-band hit
    if (eH >= 0.3 * eM) { hits.push({ f: e.f, midi: 38, s: e.v }); snareAt.push({ f: e.f, ratio: eH / Math.max(eM, 1e-12) }); continue; }
    const c = centroid[Math.min(frames - 1, e.f + 1)];
    hits.push({ f: e.f, midi: c < 135 ? 45 : c < 190 ? 47 : 50, s: e.v });
  }
  const lateFrames = Math.round((0.14 * sr) / hop);
  ev.high.forEach((e, i) => {
    const sn = snareAt.find((s) => Math.abs(s.f - e.f) <= near);
    if (sn && sn.ratio < 1.5) return; // snare wires, not a separate hat
    const next = i + 1 < ev.high.length ? ev.high[i + 1].f - e.f : Infinity;
    const late = Math.min(lateFrames, next - 2);
    let midi = 42;
    if (late >= 3) {
      const r = energy.high[Math.min(frames - 1, e.f + late)] / Math.max(peakE('high', e.f), 1e-12);
      midi = r > 0.35 ? 49 : r > 0.12 ? 46 : 42;
    }
    hits.push({ f: e.f, midi, s: e.v });
  });
  o.onProgress?.(1);
  const out = []; const last = new Map();
  for (const h of hits.sort((a, b) => a.f - b.f || a.midi - b.midi)) {
    if (last.has(h.midi) && h.f - last.get(h.midi) < near) continue; last.set(h.midi, h.f);
    out.push({ t: tOf(h.f), d: 0.1, midi: h.midi, s: h.s });
  }
  return out;
}

/** Guess a tempo by how well onsets align to an eighth-note grid (50-160 BPM). */
export function guessBpm(notes) {
  if (notes.length < 4) return 100;
  let best = 100, bs = -1;
  for (let bpm = 50; bpm <= 160; bpm++) {
    let s = 0; for (const n of notes) s += Math.cos(4 * Math.PI * ((n.t * bpm) / 60));
    s /= notes.length; s *= 1 - Math.abs(bpm - 100) / 400; // mild preference for common tempos
    if (s > bs) { bs = s; best = bpm; }
  }
  return best;
}

/** Seconds-based hits -> lesson (quantized to 1/16 beat by default; louder / softer hits become accents / ghost notes). */
export function notesToLesson(notes, bpm, meta = {}) {
  const grid = meta.snap || 0.25; const q = (b) => Math.round(b / grid) * grid;
  const med = new Map();
  for (const n of notes) if (n.s != null) { if (!med.has(n.midi)) med.set(n.midi, []); med.get(n.midi).push(n.s); }
  for (const [m, a] of med) { a.sort((x, y) => x - y); med.set(m, a.length >= 6 ? a[a.length >> 1] : 0); }
  const H = [], F = []; const seen = new Set();
  for (const n of notes) {
    const t = q((n.t * bpm) / 60); const key = `${t}|${n.midi}`; if (seen.has(key)) continue; seen.add(key);
    const m = med.get(n.midi); const acc = m && n.s > 1.4 * m ? 'a' : m && n.s < 0.5 * m ? 'g' : undefined;
    (limbOf(n.midi) === 'F' ? F : H).push({ t, d: 0.25, midi: n.midi, ...(acc ? { acc } : {}) });
  }
  const tracks = []; if (H.length) tracks.push({ limb: 'H', role: 'hands', notes: H }); if (F.length) tracks.push({ limb: 'F', role: 'feet', notes: F });
  const l = finalizeLesson({ id: '', title: meta.title || 'Transcribed recording', composer: meta.composer || '', genre: 'other', level: 'intermediate', bpm, timeSig: [4, 4], tracks, license: meta.license || 'Personal use', source: meta.source || 'Transcribed from audio', creator: meta.creator || '' });
  l.level = l.noteCount ? levelOf(l) : 'beginner';
  return l;
}

/** Stereo -> mono. */
export function toMono(buffer) {
  const L = buffer.getChannelData(0), R = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : L; const out = new Float32Array(L.length);
  for (let i = 0; i < L.length; i++) out[i] = (L[i] + R[i]) * 0.5;
  return out;
}
