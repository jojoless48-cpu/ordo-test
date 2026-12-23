/* Hülle: die Fläche in der Mitte, Einstellungen von oben. Kontakte und Kalender liegen am Rand, lassen sich anhängen, lösen, verschieben und in der Größe ziehen. */
import { h, icon, typing } from './dom.js';
import { halte, lies, merke, MIN, MITTE, verteile, type Lage, type Teil } from './teile.js';
import type { View } from './app.js';

type Layer = Exclude<View, 'flaeche'>;
export class Shell {
  root: HTMLElement; stage: HTMLElement; view: View = 'flaeche'; private layers = new Map<Layer, { el: HTMLElement; inner: HTMLElement }>(); private tabs = new Map<View, HTMLElement[]>(); private back: HTMLElement | null = null; private toastEl: HTMLElement; private toastT = 0; top: HTMLElement; private day: HTMLElement; private veil: HTMLElement;
  private lage = lies(); private ziel: HTMLElement; /** Reicht der Platz nur für ein angehängtes Teil, bleibt das zuletzt benutzte */ private zuletzt: Teil = 'kalender';
  constructor(host: HTMLElement, private onView: (v: View) => void) {
    this.stage = h('div', { class: 'buehne' }); this.top = h('div', { class: 'oben' }); this.toastEl = h('div', { class: 'meldung', role: 'status', 'aria-live': 'polite' }); this.day = h('b', { 'aria-hidden': 'true' }); this.veil = h('button', { class: 'schleier', 'aria-label': 'Zurück zur Fläche', tabindex: -1, onclick: () => this.go('flaeche') });
    const mark = h('button', { class: 'marke', 'aria-label': 'Einstellungen', title: 'Einstellungen', onclick: () => this.toggle('einstellungen') }, 'Unyo'); this.tabs.set('einstellungen', [mark]);
    this.root = h('div', { class: 'app' }, this.stage, this.veil);
    for (const [id, label] of [['kontakte', 'Kontakte'], ['kalender', 'Kalender'], ['einstellungen', 'Einstellungen']] as const) {
      const inner = h('div', { class: 'ebene-inhalt', role: 'region', 'aria-label': label }), el = h('div', { class: 'ebene ' + id }, ...(id === 'einstellungen' ? [] : [this.griff(id)]), inner, ...(id === 'einstellungen' ? [] : this.raender(id)));
      if (id !== 'einstellungen') new ResizeObserver(() => { const s = el.clientWidth < 640; if (el.clientWidth && s !== el.classList.contains('schmal')) { el.classList.toggle('schmal', s); if (this.isOpen(id)) this.onView(id); } }).observe(el);
      if (id !== 'einstellungen') { const t = h('button', { class: 'lasche', 'aria-expanded': 'false', title: id === 'kalender' ? 'Kalender (K)' : 'Kontakte (P)', onclick: () => this.toggle(id) }, id === 'kalender' ? this.day : null, h('span', {}, label)); el.append(t); this.tabs.set(id, [t]); }
      inner.inert = true; this.layers.set(id, { el, inner }); this.root.append(el);
    }
    const bar = h('nav', { class: 'orte', 'aria-label': 'Orte' }, ...([['kontakte', 'Kontakte'], ['flaeche', 'Fläche'], ['kalender', 'Kalender']] as const).map(([id, l]) => { const b = h('button', { onclick: () => this.go(id) }, l); this.tabs.set(id, [...(this.tabs.get(id) ?? []), b]); return b; }));
    this.ziel = h('div', { class: 'andocken', hidden: true }); this.root.append(this.ziel); new ResizeObserver(() => this.ordne()).observe(this.root);
    this.root.append(bar, h('header', { class: 'kopf' }, mark, this.top), this.toastEl); host.append(this.root); this.mark();
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.view !== 'flaeche' && !document.querySelector('dialog[open]') && !(typing(e.target) && (e.target as HTMLInputElement).type === 'search' && (e.target as HTMLInputElement).value)) { e.preventDefault(); this.go('flaeche'); } });
  }
  inner(l: Layer): HTMLElement { return this.layers.get(l)!.inner; }
  /** Kleiner Knoten am Reiter: so viele Menschen warten */
  setzeZahl(id: 'kontakte', n: number): void { for (const t of this.tabs.get(id) ?? []) { t.toggleAttribute('data-wartet', n > 0); t.setAttribute('aria-label', n ? `Kontakte, ${n} ungelesen` : 'Kontakte'); } }
  setDay(n: string): void { this.day.textContent = n; }
  toggle(v: Layer): void { if (this.isOpen(v)) this.close(v); else this.go(v); }
  /** Zu eng zum Anhängen (Handy, schmales Fenster): dann gilt der Rand */
  private art(id: Layer): Lage['art'] { if (id !== 'einstellungen' && this.lage[id].art === 'fest' && this.root.clientWidth < 2 * MIN + MITTE && this.lage.kontakte.art === 'fest' && this.lage.kalender.art === 'fest' && this.zuletzt !== id) return 'rand'; return id === 'einstellungen' || this.root.clientWidth < 760 ? 'rand' : this.lage[id].art; }
  isOpen(id: Layer): boolean { return this.art(id) === 'rand' ? this.view === id : this.lage[id as Teil].auf; }
  close(id: Layer): void { if (this.art(id) === 'rand') { if (this.view === id) this.go('flaeche'); return; } this.lage[id as Teil].auf = false; this.ordne(); merke(this.lage); this.stage.querySelector<HTMLElement>('.flaeche')?.focus({ preventScroll: true }); }
  /** Nach dem Start: was offen war, ist wieder offen */
  restore(): void { this.ordne(); for (const id of ['kontakte', 'kalender'] as const) if (this.art(id) !== 'rand' && this.lage[id].auf) this.onView(id); }

  /** Lage in Worten der Einstellungen und zurück */
  onLage: (id: Teil, wo: string) => void = () => {};
  ort(id: Teil): string { const l = this.lage[id]; return l.art === 'rand' ? 'rand' : l.art === 'frei' ? 'lose' : l.seite; }
  setze(id: Teil, wo: string): void {
    if (wo === 'weg') { this.stelle(id, { art: 'rand', auf: false }); if (this.view === id) this.go('flaeche'); return; } if (this.ort(id) === wo) return;
    this.stelle(id, wo === 'rand' ? { art: 'rand', auf: false, seite: id === 'kontakte' ? 'links' : 'rechts' } : wo === 'lose' ? { art: 'frei', auf: true } : { art: 'fest', seite: wo as 'links', auf: true }); if (wo !== 'rand') this.onView(id);
  }
  /** Setzt alle Teile an ihren Platz und gibt der Fläche den Rest */
  private ordne(): void {
    const W = this.root.clientWidth, H = this.root.clientHeight; if (!W) return;
    const ids = ['kontakte', 'kalender'] as const, fest = ids.filter((id) => this.art(id) === 'fest' && this.lage[id].auf), b = verteile(fest.map((id) => this.lage[id].b || 380), W), rand = { links: 0, rechts: 0 };
    for (const id of ids) {
      const l = this.lage[id], { el, inner } = this.layers.get(id)!, art = this.art(id), offen = this.isOpen(id);
      el.dataset.art = art; el.dataset.seite = l.seite; el.classList.toggle('offen', offen); inner.inert = !offen; el.style.cssText = '';
      if (art === 'fest' && offen) { const w = b[fest.indexOf(id)]!; el.style.width = w + 'px'; el.style[l.seite === 'links' ? 'left' : 'right'] = rand[l.seite] + 'px'; rand[l.seite] += w; }
      else if (art === 'frei' && offen) { const f = halte(l, W, H); el.style.width = f.w + 'px'; el.style.height = f.h + 'px'; el.style.left = f.x + 'px'; el.style.top = f.y + 'px'; }
      else if (l.b && W >= 760) el.style.width = Math.min(Math.max(MIN, l.b), W - 96) + 'px';
      const k = el.querySelector('.griff-anhang'); if (k) k.textContent = art === 'fest' ? 'Lösen' : 'Anhängen';
    }
    this.root.style.setProperty('--links', rand.links + 'px'); this.root.style.setProperty('--neben-marke', rand.links ? '8px' : '82px'); this.root.style.setProperty('--rechts', rand.rechts + 'px'); this.mark();
  }
  private stelle(id: Teil, p: Partial<Lage>): void {
    const vorher = this.art(id) === 'rand' && this.view === id; if (p.auf) this.zuletzt = id; Object.assign(this.lage[id], p);
    if (vorher && this.lage[id].art !== 'rand') { this.view = 'flaeche'; this.root.dataset.ort = 'flaeche'; }
    this.ordne(); merke(this.lage); this.onLage(id, this.ort(id));
  }
  /** Griffleiste: ziehen löst das Teil, am Fensterrand loslassen hängt es an */
  private griff(id: Teil): HTMLElement {
    const name = id === 'kalender' ? 'Kalender' : 'Kontakte';
    const an = h('button', { class: 'griff-anhang', onclick: () => { const { el } = this.layers.get(id)!; if (this.art(id) === 'fest') { const r = el.getBoundingClientRect(); this.stelle(id, { art: 'frei', auf: true, w: Math.min(r.width, 520), h: Math.min(640, r.height - 60), x: this.lage[id].seite === 'links' ? r.left + 40 : r.right - Math.min(r.width, 520) - 40, y: 90 }); } else this.stelle(id, { art: 'fest', auf: true, b: Math.min(this.lage[id].art === 'frei' ? this.lage[id].w : 400, 520) }); } }, 'Anhängen');
    const g = h('div', { class: 'griff', title: 'Ziehen zum Verschieben, am Rand loslassen zum Anhängen' }, h('i', { 'aria-hidden': 'true' }), an, h('button', { class: 'griff-zu', 'aria-label': name + ' schließen', onclick: () => this.close(id) }, icon('zu', 16)));
    g.addEventListener('pointerdown', (e) => {
      if (e.button || (e.target as Element).closest('button') || this.root.clientWidth < 760) return; e.preventDefault(); g.setPointerCapture(e.pointerId);
      const { el } = this.layers.get(id)!, r0 = el.getBoundingClientRect(), W = this.root.clientWidth; let los = this.art(id) === 'frei', dx = e.clientX - r0.left, dy = e.clientY - r0.top, kante: Lage['seite'] | null = null;
      const zieh = (m: PointerEvent) => {
        if (!los) { if (Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) < 14) return; los = true; const w = Math.min(r0.width, 480); dx = Math.min(dx * (w / r0.width), w - 60); dy = 14; this.stelle(id, { art: 'frei', auf: true, w, h: Math.min(620, r0.height) }); el.classList.add('zieht'); }
        el.classList.add('zieht'); this.lage[id].x = m.clientX - dx; this.lage[id].y = m.clientY - dy; const f = halte(this.lage[id], W, this.root.clientHeight); el.style.left = f.x + 'px'; el.style.top = f.y + 'px';
        kante = m.clientX < 44 ? 'links' : m.clientX > W - 44 ? 'rechts' : null; this.ziel.hidden = !kante; if (kante) this.ziel.dataset.seite = kante;
      };
      const ende = () => { g.removeEventListener('pointermove', zieh); g.removeEventListener('pointerup', ende); g.removeEventListener('pointercancel', ende); el.classList.remove('zieht'); this.ziel.hidden = true; if (!los) return; if (kante) this.stelle(id, { art: 'fest', seite: kante, auf: true, b: this.lage[id].w }); else { const f = halte(this.lage[id], W, this.root.clientHeight); this.stelle(id, { x: f.x, y: f.y }); } };
      g.addEventListener('pointermove', zieh); g.addEventListener('pointerup', ende); g.addEventListener('pointercancel', ende);
    });
    g.addEventListener('dblclick', (e) => { if (!(e.target as Element).closest('button')) an.click(); });
    return g;
  }
  /** Kanten und Ecken zum Größerziehen; die Innenkante geht auch mit den Pfeiltasten */
  private raender(id: Teil): HTMLElement[] {
    const name = id === 'kalender' ? 'Kalender' : 'Kontakte';
    return ['innen', 'o', 'u', 'l', 'r', 'ol', 'or', 'ul', 'ur'].map((z) => {
      const k = h('div', { class: 'ziehkante', 'data-z': z, ...(z === 'innen' ? { role: 'separator', tabindex: 0, 'aria-orientation': 'vertical', 'aria-label': `Breite von ${name}` } : { 'aria-hidden': 'true' }) });
      k.addEventListener('pointerdown', (e) => {
        if (e.button) return; e.preventDefault(); k.setPointerCapture(e.pointerId); const { el } = this.layers.get(id)!, r = el.getBoundingClientRect(), l0 = halte(this.lage[id], this.root.clientWidth, this.root.clientHeight), W = this.root.clientWidth, H = this.root.clientHeight; el.classList.add('zieht'); this.root.classList.add('misst');
        const zieh = (m: PointerEvent) => {
          const dx = m.clientX - e.clientX, dy = m.clientY - e.clientY;
          if (z === 'innen') this.lage[id].b = Math.max(MIN, Math.min(W - 96, r.width + (this.lage[id].seite === 'links' ? dx : -dx)));
          else { const n = { ...l0 }; if (z.includes('r')) n.w = Math.min(W - l0.x - 8, Math.max(MIN, l0.w + dx)); if (z.includes('l')) { n.w = Math.min(l0.x + l0.w - 8, Math.max(MIN, l0.w - dx)); n.x = l0.x + l0.w - n.w; } if (z.includes('u')) n.h = Math.min(H - l0.y - 8, Math.max(260, l0.h + dy)); if (z.startsWith('o')) { n.h = Math.min(l0.y + l0.h - 64, Math.max(260, l0.h - dy)); n.y = l0.y + l0.h - n.h; } Object.assign(this.lage[id], n); }
          this.ordne();
        };
        const ende = () => { k.removeEventListener('pointermove', zieh); k.removeEventListener('pointerup', ende); k.removeEventListener('pointercancel', ende); el.classList.remove('zieht'); this.root.classList.remove('misst'); merke(this.lage); };
        k.addEventListener('pointermove', zieh); k.addEventListener('pointerup', ende); k.addEventListener('pointercancel', ende);
      });
      if (z === 'innen') { k.addEventListener('keydown', (e) => { const d = e.key === 'ArrowLeft' ? -24 : e.key === 'ArrowRight' ? 24 : 0; if (!d) return; e.preventDefault(); e.stopPropagation(); this.stelle(id, { b: Math.max(MIN, this.layers.get(id)!.el.clientWidth + (this.lage[id].seite === 'links' ? d : -d)) }); }); k.addEventListener('dblclick', () => this.stelle(id, { b: 0 })); }
      return k;
    });
  }
  go(v: View, focus = true): void {
    if (v !== 'flaeche' && this.art(v) !== 'rand') { this.stelle(v as Teil, { auf: true }); this.onView(v); if (focus) { const i = this.inner(v); i.tabIndex = -1; i.focus({ preventScroll: true }); } return; }
    if (v !== this.view) {
      const old = this.view; if (old === 'flaeche') this.back = document.activeElement as HTMLElement | null; this.view = v;
      for (const [id, l] of this.layers) { if (this.art(id) !== 'rand') continue; const on = id === v; l.inner.inert = !on; l.el.classList.toggle('offen', on); }
      this.root.dataset.ort = v; this.mark();
    }
    this.onView(v);
    if (focus) { if (v === 'flaeche') { const b = this.back; this.back = null; if (b?.isConnected && b !== document.body) b.focus({ preventScroll: true }); else this.stage.querySelector<HTMLElement>('.flaeche')?.focus({ preventScroll: true }); } else { const i = this.inner(v); i.tabIndex = -1; i.focus({ preventScroll: true }); } }
  }
  private mark(): void { for (const [id, ts] of this.tabs) for (const t of ts) { if (t.classList.contains('lasche') || t.classList.contains('marke')) t.setAttribute('aria-expanded', String(id !== 'flaeche' && this.isOpen(id))); else if (id === this.view) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current'); } }
  toast(text: string, action?: { label: string; run: () => void }): void {
    clearTimeout(this.toastT); const hide = () => { this.toastEl.classList.remove('da'); this.toastT = window.setTimeout(() => this.toastEl.replaceChildren(), 300); }, wait = () => { clearTimeout(this.toastT); this.toastT = window.setTimeout(hide, 6500); };
    this.toastEl.replaceChildren(h('span', {}, text), ...(action ? [h('button', { onclick: () => { action.run(); hide(); } }, action.label)] : [])); this.toastEl.classList.add('da'); this.toastEl.onpointerenter = () => clearTimeout(this.toastT); this.toastEl.onpointerleave = wait; this.toastEl.onfocus = () => clearTimeout(this.toastT); wait();
  }
}
