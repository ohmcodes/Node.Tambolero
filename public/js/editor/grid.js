// Pattern grid canvas: rows = pads of the kit, columns = steps at the snap resolution (1/4, 1/8, 1/16, 1/32 note).
// Click a cell to add / remove a hit, drag to paint or erase across cells, right-click (or Shift-click) a hit to cycle normal -> accent -> ghost
// (the hi-hat row adds open). Hands are blue, feet are orange. View: size scale, kit size (5/7/9 pads), horizontal zoom, pan (hand tool / middle
// mouse / Shift+wheel), pinch zoom on touch. Step input: a cursor that PC key presses write into (see ui/editor.js).
import { KIT, padsForSize, padByMidi, DEFAULT_KIT_SIZE, limbOf } from '../shared/kit.js';

export const BASE_GUTTER = 58, BASE_ROW = 26;
export const HAND_COLOR = '#38bdf8', FEET_COLOR = '#f59e0b';
export const SNAPS = { 1: '1/4', 0.5: '1/8', 0.25: '1/16', 0.125: '1/32' };
const CYCLE = ['n', 'a', 'g'];

export class Grid {
  /** @param lesson live lesson/project object (mutated). cb: {onChange, onSelect, onAudition(midi), onZoom?, onCursor?, trackFor?(pad) -> track} */
  constructor(host, lesson, cb) {
    this.lesson = lesson; this.cb = cb;
    this.opts = { snap: 0.25, ppb: 64, dyn: 'n', open: false, labels: true, beats: 32, pan: false, track: null };
    this.size = DEFAULT_KIT_SIZE; this.pads = padsForSize(this.size); this.scale = 1;
    this.sel = null; this.drag = null; this.playhead = null; this.cursor = null; this.pointers = new Map(); this.down = new Set(); this.flashes = new Map();
    host.innerHTML = '<div class="rollscroll"><canvas class="rollgutter"></canvas><canvas class="rollmain"></canvas></div>';
    this.scroll = host.firstChild; this.gut = this.scroll.children[0]; this.cv = this.scroll.children[1];
    const c = this.cv; c.oncontextmenu = (e) => e.preventDefault(); c.style.cursor = 'crosshair';
    c.addEventListener('pointerdown', (e) => this.pdown(e)); c.addEventListener('pointermove', (e) => this.pmove(e));
    c.addEventListener('wheel', (e) => this.wheel(e), { passive: false });
    addEventListener('pointerup', this.up = (e) => this.release(e)); addEventListener('pointercancel', this.up);
    this.keyH = (e) => {
      const typing = /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName);
      if ((e.key === 'Delete' || e.key === 'Backspace') && this.sel && !typing && !this.stepMode) { this.remove(this.sel); e.preventDefault(); }
    };
    addEventListener('keydown', this.keyH);
    this.fit(true);
  }

  destroy() { removeEventListener('keydown', this.keyH); removeEventListener('pointerup', this.up); removeEventListener('pointercancel', this.up); clearTimeout(this.flashT); }

  get row() { return BASE_ROW * this.scale; }
  get gutterW() { return Math.round(BASE_GUTTER * Math.max(1, this.scale) * (this.scale > 1 ? 1.1 : 1)); }
  get ppb() { return this.opts.ppb * this.scale; }
  get cellW() { return this.opts.snap * this.ppb; }
  track(key) { return this.lesson.tracks.find((t) => (t.id ?? t.limb) === key) || this.lesson.tracks[0]; }
  all() { return this.lesson.tracks.flatMap((t) => (t.hidden ? [] : t.notes.map((n) => ({ n, track: t })))); }
  rowOf(midi) { const p = padByMidi(midi); return p ? this.pads.indexOf(p) : -1; }

  /** Track that receives a hit on this pad: the UI's choice (compose), else the hands / feet track, created on demand. */
  trackFor(pad) {
    const t = this.cb.trackFor?.(pad); if (t) return t;
    let tr = this.lesson.tracks.find((x) => x.limb === pad.limb);
    if (!tr) { tr = { limb: pad.limb, role: pad.limb === 'H' ? 'hands' : 'feet', notes: [] }; this.lesson.tracks.push(tr); }
    return tr;
  }
  colorOf(n, track) { return track.color || (limbOf(n.midi) === 'F' ? FEET_COLOR : HAND_COLOR); }

  /** Light up a pad row while a PC key / pad is pressed or a hit plays. Accepts a GM number. */
  padOn(midi) { const p = padByMidi(midi); if (p) { this.down.add(p.id); this.draw(); } }
  padOff(midi) { const p = padByMidi(midi); if (p) { this.down.delete(p.id); this.draw(); } }
  /** Short highlight of a pad row (playback). */
  flash(midi, ms = 110) { const p = padByMidi(midi); if (!p) return; this.flashes.set(p.id, performance.now() + ms); this.draw(); clearTimeout(this.flashT); this.flashT = setTimeout(() => { this.flashes.clear(); this.draw(); }, ms + 20); }

  setScale(s) { this.scale = s; this.resize(); }
  /** Show 5 / 7 / 9 pads (pads used by existing hits stay visible). */
  setSize(size) { this.size = size; this.refreshPads(); this.resize(); }
  refreshPads() {
    const base = padsForSize(this.size); const used = new Set(this.all().map(({ n }) => padByMidi(n.midi)?.id));
    this.pads = KIT.filter((p) => base.includes(p) || used.has(p.id));
  }
  /** Make sure every used pad has a row, then scroll to the start. */
  fit(initial = false) {
    this.refreshPads(); this.resize();
    this.scroll.scrollTop = 0; if (!initial) this.scroll.scrollLeft = 0;
  }
  fitToNotes(initial) { this.fit(initial); }

  resize() {
    const end = Math.max(this.opts.beats, Math.ceil(Math.max(0, ...this.all().map(({ n }) => n.t + n.d)) / 4) * 4 + 8);
    this.cv.width = Math.ceil(end * this.ppb); this.cv.height = Math.ceil(this.pads.length * this.row);
    this.gut.width = this.gutterW; this.gut.height = this.cv.height;
    this.draw();
  }

  pos(e) {
    const r = this.cv.getBoundingClientRect();
    const x = (e.clientX - r.left) * (this.cv.width / r.width), y = (e.clientY - r.top) * (this.cv.height / r.height);
    const beat = x / this.ppb, step = Math.floor(beat / this.opts.snap + 1e-6);
    return { x, y, beat, step, t: step * this.opts.snap, row: Math.floor(y / this.row) };
  }
  snap(b) { const s = this.opts.snap; return Math.max(0, Math.round(b / s) * s); }
  /** Hit in the cell (pad row, step), or null. */
  cellHit(row, step) {
    const pad = this.pads[row]; if (!pad) return null; const s = this.opts.snap, t0 = step * s - 1e-6, t1 = (step + 1) * s - 1e-6;
    for (const o of this.all()) { const p = padByMidi(o.n.midi); if (p === pad && o.n.t >= t0 && o.n.t < t1) return o; }
    return null;
  }

  // ---- pan / pinch / wheel ----
  panning(e) { return this.opts.pan || e.button === 1; }
  wheel(e) {
    if (e.ctrlKey || e.metaKey) { // ctrl+wheel = horizontal zoom, anchored at the pointer
      e.preventDefault(); const before = this.pos(e).beat; const f = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      this.opts.ppb = Math.min(260, Math.max(16, this.opts.ppb * f)); this.cb.onZoom?.(this.opts.ppb); this.resize();
      const r = this.cv.getBoundingClientRect(); this.scroll.scrollLeft = before * this.ppb - (e.clientX - r.left);
    } else if (e.shiftKey) { e.preventDefault(); this.scroll.scrollLeft += e.deltaY; }
  }

  pdown(e) {
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 2) { // pinch: horizontal zoom
      const [a, b] = [...this.pointers.values()]; this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), ppb: this.opts.ppb }; this.drag = null; return;
    }
    if (this.panning(e)) { this.drag = { mode: 'pan', sx: e.clientX, sy: e.clientY, l: this.scroll.scrollLeft, t: this.scroll.scrollTop }; this.cv.style.cursor = 'grabbing'; try { this.cv.setPointerCapture(e.pointerId); } catch { /* ignore */ } return; }
    const p = this.pos(e); if (p.row < 0 || p.row >= this.pads.length) return;
    if (this.stepMode) { this.cursor = this.snap(p.beat); this.cb.onCursor?.(this.cursor); this.draw(); return; }
    const h = this.cellHit(p.row, p.step);
    if (h && (e.button === 2 || e.shiftKey)) { this.cycle(h.n); return; }
    if (e.button === 2) return;
    this.drag = { mode: h ? 'erase' : 'add', seen: new Set() };
    this.apply(p);
    try { this.cv.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  }

  /** Add or erase the hit under the pointer (once per cell per drag). */
  apply(p) {
    const k = `${p.row}|${p.step}`; if (this.drag.seen.has(k) || p.row < 0 || p.row >= this.pads.length) return; this.drag.seen.add(k);
    const h = this.cellHit(p.row, p.step);
    if (this.drag.mode === 'erase') { if (h) this.remove(h.n, false); this.dirty = true; return; }
    if (h) return;
    const pad = this.pads[p.row], open = pad.id === 'hihat' && this.opts.open;
    const n = { t: p.t, d: Math.max(0.0625, Math.min(0.25, this.opts.snap)), midi: open ? 46 : pad.midi, ...(this.opts.dyn === 'a' || this.opts.dyn === 'g' ? { acc: this.opts.dyn } : {}) };
    this.trackFor(pad).notes.push(n); this.sel = n; this.cb.onSelect?.(n); this.cb.onAudition?.(n.midi, n.acc); this.dirty = true; this.resize();
  }

  /** normal -> accent -> ghost (-> open for the hi-hat) */
  cycle(n) {
    const pad = padByMidi(n.midi); const hat = pad?.id === 'hihat';
    const states = hat ? [...CYCLE, 'o'] : CYCLE; const cur = n.midi === 46 ? 'o' : n.acc || 'n';
    const nx = states[(states.indexOf(cur) + 1) % states.length];
    if (hat) n.midi = nx === 'o' ? 46 : pad.midi;
    if (nx === 'a' || nx === 'g') n.acc = nx; else delete n.acc;
    this.sel = n; this.cb.onSelect?.(n); this.cb.onAudition?.(n.midi, n.acc); this.cb.onChange?.(); this.draw();
  }

  pmove(e) {
    if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pinch && this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y);
      this.opts.ppb = Math.min(260, Math.max(16, this.pinch.ppb * (d / this.pinch.d))); this.cb.onZoom?.(this.opts.ppb); this.resize(); return;
    }
    if (this.drag?.mode === 'pan') { this.scroll.scrollLeft = this.drag.l - (e.clientX - this.drag.sx); this.scroll.scrollTop = this.drag.t - (e.clientY - this.drag.sy); return; }
    if (!this.drag) { this.cv.style.cursor = this.panning(e) ? 'grab' : this.stepMode ? 'text' : 'crosshair'; return; }
    this.apply(this.pos(e));
  }

  release(e) {
    this.pointers.delete(e.pointerId); if (this.pointers.size < 2) this.pinch = null;
    if (this.drag) { const was = this.drag.mode; this.drag = null; this.cv.style.cursor = this.opts.pan ? 'grab' : 'crosshair'; if (was !== 'pan' && this.dirty) { this.dirty = false; this.cb.onChange?.(); } }
  }

  select(n) { this.sel = n; this.cb.onSelect?.(n); this.draw(); }
  remove(n, notify = true) { for (const t of this.lesson.tracks) t.notes = t.notes.filter((x) => x !== n); if (this.sel === n) { this.sel = null; this.cb.onSelect?.(null); } if (notify) this.cb.onChange?.(); this.draw(); }

  draw() {
    const g = this.cv.getContext('2d'), W = this.cv.width, H = this.cv.height, ppb = this.ppb, row = this.row, cw = this.cellW;
    const css = getComputedStyle(document.documentElement); const col = (v, d) => css.getPropertyValue(v).trim() || d;
    const accent = col('--accent', '#22d3ee'); const now = performance.now();
    g.clearRect(0, 0, W, H);
    this.pads.forEach((pad, i) => {
      const y = i * row; g.fillStyle = i % 2 ? 'rgba(120,140,180,.10)' : 'rgba(120,140,180,.03)'; g.fillRect(0, y, W, row);
      if (this.down.has(pad.id) || (this.flashes.get(pad.id) || 0) > now) { g.globalAlpha = 0.28; g.fillStyle = accent; g.fillRect(0, y, W, row); g.globalAlpha = 1; }
    });
    const bpb = this.lesson.timeSig ? (this.lesson.timeSig[0] * 4) / this.lesson.timeSig[1] : 4;
    const s = this.opts.snap; const every = cw < 5 ? Math.ceil(5 / cw) : 1;
    for (let k = 0; k * s * ppb < W; k += every) {
      const b = k * s, x = b * ppb; const bar = Math.abs(b % bpb) < 1e-6, beat = Math.abs(b % 1) < 1e-6;
      g.fillStyle = bar ? 'rgba(160,180,220,.5)' : beat ? 'rgba(160,180,220,.25)' : 'rgba(160,180,220,.08)'; g.fillRect(x, 0, 1, H);
      if (bar) { g.fillStyle = col('--muted', '#8fa0bd'); g.font = '10px system-ui'; g.fillText(String(Math.round(b / bpb) + 1), x + 3, 10); }
    }
    g.fillStyle = 'rgba(160,180,220,.15)'; for (let i = 1; i < this.pads.length; i++) g.fillRect(0, i * row, W, 1);
    const fs = Math.max(8, Math.min(12, row * 0.5)), wmax = Math.min(cw - 1, 40);
    for (const { n, track } of this.all()) {
      const r = this.rowOf(n.midi); if (r < 0) continue;
      const w = Math.max(6, wmax), x = n.t * ppb + Math.max(0, (cw - 1 - w) / 2), y = r * row, ghost = n.acc === 'g', acc = n.acc === 'a', c = this.colorOf(n, track);
      const pad = this.pads[r];
      g.fillStyle = c; g.globalAlpha = ghost ? 0.4 : n === this.sel ? 1 : 0.9; g.beginPath(); g.roundRect(x, y + 2, w, Math.max(4, row - 4), 4); g.fill();
      g.globalAlpha = 1; g.strokeStyle = n === this.sel ? '#fff' : acc ? '#fff' : 'rgba(255,255,255,.35)'; g.lineWidth = n === this.sel || acc ? 2 : 1; g.stroke();
      g.fillStyle = '#04101c'; g.font = `700 ${fs}px system-ui`; g.textBaseline = 'middle';
      const mark = n.midi === 46 ? 'o' : acc ? '>' : ghost ? '(·)' : '';
      const label = (this.opts.labels ? pad.label : '') + (this.opts.labels && mark ? ' ' : '') + mark;
      if (label && w > 12 && row >= 14) g.fillText(label, x + 3, y + row / 2 + 1);
      g.textBaseline = 'alphabetic';
    }
    if (this.cursor != null) { g.fillStyle = '#34d399'; g.fillRect(this.cursor * ppb, 0, 2, H); g.fillRect(this.cursor * ppb - 4, 0, 10, 3); }
    if (this.playhead != null) { g.fillStyle = '#fbbf24'; g.fillRect(this.playhead * ppb, 0, 2, H); }
    // gutter (sticky left): pad swatch, label and PC key
    const GW = this.gutterW, gg = this.gut.getContext('2d'); gg.clearRect(0, 0, GW, H);
    gg.fillStyle = col('--bg', '#070b16'); gg.fillRect(0, 0, GW, H);
    const lfs = Math.max(9, Math.min(20, row * 0.55));
    this.pads.forEach((pad, i) => {
      const y = i * row, on = this.down.has(pad.id) || (this.flashes.get(pad.id) || 0) > now;
      gg.fillStyle = on ? accent : 'rgba(148,163,184,.14)'; gg.fillRect(0, y + 1, GW, Math.max(1, row - 2));
      gg.fillStyle = pad.color; gg.fillRect(0, y + 1, 5, Math.max(1, row - 2));
      gg.fillStyle = on ? '#04101c' : '#e2e8f0'; gg.font = `700 ${lfs}px system-ui`; gg.textBaseline = 'middle'; gg.fillText(pad.label, 10, y + row / 2 + 0.5);
      const key = pad.key === ' ' ? 'Spc' : pad.key.toUpperCase();
      gg.fillStyle = on ? '#04101c' : '#8fa0bd'; gg.font = `600 ${Math.max(7, lfs * 0.6)}px system-ui`; gg.textAlign = 'right'; gg.fillText(key, GW - 5, y + row / 2 + 0.5); gg.textAlign = 'left';
    });
    gg.textBaseline = 'alphabetic';
    gg.fillStyle = 'rgba(0,0,0,.35)'; gg.fillRect(GW - 1, 0, 1, H);
  }
}
