/* Hülle: die Fläche in der Mitte, Kontakte links, Kalender rechts, Einstellungen von oben. Jede Ebene kommt immer vom selben Rand. */
import { h, typing } from './dom.js';
import type { View } from './app.js';

type Layer = Exclude<View, 'flaeche'>;
export class Shell {
  root: HTMLElement; stage: HTMLElement; view: View = 'flaeche'; private layers = new Map<Layer, { el: HTMLElement; inner: HTMLElement }>(); private tabs = new Map<View, HTMLElement[]>(); private back: HTMLElement | null = null; private toastEl: HTMLElement; private toastT = 0; top: HTMLElement; private day: HTMLElement; private veil: HTMLElement;
  constructor(host: HTMLElement, private onView: (v: View) => void) {
    this.stage = h('div', { class: 'buehne' }); this.top = h('div', { class: 'oben' }); this.toastEl = h('div', { class: 'meldung', role: 'status', 'aria-live': 'polite' }); this.day = h('b', { 'aria-hidden': 'true' }); this.veil = h('button', { class: 'schleier', 'aria-label': 'Zurück zur Fläche', tabindex: -1, onclick: () => this.go('flaeche') });
    const mark = h('button', { class: 'marke', 'aria-label': 'Einstellungen', title: 'Einstellungen', onclick: () => this.toggle('einstellungen') }, 'ORDO'); this.tabs.set('einstellungen', [mark]);
    this.root = h('div', { class: 'app' }, this.stage, this.veil);
    for (const [id, label] of [['kontakte', 'Kontakte'], ['kalender', 'Kalender'], ['einstellungen', 'Einstellungen']] as const) {
      const inner = h('div', { class: 'ebene-inhalt', role: 'region', 'aria-label': label }), el = h('div', { class: 'ebene ' + id }, inner);
      if (id !== 'einstellungen') { const t = h('button', { class: 'lasche', 'aria-expanded': 'false', title: id === 'kalender' ? 'Kalender (K)' : 'Kontakte (P)', onclick: () => this.toggle(id) }, id === 'kalender' ? this.day : null, h('span', {}, label)); el.append(t); this.tabs.set(id, [t]); }
      inner.inert = true; this.layers.set(id, { el, inner }); this.root.append(el);
    }
    const bar = h('nav', { class: 'orte', 'aria-label': 'Orte' }, ...([['kontakte', 'Kontakte'], ['flaeche', 'Fläche'], ['kalender', 'Kalender']] as const).map(([id, l]) => { const b = h('button', { onclick: () => this.go(id) }, l); this.tabs.set(id, [...(this.tabs.get(id) ?? []), b]); return b; }));
    this.root.append(bar, h('header', { class: 'kopf' }, mark, this.top), this.toastEl); host.append(this.root); this.mark();
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.view !== 'flaeche' && !document.querySelector('dialog[open]') && !(typing(e.target) && (e.target as HTMLInputElement).type === 'search' && (e.target as HTMLInputElement).value)) { e.preventDefault(); this.go('flaeche'); } });
  }
  inner(l: Layer): HTMLElement { return this.layers.get(l)!.inner; }
  setDay(n: string): void { this.day.textContent = n; }
  toggle(v: Layer): void { this.go(this.view === v ? 'flaeche' : v); }
  go(v: View, focus = true): void {
    if (v !== this.view) {
      const old = this.view; if (old === 'flaeche') this.back = document.activeElement as HTMLElement | null; this.view = v;
      for (const [id, l] of this.layers) { const on = id === v; l.inner.inert = !on; l.el.classList.toggle('offen', on); }
      this.root.dataset.ort = v; this.mark();
    }
    this.onView(v);
    if (focus) { if (v === 'flaeche') { const b = this.back; this.back = null; if (b?.isConnected && b !== document.body) b.focus({ preventScroll: true }); else this.stage.querySelector<HTMLElement>('.flaeche')?.focus({ preventScroll: true }); } else { const i = this.inner(v); i.tabIndex = -1; i.focus({ preventScroll: true }); } }
  }
  private mark(): void { for (const [id, ts] of this.tabs) for (const t of ts) { if (t.classList.contains('lasche') || t.classList.contains('marke')) t.setAttribute('aria-expanded', String(id === this.view)); else if (id === this.view) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current'); } }
  toast(text: string, action?: { label: string; run: () => void }): void {
    clearTimeout(this.toastT); const hide = () => { this.toastEl.classList.remove('da'); this.toastT = window.setTimeout(() => this.toastEl.replaceChildren(), 300); }, wait = () => { clearTimeout(this.toastT); this.toastT = window.setTimeout(hide, 6500); };
    this.toastEl.replaceChildren(h('span', {}, text), ...(action ? [h('button', { onclick: () => { action.run(); hide(); } }, action.label)] : [])); this.toastEl.classList.add('da'); this.toastEl.onpointerenter = () => clearTimeout(this.toastT); this.toastEl.onpointerleave = wait; this.toastEl.onfocus = () => clearTimeout(this.toastT); wait();
  }
}
