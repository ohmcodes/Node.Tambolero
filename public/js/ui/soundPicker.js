import { manifest, setSound, currentSound, userBanks, saveUserBank, deleteUserBank } from '../audio/sf.js';
import { INSTRUMENTS } from '../audio/synth.js';
import { synth } from '../audio/shared.js';
import { store } from './store.js';
import { esc } from './library.js';

const presetOptions = () => Object.entries(INSTRUMENTS).map(([id, name]) => `<option value="preset:${id}">${esc(name)}</option>`).join('');

/** The synthesized kit that is active when no SoundFont is chosen (Rock / Jazz / Studio). */
export const currentPreset = () => (INSTRUMENTS[store.get().settings.kitPreset] ? store.get().settings.kitPreset : 'rock');

/** HTML for the kit selector (place anywhere), then call bindSoundPicker(root). */
export const soundPickerHtml = () => `<div class="soundpick"><label>Kit sound <select class="sf-select">${presetOptions()}</select></label>
  <div class="row"><button class="sf-add" type="button">Add .sf2</button><button class="sf-del" type="button" hidden>Remove</button><small class="muted sf-msg"></small></div>
  <small class="muted sf-info"></small></div>`;

export async function bindSoundPicker(root) {
  const sel = root.querySelector('.sf-select'), msg = root.querySelector('.sf-msg'), info = root.querySelector('.sf-info'), del = root.querySelector('.sf-del');
  const banks = await manifest(); const mine = await userBanks();
  sel.innerHTML = presetOptions() + banks.map((b) => `<option value="${esc(b.id)}">${esc(b.name)}</option>`).join('') + mine.map((n) => `<option value="user:${esc(n)}">${esc(n)} (my .sf2)</option>`).join('');
  const show = () => {
    const b = banks.find((x) => x.id === sel.value); del.hidden = !sel.value.startsWith('user:');
    info.innerHTML = b ? `${esc(b.license)} · ${esc(b.attribution)} · <a href="${esc(b.source)}" target="_blank" rel="noopener">source</a>` : sel.value.startsWith('user:') ? 'Your own SoundFont drum kit (stays on this device).' : 'Built-in acoustic kit, synthesized in your browser. You can also add your own drum .sf2.';
  };
  const usePreset = async (name) => { await setSound('builtin'); synth.setPreset(name); store.setSetting('kitPreset', name); };
  const choose = async (id) => {
    sel.disabled = true; msg.textContent = '';
    try {
      if (id.startsWith('preset:')) await usePreset(id.slice(7));
      else await setSound(id, (t) => { msg.textContent = t; });
    } catch (e) { msg.textContent = 'SoundFont error: ' + e.message; sel.value = `preset:${currentPreset()}`; await usePreset(currentPreset()); } finally { sel.disabled = false; show(); }
  };
  const saved = currentSound();
  sel.value = saved !== 'builtin' && [...sel.options].some((o) => o.value === saved) ? saved : `preset:${currentPreset()}`;
  synth.setPreset(currentPreset());
  sel.onchange = () => choose(sel.value); show();
  if (!sel.value.startsWith('preset:')) choose(sel.value); // restore last choice
  root.querySelector('.sf-add').onclick = () => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.sf2,.sf3';
    inp.onchange = async () => {
      const f = inp.files[0]; if (!f) return; msg.textContent = 'Saving…';
      try { await saveUserBank(f.name, await f.arrayBuffer()); const o = new Option(`${f.name} (my .sf2)`, `user:${f.name}`); sel.add(o); sel.value = o.value; await choose(o.value); } catch (e) { msg.textContent = 'Could not save: ' + e.message; }
    }; inp.click();
  };
  del.onclick = async () => { const id = sel.value; if (!id.startsWith('user:') || !confirm('Remove this SoundFont from this device?')) return; await deleteUserBank(id.slice(5)); sel.querySelector(`option[value="${CSS.escape(id)}"]`)?.remove(); sel.value = `preset:${currentPreset()}`; await choose(sel.value); };
}
