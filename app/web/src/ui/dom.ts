/* Kleine Helfer für die Oberfläche. Nutzertext kommt nur als Textknoten hinein, nie als HTML. */
type Child = Node | string | null | undefined | false;
type Props = Record<string, unknown>;
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = String(v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'hidden') (el as unknown as Props)[k] = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  el.append(...kids.filter((c): c is Node | string => !!c || c === ''));
  return el;
}
const NS = 'http://www.w3.org/2000/svg';
export function s(tag: string, props: Record<string, string | number> = {}, ...kids: SVGElement[]): SVGElement {
  const el = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(props)) el.setAttribute(k, String(v)); el.append(...kids); return el;
}
const PATHS: Record<string, string> = {
  zu: 'M6 6l12 12M18 6L6 18',
  plus: 'M12 5v14M5 12h14', weg: 'M6 6l12 12M18 6L6 18', loeschen: 'M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12M10.5 11v5M13.5 11v5',
  links: 'M14.5 6l-6 6 6 6', rechts: 'M9.5 6l6 6-6 6', haken: 'M5.5 12.5l4.2 4L18.5 7.5', tag: 'M5 7h14v12H5zM5 11h14M9 5v3M15 5v3',
  anruf: 'M6.5 4.5l3 .5 1 4-2 1.5a12 12 0 0 0 5 5l1.5-2 4 1 .5 3c0 1.200-1 2-2 2C10.500 19.500 4.500 13.500 4.500 6.500c0-1 .8-2 2-2z',
  karte: 'M4 8V5h4M16 5h4v3M20 16v3h-4M8 19H4v-3M7.500 10h9M7.500 14h5', teilen: 'M12 14V4M8 7.500L12 4l4 3.500M6 12v7h12v-7',
  griff: 'M9 6h.01M9 12h.01M9 18h.01M15 6h.01M15 12h.01M15 18h.01', hoch: 'M12 19V6M6.500 11.500L12 6l5.500 5.500', suche: 'M11 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM15.500 15.500L20 20',
};
export const icon = (n: keyof typeof PATHS | string, size = 20): SVGElement => s('svg', { viewBox: '0 0 24 24', width: size, height: size, 'aria-hidden': 'true', class: 'sym' }, s('path', { d: PATHS[n] ?? '' }));
export const typing = (t: EventTarget | null): boolean => t instanceof HTMLElement && (t.matches('input:not([type=checkbox]):not([type=radio]),textarea,select') || t.isContentEditable);
export const calm = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.bewegung === 'aus';
/** Etwas verlässt die Fläche: eine Kopie segelt davon, das Original ist schon weg */
export function davon(el: HTMLElement, i = 0): void {
  if (calm()) return; const r = el.getBoundingClientRect(); if (!r.width || r.right < 0 || r.bottom < 0 || r.left > innerWidth || r.top > innerHeight) return;
  const c = el.cloneNode(true) as HTMLElement; c.setAttribute('aria-hidden', 'true'); c.inert = true; c.style.cssText += `;position:fixed;left:0;top:0;margin:0;transform-origin:0 0;pointer-events:none;z-index:50`; const z = r.width / (el.offsetWidth || r.width), von = `translate(${r.left}px,${r.top}px) scale(${z})`; el.closest('.app')?.append(c);
  void c.animate([{ transform: von, opacity: 1 }, { transform: `translate(${r.left + (i % 2 ? -26 : 26)}px,${r.top - 70}px) rotate(${i % 2 ? -7 : 7}deg) scale(${z * 0.9})`, opacity: 0 }], { duration: 320, delay: Math.min(i, 6) * 30, easing: 'cubic-bezier(.4,0,.7,.4)', fill: 'both' }).finished.finally(() => c.remove());
}
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const firstLine = (t: string, n = 60): string => { const l = t.trim().split('\n')[0]!.trim(); return l.length > n ? l.slice(0, n - 1).trimEnd() + '…' : l; };

/** Dialog mit eingebautem Fokus-Rahmen (Browser-<dialog>). `onclose` läuft genau einmal. */
export function dialog(cls: string, label: string, body: Child[], onclose?: () => void): { el: HTMLDialogElement; close: () => void } {
  const el = h('dialog', { class: 'dlg ' + cls, 'aria-label': label }, ...body); document.body.append(el);
  let down = false, over = false;
  const close = () => { if (over) return; over = true; el.classList.add('geht'); const end = () => { el.close(); el.remove(); }; onclose?.(); if (calm()) end(); else setTimeout(end, 160); };
  el.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  el.addEventListener('pointerdown', (e) => { down = e.target === el; });
  /* Die Schleuse geht nur mit einer Antwort zu, sonst gilt ein schneller Doppelklick als Ablehnung */
  if (!cls.includes('schleuse')) el.addEventListener('click', (e) => { if (e.target === el && down) close(); });
  el.showModal();
  return { el, close };
}
/** Ruhige Rückfrage. Der Fokus liegt auf der ungefährlichen Antwort. */
export function confirmBox(o: { title: string; text: string; yes: string; no?: string; tick?: string }): Promise<boolean> {
  return new Promise((ok) => {
    let r = false;
    const yes = h('button', { class: 'btn', disabled: !!o.tick, onclick: () => { r = true; d.close(); } }, o.yes), no = h('button', { class: 'btn stark', autofocus: true, onclick: () => d.close() }, o.no ?? 'Abbrechen');
    const tick = o.tick && h('label', { class: 'haken-zeile' }, h('input', { type: 'checkbox', onchange: (e: Event) => { yes.disabled = !(e.target as HTMLInputElement).checked; } }), o.tick);
    const d = dialog('frage', o.title, [h('h2', {}, o.title), h('p', {}, o.text), tick || null, h('div', { class: 'knoepfe' }, yes, no)], () => ok(r));
    no.focus();
  });
}
/** Mehrere Antworten zur Auswahl, null = abgebrochen */
export function chooseBox<T>(title: string, options: { label: string; value: T }[]): Promise<T | null> {
  return new Promise((ok) => {
    let r: T | null = null;
    const bs = options.map((o) => h('button', { class: 'btn', onclick: () => { r = o.value; d.close(); } }, o.label));
    const d = dialog('frage', title, [h('h2', {}, title), h('div', { class: 'wahl' }, ...bs), h('div', { class: 'knoepfe' }, h('button', { class: 'btn leise', onclick: () => d.close() }, 'Abbrechen'))], () => ok(r));
    bs[0]?.focus();
  });
}
