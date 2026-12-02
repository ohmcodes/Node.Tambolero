import { Grid, SNAPS } from '../editor/grid.js';
import { printHtml } from '../editor/engrave.js';
import { blankLesson, finalizeLesson, validateLesson, playable, GENRES, LEVELS, SHARE_LICENSES } from '../shared/lesson.js';
import { KIT_SIZES, DEFAULT_KIT_SIZE, padByMidi } from '../shared/kit.js';
import { encodeDrumMidi } from '../shared/midi.js';
import { playLesson } from '../audio/synth.js';
import { download } from '../audio/export.js';
import { synth } from '../audio/shared.js';
import { soundPickerHtml, bindSoundPicker } from './soundPicker.js';
import { store } from './store.js';
import { Recorder } from '../audio/recorder.js';
import { bindPadPanel, padPanelHtml } from '../audio/padkeys.js';
import { api, auth } from '../api.js';
import { allItems, loadSheet, esc } from './library.js';

const SIGS = { '4/4': [4, 4], '3/4': [3, 4], '2/4': [2, 4], '6/8': [6, 8], '5/4': [5, 4], '7/8': [7, 8] };

export async function renderEditor(view, id) {
  let lesson = blankLesson();
  if (id) {
    const meta = (await allItems()).find((s) => s.id === id);
    if (meta) {
      lesson = structuredClone(await loadSheet(meta));
      if (!meta.local) { // editing someone else's sheet = fork it
        lesson.id = ''; lesson.title += ' (my version)'; lesson.source = `Arranged from "${meta.title}" (${meta.license})`; lesson.creator = '';
      }
    }
  }
  lesson.timeSig ||= [4, 4];
  if (!lesson.creator) lesson.creator = auth.user?.name || '';
  const sigKey = Object.keys(SIGS).find((k) => SIGS[k][0] === lesson.timeSig[0] && SIGS[k][1] === lesson.timeSig[1]) || '4/4';
  const opt = (arr, cur) => arr.map((v) => `<option ${v === cur ? 'selected' : ''}>${v}</option>`).join('');
  const snapOpts = Object.entries(SNAPS).map(([b, n]) => `<option value="${b}" ${+b === 0.25 ? 'selected' : ''}>${n}</option>`).join('');

  view.innerHTML = `
  <div class="ed-top">
    <div class="ed-meta">
      <input id="title" placeholder="Title" value="${esc(lesson.title)}" style="min-width:200px">
      <input id="composer" placeholder="Artist / original groove" value="${esc(lesson.composer)}">
      <select id="genre">${opt(GENRES, lesson.genre)}</select><select id="level">${opt(LEVELS, lesson.level)}</select>
      <label class="inl">BPM <input id="bpm" type="number" min="30" max="240" value="${lesson.bpm}" style="width:70px"></label>
      <select id="sig">${opt(Object.keys(SIGS), sigKey)}</select>
    </div>
    <div class="row">
      <button id="play" class="primary">▶ Play</button><button id="rec" title="Record your playing into the grid after a 4-beat count-in">● Record</button><button id="save">Save</button><button id="practice">Practice ▸</button>
      <button id="print">Print / PDF</button><button id="export">Export JSON</button><button id="midi">Export MIDI</button><button id="import">Import JSON</button><a class="chip" href="#/import" style="align-self:center">More imports (MIDI, MusicXML, sheet photo, audio)</a><button id="publish">Share to community</button>
    </div>
  </div>
  <div class="ed-tools row">
    <label class="inl" title="Real kit: play near the microphone (low = kick, mid = snare, high = hats). Pad keys: use your PC keys.">Record with <select id="src"><option value="mic">Real kit (microphone)</option><option value="keys" selected>Pad keys (PC keys)</option></select></label>
    <label class="inl">Draw <select id="dyn"><option value="n">Normal hit</option><option value="a">Accent</option><option value="g">Ghost note</option></select></label>
    <label class="inl" title="New hi-hat hits are open"><input id="open" type="checkbox"> Open hat</label>
    <label class="inl">Snap <select id="snap">${snapOpts}</select></label>
    <label class="inl">Zoom <input id="zoom" type="range" min="24" max="160" value="64"></label>
    <label class="inl">Size <select id="rsize"><option value="0.75">75%</option><option value="1" selected>100%</option><option value="1.25">125%</option><option value="1.5">150%</option><option value="2">200%</option></select></label>
    <label class="inl">Kit <select id="rkit">${Object.keys(KIT_SIZES).map((k) => `<option value="${k}" ${+k === DEFAULT_KIT_SIZE ? 'selected' : ''}>${k} pads</option>`).join('')}</select></label>
    <button id="rpan" type="button" title="Hand tool: drag to pan (or middle mouse). Ctrl+wheel or pinch = zoom, Shift+wheel = sideways">✋ Pan</button><button id="rfit" type="button" title="Show every pad you use and scroll to the start">Fit</button>
    <label class="inl"><input id="labels" type="checkbox" checked> Pad labels</label>
    <label class="inl" title="Type hits: press the pad keys; the green cursor advances. Enter = rest, Backspace = step back"><input id="step" type="checkbox"> Step input</label>
    <label class="inl">Step <select id="steplen">${snapOpts}</select></label>
    ${soundPickerHtml()}<button id="clear">Clear all</button><button id="del">Delete sheet</button>
    <small class="muted" id="count"></small>
  </div>
  ${padPanelHtml()}
  <div id="grid" class="rollwrap"></div>
  <p class="muted" style="font-size:13px">Click a cell to add or remove a hit, drag to paint or erase. Right-click (or Shift-click) a hit to cycle normal, accent and ghost (the hi-hat also cycles open). <b>Blue</b> hits are hands, <b>orange</b> are feet. Zoom: ctrl+wheel or pinch · pan: the Pan button or middle mouse. The PC keys play the pads and light their rows.</p>
  <div class="panel" id="sharebox" style="display:none;margin-top:10px">
    <b>Share to community</b>
    <label>License <select id="lic">${opt(SHARE_LICENSES, SHARE_LICENSES.includes(lesson.license) ? lesson.license : 'CC0')}</select></label>
    <label style="justify-content:flex-start;gap:8px"><input id="rights" type="checkbox"> I made this or have the right to share it (no copyrighted songs without permission)</label>
    <div class="row"><button id="doshare" class="primary">Publish</button><button id="cancelshare">Cancel</button></div><small id="sharemsg" class="muted"></small>
  </div>`;
  const $ = (q) => view.querySelector('#' + q);
  const msg = (t) => { $('count').textContent = t; };
  bindSoundPicker(view.querySelector('.soundpick'));

  const count = () => { const n = lesson.tracks.reduce((a, t) => a + t.notes.length, 0); msg(`${n} hits`); };
  const grid = new Grid($('grid'), lesson, {
    onChange: () => { count(); },
    onSelect: () => {},
    onAudition: (m, acc) => synth.noteOn(m, acc === 'a' ? 1 : acc === 'g' ? 0.3 : 0.8, 0.2),
  });
  count();

  const read = () => {
    lesson.title = $('title').value.trim(); lesson.composer = $('composer').value.trim();
    lesson.genre = $('genre').value; lesson.level = $('level').value; lesson.bpm = +$('bpm').value || 100; lesson.timeSig = SIGS[$('sig').value];
    return finalizeLesson(lesson);
  };
  ['title', 'composer', 'genre', 'level', 'bpm', 'sig'].forEach((k) => { $(k).onchange = () => { read(); grid.draw(); }; });
  $('dyn').onchange = () => { grid.opts.dyn = $('dyn').value; };
  $('open').onchange = () => { grid.opts.open = $('open').checked; };
  $('snap').onchange = () => { grid.opts.snap = +$('snap').value; $('steplen').value = $('snap').value; grid.draw(); };
  $('zoom').oninput = () => { grid.opts.ppb = +$('zoom').value; grid.resize(); };
  $('labels').onchange = () => { grid.opts.labels = $('labels').checked; grid.draw(); };

  // view: size / kit size / pan / fit
  $('rsize').onchange = () => { grid.setScale(+$('rsize').value); store.setSetting('gridSize', $('rsize').value); };
  $('rkit').onchange = () => { grid.setSize(+$('rkit').value); store.setSetting('gridKit', $('rkit').value); };
  $('rpan').onclick = () => { grid.opts.pan = !grid.opts.pan; $('rpan').classList.toggle('primary', grid.opts.pan); grid.cv.style.cursor = grid.opts.pan ? 'grab' : 'crosshair'; };
  $('rfit').onclick = () => grid.fit();
  { const sz = store.get().settings.gridSize, kt = store.get().settings.gridKit; if (sz) { $('rsize').value = sz; grid.setScale(+sz); } if (kt && KIT_SIZES[kt]) { $('rkit').value = kt; grid.setSize(+kt); } }
  grid.cb.onZoom = (v) => { const z = view.querySelector('#zoom'); if (z) z.value = Math.round(v); };

  // PC pad keys: audition and light the row; with Step input they write hits at the green cursor
  let heldCount = 0;
  const stepLen = () => +$('steplen').value;
  const kDown = (m) => {
    const pad = padByMidi(m); if (!pad) return;
    synth.noteOn(m, 0.85, 0.2); heldCount++; grid.padOn(m);
    if (recorder.active) { recorder.hit(m); return; }
    if (!$('step').checked) return;
    if (grid.cursor == null) grid.cursor = 0;
    const dyn = $('dyn').value; const t = grid.cursor;
    if (lesson.tracks.some((tr) => tr.notes.some((n) => n.midi === m && Math.abs(n.t - t) < 1e-6))) return;
    const n = { t, d: Math.max(0.0625, Math.min(0.25, stepLen())), midi: m, ...(dyn === 'a' || dyn === 'g' ? { acc: dyn } : {}) };
    grid.trackFor(pad).notes.push(n); grid.refreshPads(); grid.select(n); grid.resize(); count();
  };
  const kUp = (m) => {
    heldCount = Math.max(0, heldCount - 1); grid.padOff(m);
    if ($('step').checked && heldCount === 0) { grid.cursor = (grid.cursor ?? 0) + stepLen(); const x = grid.cursor * grid.ppb; if (x > grid.scroll.scrollLeft + grid.scroll.clientWidth - 60) grid.scroll.scrollLeft = x - 120; grid.draw(); }
  };
  $('step').onchange = () => { grid.stepMode = $('step').checked; if (grid.stepMode && grid.cursor == null) grid.cursor = 0; if (!grid.stepMode) grid.cursor = null; grid.draw(); msg(grid.stepMode ? 'Step input: press the pad keys. Enter = rest, Backspace = step back.' : ''); };
  const stepKeys = (e) => {
    if (!grid.stepMode || /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName)) return;
    if (e.key === 'Enter') { e.preventDefault(); grid.cursor = (grid.cursor ?? 0) + stepLen(); grid.draw(); }
    else if (e.key === 'Backspace') { e.preventDefault(); grid.cursor = Math.max(0, (grid.cursor ?? 0) - stepLen()); for (const tr of lesson.tracks) tr.notes = tr.notes.filter((n) => Math.abs(n.t - grid.cursor) > 0.001); grid.resize(); count(); }
  };
  addEventListener('keydown', stepKeys);
  const unKeys = bindPadPanel(view.querySelector('.padpanel'), { onDown: kDown, onUp: kUp });

  // recording (shared Recorder): real kit via microphone, or the PC pad keys. Hits are routed to the hands / feet track by pad.
  const flat = () => lesson.tracks.flatMap((t) => t.notes);
  const sink = { notes: { push: (n) => { const p = padByMidi(n.midi); if (p) grid.trackFor(p).notes.push(n); }, some: (f) => flat().some(f), get length() { return flat().length; } } };
  const recorder = new Recorder({
    synth, getBpm: () => +$('bpm').value || 100, getSnap: () => grid.opts.snap, getTrack: () => sink,
    onFrame: (b, counting) => { grid.playhead = Math.max(0, b); const x = grid.playhead * grid.ppb; if (x > grid.scroll.scrollLeft + grid.scroll.clientWidth - 60) grid.scroll.scrollLeft = x - 120; msg(counting ? `Count-in… ${Math.ceil(-b)}` : `Recording… beat ${b.toFixed(1)}`); grid.draw(); },
    onChange: () => { grid.refreshPads(); grid.resize(); count(); },
    onState: (on) => { $('rec').textContent = on ? '■ Stop' : '● Record'; $('rec').classList.toggle('primary', on); $('src').disabled = on; if (on) { $('step').checked = false; grid.stepMode = false; grid.cursor = null; } else { grid.playhead = null; grid.resize(); count(); } },
  });
  $('rec').onclick = async () => {
    if (recorder.active) { recorder.stop(); return; } if (player) stop();
    try { await recorder.start($('src').value); } catch (e) { msg('Recording error: ' + e.message + ($('src').value === 'mic' ? ' (the mic needs https:// or localhost)' : '')); }
  };

  // preview playback with moving playhead; pad rows flash as hits play
  let player = null, raf = 0;
  const stop = () => { player?.stop(); player = null; cancelAnimationFrame(raf); grid.playhead = null; grid.draw(); $('play').textContent = '▶ Play'; };
  $('play').onclick = () => {
    if (player) return stop();
    const l = read(); if (!l.noteCount) return msg('Add some hits first');
    player = playLesson(synth, playable(l), 0); $('play').textContent = '■ Stop';
    const hits = l.tracks.flatMap((t) => t.notes).sort((a, b) => a.t - b.t); let next = 0;
    const tick = () => {
      if (!player) return; const b = player.beat(); grid.playhead = b;
      while (next < hits.length && hits[next].t <= b) grid.flash(hits[next++].midi);
      const x = b * grid.opts.ppb; if (x > grid.scroll.scrollLeft + grid.scroll.clientWidth - 40) grid.scroll.scrollLeft = x - 80;
      grid.draw(); if (b > l.duration + 1) return stop(); raf = requestAnimationFrame(tick);
    };
    tick();
  };

  const save = () => {
    const l = read(); const err = validateLesson(l); if (err) { msg(err); return null; }
    if (!l.id) { l.id = `my-${Date.now().toString(36)}`; lesson.id = l.id; }
    l.addedAt = l.addedAt || new Date().toISOString(); l.creator ||= 'Me';
    store.saveSheet(l); msg(`Saved on this device (${l.noteCount} hits)`); return l;
  };
  $('save').onclick = save;
  $('practice').onclick = () => { const l = save(); if (l) { stop(); location.hash = `#/play/${encodeURIComponent(l.id)}`; } };
  $('clear').onclick = () => { if (confirm('Remove all hits?')) { lesson.tracks.forEach((t) => (t.notes = [])); grid.select(null); grid.draw(); count(); } };
  $('del').onclick = () => { if (lesson.id && confirm('Delete this sheet from this device?')) { store.deleteSheet(lesson.id); location.hash = '#/'; } };

  $('export').onclick = () => {
    const l = read(); const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(l, null, 1)], { type: 'application/json' }));
    a.download = `${(l.title || 'sheet').replace(/[^\w-]+/g, '_')}.Tambolero.json`; a.click(); URL.revokeObjectURL(a.href);
  };
  $('midi').onclick = () => {
    const l = read(); if (!l.noteCount) return msg('Add some hits first');
    const tracks = l.tracks.map((t) => ({ name: t.limb === 'H' ? 'Hands' : 'Feet', notes: t.notes }));
    download(new Blob([encodeDrumMidi({ bpm: l.bpm, timeSig: l.timeSig, tracks })], { type: 'audio/midi' }), `${(l.title || 'groove').replace(/[^\w-]+/g, '_')}.mid`);
  };
  $('import').onclick = () => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
    inp.onchange = async () => {
      try {
        const j = JSON.parse(await inp.files[0].text()); const err = validateLesson(j); if (err) return msg('Import failed: ' + err);
        j.id = ''; renderEditorWith(j);
      } catch { msg('Import failed: not a Tambolero JSON file'); }
    };
    inp.click();
  };
  const renderEditorWith = (j) => { const nid = `my-${Date.now().toString(36)}`; store.saveSheet({ ...j, id: nid }); location.hash = `#/edit/${nid}`; };

  // print / save as PDF (browser dialog)
  $('print').onclick = () => {
    const l = read(); if (!l.noteCount) return msg('Add some hits first');
    let area = document.getElementById('printArea');
    if (!area) { area = document.createElement('div'); area.id = 'printArea'; document.body.append(area); }
    area.innerHTML = printHtml(l, { letters: $('labels').checked }); print();
  };

  // share
  $('publish').onclick = () => { if (!auth.user) return msg('Sign in (top right) to share with the community'); $('sharebox').style.display = 'flex'; };
  $('cancelshare').onclick = () => { $('sharebox').style.display = 'none'; };
  $('doshare').onclick = async () => {
    if (!$('rights').checked) return ($('sharemsg').textContent = 'Please confirm you have the right to share this.');
    lesson.license = $('lic').value; const l = read(); const err = validateLesson(l, { share: true });
    if (err) return ($('sharemsg').textContent = err);
    try {
      const r = await api('/community/sheets', { method: 'POST', body: { lesson: { ...l, communityId: lesson.communityId } } });
      lesson.communityId = r.id; save(); $('sharemsg').textContent = 'Published! It will show in the library for everyone.';
    } catch (e) { $('sharemsg').textContent = e.message; }
  };

  return () => { recorder.stop(); stop(); grid.destroy(); unKeys(); removeEventListener('keydown', stepKeys); };
}
