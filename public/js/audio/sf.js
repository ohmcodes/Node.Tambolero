// SoundFont (.sf2/.sf3) playback via the vendored SpessaSynth AudioWorklet synth (Apache-2.0, see public/vendor/spessasynth).
// Real VST plugins cannot run in a browser, so SoundFonts (GM drum kits, or your own .sf2) are the supported way to change the sound.
import { synth } from './shared.js';
import { store } from '../ui/store.js';
import { API_BASE } from '../config.js';
import { normalizeMidi } from '../shared/kit.js';

// General MIDI drums live on channel 10 (index 9, bank 128). The bank's "program" picks the drum kit (0 standard, 8 room, 16 power, 32 jazz ...).
const DRUM_CH = 9;
let lib = null, engine = null, loaded = null, loading = null;
const idb = () => new Promise((res, rej) => { const r = indexedDB.open('Tambolero-soundfonts', 1); r.onupgradeneeded = () => r.result.createObjectStore('banks'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const tx = async (mode, fn) => { const db = await idb(); return new Promise((res, rej) => { const t = db.transaction('banks', mode); const q = fn(t.objectStore('banks')); t.oncomplete = () => res(q?.result); t.onerror = () => rej(t.error); }); };
export const userBanks = async () => { try { return (await tx('readonly', (s) => s.getAllKeys())) || []; } catch { return []; } };
export const saveUserBank = (name, buf) => tx('readwrite', (s) => s.put(buf, name));
export const deleteUserBank = (name) => tx('readwrite', (s) => s.delete(name));
const readUserBank = (name) => tx('readonly', (s) => s.get(name));

export async function manifest() {
  try { const r = await fetch(`${API_BASE}/soundfonts/manifest.json`, { cache: 'no-cache' }); return r.ok ? (await r.json()).banks : []; } catch { return []; }
}

class Engine {
  constructor(ws, ctx) { this.ws = ws; this.ctx = ctx; this.ready = false; }
  setKit(program = 0) { this.ws.programChange(DRUM_CH, program); }
  noteOn(midi, vel = 0.8, dur = 0.2, when = 0) {
    const m = normalizeMidi(midi); if (m == null) return;
    const time = this.ctx.currentTime + Math.max(0, when), v = Math.max(1, Math.min(127, Math.round(vel * 127)));
    if (m === 42 || m === 44) this.ws.noteOff(DRUM_CH, 46, { time }); // a closing hi-hat chokes the open one
    this.ws.noteOn(DRUM_CH, m, v, { time });
  }
  hold(midi, vel = 0.85) { this.noteOn(midi, vel); return { release() {} }; }
  stopAll() { this.ws.stopAll?.(); }
}

async function ensureEngine() {
  if (engine) return engine;
  synth.init();
  lib ||= await import('../../vendor/spessasynth/spessasynth.bundle.js');
  await synth.ctx.audioWorklet.addModule('vendor/spessasynth/spessasynth_processor.min.js');
  const ws = new lib.WorkletSynthesizer(synth.ctx); ws.connect(synth.master); await ws.isReady;
  return (engine = new Engine(ws, synth.ctx));
}

/** Choose the sound: 'builtin', a manifest bank id, or 'user:<file name>'. onStatus(text) reports progress. */
export async function setSound(id, onStatus = () => {}) {
  if (!id || id === 'builtin') { synth.setEngine(null); store.setSetting('soundBank', 'builtin'); onStatus('Built-in drum kit'); return null; }
  if (loading) await loading.catch(() => {});
  loading = (async () => {
    const eng = await ensureEngine();
    if (loaded !== id) {
      let buf, program = 0;
      if (id.startsWith('user:')) { onStatus('Loading your SoundFont…'); buf = await readUserBank(id.slice(5)); if (!buf) throw new Error('Saved SoundFont not found'); }
      else {
        const b = (await manifest()).find((x) => x.id === id); if (!b) throw new Error('Unknown SoundFont (run: npm run soundfonts)');
        onStatus(`Downloading ${b.name} (${(b.size / 1e6).toFixed(0)} MB, cached after the first time)…`); program = b.program || 0;
        buf = await (await fetch(`${API_BASE}/soundfonts/${b.file}`)).arrayBuffer();
      }
      onStatus('Preparing instruments…');
      await eng.ws.soundBankManager.addSoundBank(buf, 'main'); // same id replaces the previous bank
      eng.setKit(program); loaded = id;
    }
    synth.setEngine(eng); store.setSetting('soundBank', id); onStatus('Ready');
    return eng;
  })();
  try { return await loading; } finally { loading = null; }
}

export const currentSound = () => store.get().settings.soundBank || 'builtin';
