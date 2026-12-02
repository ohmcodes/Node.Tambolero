// PC keys -> drum pads, shared by the player, editor and composer. The mapping lives in shared/kit.js (the `key` of every pad):
//   Q crash · W hi-hat (Shift + W = open hat) · A snare · S high tom · D low tom · F floor tom · E ride · Space kick · Z hi-hat pedal
// Several keys can be held at once (two hands + a foot), key repeat is ignored.
import { KIT, padByKey } from '../shared/kit.js';

const keyName = (e) => (e.key === ' ' ? ' ' : (e.key || '').toLowerCase());
const keyLabel = (k) => (k === ' ' ? 'Space' : k.toUpperCase());

/** One-line legend of the mapping, e.g. "Q = CR · W = HH · A = SN ...". */
export const describePads = () => KIT.map((p) => `${keyLabel(p.key)} = ${p.label}`).join(' · ') + '  (Shift + W = open hat)';

let toastEl, toastT;
export function toast(text) {
  toastEl ||= Object.assign(document.createElement('div'), { className: 'kbtoast', role: 'status' }); if (!toastEl.isConnected) document.body.append(toastEl);
  toastEl.textContent = text; toastEl.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('show'), 1900);
}

/** @returns unbind(). cb: {onDown(midi), onUp(midi)} with the pad's General MIDI drum number (46 for the open hat). */
export function bindPadKeys(cb) {
  const down = new Map(); // physical key -> pad midi it started (survives Shift being released first)
  const typing = () => /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable;
  const kd = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || typing()) return;
    const pad = padByKey(keyName(e)); if (!pad || e.repeat || down.has(e.code)) return;
    const m = e.shiftKey && pad.open ? pad.open : pad.midi;
    down.set(e.code, m); e.preventDefault(); cb.onDown(m);
  };
  const ku = (e) => { const m = down.get(e.code); if (m === undefined) return; down.delete(e.code); cb.onUp?.(m); };
  const blur = () => { for (const m of down.values()) cb.onUp?.(m); down.clear(); };
  addEventListener('keydown', kd); addEventListener('keyup', ku); addEventListener('blur', blur);
  return () => { blur(); removeEventListener('keydown', kd); removeEventListener('keyup', ku); removeEventListener('blur', blur); };
}

/** Panel widget: a legend of the PC key mapping. Place padPanelHtml() in a view, then bindPadPanel(root, callbacks). */
export const padPanelHtml = () => `<div class="padpanel"><small class="muted pad-map">${describePads()}</small></div>`;

export function bindPadPanel(root, cb) {
  const el = root?.querySelector?.('.pad-map'); if (el) el.textContent = describePads();
  return bindPadKeys(cb);
}
