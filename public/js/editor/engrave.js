// Percussion-staff SVG engraver for printing / PDF. Pure: sheet -> array of SVG strings (one per system).
// One five-line staff with a percussion clef (two bars). Pads sit on conventional lines/spaces: kick bottom space, floor tom and snare in
// the spaces, toms above, ride on the top line, hi-hat above the staff, crash on the first ledger line, pedal hi-hat below.
// Cymbals and hats use x noteheads (open hat adds a circle), drums use oval heads. Stems go UP for hands and DOWN for feet.
// Features: time signature, beams (eighths and shorter, per beat), dots, rests (gaps in a voice are filled), accents (>), ghost notes (parentheses),
// optional pad labels, bar lines. Timing is quantized to a 16th note (0.25 beat) for engraving; the lesson data itself is never changed.
import { padByMidi, limbOf } from '../shared/kit.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const VALUES = [4, 3, 2, 1.5, 1, 0.75, 0.5, 0.25]; // engravable durations in beats
const HIT_VALUES = [1, 0.75, 0.5, 0.25]; // a hit is shown as at most a quarter note, the rest of the gap is a rest

const S = 9; // staff line gap
const BASE = 58, WIDTH = 760;
// pad id -> {step: 0 = bottom line, 1 = first space, ...; head: 'x' | 'o'}
const SPOT = {
  kick: { step: 1, head: 'o' }, floor: { step: 3, head: 'o' }, snare: { step: 5, head: 'o' }, tom2: { step: 6, head: 'o' }, tom1: { step: 7, head: 'o' },
  ride: { step: 8, head: 'x' }, hihat: { step: 9, head: 'x' }, crash: { step: 10, head: 'x' }, pedal: { step: -1, head: 'x' },
};

const quant = (x) => Math.round(x * 4) / 4;
function pieces(dur) { const out = []; let r = dur; while (r > 1e-6) { const v = VALUES.find((x) => x <= r + 1e-6) || 0.25; out.push(v); r -= v; } return out; }

export function engrave(sheet, { measuresPerSystem = 4, width = WIDTH, letters = false, beatsPerBar } = {}) {
  const bpb = beatsPerBar || (sheet.timeSig ? (sheet.timeSig[0] * 4) / sheet.timeSig[1] : 4);
  const hits = [];
  for (const tr of sheet.tracks || []) for (const n of tr.notes) { const pad = padByMidi(n.midi); if (pad) hits.push({ t: quant(n.t), pad, midi: n.midi, acc: n.acc, up: limbOf(n.midi) === 'H' }); }
  if (!hits.length) return [];
  const bars = Math.max(1, Math.max(...hits.map((h) => Math.floor(h.t / bpb + 1e-6))) + 1);
  const yb = 13 * S, top = yb - 4 * S, H = yb + 8 * S;
  const yOf = (step) => yb - (step * S) / 2;
  const systems = [];
  for (let b0 = 0; b0 < bars; b0 += measuresPerSystem) {
    const nb = Math.min(measuresPerSystem, bars - b0), first = b0 === 0;
    const left = BASE + (first ? 30 : 8), mw = (width - left - 10) / measuresPerSystem, right = left + nb * mw;
    const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${H}" width="${width}" height="${H}" font-family="Georgia,serif">`];
    for (let i = 0; i < 5; i++) out.push(`<line x1="${BASE - 10}" x2="${right}" y1="${yb - i * S}" y2="${yb - i * S}" stroke="#000" stroke-width="1"/>`);
    out.push(`<rect x="${BASE - 4}" y="${yb - 3 * S}" width="4" height="${2 * S}" fill="#000"/><rect x="${BASE + 4}" y="${yb - 3 * S}" width="4" height="${2 * S}" fill="#000"/>`);
    out.push(`<line x1="${BASE - 10}" x2="${BASE - 10}" y1="${top}" y2="${yb}" stroke="#000"/>`);
    out.push(`<text x="${BASE - 56}" y="${top - 14}" font-size="11" fill="#555">m. ${b0 + 1}</text>`);
    for (let k = 1; k <= nb; k++) out.push(`<line x1="${left + k * mw}" x2="${left + k * mw}" y1="${top}" y2="${yb}" stroke="#000"/>`);
    if (first) { const [a, b] = sheet.timeSig || [4, 4]; out.push(`<text x="${BASE + 22}" y="${yb - 2 * S - 2}" font-size="19" font-weight="bold" text-anchor="middle">${a}</text><text x="${BASE + 22}" y="${yb}" font-size="19" font-weight="bold" text-anchor="middle">${b}</text>`); }

    const xOf = (bar, t) => left + (bar - b0) * mw + 14 + ((t - bar * bpb) / bpb) * (mw - 22);
    for (const up of [true, false]) { // two voices: hands (stems up) and feet (stems down)
      const events = [];
      for (let bar = b0; bar < b0 + nb; bar++) {
        const inBar = hits.filter((h) => Math.floor(h.t / bpb + 1e-6) === bar && h.up === up);
        const barEnd = (bar + 1) * bpb; const byT = new Map(); for (const h of inBar) { if (!byT.has(h.t)) byT.set(h.t, []); byT.get(h.t).push(h); }
        const times = [...byT.keys()].sort((a, b) => a - b);
        const addRest = (from, to) => { let t = from; for (const v of pieces(to - from)) { events.push({ rest: true, t, v, bar }); t += v; } };
        if (!times.length) { if (up && !hits.some((h) => Math.floor(h.t / bpb + 1e-6) === bar)) events.push({ rest: true, t: bar * bpb, v: 4, bar, whole: true }); continue; }
        let cursor = bar * bpb;
        times.forEach((t, i) => {
          if (t > cursor + 1e-6) addRest(cursor, t);
          const next = i + 1 < times.length ? times[i + 1] : barEnd; const gap = next - t;
          const v = HIT_VALUES.find((x) => x <= gap + 1e-6) || 0.25;
          events.push({ t, v, bar, hs: byT.get(t) });
          if (gap - v > 1e-6) addRest(t + v, next);
          cursor = next;
        });
      }
      for (const e of events) {
        e.x = e.whole ? left + (e.bar - b0) * mw + mw / 2 : xOf(e.bar, e.t);
        if (e.rest) continue;
        e.heads = e.hs.map((h) => ({ ...h, spot: SPOT[h.pad.id], y: yOf(SPOT[h.pad.id].step) })).sort((a, b) => a.spot.step - b.spot.step);
        const ys = e.heads.map((h) => h.y); e.top = Math.min(...ys); e.bot = Math.max(...ys);
      }
      // beams: consecutive stemmed events of 8th or shorter inside one beat
      const beamed = new Set(); const runs = []; let run = [];
      const flush = () => { if (run.length >= 2) runs.push(run); run = []; };
      for (const e of events) {
        if (!e.rest && e.v <= 0.5 && (!run.length || (Math.floor(run[0].t + 1e-6) === Math.floor(e.t + 1e-6) && Math.abs(run[run.length - 1].t + run[run.length - 1].v - e.t) < 1e-6))) run.push(e);
        else { flush(); if (!e.rest && e.v <= 0.5) run.push(e); }
      }
      flush();
      for (const r of runs) {
        const beamY = up ? Math.min(...r.map((e) => e.top)) - 3.4 * S : Math.max(...r.map((e) => e.bot)) + 3.4 * S;
        r.forEach((e) => { e.beamY = beamY; beamed.add(e); });
        const sx = (e) => (up ? e.x + 5 : e.x - 5);
        out.push(`<line x1="${sx(r[0])}" x2="${sx(r[r.length - 1])}" y1="${beamY}" y2="${beamY}" stroke="#000" stroke-width="3.6"/>`);
        for (let i = 0; i + 1 < r.length; i++) if (r[i].v <= 0.25 && r[i + 1].v <= 0.25) { const yy = beamY + (up ? 5.5 : -5.5); out.push(`<line x1="${sx(r[i])}" x2="${sx(r[i + 1])}" y1="${yy}" y2="${yy}" stroke="#000" stroke-width="3"/>`); }
        for (let i = 0; i < r.length; i++) if (r[i].v <= 0.25 && !(i > 0 && r[i - 1].v <= 0.25) && !(i + 1 < r.length && r[i + 1].v <= 0.25)) { const yy = beamY + (up ? 5.5 : -5.5); out.push(`<line x1="${sx(r[i])}" x2="${sx(r[i]) + (i ? -7 : 7)}" y1="${yy}" y2="${yy}" stroke="#000" stroke-width="3"/>`); }
      }
      for (const e of events) {
        const x = e.x;
        if (e.rest) { drawRest(out, x, up ? yb : yb + S * 1.4, e.v, e.whole); continue; }
        for (const h of e.heads) {
          const y = h.y;
          if (h.spot.step >= 10) for (let st = 10; st <= h.spot.step; st += 2) out.push(`<line x1="${x - 9}" x2="${x + 9}" y1="${yOf(st)}" y2="${yOf(st)}" stroke="#000"/>`);
          if (h.spot.head === 'x') {
            out.push(`<path d="M${x - 4.5} ${y - 4.5} L${x + 4.5} ${y + 4.5} M${x - 4.5} ${y + 4.5} L${x + 4.5} ${y - 4.5}" stroke="#000" stroke-width="1.7" fill="none"/>`);
            if (h.midi === 46) out.push(`<circle cx="${x}" cy="${y - 10}" r="3" fill="none" stroke="#000" stroke-width="1.2"/>`);
          } else out.push(`<ellipse cx="${x}" cy="${y}" rx="5.6" ry="4.2" transform="rotate(-20 ${x} ${y})" fill="#000" stroke="#000" stroke-width="1.3"/>`);
          if (h.acc === 'g') out.push(`<text x="${x - 13}" y="${y + 5}" font-size="14" font-family="sans-serif">(</text><text x="${x + 7}" y="${y + 5}" font-size="14" font-family="sans-serif">)</text>`);
          if (h.acc === 'a') out.push(`<text x="${x - 5}" y="${up ? y - (h.midi === 46 ? 16 : 9) : y + 20}" font-size="13" font-weight="bold" font-family="sans-serif">&gt;</text>`);
          if (letters) out.push(`<text x="${x + 9}" y="${y + 3}" font-size="7.5" font-family="sans-serif" fill="#555">${esc(h.pad.label)}</text>`);
        }
        if (e.v < 4 && e.v !== 3) {
          const sx = up ? x + 5 : x - 5, y1 = up ? e.bot : e.top;
          const y2 = beamed.has(e) ? e.beamY : up ? e.top - 3.4 * S : e.bot + 3.4 * S;
          out.push(`<line x1="${sx}" x2="${sx}" y1="${y1}" y2="${y2}" stroke="#000" stroke-width="1.2"/>`);
          if (!beamed.has(e)) { const flags = e.v <= 0.25 ? 2 : e.v <= 0.75 ? 1 : 0; for (let f = 0; f < flags; f++) { const fy = y2 + (up ? f * 5 : -f * 5); out.push(`<path d="M${sx} ${fy} q ${up ? '9 6 5 16' : '9 -6 5 -16'}" fill="none" stroke="#000" stroke-width="1.6"/>`); } }
        }
        if (e.v === 0.75) out.push(`<circle cx="${x + 11}" cy="${e.heads[0].y - 2}" r="1.6"/>`);
      }
    }
    out.push('</svg>');
    systems.push(out.join(''));
  }
  return systems;
}

function drawRest(out, x, yb, v, whole) {
  const dot = [3, 1.5, 0.75].includes(v);
  if (v === 4 || v === 3) out.push(`<rect x="${x - 6}" y="${yb - 3 * S}" width="12" height="${S / 2}" fill="#000"/>`);
  else if (v === 2) out.push(`<rect x="${x - 6}" y="${yb - 2 * S - S / 2}" width="12" height="${S / 2}" fill="#000"/>`);
  else if (v === 1 || v === 1.5) out.push(`<path d="M${x - 3} ${yb - 3.6 * S} l6 ${S * 0.9} l-6 ${S * 0.9} l6 ${S * 0.9} q-6 2 -2 ${S * 0.9}" fill="none" stroke="#000" stroke-width="2"/>`);
  else { const n = v <= 0.25 ? 2 : 1; for (let i = 0; i < n; i++) out.push(`<circle cx="${x - 2}" cy="${yb - 2.7 * S + i * S * 0.9}" r="2.2"/><path d="M${x + 3} ${yb - 3 * S + i * S * 0.9} L${x - 3} ${yb - 1.2 * S + i * S * 0.9}" stroke="#000" stroke-width="1.6" fill="none"/>`); }
  if (dot && !whole) out.push(`<circle cx="${x + 10}" cy="${yb - 2.4 * S}" r="1.6"/>`);
}

/** Full printable HTML fragment (title block + systems + license footer). */
export function printHtml(sheet, opts = {}) {
  const sys = engrave(sheet, opts).map((s) => `<div class="sys">${s}</div>`).join('');
  return `<div class="print-sheet"><h1>${esc(sheet.title)}</h1>
    <p class="by">${esc(sheet.composer || '')}${sheet.creator ? ` · arr. ${esc(sheet.creator)}` : ''} &nbsp; ♩ = ${esc(sheet.bpm)} &nbsp; ${esc(sheet.level)}</p>${sys}
    <p class="lic">License: ${esc(sheet.license || '')}${sheet.source ? ` · ${esc(sheet.source)}` : ''} · Made with Tambolero</p></div>`;
}
