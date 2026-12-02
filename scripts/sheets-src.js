// Starter drum sheets, generated programmatically (all original, CC0). Compiled by scripts/build-sheets.js.
// A groove is a list of bars; a bar maps a lane to a string with one character per step ('x' hit, 'o' open hat, '-' rest).
// Lanes: cr hh sn t1 t2 ft rd k hp. `spb` = steps per beat (4 = sixteenths, 3 = triplets). Times are beats (quarter notes).
// Rudiments are written as sticking tokens: R / L / - (rest), prefix f = flam, d = drag, suffix @pad (e.g. R@tom1).
import { padById, laneSpan } from '../public/js/shared/kit.js';

const LANE_PAD = { cr: 'crash', hh: 'hihat', sn: 'snare', t1: 'tom1', t2: 'tom2', ft: 'floor', rd: 'ride', k: 'kick', hp: 'pedal' };
const midiOf = (lane, ch) => (ch === 'o' ? 46 : padById(LANE_PAD[lane]).midi);
const r3 = (x) => Math.round(x * 1000) / 1000;
const LICENSE = 'CC0-1.0';
const SOURCE = 'Original (Tambolero)';

const rep = (b, n) => Array.from({ length: n }, () => b);
const rest = (n) => '-'.repeat(n);
const stepsOf = (bar) => Object.values(bar)[0].length;
/** Replace everything from step `from` on with the `over` lanes (a fill at the end of a bar). */
function tail(base, from, over) {
  const n = stepsOf(base);
  const out = {};
  for (const l of Object.keys(base)) out[l] = base[l].slice(0, from) + rest(n - from);
  for (const l of Object.keys(over)) out[l] = (out[l] || rest(n)).slice(0, from) + over[l];
  return out;
}
/** The same bar with a crash on step 0 (the hand lane is freed on that step). */
function crashOn1(base) {
  const out = { ...base, cr: `x${rest(stepsOf(base) - 1)}` };
  for (const l of ['hh', 'rd']) if (out[l]) out[l] = `-${out[l].slice(1)}`;
  return out;
}

const H4 = 'x---x---x---x---';
const H8 = 'x-x-x-x-x-x-x-x-';
const H16 = 'xxxxxxxxxxxxxxxx';
const BACK = '----x-------x---';
const K13 = 'x-------x-------';
const SH = 'x-xx-xx-xx-x';
const SHB = '---x-----x--';

const ROCK8 = { hh: H8, sn: BACK, k: K13 };
const kv = (k) => ({ hh: H8, sn: BACK, k });

// ---- grooves ----------------------------------------------------------------------------------------------------
const GROOVES = [
  { id: 'rock-quarter-hats', title: 'Rock Beat: Quarter-Note Hats', genre: 'rock', level: 'beginner', bpm: 80, bars: rep({ hh: H4, sn: BACK, k: K13 }, 8) },
  { id: 'rock-eighth-hats', title: 'Rock Beat: Eighth-Note Hats', genre: 'rock', level: 'beginner', bpm: 90, bars: rep(ROCK8, 8) },
  { id: 'rock-kick-variations', title: 'Rock Beat: Kick Variations', genre: 'rock', level: 'beginner', bpm: 90,
    bars: [kv('x-------x-x-----'), kv('x-x-----x-------'), kv('x-----x-x-------'), kv('x-------x---x---'), kv('x-------x-x-----'), kv('x-x-----x-------'), kv('x-----x-x-------'), kv('x-------x---x---')] },
  { id: 'rock-open-hat-lift', title: 'Rock Beat: Open Hat Lift', genre: 'rock', level: 'intermediate', bpm: 100, bars: rep({ hh: 'x-x-x-x-x-x-x-o-', sn: BACK, k: K13 }, 8) },
  { id: 'rock-sixteenth-hats', title: 'Rock Beat: Sixteenth-Note Hats', genre: 'rock', level: 'intermediate', bpm: 85, bars: rep({ hh: H16, sn: BACK, k: K13 }, 8) },
  { id: 'rock-ride-beat', title: 'Rock Beat: Ride Pattern', genre: 'rock', level: 'intermediate', bpm: 100, bars: rep({ rd: H8, sn: BACK, k: 'x-------x-x-----' }, 8) },
  { id: 'rock-half-time', title: 'Rock Beat: Half-Time Feel', genre: 'rock', level: 'intermediate', bpm: 80, bars: rep({ hh: H8, sn: '--------x-------', k: 'x-----------x---' }, 8) },
  { id: 'rock-waltz', title: 'Rock Waltz in Three', genre: 'rock', level: 'beginner', bpm: 100, timeSig: [3, 4], bars: rep({ hh: 'x-x-x-x-x-x-', sn: '----x---x---', k: 'x-----------' }, 8) },
  { id: 'pop-four-on-the-floor', title: 'Pop Beat: Four on the Floor', genre: 'pop', level: 'beginner', bpm: 110, bars: rep({ hh: H8, sn: BACK, k: H4 }, 8) },
  { id: 'pop-offbeat-hats', title: 'Pop Beat: Disco Offbeat Hats', genre: 'pop', level: 'intermediate', bpm: 115, bars: rep({ hh: '--o---o---o---o-', sn: BACK, k: H4 }, 8) },
  { id: 'pop-sixteenth-groove', title: 'Pop Beat: Sixteenth Groove', genre: 'pop', level: 'intermediate', bpm: 100, bars: rep({ hh: H16, sn: BACK, k: 'x-----x---x-----' }, 8) },
  { id: 'pop-open-hat-chorus', title: 'Pop Beat: Open Hat Chorus', genre: 'pop', level: 'beginner', bpm: 105, bars: rep({ hh: 'x-x-x-x-x-x-x-o-', sn: BACK, k: 'x-----x-x-------' }, 8) },
  { id: 'funk-sixteenth-basic', title: 'Funk Groove: Basic Sixteenths', genre: 'funk', level: 'intermediate', bpm: 95, bars: rep({ hh: H16, sn: BACK, k: 'x--x--x---x--x--' }, 8) },
  { id: 'funk-snare-syncopation', title: 'Funk Groove: Snare Syncopation', genre: 'funk', level: 'intermediate', bpm: 95, bars: rep({ hh: H16, sn: '----x--x-x--x---', k: 'x-----x---x-----' }, 8) },
  { id: 'funk-open-hat-groove', title: 'Funk Groove: Open Hat Accents', genre: 'funk', level: 'advanced', bpm: 100, bars: rep({ hh: 'xxxxxxxxxxxxxxox', sn: '----x--x-x--x---', k: 'x--x--x---x--x--' }, 8) },
  { id: 'funk-two-bar-pocket', title: 'Funk Groove: Two-Bar Pocket', genre: 'funk', level: 'advanced', bpm: 100,
    bars: rep([{ hh: H16, sn: BACK, k: 'x--x--x---x--x--' }, { hh: H16, sn: '----x--x-x--x---', k: 'x-----x-x---x---' }], 4).flat() },
  { id: 'blues-slow-shuffle', title: 'Blues Shuffle: Slow', genre: 'blues', level: 'beginner', bpm: 70, spb: 3, bars: rep({ hh: SH, sn: SHB, k: 'x-----x-----' }, 8) },
  { id: 'blues-driving-shuffle', title: 'Blues Shuffle: Driving', genre: 'blues', level: 'intermediate', bpm: 120, spb: 3, bars: rep({ rd: SH, sn: SHB, k: 'x--x--x--x--' }, 8) },
  { id: 'reggae-one-drop', title: 'Reggae: One Drop', genre: 'reggae', level: 'beginner', bpm: 75, bars: rep({ hh: H8, sn: '--------x-------', k: '--------x-------' }, 8) },
  { id: 'reggae-rockers', title: 'Reggae: Rockers', genre: 'reggae', level: 'intermediate', bpm: 80, bars: rep({ hh: H8, sn: '--------x-------', k: H4 }, 8) },
  { id: 'reggae-steppers', title: 'Reggae: Steppers', genre: 'reggae', level: 'intermediate', bpm: 85, bars: rep({ hh: '--x---x---x---x-', sn: '--------x-------', k: H4 }, 8) },
  { id: 'metal-double-kick', title: 'Metal: Double Kick Drive', genre: 'metal', level: 'advanced', bpm: 120, bars: rep({ hh: H8, sn: BACK, k: H16 }, 8) },
  { id: 'metal-gallop', title: 'Metal: Gallop', genre: 'metal', level: 'advanced', bpm: 110, bars: rep({ hh: H8, sn: BACK, k: 'x-xxx-xxx-xxx-xx' }, 8) },
  { id: 'metal-blast-beat', title: 'Metal: Blast Beat', genre: 'metal', level: 'advanced', bpm: 140, bars: rep({ hh: H8, sn: '-x-x-x-x-x-x-x-x', k: H8 }, 8) },
  { id: 'hiphop-boom-bap', title: 'Hip-Hop: Boom Bap', genre: 'hiphop', level: 'intermediate', bpm: 90, bars: rep({ hh: H8, sn: BACK, k: 'x-----x-x-------' }, 8) },
  { id: 'hiphop-trap-half-time', title: 'Hip-Hop: Trap Half-Time', genre: 'hiphop', level: 'intermediate', bpm: 70, bars: rep({ hh: 'x-x-x-x-xxx-x-xx', sn: '--------x-------', k: 'x-----x---x-----' }, 8) },
  { id: 'jazz-swing-ride', title: 'Jazz: Swing Ride Pattern', genre: 'jazz', level: 'intermediate', bpm: 120, spb: 3, bars: rep({ rd: 'x--x-xx--x-x', hp: '---x-----x--' }, 8) },
  { id: 'jazz-swing-comping', title: 'Jazz: Swing with Snare Comping', genre: 'jazz', level: 'advanced', bpm: 130, spb: 3,
    bars: rep([{ rd: 'x--x-xx--x-x', hp: '---x-----x--', sn: '-----x------' }, { rd: 'x--x-xx--x-x', hp: '---x-----x--', sn: '--------x---' }, { rd: 'x--x-xx--x-x', hp: '---x-----x--', k: 'x--x--x--x--', sn: '-----x---x--' }, { rd: 'x--x-xx--x-x', hp: '---x-----x--', sn: '-----x------' }], 2).flat() },
  { id: 'jazz-waltz', title: 'Jazz: Waltz Ride Pattern', genre: 'jazz', level: 'intermediate', bpm: 140, timeSig: [3, 4], spb: 3, bars: rep({ rd: 'x--x-xx--', hp: '---x--x--', sn: '-----x---' }, 8) },
  { id: 'latin-bossa-nova', title: 'Latin: Bossa Nova', genre: 'latin', level: 'intermediate', bpm: 120, bars: rep({ hh: H8, sn: 'x--x--x---x-x---', k: 'x-----x-x-----x-' }, 8) },
  { id: 'latin-samba', title: 'Latin: Samba', genre: 'latin', level: 'advanced', bpm: 100, bars: rep({ hh: H16, sn: '----x-------x---', k: 'x--xx--xx--xx--x' }, 8) },
  { id: 'kids-boom-clap', title: 'Kids: Boom Clap', genre: 'kids', level: 'beginner', bpm: 70, bars: rep({ sn: BACK, k: K13 }, 8) },
  { id: 'kids-march', title: 'Kids: Marching Band', genre: 'kids', level: 'beginner', bpm: 90, bars: rep({ sn: 'x-x-x-xxx-x-x-xx', k: K13 }, 8) },
  { id: 'kids-tom-train', title: 'Kids: Tom Tom Train', genre: 'kids', level: 'beginner', bpm: 80, bars: rep({ t1: 'x---x-----------', t2: '--------x-------', ft: '------------x---', k: 'x-------x-------' }, 8) },
  { id: 'kids-crash-and-go', title: 'Kids: Crash and Go', genre: 'kids', level: 'beginner', bpm: 85, bars: [crashOn1(ROCK8), ...rep(ROCK8, 3), crashOn1(ROCK8), ...rep(ROCK8, 3)] },
];

// ---- fills ------------------------------------------------------------------------------------------------------
const CG = crashOn1(ROCK8);
const fillSheet = (id, title, level, bpm, fill) => ({ id, title: `Fill: ${title}`, genre: 'fills', level, bpm, bars: [ROCK8, ROCK8, ROCK8, fill, CG, ROCK8, ROCK8, fill] });
const SHUF = { hh: SH, sn: SHB, k: 'x-----x-----' };
const TRIP = tail(SHUF, 6, { sn: 'xxx---', t1: '---x--', t2: '----x-', ft: '-----x' });
const BUILD_A = tail(ROCK8, 8, { sn: 'x-x-x-x-' });
const BUILD_B = { sn: 'xxxxxxxx--------', t1: '--------xx------', t2: '----------xx----', ft: '------------xxxx', k: 'x---------------' };
const FILLS = [
  fillSheet('fill-snare-eighths', 'Snare Eighths', 'beginner', 80, tail(ROCK8, 12, { sn: 'x-x-' })),
  fillSheet('fill-snare-sixteenths', 'Snare Sixteenths', 'beginner', 80, tail(ROCK8, 12, { sn: 'xxxx' })),
  fillSheet('fill-tom-walkdown', 'Tom Walk-Down', 'beginner', 80, tail(ROCK8, 8, { t1: 'x-------', t2: '--x-----', ft: '----x-x-' })),
  fillSheet('fill-sixteenth-tom-run', 'Sixteenth Tom Run', 'intermediate', 90, tail(ROCK8, 12, { t1: 'xx--', t2: '--x-', ft: '---x' })),
  fillSheet('fill-snare-then-toms', 'Snare Then Toms', 'intermediate', 90, tail(ROCK8, 8, { sn: 'xxxx----', t1: '----xx--', ft: '------xx' })),
  fillSheet('fill-kick-snare-sixteenths', 'Kick and Snare Sixteenths', 'intermediate', 90, tail(ROCK8, 12, { sn: 'x-x-', k: '-x-x' })),
  { id: 'fill-triplet-toms', title: 'Fill: Triplet Toms', genre: 'fills', level: 'intermediate', bpm: 80, spb: 3, bars: [SHUF, SHUF, SHUF, TRIP, crashOn1(SHUF), SHUF, SHUF, TRIP] },
  fillSheet('fill-around-the-kit', 'Around the Kit', 'advanced', 100, { sn: 'xxxx------------', t1: '----xxxx--------', t2: '--------xxxx----', ft: '------------xxxx' }),
  { id: 'fill-two-bar-build', title: 'Fill: Two-Bar Build', genre: 'fills', level: 'advanced', bpm: 100, bars: [ROCK8, ROCK8, BUILD_A, BUILD_B, CG, ROCK8, BUILD_A, BUILD_B] },
];

// ---- rudiments --------------------------------------------------------------------------------------------------
const RUDIMENTS = [
  { id: 'rudiment-single-stroke-roll', title: 'Rudiment: Single Stroke Roll', level: 'beginner', bpm: 70, cycle: 'R L R L R L R L', bars: 4 },
  { id: 'rudiment-double-stroke-roll', title: 'Rudiment: Double Stroke Roll', level: 'beginner', bpm: 65, cycle: 'R R L L R R L L', bars: 4 },
  { id: 'rudiment-single-stroke-four', title: 'Rudiment: Single Stroke Four', level: 'intermediate', bpm: 70, cycle: 'R L R L - - - - L R L R - - - -', bars: 4 },
  { id: 'rudiment-single-stroke-seven', title: 'Rudiment: Single Stroke Seven', level: 'advanced', bpm: 70, cycle: 'R L R L R L R - L R L R L R L -', bars: 4 },
  { id: 'rudiment-triplet-singles', title: 'Rudiment: Triplet Singles', level: 'beginner', bpm: 70, spb: 3, cycle: 'R L R L R L', bars: 4 },
  { id: 'rudiment-single-paradiddle', title: 'Rudiment: Single Paradiddle', level: 'beginner', bpm: 70, cycle: 'R L R R L R L L', bars: 4 },
  { id: 'rudiment-double-paradiddle', title: 'Rudiment: Double Paradiddle', level: 'intermediate', bpm: 65, spb: 3, cycle: 'R L R L R R L R L R L L', bars: 4 },
  { id: 'rudiment-triple-paradiddle', title: 'Rudiment: Triple Paradiddle', level: 'advanced', bpm: 65, cycle: 'R L R L R L R R L R L R L R L L', bars: 4 },
  { id: 'rudiment-paradiddle-diddle', title: 'Rudiment: Paradiddle-Diddle', level: 'intermediate', bpm: 65, spb: 3, cycle: 'R L L R R L L R R L L R', bars: 4 },
  { id: 'rudiment-paradiddle-around-the-toms', title: 'Rudiment: Paradiddle Around the Toms', level: 'advanced', bpm: 70,
    cycle: 'R@snare L@tom1 R@tom2 R@floor L@snare R@tom1 L@tom2 L@floor', bars: 4 },
  { id: 'rudiment-flam', title: 'Rudiment: Flam', level: 'beginner', bpm: 70, cycle: 'fR - - - fL - - -', bars: 4 },
  { id: 'rudiment-flam-tap', title: 'Rudiment: Flam Tap', level: 'intermediate', bpm: 70, cycle: 'fR R fL L', bars: 4 },
  { id: 'rudiment-flam-accent', title: 'Rudiment: Flam Accent', level: 'intermediate', bpm: 65, spb: 3, cycle: 'fR L R fL R L', bars: 4 },
  { id: 'rudiment-flam-paradiddle', title: 'Rudiment: Flam Paradiddle', level: 'advanced', bpm: 65, cycle: 'fR L R R fL R L L', bars: 4 },
  { id: 'rudiment-drag', title: 'Rudiment: Drag', level: 'intermediate', bpm: 65, cycle: 'dR - - - dL - - -', bars: 4 },
  { id: 'rudiment-five-stroke-roll', title: 'Rudiment: Five Stroke Roll', level: 'intermediate', bpm: 70, cycle: 'R R L L R - - - L L R R L - - -', bars: 4 },
  { id: 'rudiment-seven-stroke-roll', title: 'Rudiment: Seven Stroke Roll', level: 'intermediate', bpm: 65, cycle: 'R R L L R R L - L L R R L L R -', bars: 4 },
  { id: 'rudiment-nine-stroke-roll', title: 'Rudiment: Nine Stroke Roll', level: 'advanced', bpm: 60, cycle: 'R R L L R R L L R - - - - - - - L L R R L L R R L - - - - - - -', bars: 4 },
  { id: 'rudiment-six-stroke-roll', title: 'Rudiment: Six Stroke Roll', level: 'intermediate', bpm: 70, cycle: 'R L L R R L - - L R R L L R - -', bars: 4 },
];

// ---- feet -------------------------------------------------------------------------------------------------------
const FEET = [
  { id: 'feet-kick-singles', title: 'Feet: Kick Singles', genre: 'rudiments', level: 'beginner', bpm: 80, bars: rep({ k: 'x-x-x-x-x-x-x-x-' }, 8) },
  { id: 'feet-kick-doubles', title: 'Feet: Kick Doubles', genre: 'rudiments', level: 'intermediate', bpm: 70, bars: rep({ k: 'xx--xx--xx--xx--' }, 8) },
  { id: 'feet-kick-and-hat-pedal', title: 'Feet: Kick and Hat Pedal', genre: 'rudiments', level: 'intermediate', bpm: 75, bars: rep({ k: 'x---x---x---x---', hp: '--x---x---x---x-' }, 8) },
];

// ---- compilers --------------------------------------------------------------------------------------------------
function finish(meta, notesByLimb) {
  const tracks = [];
  for (const limb of ['H', 'F']) {
    const notes = (notesByLimb[limb] || []).sort((a, b) => a.t - b.t || a.midi - b.midi);
    if (notes.length) tracks.push({ limb, role: limb === 'F' ? 'feet' : 'hands', notes });
  }
  const all = tracks.flatMap((t) => t.notes);
  const [minLane, maxLane] = laneSpan(all);
  const limbs = tracks.length === 2 ? 'both' : tracks[0].limb === 'F' ? 'feet' : 'hands';
  return {
    id: meta.id, title: meta.title, composer: 'Tambolero', genre: meta.genre, level: meta.level, bpm: meta.bpm, timeSig: meta.timeSig || [4, 4],
    limbs, tracks, license: LICENSE, source: SOURCE, creator: 'Tambolero', minLane, maxLane,
    duration: r3(Math.max(...all.map((n) => n.t + n.d))), noteCount: all.length,
  };
}

function compileGroove(g) {
  const spb = g.spb || 4;
  const by = { H: [], F: [] };
  const beatsPerBar = (g.timeSig || [4, 4])[0];
  g.bars.forEach((bar, bi) => {
    for (const [lane, str] of Object.entries(bar)) {
      if (str.length !== beatsPerBar * spb) throw new Error(`${g.id} bar ${bi + 1} lane ${lane}: ${str.length} steps, expected ${beatsPerBar * spb}`);
      [...str].forEach((ch, i) => {
        if (ch !== 'x' && ch !== 'o') return;
        const pad = padById(LANE_PAD[lane]);
        by[pad.limb === 'F' ? 'F' : 'H'].push({ t: r3(bi * beatsPerBar + i / spb), d: r3(0.9 / spb), midi: midiOf(lane, ch) });
      });
    }
  });
  return finish(g, by);
}

function compileRudiment(r) {
  const spb = r.spb || 4;
  const tokens = r.cycle.split(/\s+/).map((tok) => {
    const m = /^([fd]?)([RL-])(?:@(\w+))?$/.exec(tok);
    if (!m) throw new Error(`${r.id}: bad token ${tok}`);
    return { kind: m[1], hand: m[2], pad: m[3] || 'snare' };
  });
  const total = r.bars * 4 * spb;
  if (total % tokens.length) throw new Error(`${r.id}: cycle of ${tokens.length} does not fit ${total} steps`);
  const lead = tokens.some((x) => x.kind === 'd') ? 0.25 : tokens.some((x) => x.kind === 'f') ? 0.125 : 0;
  const notes = [];
  for (let i = 0; i < total; i++) {
    const tk = tokens[i % tokens.length];
    if (tk.hand === '-') continue;
    const midi = padById(tk.pad).midi;
    const t = r3(lead + i / spb);
    const other = tk.hand === 'R' ? 'L' : 'R';
    if (tk.kind === 'f') notes.push({ t: r3(t - 0.125), d: 0.06, midi, sticking: other });
    if (tk.kind === 'd') { notes.push({ t: r3(t - 0.1875), d: 0.05, midi, sticking: other }); notes.push({ t: r3(t - 0.09375), d: 0.05, midi, sticking: other }); }
    notes.push({ t, d: r3(0.9 / spb), midi, sticking: tk.hand });
  }
  return finish({ ...r, genre: 'rudiments' }, { H: notes });
}

export const ALL = [...GROOVES.map(compileGroove), ...FILLS.map(compileGroove), ...RUDIMENTS.map(compileRudiment), ...FEET.map(compileGroove)];
export default ALL;
