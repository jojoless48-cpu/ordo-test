/* Kleine Bauhilfe. Text landet immer als textContent, nie als HTML. */
type Child = Node | string | null | false | undefined;
type Props = { class?: string; on?: Record<string, (e: never) => void>; [k: string]: unknown };
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = String(v);
    else if (k === 'on') for (const [ev, f] of Object.entries(v as Record<string, EventListener>)) e.addEventListener(ev, f);
    else if (k in e && typeof v !== 'string') (e as unknown as Record<string, unknown>)[k] = v;
    else e.setAttribute(k, v === true ? '' : String(v));
  }
  e.append(...kids.filter((x): x is Node | string => x != null && x !== false));
  return e;
}
export const button = (label: string, run: () => void, cls = 'knopf', extra: Props = {}): HTMLButtonElement => h('button', { type: 'button', class: cls, on: { click: run }, ...extra }, label);
export const setText = (e: Element, t: string): void => { if (e.textContent !== t) e.textContent = t; };
export const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
export const names = (l: string[]): string => l.length < 2 ? l[0] ?? '' : l.slice(0, -1).join(', ') + ' und ' + l[l.length - 1];

/** Kleiner Dialog auf Papier: Esc schließt, der Fokus kommt zurück, wo er war (macht <dialog> selbst). */
export function sheet(root: HTMLElement, title: string, kids: Child[], o: { cls?: string; onClose?: () => void; close?: string } = {}): { el: HTMLDialogElement; close: () => void } {
  const id = 'blatt-' + Math.random().toString(36).slice(2, 8);
  const el = h('dialog', { class: 'blatt ' + (o.cls ?? ''), 'aria-labelledby': id });
  const close = () => { if (el.open) el.close(); };
  el.append(h('header', {}, h('h2', { id }, title), button(o.close ?? 'Schließen', close, 'knopf leise')), ...kids.filter((x): x is Node | string => !!x));
  el.addEventListener('close', () => { el.remove(); o.onClose?.(); });
  el.addEventListener('pointerdown', (e) => { if (e.target === el) { const r = el.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close(); } });
  root.append(el); el.showModal();
  return { el, close };
}
