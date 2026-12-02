/** Canvas renderer: falling hits, drum-pad lanes, hit VFX. Pure view of Player state. */
import { KIT, KIT_SIZES, DEFAULT_KIT_SIZE, padByMidi, isOpenHat } from '../shared/kit.js';
export const GRADE_COLORS = { perfect: '#22d3ee', good: '#4ade80', bad: '#fbbf24', missed: '#f87171' };
const BG_ALIAS = { notes: 'sticks', equalizer: 'pulse' };
const CYMBALS = new Set(['crash', 'hihat', 'ride']);
const FEET = new Set(['kick', 'pedal']);

export class Stage {
  constructor(canvas, player) {
    this.c = canvas; this.g = canvas.getContext('2d'); this.p = player;
    this.opts = { labels: 'letters', colorH: '#38bdf8', colorF: '#f59e0b', vfx: true, bg: true, bgStyle: 'aurora', hitFx: 'mix', sticking: false, kitSize: 'auto' };
    this.pressed = new Map(); this.held = new Map(); this.fx = []; this.parts = []; this.pops = [];
    this.pads = []; this.laneIdx = new Map(); this.used = new Set();
    this.setKit(DEFAULT_KIT_SIZE);
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
    this.onPress = () => {}; this.onRelease = () => {};
    // Multi-touch: every pointer is tracked by id, so two sticks (and a foot pad) can sound together.
    this.touches = new Map();
    canvas.style.touchAction = 'none'; canvas.style.userSelect = 'none'; canvas.oncontextmenu = (e) => e.preventDefault();
    canvas.addEventListener('pointerdown', (e) => {
      const m = this.padAt(e); if (m == null) return;
      try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic/inactive pointer */ } this.touches.set(e.pointerId, m); this.down(m);
    });
    const end = (e) => { if (!this.touches.has(e.pointerId)) return; this.up(this.touches.get(e.pointerId)); this.touches.delete(e.pointerId); };
    canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end); canvas.addEventListener('lostpointercapture', end);
  }

  /** Remember which pads the sheet uses, then (re)build the lanes. */
  setSheet(sheet) {
    this.used = new Set();
    for (const tr of sheet.tracks || []) for (const n of tr.notes) { const p = padByMidi(n.midi); if (p) this.used.add(p.id); }
    this.setKit(this.opts.kitSize);
  }

  /** Kit size (5 / 7 / 9 pads) or 'auto' (smallest kit that has every pad the sheet uses). Pads the sheet needs are always shown. */
  setKit(size) {
    this.opts.kitSize = size;
    let ids = KIT_SIZES[size];
    if (!ids) {
      const fit = [5, 7, 9].find((s) => [...this.used].every((id) => KIT_SIZES[s].includes(id)));
      ids = KIT_SIZES[this.used.size ? fit || 9 : DEFAULT_KIT_SIZE];
    }
    this.pads = KIT.filter((p) => ids.includes(p.id) || this.used.has(p.id));
    this.laneIdx = new Map(this.pads.map((p, i) => [p.id, i]));
    this.layout();
  }

  /** Lane index of a General MIDI drum number on the current kit (-1 when it has no pad here). */
  lane(m) { const p = padByMidi(m); return p ? this.laneIdx.get(p.id) ?? -1 : -1; }

  resize() {
    const r = this.c.parentElement.getBoundingClientRect(); const dpr = window.devicePixelRatio || 1;
    this.W = r.width; this.H = r.height;
    this.c.width = this.W * dpr; this.c.height = this.H * dpr;
    this.c.style.width = this.W + 'px'; this.c.style.height = this.H + 'px';
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.layout();
  }

  layout() {
    if (!this.W) return;
    this.lw = this.W / this.pads.length;
    this.kh = Math.min(150, Math.max(84, this.H * 0.22));
    this.hitY = this.H - this.kh;
  }

  /** Animated backgrounds. Speed follows tempo; brightness pulses on every hit (this.hitPulse). */
  drawBackground(g, dt, css) {
    const st = this.bgState || (this.bgState = { t: 0, pulse: 0, stars: [], flies: [], notes: [], bars: [] });
    const light = document.documentElement.dataset.theme === 'light';
    const accent = css.getPropertyValue('--accent').trim() || '#22d3ee';
    const W = this.W, H = this.hitY, style = BG_ALIAS[this.opts.bgStyle] || this.opts.bgStyle || 'aurora';
    const moving = this.p.running && !this.p.waiting;
    const speed = (moving ? this.p.bps : 0.3) * 0.012 + 0.004;
    st.t += dt; st.pulse = Math.max(0, st.pulse - dt * 1.6); if (this.hitPulse) { st.pulse = 1; this.hitPulse = 0; }
    const ink = light ? '#1e3a8a' : '#ffffff'; const P = st.pulse;
    const cols = [accent, this.opts.colorH, this.opts.colorF];
    const rnd = Math.random;
    const aurora = () => {
      [[accent, 0.25, 0.3, 0.9], [this.opts.colorH, 0.7, 0.5, 1.3], [this.opts.colorF, 0.5, 0.8, 1.7]].forEach(([col, bx, by, sp], i) => {
        const cx = W * (bx + 0.22 * Math.sin(st.t * 0.17 * sp + i * 2)), cy = H * (by + 0.2 * Math.cos(st.t * 0.13 * sp + i));
        const r = Math.max(W, H) * (0.45 + 0.06 * Math.sin(st.t * 0.5 + i));
        const rg = g.createRadialGradient(cx, cy, 0, cx, cy, r); rg.addColorStop(0, col + '55'); rg.addColorStop(1, col + '00');
        g.globalAlpha = ((light ? 0.16 : 0.2) + P * 0.18) * 2.2; g.fillStyle = rg; g.fillRect(0, 0, W, H);
      }); g.globalAlpha = 1;
    };
    const stars = () => {
      if (!st.stars.length) st.stars = Array.from({ length: 70 }, () => ({ x: rnd(), y: rnd(), z: 0.2 + rnd() * 0.8, tw: rnd() * 6 }));
      g.fillStyle = ink;
      for (const s of st.stars) {
        s.y += speed * s.z * dt * 60; if (s.y > 1) { s.y = 0; s.x = rnd(); }
        g.globalAlpha = (0.15 + 0.5 * Math.abs(Math.sin(st.t * 1.5 + s.tw))) * s.z * (0.6 + P);
        const sz = 0.8 + s.z * 1.8; g.fillRect(s.x * W, s.y * H, sz, sz * (1 + speed * 60));
      } g.globalAlpha = 1;
    };
    const warp = () => { // starfield flying outward from the centre
      if (st.warp?.length !== 90) st.warp = Array.from({ length: 90 }, () => ({ a: rnd() * 6.283, r: rnd(), s: 0.3 + rnd() }));
      const cx = W / 2, cy = H * 0.55, R = Math.hypot(W, H) / 2; g.lineCap = 'round';
      for (const s of st.warp) {
        const prev = s.r; s.r += dt * (0.12 + speed * 14) * s.s * (1 + P); if (s.r > 1) { s.r = 0; s.a = rnd() * 6.283; continue; }
        const x1 = cx + Math.cos(s.a) * prev * prev * R, y1 = cy + Math.sin(s.a) * prev * prev * R, x2 = cx + Math.cos(s.a) * s.r * s.r * R, y2 = cy + Math.sin(s.a) * s.r * s.r * R;
        g.strokeStyle = cols[((s.s * 7) | 0) % 3]; g.globalAlpha = Math.min(1, s.r * 1.4) * (light ? 0.5 : 0.8); g.lineWidth = 0.6 + s.r * 2.4; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
      } g.globalAlpha = 1;
    };
    const synth = () => { // retro sun + perspective grid scrolling toward you
      const hy = H * 0.55; const sg = g.createLinearGradient(0, hy - H * 0.35, 0, hy); sg.addColorStop(0, this.opts.colorF + 'cc'); sg.addColorStop(1, this.opts.colorH + '88');
      g.fillStyle = sg; g.globalAlpha = 0.55 + P * 0.25; g.beginPath(); g.arc(W / 2, hy, H * 0.3, Math.PI, 0); g.fill();
      g.globalAlpha = 1; g.strokeStyle = accent; g.lineWidth = 1;
      const off = (st.t * (0.25 + speed * 10)) % 1;
      for (let i = 0; i < 12; i++) { const p = ((i + off) / 12) ** 2.2, y = hy + p * (H - hy); g.globalAlpha = 0.15 + p * 0.5 + P * 0.15; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
      for (let i = -10; i <= 10; i++) { g.globalAlpha = 0.25; g.beginPath(); g.moveTo(W / 2 + i * 8, hy); g.lineTo(W / 2 + i * W * 0.11, H); g.stroke(); } g.globalAlpha = 1;
    };
    const waves = () => {
      for (let k = 0; k < 4; k++) {
        const amp = H * (0.04 + 0.03 * k) * (1 + P * 1.2), base = H * (0.55 + k * 0.1);
        g.beginPath(); g.moveTo(0, H);
        for (let x = 0; x <= W; x += 8) g.lineTo(x, base + Math.sin(x * 0.012 * (1 + k * 0.3) + st.t * (0.6 + k * 0.35)) * amp + Math.sin(x * 0.005 + st.t * 0.4) * amp * 0.6);
        g.lineTo(W, H); g.closePath(); g.fillStyle = cols[k % 3] + (light ? '22' : '2e'); g.fill();
      }
    };
    const flies = () => {
      if (st.flies.length < 46) st.flies = Array.from({ length: 46 }, () => ({ x: rnd(), y: rnd(), p: rnd() * 6, s: 0.02 + rnd() * 0.05, c: (rnd() * 3) | 0 }));
      for (const f of st.flies) {
        f.x += Math.cos(st.t * 0.4 + f.p) * f.s * dt; f.y += Math.sin(st.t * 0.5 + f.p * 1.7) * f.s * dt - speed * 0.12 * dt; if (f.y < -0.05) f.y = 1.05; f.x = (f.x + 1) % 1;
        const a = (0.35 + 0.5 * Math.abs(Math.sin(st.t * 1.2 + f.p))) * (0.6 + P * 0.8), r = 3 + P * 4;
        const rg = g.createRadialGradient(f.x * W, f.y * H, 0, f.x * W, f.y * H, r * 3); rg.addColorStop(0, cols[f.c] + 'cc'); rg.addColorStop(1, cols[f.c] + '00');
        g.globalAlpha = Math.min(1, a); g.fillStyle = rg; g.fillRect(f.x * W - r * 3, f.y * H - r * 3, r * 6, r * 6);
      } g.globalAlpha = 1;
    };
    const sticks = () => { // drumsticks drifting upward, tilted, tips glowing
      if (st.notes.length < 16) st.notes = Array.from({ length: 16 }, () => ({ x: rnd(), y: rnd(), s: 0.03 + rnd() * 0.06, z: 40 + rnd() * 50, a: (rnd() - 0.5) * 1.2, p: rnd() * 6, c: (rnd() * 3) | 0 }));
      g.lineCap = 'round';
      for (const n of st.notes) {
        n.y -= (n.s + speed * 0.6) * dt * (1 + P); if (n.y < -0.15) { n.y = 1.15; n.x = rnd(); }
        const x = (n.x + Math.sin(st.t * 0.6 + n.p) * 0.03) * W, y = n.y * H, len = n.z * (1 + P * 0.2), a = n.a + Math.sin(st.t * 0.7 + n.p) * 0.15;
        const dx = Math.sin(a) * len / 2, dy = Math.cos(a) * len / 2;
        g.globalAlpha = (light ? 0.22 : 0.3) + P * 0.25; g.strokeStyle = cols[n.c]; g.lineWidth = 3 + n.z * 0.04;
        g.beginPath(); g.moveTo(x - dx, y - dy); g.lineTo(x + dx, y + dy); g.stroke();
        g.fillStyle = cols[n.c]; g.beginPath(); g.arc(x + dx, y + dy, 3 + n.z * 0.05, 0, 6.2832); g.fill();
      } g.globalAlpha = 1;
    };
    const pulse = () => { // drum-head rings; every hit rings out from its own lane
      st.rings ||= [];
      if (this.lastHitX != null) { st.rings.push({ x: this.lastHitX, r: 0, c: st.rings.length % 3 }); this.lastHitX = null; if (st.rings.length > 24) st.rings.shift(); }
      const baseY = H * 0.62;
      for (const ring of st.rings) {
        ring.r += dt * (120 + 260 * speed * 20);
        const a = Math.max(0, 1 - ring.r / (H * 0.9)); g.globalAlpha = a * 0.6; g.strokeStyle = cols[ring.c]; g.lineWidth = 2 + a * 5;
        g.beginPath(); g.ellipse(ring.x, baseY, ring.r, ring.r * 0.4, 0, 0, 6.2832); g.stroke();
      }
      st.rings = st.rings.filter((q) => q.r < H * 0.9);
      const n = 5; for (let i = 0; i < n; i++) { g.globalAlpha = 0.08 + P * 0.1; g.strokeStyle = cols[i % 3]; g.lineWidth = 2; g.beginPath(); g.ellipse(W / 2, baseY, W * (0.1 + i * 0.1) * (1 + P * 0.05), H * (0.04 + i * 0.04), 0, 0, 6.2832); g.stroke(); }
      g.globalAlpha = 1;
    };
    const layers = { aurora: [aurora, stars], stars: [stars], warp: [aurora, warp], synthwave: [synth], waves: [waves], fireflies: [aurora, flies], sticks: [aurora, sticks], pulse: [pulse], mix: [aurora, waves, flies, sticks] };
    for (const fn of layers[style] || layers.aurora) fn();
  }

  stickBadge(g, letter, cx, cy, r) {
    g.save(); g.shadowBlur = 0; g.globalAlpha = 1;
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(cx, cy, Math.max(r, 7), 0, 6.2832); g.fill();
    g.strokeStyle = 'rgba(5,10,25,.7)'; g.lineWidth = 1.5; g.stroke();
    g.fillStyle = '#0b1020'; g.font = `800 ${Math.max(10, r * 1.35)}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(letter, cx, cy + 0.5); g.restore();
  }

  /** Pad caption: letters (CR HH SN ...), full names, the PC key, or nothing. */
  label(m) {
    const p = padByMidi(m); if (!p) return '';
    const mode = this.opts.labels;
    return mode === 'names' ? p.name : mode === 'keys' ? (p.key === ' ' ? 'space' : p.key.toUpperCase()) : p.label;
  }
  /** Limb color (hands / feet) used for outlines and markers; the pad's own color fills the hit. */
  limbColor(limb) { return limb === 'F' ? this.opts.colorF : this.opts.colorH; }
  color(limb, m) { return padByMidi(m)?.color || this.limbColor(limb); }

  down(m) { const p = padByMidi(m); if (!p) return; this.held.set(p.id, (this.held.get(p.id) || 0) + 1); this.onPress(p.midi); }
  up(m) { const p = padByMidi(m); if (!p) return; const n = (this.held.get(p.id) || 1) - 1; if (n <= 0) { this.held.delete(p.id); this.onRelease(p.midi); } else this.held.set(p.id, n); }
  /** Pad (as its midi number) under the pointer; only the pad area below the hit line reacts. */
  padAt(ev) {
    const r = this.c.getBoundingClientRect(); const x = ev.clientX - r.left, y = ev.clientY - r.top;
    if (y < this.hitY) return null;
    const i = Math.min(this.pads.length - 1, Math.max(0, Math.floor(x / this.lw)));
    return this.pads[i]?.midi ?? null;
  }

  press(midi, limb) { const p = padByMidi(midi); if (p) this.pressed.set(p.id, { until: performance.now() + 220, limb }); }

  /** Hit effect on the struck pad's lane. grade scales intensity (perfect > good > bad). Style from opts.hitFx. */
  burst(midi, color, grade = 'perfect') {
    const i = this.lane(midi); this.hitPulse = 1; if (i < 0) return;
    this.lastHitX = (i + 0.5) * this.lw;
    if (!this.opts.vfx) return;
    const cx = (i + 0.5) * this.lw, y = this.hitY, kw = this.lw;
    const k = grade === 'perfect' ? 1 : grade === 'good' ? 0.7 : 0.4; const rnd = Math.random;
    const palette = [color, this.opts.colorH, this.opts.colorF, '#ffffff', '#fbbf24'];
    const styles = { sparks: this.fxSparks, ripples: this.fxRipples, fireworks: this.fxFireworks, beam: this.fxBeam, confetti: this.fxConfetti, shockwave: this.fxShock, stars: this.fxStars };
    let pick = this.opts.hitFx || 'mix';
    if (pick === 'off') return;
    if (pick === 'mix') { const all = Object.keys(styles); pick = grade === 'perfect' ? 'combo' : all[(rnd() * all.length) | 0]; }
    const run = (name) => styles[name].call(this, cx, y, kw, color, k, palette);
    if (pick === 'combo') { run('ripples'); run('sparks'); run('beam'); if (rnd() < 0.5) run('stars'); } else run(pick);
  }


  fxSparks(cx, y, kw, color, k) {
    for (let i = 0; i < 10 + 22 * k; i++) {
      const a = Math.random() * Math.PI * 2, s = 40 + Math.random() * 170 * (0.6 + k);
      this.parts.push({ x: cx, y, vx: Math.cos(a) * s, vy: -Math.abs(Math.sin(a)) * s - 40, life: 0.7 + Math.random() * 0.4, age: 0, color, size: 3 });
    }
  }
  fxRipples(cx, y, kw, color, k) {
    for (let i = 0; i < 2; i++) this.fx.push({ kind: 'ring', x: cx, y, age: -i * 0.12, life: 0.75, r: 50 + 70 * k, color, w: 3 });
  }
  fxFireworks(cx, y, kw, color, k, pal) {
    const bx = cx + (Math.random() - 0.5) * 40, by = y - 70 - Math.random() * 90 * k, n = 18 + 18 * k;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, s = 70 + Math.random() * 90 * (0.6 + k);
      this.parts.push({ x: bx, y: by, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.9 + Math.random() * 0.3, age: 0, color: pal[i % pal.length], size: 2.4, trail: true, grav: 140 });
    }
    this.fx.push({ kind: 'flash', x: bx, y: by, age: 0, life: 0.25, r: 36 + 30 * k, color });
  }
  fxBeam(cx, y, kw, color, k) { this.fx.push({ kind: 'beam', x: cx, y, w: kw * (0.9 + 0.5 * k), age: 0, life: 0.55, h: y * (0.55 + 0.45 * k), color }); }
  fxConfetti(cx, y, kw, color, k, pal) {
    for (let i = 0; i < 12 + 22 * k; i++) {
      this.parts.push({ x: cx + (Math.random() - 0.5) * 30, y: y - 10, vx: (Math.random() - 0.5) * 220, vy: -140 - Math.random() * 260 * (0.6 + k), life: 1.4 + Math.random() * 0.6, age: 0, color: pal[(Math.random() * pal.length) | 0], size: 5, rect: true, rot: Math.random() * 6, spin: (Math.random() - 0.5) * 12, grav: 420 });
    }
  }
  fxShock(cx, y, kw, color, k) { this.fx.push({ kind: 'shock', x: cx, y, age: 0, life: 0.5, color, k }); }
  fxStars(cx, y, kw, color, k) {
    for (let i = 0; i < 4 + 6 * k; i++) {
      this.parts.push({ x: cx + (Math.random() - 0.5) * 24, y, vx: (Math.random() - 0.5) * 90, vy: -90 - Math.random() * 150, life: 1 + Math.random() * 0.4, age: 0, color, size: 7 + Math.random() * 5, star: true, rot: Math.random() * 6, spin: (Math.random() - 0.5) * 5, grav: 60 });
    }
  }

  /** Combo milestone: big banner + full-width shockwave. */
  milestone(combo) {
    this.fx.push({ kind: 'shock', x: this.W / 2, y: this.hitY, age: 0, life: 0.7, color: this.opts.colorH, k: 1.5 });
    this.fx.push({ kind: 'banner', text: `${combo} COMBO!`, age: 0, life: 1.1, color: '#fbbf24' });
  }
  /** Missed hit: a red flash on the hit line. */
  missFx(midi) { const i = this.lane(midi); if (this.opts.vfx && i >= 0) this.fx.push({ kind: 'miss', x: (i + 0.5) * this.lw, y: this.hitY, age: 0, life: 0.35, w: this.lw }); }

  pop(text, midi, color) {
    const i = this.lane(midi);
    this.pops.push({ text, x: i >= 0 ? (i + 0.5) * this.lw : this.W / 2, y: this.hitY - 20, age: 0, color });
  }

  /** One drum pad: cymbals are ellipses, drums circles, foot pedals rounded bars. */
  drawPad(g, p, i, down, want, wantLimb) {
    const x = i * this.lw + 3, w = this.lw - 6, y = this.hitY + 6, h = this.kh - 10; const cx = x + w / 2, cy = y + h / 2;
    const r = Math.max(8, Math.min(w, h) / 2 - 2);
    const lit = down ? p.color : want ? p.color + '99' : 'rgba(30,41,59,.92)';
    g.fillStyle = lit; g.strokeStyle = want || down ? '#ffffff' : p.color; g.lineWidth = want ? 3 : 2;
    g.beginPath();
    if (CYMBALS.has(p.id)) g.ellipse(cx, cy, Math.max(10, w / 2 - 1), r * 0.82, 0, 0, 6.2832);
    else if (FEET.has(p.id)) g.roundRect(x + 2, y + h * 0.12, w - 4, h * 0.76, 10);
    else g.arc(cx, cy, r, 0, 6.2832);
    g.fill(); g.stroke();
    g.strokeStyle = this.limbColor(p.limb); g.lineWidth = 3; g.beginPath(); g.moveTo(x + 8, y + h - 2); g.lineTo(x + w - 8, y + h - 2); g.stroke();
    if (this.opts.labels !== 'off' && w > 14) {
      g.fillStyle = down || want ? '#0b1020' : '#e2e8f0'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `700 ${Math.max(10, Math.min(18, w * 0.34))}px system-ui`; g.fillText(this.label(p.midi), cx, cy);
      if (this.opts.labels === 'letters' && w > 34) { g.font = `${Math.max(9, Math.min(11, w * 0.2))}px system-ui`; g.fillStyle = down || want ? '#0b1020' : '#94a3b8'; g.fillText(p.key === ' ' ? 'space' : p.key.toUpperCase(), cx, cy + r * 0.62); }
      g.textBaseline = 'alphabetic';
    }
    if (want && this.opts.sticking && wantLimb && wantLimb !== 'F' && w > 12) this.stickBadge(g, wantLimb, cx, y + 12, Math.min(10, w * 0.4));
  }

  draw(dt) {
    const g = this.g, p = this.p; if (!this.W || !p.sheet) return;
    g.clearRect(0, 0, this.W, this.H);
    const css = getComputedStyle(document.documentElement);
    const bg = css.getPropertyValue('--stage').trim() || '#0b1020';
    const grad = g.createLinearGradient(0, 0, 0, this.hitY); grad.addColorStop(0, bg); grad.addColorStop(1, css.getPropertyValue('--stage2').trim() || '#121a33');
    g.fillStyle = grad; g.fillRect(0, 0, this.W, this.hitY);
    if (this.opts.bg) this.drawBackground(g, dt, css);
    // lane tint + dividers, one lane per pad
    this.pads.forEach((pd, i) => { g.globalAlpha = 0.05; g.fillStyle = pd.color; g.fillRect(i * this.lw, 0, this.lw, this.hitY); });
    g.globalAlpha = 1; g.strokeStyle = 'rgba(128,150,200,.14)'; g.lineWidth = 1;
    for (let i = 1; i < this.pads.length; i++) { const x = i * this.lw; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, this.hitY); g.stroke(); }
    const ppb = this.hitY / p.settings.lookahead;
    const hh = Math.min(30, Math.max(16, this.lw * 0.3));
    // falling hits
    for (const e of p.events) {
      const i = this.lane(e.midi); if (i < 0) continue;
      const bottom = this.hitY - (e.t - p.pos) * ppb; const top = bottom - hh;
      if (top > this.hitY || bottom < -10) continue;
      if ((e.state === 'hit' || e.state === 'auto') && bottom > this.hitY - 2) continue;
      const foot = e.limb === 'F';
      const w = this.lw * (foot ? 0.92 : 0.76); const x = i * this.lw + (this.lw - w) / 2;
      const col = this.color(e.limb, e.midi); const b = Math.min(bottom, this.hitY); const h = Math.max(b - top, 4);
      g.globalAlpha = e.state === 'missed' ? 0.4 : e.req ? 1 : 0.55;
      g.fillStyle = col; g.shadowColor = col; g.shadowBlur = e.req ? 12 : 0;
      g.beginPath(); g.roundRect(x, top, w, h, foot ? 4 : 10); g.fill(); g.shadowBlur = 0;
      g.strokeStyle = this.limbColor(e.limb); g.lineWidth = 2.2; g.stroke();
      if (foot) { g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(x + 3, b - 4, w - 6, 3); }
      if (isOpenHat(e.midi) && w > 14) { g.strokeStyle = '#0b1020'; g.lineWidth = 2; g.beginPath(); g.arc(x + w / 2, top + h / 2, Math.min(7, h / 2 - 2), 0, 6.2832); g.stroke(); }
      if (this.opts.sticking && e.sticking && e.sticking !== 'F' && w > 14 && h > 14) this.stickBadge(g, e.sticking, x + w / 2, top - 11, Math.min(9, w * 0.35));
      g.globalAlpha = 1;
    }
    // hit line glow
    g.fillStyle = p.waiting ? 'rgba(250,204,21,.9)' : (css.getPropertyValue('--accent').trim() || '#22d3ee');
    g.fillRect(0, this.hitY - 2, this.W, 2);
    // pads
    const now = performance.now(); const wanted = new Map();
    if (p.waiting) for (const e of p.events) if (e.req && e.state === 'pending' && Math.abs(e.t - p.pos) < 0.02) wanted.set(padByMidi(e.midi)?.id, e.sticking);
    this.pads.forEach((pd, i) => {
      const pr = this.pressed.get(pd.id); const down = this.held.has(pd.id) || (pr && pr.until > now);
      this.drawPad(g, pd, i, down, wanted.has(pd.id), wanted.get(pd.id));
    });
    // particles (sparks, confetti, stars, firework trails)
    for (const q of this.parts) { q.age += dt; q.px = q.x; q.py = q.y; q.x += q.vx * dt; q.y += q.vy * dt; q.vy += (q.grav ?? 360) * dt; if (q.spin) q.rot += q.spin * dt; }
    this.parts = this.parts.filter((q) => q.age < q.life);
    for (const q of this.parts) {
      g.globalAlpha = Math.max(0, 1 - q.age / q.life); g.fillStyle = q.color; g.strokeStyle = q.color;
      if (q.trail) { g.lineWidth = q.size; g.beginPath(); g.moveTo(q.px, q.py); g.lineTo(q.x, q.y); g.stroke(); }
      else if (q.star) { g.save(); g.translate(q.x, q.y); g.rotate(q.rot); g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? q.size * 0.45 : q.size; const an = (i / 10) * Math.PI * 2 - Math.PI / 2; g.lineTo(Math.cos(an) * r, Math.sin(an) * r); } g.closePath(); g.fill(); g.restore(); }
      else if (q.rect) { g.save(); g.translate(q.x, q.y); g.rotate(q.rot); g.fillRect(-q.size / 2, -q.size / 4, q.size, q.size / 2); g.restore(); }
      else g.fillRect(q.x, q.y, q.size || 3, q.size || 3);
    }
    g.globalAlpha = 1;
    // shaped effects: rings, beams, shockwaves, flashes, banners, misses
    for (const f of this.fx) f.age += dt;
    this.fx = this.fx.filter((f) => f.age < f.life);
    for (const f of this.fx) {
      if (f.age < 0) continue; const p = f.age / f.life, ease = 1 - (1 - p) * (1 - p);
      if (f.kind === 'ring') { g.globalAlpha = 1 - p; g.strokeStyle = f.color; g.lineWidth = f.w * (1 - p) + 1; g.beginPath(); g.arc(f.x, f.y, f.r * ease, 0, Math.PI * 2); g.stroke(); }
      else if (f.kind === 'beam') { const gr = g.createLinearGradient(0, f.y, 0, f.y - f.h); gr.addColorStop(0, f.color + 'ee'); gr.addColorStop(1, f.color + '00'); g.globalAlpha = (1 - p) * 0.9; g.fillStyle = gr; g.fillRect(f.x - f.w / 2, f.y - f.h, f.w, f.h); }
      else if (f.kind === 'shock') { const half = (f.k >= 1.5 ? this.W : 260 * f.k) * ease; const gr = g.createLinearGradient(f.x - half, 0, f.x + half, 0); gr.addColorStop(0, f.color + '00'); gr.addColorStop(0.5, f.color + 'ff'); gr.addColorStop(1, f.color + '00'); g.globalAlpha = 1 - p; g.fillStyle = gr; g.fillRect(f.x - half, f.y - 3 - 6 * (1 - p), half * 2, 6 + 6 * (1 - p)); }
      else if (f.kind === 'flash') { const rg = g.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r); rg.addColorStop(0, '#ffffffcc'); rg.addColorStop(1, f.color + '00'); g.globalAlpha = 1 - p; g.fillStyle = rg; g.fillRect(f.x - f.r, f.y - f.r, f.r * 2, f.r * 2); }
      else if (f.kind === 'banner') { g.globalAlpha = p < 0.2 ? p / 0.2 : 1 - (p - 0.2) / 0.8; g.fillStyle = f.color; g.textAlign = 'center'; g.font = `800 ${28 + 18 * (1 - p)}px system-ui`; g.shadowColor = f.color; g.shadowBlur = 18; g.fillText(f.text, this.W / 2, this.hitY * 0.42 - 20 * p); g.shadowBlur = 0; }
      else if (f.kind === 'miss') { g.globalAlpha = (1 - p) * 0.9; g.fillStyle = '#f87171'; g.fillRect(f.x - f.w / 2, f.y - 4, f.w, 4 + 10 * p); }
    }
    g.globalAlpha = 1;
    for (const q of this.pops) { q.age += dt; q.y -= 40 * dt; }
    this.pops = this.pops.filter((q) => q.age < 0.9);
    g.textAlign = 'center'; g.font = '700 16px system-ui';
    for (const q of this.pops) { g.globalAlpha = 1 - q.age / 0.9; g.fillStyle = q.color; g.fillText(q.text, q.x, q.y); }
    g.globalAlpha = 1;
  }
}
