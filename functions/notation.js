// Compact drum notation parser + sheet-index builder (shared by scripts, server and harvester).
import fs from 'node:fs';
import path from 'node:path';
import { KIT, limbOf } from '../public/js/shared/kit.js';
import { finalizeLesson } from '../public/js/shared/lesson.js';

const NAMES = new Map();
for (const p of KIT) { for (const k of [p.id, p.label, p.name, String(p.midi)]) NAMES.set(String(k).toLowerCase(), p.midi); }
NAMES.set('oh', 46); NAMES.set('hho', 46); NAMES.set('open', 46); NAMES.set('openhat', 46); NAMES.set('kick', 36); NAMES.set('bd', 36); NAMES.set('sd', 38); NAMES.set('cc', 49); NAMES.set('tom', 50);

/** "HH" "sn" "snare" "46" -> General MIDI drum number (HHO / OH = open hat). */
export function padToMidi(name) {
  const m = NAMES.get(String(name).toLowerCase());
  if (m == null) throw new Error(`Bad pad "${name}"`);
  return m;
}

/** "HH+K:1/2 SN>:1 R:1 | ..." -> {notes:[{t,d,midi,acc?}], length}. Beats; R = rest; a trailing > marks an accent, ~ a ghost note; '|' is ignored. */
export function parseTrackLen(src) {
  const notes = [];
  let t = 0;
  for (const tok of src.replace(/\|/g, ' ').trim().split(/\s+/)) {
    if (!tok) continue;
    const [what, durStr] = tok.split(':');
    if (durStr === undefined) throw new Error(`Missing duration in "${tok}"`);
    const d = durStr.includes('/') ? durStr.split('/').reduce((a, b) => a / b) : parseFloat(durStr);
    if (!(d > 0)) throw new Error(`Bad duration in "${tok}"`);
    if (what !== 'R') for (let n of what.split('+')) {
      let acc; if (n.endsWith('>')) { acc = 'a'; n = n.slice(0, -1); } else if (n.endsWith('~')) { acc = 'g'; n = n.slice(0, -1); }
      notes.push({ t: round(t), d: 0.25, midi: padToMidi(n), ...(acc ? { acc } : {}) });
    }
    t += d;
  }
  return { notes, length: round(t) };
}
export const parseTrack = (src) => parseTrackLen(src).notes;
const round = (x) => Math.round(x * 1000) / 1000;

/** Source sheet {H, F, D?, repeat?, ...} -> lesson. H = hands pattern, F = feet pattern, D = mixed pattern (split by limb). repeat = bars-aligned loop count. */
export function compileSheet(src) {
  const parts = [];
  for (const k of ['H', 'F', 'D']) if (src[k]) parts.push(parseTrackLen(src[k]));
  const timeSig = src.timeSig || [4, 4]; const bpb = (timeSig[0] * 4) / timeSig[1];
  const len = Math.ceil(Math.max(0, ...parts.map((p) => p.length)) / bpb - 1e-9) * bpb;
  const reps = Math.max(1, src.repeat || 1); const H = [], F = [];
  for (const p of parts) for (let r = 0; r < reps; r++) for (const n of p.notes) (limbOf(n.midi) === 'F' ? F : H).push({ ...n, t: round(n.t + r * len) });
  const tracks = [];
  if (H.length) tracks.push({ limb: 'H', role: 'hands', notes: H });
  if (F.length) tracks.push({ limb: 'F', role: 'feet', notes: F });
  return finalizeLesson({
    id: src.id, title: src.title, composer: src.composer, genre: src.genre, level: src.level,
    bpm: src.bpm, timeSig, tracks,
    license: src.license, source: src.source || 'Tambolero starter pack', creator: src.creator || 'Tambolero',
  });
}

let liveCache = { sig: '', body: '' };
/** Cheap change signature: every sheet folder's mtime + file count. */
export function sheetsSignature(sheetsDir) {
  const parts = [];
  for (const d of fs.existsSync(sheetsDir) ? fs.readdirSync(sheetsDir, { withFileTypes: true }) : []) {
    if (!d.isDirectory()) continue; const p = path.join(sheetsDir, d.name);
    parts.push(`${d.name}:${fs.statSync(p).mtimeMs}:${fs.readdirSync(p).length}`);
  }
  return parts.join('|');
}
/** index.json body, rebuilt only when a sheet folder changed (served by the web container even if another container wrote the files). */
export function liveIndex(sheetsDir) {
  const sig = sheetsSignature(sheetsDir);
  if (sig !== liveCache.sig || !liveCache.body) { rebuildIndex(sheetsDir); liveCache = { sig, body: fs.readFileSync(path.join(sheetsDir, 'index.json'), 'utf8') }; }
  return liveCache.body;
}

/** Walk sheetsDir/{starter,harvested,...}/*.json and write sheetsDir/index.json (metadata only). */
export function rebuildIndex(sheetsDir) {
  const items = [];
  for (const sub of fs.existsSync(sheetsDir) ? fs.readdirSync(sheetsDir, { withFileTypes: true }) : []) {
    if (!sub.isDirectory() || sub.name.startsWith('_')) continue; // _hidden = moderated sheets
    for (const f of fs.readdirSync(path.join(sheetsDir, sub.name))) {
      if (!f.endsWith('.json')) continue;
      try {
        const s = JSON.parse(fs.readFileSync(path.join(sheetsDir, sub.name, f), 'utf8'));
        if (!s.license || !s.tracks) continue; // license is mandatory
        const { tracks, ...meta } = s;
        items.push({ ...meta, path: `${sub.name}/${f}` });
      } catch { /* skip bad file */ }
    }
  }
  items.sort((a, b) => a.title.localeCompare(b.title));
  fs.writeFileSync(path.join(sheetsDir, 'index.json'), JSON.stringify({ updated: new Date().toISOString(), count: items.length, items }));
  return items.length;
}
