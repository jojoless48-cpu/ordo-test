/* Der Link zum Tisch: kopieren, verschicken. Gleich für App und ORDO Meet. */
import { gastLink } from '../core/ort.js';
import { button, h, sheet } from './dom.js';
import type { Tisch } from './tisch.js';

export function linkSheet(t: Tisch, base: string): void {
  const url = gastLink(base, t.room.link), state = h('p', { class: 'klein', role: 'status' });
  const field = h('input', { type: 'text', readOnly: true, 'aria-label': 'Link zum Tisch', value: url, on: { focus: () => field.select() } });
  const copy = async () => { try { await navigator.clipboard.writeText(url); state.textContent = 'Kopiert. Schick ihn nur den Personen, die kommen sollen.'; } catch { field.focus(); field.select(); state.textContent = 'Markiert. Kopiere ihn mit Strg+C.'; } };
  const share = typeof navigator.share === 'function' && matchMedia('(pointer: coarse)').matches ? button('Verschicken', () => void navigator.share({ url }).catch(() => {}), 'knopf papier') : null;
  sheet(t.el, 'Link für Gäste', [field, h('footer', { class: 'links' }, button('Link kopieren', () => void copy(), 'knopf dunkel'), share), state, h('p', { class: 'klein' }, 'Wer den Link öffnet, klopft an und wartet, bis du hereinlässt. Der Schlüssel steckt hinter dem # und kommt nie beim Server an.')], { cls: 'schmal' });
}
