import { Grid, SNAPS } from '../editor/grid.js';
import { playLesson } from '../audio/synth.js';
import { synth } from '../audio/shared.js';
import { soundPickerHtml, bindSoundPicker } from './soundPicker.js';
import { renderProject, captureProject, encodeMp3, encodeWav, download } from '../audio/export.js';
import { Recorder } from '../audio/recorder.js';
import { finalizeLesson, blankLesson, playable } from '../shared/lesson.js';
import { KIT_SIZES, DEFAULT_KIT_SIZE, padByMidi, limbOf } from '../shared/kit.js';
import { encodeDrumMidi } from '../shared/midi.js';
import { store } from './store.js';
import { bindPadPanel, padPanelHtml } from '../audio/padkeys.js';
import { esc } from './library.js';

const COLORS = ['#38bdf8', '#f59e0b', '#34d399', '#fb7185', '#a78bfa', '#fbbf24'];
/** Kit groups: which pads a track takes. Hits land on the active track when it takes the pad, else on the first track that does. */
export const GROUPS = {
  cymbals: { name: 'Hats & cymbals', pads: ['crash', 'hihat', 'ride'] },
  drums: { name: 'Snare & toms', pads: ['snare', 'tom1', 'tom2', 'floor'] },
  feet: { name: 'Kick & pedal', pads: ['kick', 'pedal'] },
  all: { name: 'Whole kit', pads: ['crash', 'hihat', 'ride', 'snare', 'tom1', 'tom2', 'floor', 'kick', 'pedal'] },
};
let uid = 0;
const newTrack = (i, group = 'all') => ({ id: `t${Date.now().toString(36)}${uid++}`, name: GROUPS[group].name, group, vol: 0.8, mute: false, solo: false, inLesson: true, color: COLORS[i % COLORS.length], notes: [] });
const newProject = () => ({ id: '', title: 'My groove', bpm: 100, timeSig: [4, 4], tracks: [newTrack(0, 'cymbals'), newTrack(1, 'drums'), newTrack(2, 'feet')] });

export async function renderCompose(view, id) {
  const projects = store.get().projects || {};
  const p = id && projects[id] ? structuredClone(projects[id]) : newProject();
  let active = p.tracks[0].id;

  view.innerHTML = `
  <div class="ed-top">
    <div class="ed-meta"><input id="title" value="${esc(p.title)}" style="min-width:220px"><label class="inl">BPM <input id="bpm" type="number" min="30" max="240" value="${p.bpm}" style="width:70px"></label>
      <select id="open"><option value="">Open project…</option>${Object.values(projects).map((x) => `<option value="${esc(x.id)}">${esc(x.title)}</option>`).join('')}</select></div>
    <div class="row"><button id="play" class="primary">▶ Play</button><button id="rec">● Record</button><button id="save">Save</button>
      <button id="mp3">Export MP3</button><button id="wav">WAV</button><button id="mid">MIDI</button><button id="lesson">Make lesson</button></div>
  </div>
  <div class="comp">
    <div class="tracks panel" id="tracks"></div>
    <div style="min-width:0"><div class="ed-tools row"><label class="inl">Snap <select id="snap">${Object.entries(SNAPS).map(([b, n]) => `<option value="${b}" ${+b === 0.25 ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label class="inl">Draw <select id="dyn"><option value="n">Normal hit</option><option value="a">Accent</option><option value="g">Ghost note</option></select></label>
      <label class="inl"><input id="open-hat" type="checkbox"> Open hat</label>
      <label class="inl">Size <select id="rsize"><option value="0.75">75%</option><option value="1" selected>100%</option><option value="1.25">125%</option><option value="1.5">150%</option><option value="2">200%</option></select></label>
      <label class="inl">Kit <select id="rkit">${Object.keys(KIT_SIZES).map((k) => `<option value="${k}" ${+k === DEFAULT_KIT_SIZE ? 'selected' : ''}>${k} pads</option>`).join('')}</select></label>
      <button id="rpan" type="button" title="Hand tool: drag to pan (or middle mouse). Ctrl+wheel or pinch = zoom, Shift+wheel = sideways">✋ Pan</button><button id="rfit" type="button" title="Show every pad you use and scroll to the start">Fit</button>
      <label class="inl">Zoom <input id="zoom" type="range" min="24" max="160" value="56"></label>
      <label class="inl" title="Real kit: play near the microphone (low = kick, mid = snare, high = hats). Pad keys: use your PC keys.">Record with <select id="src"><option value="mic">Real kit (microphone)</option><option value="keys" selected>Pad keys (PC keys)</option></select></label>
      <small class="muted" id="msg"></small></div>
      ${soundPickerHtml()}
      ${padPanelHtml()}
      <div id="grid" class="rollwrap"></div></div>
  </div>
  <p class="muted" style="font-size:13px">Click the grid to add hits: each one goes to the track that takes that pad (the <b>selected track</b> first). Right-click or Shift-click a hit to cycle normal, accent and ghost. <b>Record</b> counts in 4 beats, then captures the pad keys or the microphone into the matching tracks (quantized to the snap). <b>Make lesson</b> merges the tracks into a hands / feet practice sheet you can edit, practice and share.</p>`;
  const $ = (q) => view.querySelector('#' + q);
  const msg = (t) => { $('msg').textContent = t; };
  bindSoundPicker(view.querySelector('.soundpick'));

  const cur = () => p.tracks.find((t) => t.id === active) || p.tracks[0];
  const takes = (t, pad) => GROUPS[t.group || 'all'].pads.includes(pad.id);
  const grid = new Grid($('grid'), p, {
    onChange: () => {}, onSelect: () => {},
    onAudition: (m, acc) => synth.noteOn(m, acc === 'a' ? 1 : acc === 'g' ? 0.3 : 0.8, 0.2),
    trackFor: (pad) => (takes(cur(), pad) ? cur() : p.tracks.find((t) => takes(t, pad)) || cur()),
  });
  grid.opts.ppb = 56; grid.resize();

  const paintTracks = () => {
    $('tracks').innerHTML = p.tracks.map((t) => `
      <div class="trk ${t.id === active ? 'on' : ''}" data-id="${t.id}" style="border-left:4px solid ${t.color}">
        <div class="row" style="flex-wrap:nowrap"><input class="tn" value="${esc(t.name)}" style="flex:1;min-width:0"><button class="m ${t.mute ? 'primary' : ''}" title="Mute">M</button><button class="s ${t.solo ? 'primary' : ''}" title="Solo">S</button><button class="x" title="Delete track">✕</button></div>
        <select class="grp">${Object.entries(GROUPS).map(([k, g]) => `<option value="${k}" ${k === (t.group || 'all') ? 'selected' : ''}>${g.name}</option>`).join('')}</select>
        <label class="inl">Vol <input class="vol" type="range" min="0" max="1" step="0.05" value="${t.vol}"></label>
        <label class="inl"><input class="inl-lesson" type="checkbox" ${t.inLesson !== false ? 'checked' : ''}> In lesson</label>
        <small class="muted">${t.notes.length} hits</small>
      </div>`).join('') + '<button id="add">+ Add track</button>';
    $('add').onclick = () => { if (p.tracks.length >= 8) return msg('Max 8 tracks'); const t = newTrack(p.tracks.length); p.tracks.push(t); active = t.id; paintTracks(); grid.draw(); };
    $('tracks').querySelectorAll('.trk').forEach((el) => {
      const t = p.tracks.find((x) => x.id === el.dataset.id);
      el.onclick = (e) => { if (e.target.closest('input,select,button')) return; active = t.id; paintTracks(); };
      el.querySelector('.tn').oninput = (e) => { t.name = e.target.value; };
      el.querySelector('.grp').onchange = (e) => { t.group = e.target.value; };
      el.querySelector('.vol').oninput = (e) => { t.vol = +e.target.value; };
      el.querySelector('.inl-lesson').onchange = (e) => { t.inLesson = e.target.checked; };
      el.querySelector('.m').onclick = () => { t.mute = !t.mute; paintTracks(); };
      el.querySelector('.s').onclick = () => { t.solo = !t.solo; paintTracks(); };
      el.querySelector('.x').onclick = () => { if (p.tracks.length < 2) return msg('Keep at least one track'); if (!confirm(`Delete "${t.name}"?`)) return; p.tracks = p.tracks.filter((x) => x !== t); grid.lesson = p; if (active === t.id) active = p.tracks[0].id; grid.refreshPads(); paintTracks(); grid.resize(); };
    });
  };
  paintTracks();

  $('title').onchange = () => { p.title = $('title').value.trim() || 'Untitled'; };
  $('bpm').onchange = () => { p.bpm = Math.min(240, Math.max(30, +$('bpm').value || 100)); };
  $('snap').onchange = () => { grid.opts.snap = +$('snap').value; grid.draw(); };
  $('dyn').onchange = () => { grid.opts.dyn = $('dyn').value; };
  $('open-hat').onchange = () => { grid.opts.open = $('open-hat').checked; };

  // view: size / kit size / pan / fit
  $('rsize').onchange = () => { grid.setScale(+$('rsize').value); store.setSetting('gridSize', $('rsize').value); };
  $('rkit').onchange = () => { grid.setSize(+$('rkit').value); store.setSetting('gridKit', $('rkit').value); };
  $('rpan').onclick = () => { grid.opts.pan = !grid.opts.pan; $('rpan').classList.toggle('primary', grid.opts.pan); grid.cv.style.cursor = grid.opts.pan ? 'grab' : 'crosshair'; };
  $('rfit').onclick = () => grid.fit();
  { const sz = store.get().settings.gridSize, kt = store.get().settings.gridKit; if (sz) { $('rsize').value = sz; grid.setScale(+sz); } if (kt && KIT_SIZES[kt]) { $('rkit').value = kt; grid.setSize(+kt); } }
  grid.cb.onZoom = (v) => { const z = view.querySelector('#zoom'); if (z) z.value = Math.round(v); };

  $('zoom').oninput = () => { grid.opts.ppb = +$('zoom').value; grid.resize(); };
  $('open').onchange = () => { if ($('open').value) location.hash = `#/compose/${$('open').value}`; };
  const refresh = setInterval(() => { $('tracks').querySelectorAll('.trk small').forEach((el, i) => { el.textContent = `${p.tracks[i]?.notes.length ?? 0} hits`; }); }, 800);

  // playback
  let player = null, raf = 0;
  const stop = () => { player?.stop(); player = null; cancelAnimationFrame(raf); grid.playhead = null; grid.draw(); $('play').textContent = '▶ Play'; };
  const total = () => Math.max(0, ...p.tracks.flatMap((t) => t.notes.map((n) => n.t + n.d)));
  $('play').onclick = () => {
    if (player) return stop(); if (recorder.active) return;
    if (!total()) return msg('Add or record some hits first');
    player = playLesson(synth, playable(p), 0); $('play').textContent = '■ Stop'; const end = total();
    const solo = p.tracks.some((t) => t.solo);
    const hits = p.tracks.filter((t) => !t.mute && (!solo || t.solo)).flatMap((t) => t.notes).sort((a, b) => a.t - b.t); let next = 0;
    const tick = () => {
      if (!player) return; const b = player.beat(); grid.playhead = b;
      while (next < hits.length && hits[next].t <= b) grid.flash(hits[next++].midi);
      const x = b * grid.opts.ppb; if (x > grid.scroll.scrollLeft + grid.scroll.clientWidth - 40) grid.scroll.scrollLeft = x - 80;
      grid.draw(); if (b > end + 1) return stop(); raf = requestAnimationFrame(tick);
    };
    tick();
  };

  // recording (shared Recorder): pad keys or real kit via microphone, routed to the track that takes each pad
  const flat = () => p.tracks.flatMap((t) => t.notes);
  const sink = { notes: { push: (n) => { const pad = padByMidi(n.midi); if (pad) grid.trackFor(pad).notes.push({ ...n, ...(grid.opts.dyn === 'a' || grid.opts.dyn === 'g' ? { acc: grid.opts.dyn } : {}) }); }, some: (f) => flat().some(f), get length() { return flat().length; } } };
  const recorder = new Recorder({
    synth, getBpm: () => p.bpm, getSnap: () => grid.opts.snap, getTrack: () => sink,
    onFrame: (b, counting) => { grid.playhead = Math.max(0, b); msg(counting ? `Count-in… ${Math.ceil(-b)}` : `Recording… beat ${b.toFixed(1)}`); grid.draw(); },
    onChange: () => { grid.refreshPads(); grid.resize(); },
    onState: (on) => { $('rec').textContent = on ? '■ Stop recording' : '● Record'; $('rec').classList.toggle('primary', on); $('src').disabled = on; if (!on) { grid.playhead = null; grid.resize(); paintTracks(); msg('Recorded. Press Play to listen, or edit hits in the grid.'); } },
  });
  const stopRec = () => recorder.stop();
  $('rec').onclick = async () => {
    if (recorder.active) return stopRec(); if (player) stop();
    try { await recorder.start($('src').value); } catch (e) { msg('Recording error: ' + e.message + ($('src').value === 'mic' ? ' (the mic needs https:// or localhost)' : '')); }
  };

  // PC pad keys: always audition and light the pad row; while recording they are captured
  const kDown = (m) => { synth.noteOn(m, 0.85, 0.2); grid.padOn(m); if (recorder.active) recorder.hit(m); };
  const kUp = (m) => { grid.padOff(m); };
  const unKeys = bindPadPanel(view.querySelector('.padpanel'), { onDown: kDown, onUp: kUp });

  // save / export
  const save = () => { if (!p.id) p.id = `proj-${Date.now().toString(36)}`; p.title = $('title').value.trim() || 'Untitled'; store.saveProject(structuredClone(p)); msg('Project saved on this device'); };
  $('save').onclick = save;
  const exporter = (label, fn) => async () => {
    if (!total()) return msg('Nothing to export yet'); msg(`${label}: rendering…`);
    const q = playable(p);
    try { const buf = synth.engine ? await captureProject(q, synth, (s) => msg(`${label}: recording in real time… ${s}s left`)) : await renderProject(q); const base = (p.title || 'groove').replace(/[^\w-]+/g, '_'); await fn(buf, base); msg(`${label} exported`); } catch (e) { msg(`${label} failed: ${e.message}`); }
  };
  $('mp3').onclick = exporter('MP3', async (buf, base) => download(await encodeMp3(buf), `${base}.mp3`));
  $('wav').onclick = exporter('WAV', async (buf, base) => download(encodeWav(buf), `${base}.wav`));
  $('mid').onclick = () => {
    if (!total()) return msg('Nothing to export yet');
    download(new Blob([encodeDrumMidi({ bpm: p.bpm, timeSig: p.timeSig, tracks: p.tracks.map((t) => ({ name: t.name, notes: t.notes })) })], { type: 'audio/midi' }), `${(p.title || 'groove').replace(/[^\w-]+/g, '_')}.mid`);
  };

  $('lesson').onclick = () => {
    const l = blankLesson(); l.title = p.title; l.bpm = p.bpm; l.timeSig = p.timeSig; l.creator = 'Me'; l.source = 'Composed in Tambolero';
    const seen = new Set();
    for (const n of p.tracks.filter((t) => t.inLesson !== false).flatMap((t) => t.notes)) {
      const k = `${n.t}|${n.midi}`; if (seen.has(k)) continue; seen.add(k);
      l.tracks.find((tr) => tr.limb === limbOf(n.midi)).notes.push({ ...n });
    }
    if (!l.tracks.some((tr) => tr.notes.length)) return msg('No hits in tracks marked "In lesson"');
    l.tracks = l.tracks.filter((tr) => tr.notes.length);
    const f = finalizeLesson({ ...l, id: `my-${Date.now().toString(36)}`, addedAt: new Date().toISOString() });
    store.saveSheet(f); location.hash = `#/edit/${f.id}`;
  };

  return () => { stop(); stopRec(); clearInterval(refresh); grid.destroy(); unKeys(); };
}
