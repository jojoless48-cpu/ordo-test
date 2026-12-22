/* Die Schleuse: Alles, was das Gerät verlässt, muss durch diesen Spalt. Vorgabe ist immer „Nicht freigeben“. */
import { newId } from '../core/model.js';
import type { Gate } from '../core/ports.js';
import type { Store } from '../core/store.js';
import { calm, dialog, h } from './dom.js';

export function makeGate(store: Store): Gate {
  let last: Promise<unknown> = Promise.resolve(); // nie zwei Fragen übereinander
  const ask: Gate = (r) => new Promise((done) => {
    let ok = false;
    const no = h('button', { class: 'btn stark', onclick: () => d.close() }, 'Nicht freigeben');
    const yes = h('button', { class: 'btn', onclick: () => { ok = true; yes.disabled = no.disabled = true; d.el.classList.add('raus'); setTimeout(() => d.close(), calm() ? 0 : 340); } }, 'Freigeben');
    const d = dialog('schleuse', 'Schleuse: ' + r.title, [
      h('div', { class: 'drinnen' }, h('h2', {}, r.title), h('p', {}, h('span', {}, 'Bleibt hier'), r.notIncluded)),
      h('div', { class: 'spalt' }, h('div', { class: 'sendung' }, h('span', {}, 'Geht raus'), h('strong', {}, r.what))),
      h('div', { class: 'draussen' }, h('p', {}, h('span', {}, 'Wohin'), r.to)),
      h('div', { class: 'knoepfe' }, yes, no)], () => { store.quiet({ k: 'log', id: newId(), created: Date.now(), what: r.what, to: r.to, ok }); done(ok); });
    no.focus();
  });
  return (r) => { const p = last.then(() => ask(r)); last = p.catch(() => {}); return p; };
}
