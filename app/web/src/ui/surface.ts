/* Die Fläche: unendliches Papier mit Notizen und Listen. Gezeichnet wird nur, was zu sehen ist; bewegt wird nur mit transform. */
import { dayWords, minutesOf } from '../core/calendar.js';
import { newId, type Entity, type Event as Ev, type Id, type List, type Note, type Paper, type Task } from '../core/model.js';
import { bounds, freePlace, hits, type Rect } from '../core/space.js';
import type { Change, Origin } from '../core/store.js';
import type { App } from './app.js';
import { calm, clamp, firstLine, h, icon, typing, davon } from './dom.js';
import { press } from './drag.js';
import type { Thread } from './thread.js';

type Obj = Note | List;
interface Node_ { el: HTMLElement; sheet: HTMLElement; body: HTMLElement; e: Obj }
interface P { x: number; y: number }
export const PAPERS: { id: Paper; name: string }[] = [{ id: 'weiss', name: 'Weiß' }, { id: 'butter', name: 'Butter' }, { id: 'salbei', name: 'Salbei' }, { id: 'himmel', name: 'Himmel' }, { id: 'rose', name: 'Rosé' }, { id: 'flieder', name: 'Flieder' }];
const NOTE_W = 232, NOTE_H = 132, LIST_W = 280, MIN_Z = .15, MAX_Z = 2.5, VIEW_KEY = 'ordo-blick';
const isObj = (e: Entity | null): e is Obj => e?.k === 'note' || e?.k === 'list';

export class Surface {
  el: HTMLElement; private world: HTMLElement; private bar: HTMLElement; private hint: HTMLElement; private frame: HTMLElement; private percent: HTMLElement; private home: HTMLElement;
  private nodes = new Map<Id, Node_>(); private rects = new Map<Id, Rect>(); private tasks = new Map<Id, Task[]>(); private sel = new Set<Id>();
  private v = { x: 0, y: 0, z: 1 }; private raf = 0; private anim = 0; private space = false; private moving = new Map<Id, P>();
  private edit: { id: Id; kind: 'note' | 'title' | 'task'; list?: Id; area: HTMLTextAreaElement; session: string; fresh: boolean; timer: number; save: () => void } | null = null;
  private ro: ResizeObserver; thread!: Thread; private zoomT = 0;

  constructor(host: HTMLElement, private app: App) {
    this.world = h('div', { class: 'welt' }); this.frame = h('div', { class: 'rahmen', hidden: true }); this.bar = h('div', { class: 'griffleiste', role: 'toolbar', 'aria-label': 'Auswahl', hidden: true });
    this.percent = h('div', { class: 'prozent', 'aria-hidden': 'true' });
    this.hint = h('p', { class: 'hinweis' }, matchMedia('(pointer: coarse)').matches ? 'Tippe doppelt, wo du etwas ablegen willst.' : 'Doppelklick, wo du etwas ablegen willst.');
    this.home = h('button', { class: 'heim', hidden: true, onclick: () => this.fitAll() }, 'Zurück zu deinen Sachen');
    this.el = h('div', { class: 'flaeche', tabindex: 0, role: 'region', 'aria-label': 'Fläche' }, this.world, this.frame, this.hint, this.home, this.bar, this.percent); host.append(this.el);
    this.ro = new ResizeObserver((es) => { for (const x of es) { const r = this.rects.get((x.target as HTMLElement).dataset.id!), b = x.borderBoxSize[0]; if (r && b) { r.w = b.inlineSize; r.h = b.blockSize; } } this.placeBar(); });
    try { const s = JSON.parse(localStorage.getItem(VIEW_KEY) ?? 'null'); if (s && [s.x, s.y, s.z].every(Number.isFinite)) this.v = { x: s.x, y: s.y, z: clamp(s.z, MIN_Z, MAX_Z) }; } catch { /* erster Start */ }
    this.reload(); app.store.onChange((cs, o) => this.changed(cs, o));
    this.pointers(); this.keys(); this.rows(); new ResizeObserver(() => this.draw()).observe(this.el);
  }

  /* ---------- Stand übernehmen ---------- */
  private reload(): void { this.changed(this.app.store.entities().map((e) => ({ id: e.id, before: null, after: e })), 'remote'); }
  private guess(e: Obj): Rect { return e.k === 'note' ? { x: e.x, y: e.y, w: e.w, h: Math.max(e.h, 60) } : { x: e.x, y: e.y, w: e.w, h: 98 + (this.tasks.get(e.id)?.length ?? 0) * 36 }; }
  private changed(cs: readonly Change[], origin: Origin): void {
    const lists = new Set<Id>(), objs = new Set<Id>();
    for (const c of cs) {
      const e = c.after ?? c.before; if (!e) continue;
      if (e.k === 'task') { lists.add(e.list); if (c.before?.k === 'task') lists.add(c.before.list); }
      else if (e.k === 'note' || e.k === 'list') objs.add(c.id);
    }
    if (lists.size) { for (const l of lists) this.tasks.set(l, []); for (const t of this.app.store.all('task')) if (lists.has(t.list)) this.tasks.get(t.list)!.push(t); for (const l of lists) this.tasks.get(l)!.sort((a, b) => a.order - b.order || a.created - b.created); }
    for (const id of objs) {
      const e = this.app.store.get(id, 'note') ?? this.app.store.get(id, 'list');
      if (!e) { this.rects.delete(id); this.drop(id); this.sel.delete(id); if (this.edit?.id === id) this.edit = null; continue; }
      const r = this.rects.get(id), n = this.nodes.get(id);
      if (r) { r.x = e.x; r.y = e.y; if (!n) { r.w = e.w; r.h = Math.max(r.h, e.k === 'note' ? e.h : 0); } } else this.rects.set(id, this.guess(e));
      if (n) { if (origin === 'remote') this.foreign(e, n.e); n.e = e; this.paint(n); }
    }
    for (const l of lists) { const n = this.nodes.get(l); if (n) this.paint(n); else { const r = this.rects.get(l), e = this.app.store.get(l, 'list'); if (r && e) r.h = this.guess(e).h; } }
    this.draw();
  }
  /** Jemand hat dieselbe Notiz geändert, in der hier gerade getippt wird: den fremden Text nicht verlieren */
  private foreign(e: Obj, old: Obj): void {
    const ed = this.edit; if (!ed || ed.kind !== 'note' || ed.id !== e.id || e.k !== 'note' || old.k !== 'note' || e.text === old.text) return;
    if (ed.area.value === old.text) { const at = ed.area.selectionStart; ed.area.value = e.text; ed.area.setSelectionRange(at, at); return; }
    const mine = ed.area.value, copy: Note = { ...e, id: newId(), x: e.x + e.w + 24, text: e.text + '\n(anderes Gerät)' };
    queueMicrotask(() => { this.app.store.change('Beide Fassungen behalten', (t) => { t.put(copy); t.patch(e.id, 'note', { text: mine }); }); this.app.ui.toast('Auf zwei Geräten zugleich geändert. Beide Fassungen sind da.'); });
  }

  /* ---------- Zeichnen ---------- */
  draw(): void { if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; this.render(); }); }
  private viewRect(margin = 0): Rect { const { x, y, z } = this.v; return { x: (-x - margin) / z, y: (-y - margin) / z, w: (this.el.clientWidth + 2 * margin) / z, h: (this.el.clientHeight + 2 * margin) / z }; }
  private render(): void {
    const { x, y, z } = this.v; this.world.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${z})`; this.world.classList.toggle('fern', z < .45);
    const see = this.viewRect(160), wide = this.viewRect(700), real = this.viewRect(-8), fresh: HTMLElement[] = []; let any = false, late = false, gone = 0;
    for (const [id, r] of this.rects) {
      const on = hits(r, see) || this.moving.has(id) || this.edit?.id === id, n = this.nodes.get(id); any ||= hits(r, real);
      /* Je Bild nur ein paar neue Blätter, zuerst das wirklich Sichtbare; Entferntes bleibt noch etwas liegen */
      if (on && !n) { if (fresh.length < 28 || (fresh.length < 90 && this.nodes.size < 40)) { const el = this.mount(id); if (el) fresh.push(el); } else late = true; }
      else if (n && !on && gone < 24 && !hits(r, wide) && !n.el.contains(document.activeElement)) { this.drop(id); gone++; }
    }
    if (fresh.length) this.world.append(...fresh); if (late) this.draw();
    this.hint.hidden = this.rects.size > 0; this.home.hidden = any || !this.rects.size; this.placeBar();
  }
  private mount(id: Id): HTMLElement | null {
    const e = this.app.store.get(id, 'note') ?? this.app.store.get(id, 'list'); if (!e) return null;
    const body = h('div', { class: 'inhalt' }), sheet = h('div', { class: 'blatt' }, body, h('span', { class: 'ecke', 'aria-hidden': 'true' }));
    const el = h('div', { class: 'ding ' + (e.k === 'note' ? 'notiz' : 'liste'), 'data-id': id, tabindex: 0, role: 'group' }, sheet), n: Node_ = { el, sheet, body, e };
    this.nodes.set(id, n); this.paint(n); this.ro.observe(el); return el;
  }
  private ensure(id: Id): Node_ | undefined { if (!this.nodes.has(id)) { const el = this.mount(id); if (el) this.world.append(el); } this.draw(); return this.nodes.get(id); }
  private drop(id: Id): void { const n = this.nodes.get(id); if (n) { this.ro.unobserve(n.el); n.el.remove(); this.nodes.delete(id); } }
  private paint(n: Node_): void {
    const { e, el } = n, p = this.moving.get(e.id) ?? e; el.style.transform = `translate(${p.x}px, ${p.y}px)`; el.style.zIndex = String(e.z); el.style.width = e.w + 'px';
    el.classList.toggle('gewaehlt', this.sel.has(e.id));
    if (e.k === 'note') {
      el.dataset.papier = e.paper; el.style.minHeight = e.h + 'px'; el.setAttribute('aria-label', 'Notiz: ' + (firstLine(e.text) || 'leer'));
      if (this.edit?.id === e.id) return;
      let t = n.body.firstElementChild as HTMLElement | null; if (!t) n.body.append(t = h('div', { class: 'text' })); t.textContent = e.text;
    } else this.paintList(n, e);
  }
  private paintList(n: Node_, e: List): void {
    const ts = this.tasks.get(e.id) ?? []; n.el.setAttribute('aria-label', `Liste: ${e.title || 'ohne Titel'}, ${ts.filter((t) => !t.done).length} offen`);
    let title = n.body.querySelector<HTMLElement>('.titel'), ul = n.body.querySelector<HTMLElement>('.aufgaben');
    if (!title || !ul) { n.body.replaceChildren(title = h('div', { class: 'titel text' }), ul = h('div', { class: 'aufgaben', role: 'list' }), h('button', { class: 'noch' }, icon('plus', 16), 'Aufgabe')); }
    if (!(this.edit?.kind === 'title' && this.edit.id === e.id)) { title.textContent = e.title || 'Liste'; title.classList.toggle('leer', !e.title); }
    const have = new Map([...ul.children].map((c) => [(c as HTMLElement).dataset.task!, c as HTMLElement])); let prev: Element | null = null;
    for (const t of ts) {
      let row = have.get(t.id); have.delete(t.id);
      if (!row) row = h('div', { class: 'aufgabe', role: 'listitem', 'data-task': t.id }, h('span', { class: 'zieh', 'aria-hidden': 'true' }, icon('griff', 16)), h('button', { class: 'abhaken', role: 'checkbox' }, h('i', {}, icon('haken', 14))), h('div', { class: 'text' }), h('button', { class: 'frist' }));
      row.classList.toggle('fertig', t.done); const box = row.children[1]!, text = row.children[2] as HTMLElement, due = row.children[3] as HTMLElement;
      box.classList.toggle('an', t.done); box.setAttribute('aria-checked', String(t.done)); box.setAttribute('aria-label', t.text || 'Aufgabe');
      if (this.edit?.id !== t.id) text.textContent = t.text;
      const today = this.app.today(); due.classList.toggle('leer', !t.due); due.classList.toggle('spaet', !!t.due && !t.done && t.due < today); if (t.due) due.textContent = dayWords(t.due, today); else due.replaceChildren(icon('tag', 16)); due.setAttribute('aria-label', t.due ? `Fällig ${dayWords(t.due, today)}, ändern` : 'Datum setzen');
      const at: Element | null = prev ? prev.nextElementSibling : ul.firstElementChild; if (row !== at) ul.insertBefore(row, at); prev = row;
    }
    for (const r of have.values()) r.remove();
  }
  /** Nach Mitternacht stimmen „heute“ und „morgen“ nicht mehr */
  newDay(): void { for (const n of this.nodes.values()) this.paint(n); }

  /* ---------- Blick ---------- */
  private world2(cx: number, cy: number): P { const r = this.el.getBoundingClientRect(); return { x: (cx - r.left - this.v.x) / this.v.z, y: (cy - r.top - this.v.y) / this.v.z }; }
  private pan(dx: number, dy: number): void { cancelAnimationFrame(this.anim); this.v.x += dx; this.v.y += dy; this.keep(); this.draw(); }
  private zoom(f: number, cx?: number, cy?: number): void {
    cancelAnimationFrame(this.anim); const r = this.el.getBoundingClientRect(), px = (cx ?? r.left + r.width / 2) - r.left, py = (cy ?? r.top + r.height / 2) - r.top, z = clamp(this.v.z * f, MIN_Z, MAX_Z), k = z / this.v.z;
    this.v = { x: px - (px - this.v.x) * k, y: py - (py - this.v.y) * k, z }; this.keep(); this.draw(); this.show();
  }
  private show(z = this.v.z): void { this.percent.textContent = Math.round(z * 100) + ' %'; this.percent.classList.add('da'); clearTimeout(this.zoomT); this.zoomT = window.setTimeout(() => this.percent.classList.remove('da'), 900); }
  private keepT = 0;
  private keep(): void { clearTimeout(this.keepT); this.keepT = window.setTimeout(() => { try { localStorage.setItem(VIEW_KEY, JSON.stringify(this.v)); } catch { /* dann eben nicht */ } }, 300); }
  private fly(to: { x: number; y: number; z: number }): void {
    cancelAnimationFrame(this.anim); if (calm()) { this.v = to; this.keep(); this.draw(); return; }
    const a = { ...this.v }, t0 = performance.now(), go = (t: number) => { const p = Math.min(1, (t - t0) / 420), k = 1 - (1 - p) ** 4; this.v = { x: a.x + (to.x - a.x) * k, y: a.y + (to.y - a.y) * k, z: a.z + (to.z - a.z) * k }; this.draw(); if (p < 1) this.anim = requestAnimationFrame(go); else this.keep(); };
    this.anim = requestAnimationFrame(go);
  }
  /** Freier Bereich zwischen Zeile und Faden, in Bildschirmpunkten */
  private free(): Rect { const w = this.el.clientWidth, side = w < 700 ? 16 : 72; return { x: side, y: 84, w: w - 2 * side, h: Math.max(120, this.el.clientHeight - 84 - (this.thread?.height ?? 150) - 24) }; }
  private toFit(r: Rect, max = 1): number { const f = this.free(), z = clamp(Math.min(f.w / r.w, f.h / r.h), MIN_Z, max); this.fly({ z, x: f.x + f.w / 2 - (r.x + r.w / 2) * z, y: f.y + f.h / 2 - (r.y + r.h / 2) * z }); return z; }
  fitAll(): void { const b = bounds([...this.rects.values()]); if (b) this.show(this.toFit(b)); }
  focus(id: Id): void { const t = this.app.store.get(id, 'task'), oid = t ? t.list : id, r = this.rects.get(oid); if (!r) return; this.toFit(r, Math.max(this.v.z, 1)); this.select([oid]); this.ensure(oid)?.el.focus({ preventScroll: true }); }

  /* ---------- Anlegen ---------- */
  private top(): number { let z = 0; for (const e of this.app.store.all('note')) z = Math.max(z, e.z); for (const e of this.app.store.all('list')) z = Math.max(z, e.z); return z + 1; }
  /** Freier sichtbarer Bereich in Flächenpunkten; ist die Fläche gerade verdeckt (Handy: Kalender offen), gilt die letzte bekannte Größe */
  private seen: Rect | null = null;
  sicht(): Rect { if (this.el.clientWidth) { const f = this.free(), z = this.v.z; this.seen = { x: (f.x - this.v.x) / z, y: (f.y - this.v.y) / z, w: f.w / z, h: f.h / z }; } return this.seen ?? { x: 16, y: 84, w: 358, h: 400 }; }
  private spot(w: number, hh: number): P { return freePlace([...this.rects.values()], w, hh, this.sicht()); }
  add(kind: 'note' | 'list', at?: P): void {
    this.commit(); const id = newId(), base = { id, created: Date.now(), z: this.top() };
    const p = at ?? this.spot(kind === 'note' ? NOTE_W : LIST_W, kind === 'note' ? NOTE_H : 150);
    const e: Obj = kind === 'note' ? { ...base, k: 'note', ...p, w: NOTE_W, h: NOTE_H, text: '', paper: 'butter' } : { ...base, k: 'list', ...p, w: LIST_W, title: '' };
    this.app.store.change(kind === 'note' ? 'Notiz angelegt' : 'Liste angelegt', (t) => t.put(e), 'anlegen:' + id); const n = this.ensure(id);
    if (!at) this.reveal(id); n?.sheet.classList.add('neu'); this.select([id]);
    if (kind === 'note') this.editNote(id, true); else this.editTitle(id);
  }
  private reveal(id: Id): void { const r = this.rects.get(id); if (!r) return; const f = this.free(), z = this.v.z, a = { x: r.x * z + this.v.x, y: r.y * z + this.v.y, w: r.w * z, h: r.h * z }; if (a.x < f.x - 60 || a.y < f.y - 12 || a.x + a.w > f.x + f.w + 60 || a.y + a.h > f.y + f.h + 24) this.fly({ z, x: this.v.x + clamp(0, f.x - a.x, f.x + f.w - a.x - a.w), y: this.v.y + clamp(0, f.y - a.y, f.y + f.h - a.y - a.h) }); }

  /* ---------- Schreiben ---------- */
  private area(kind: 'note' | 'title' | 'task', id: Id, box: HTMLElement, value: string, label: string, save: (v: string, session: string) => void, place = ''): HTMLTextAreaElement {
    this.commit(); const session = newId(), area = h('textarea', { rows: 1, 'aria-label': label, placeholder: place, maxlength: 60000, spellcheck: 'true' }); area.value = value;
    const ghost = h('span', { class: 'mass' }), grow = () => { ghost.textContent = (area.value || place) + '\u200b'; }; grow(); box.classList.add('schreibt'); box.classList.remove('leer'); box.replaceChildren(ghost, area);
    const ed = { id, kind, area, session, fresh: false, timer: 0, save: () => { clearTimeout(ed.timer); ed.timer = 0; save(area.value, session); } }; this.edit = ed;
    area.addEventListener('input', () => { grow(); clearTimeout(ed.timer); ed.timer = window.setTimeout(ed.save, 350); });
    area.addEventListener('blur', () => { if (this.edit === ed && document.hasFocus()) this.commit(); else if (this.edit === ed) ed.save(); });
    area.focus({ preventScroll: true }); area.setSelectionRange(area.value.length, area.value.length); this.placeBar(); return area;
  }
  /** Laufendes Tippen sichern und beenden */
  commit(): void {
    const ed = this.edit; if (!ed) return; this.edit = null; clearTimeout(ed.timer);
    const box = ed.area.parentElement; box?.classList.remove('schreibt'); ed.save(); if (box) box.textContent = ed.area.value;
    const s = this.app.store;
    if (ed.kind === 'note' && ed.fresh && !ed.area.value.trim() && s.get(ed.id, 'note')) s.change('Leere Notiz', (t) => t.del(ed.id), 'anlegen:' + ed.id);
    if (ed.kind === 'task' && !ed.area.value.trim() && s.get(ed.id, 'task')) s.change('Leere Aufgabe', (t) => t.del(ed.id));
    const n = this.nodes.get(ed.list ?? ed.id); if (n) this.paint(n);
  }
  private editNote(id: Id, fresh = false): void {
    const n = this.nodes.get(id); if (!n || n.e.k !== 'note') return;
    const box = n.body.firstElementChild as HTMLElement;
    this.area('note', id, box, n.e.text, 'Notiz', (text, s) => { if (this.app.store.get(id, 'note') && this.app.store.get(id, 'note')!.text !== text) this.app.store.change('Text geändert', (t) => t.patch(id, 'note', { text }), fresh ? 'anlegen:' + id : 'text:' + s); }); this.edit!.fresh = fresh; n.el.classList.add('schreibt');
    this.edit!.area.addEventListener('blur', () => n.el.classList.remove('schreibt'), { once: true });
  }
  private editTitle(id: Id): void {
    const n = this.nodes.get(id); if (!n || n.e.k !== 'list') return;
    const a = this.area('title', id, n.body.querySelector('.titel')!, n.e.title, 'Titel der Liste', (title, s) => { const l = this.app.store.get(id, 'list'); if (l && l.title !== title) this.app.store.change('Titel geändert', (t) => t.patch(id, 'list', { title: title.replace(/\n/g, ' ') }), 'titel:' + s); }, 'Liste');
    a.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); const first = this.tasks.get(id)?.[0]; if (first) this.editTask(first.id); else this.newTask(id); } });
  }
  private newTask(list: Id, after?: Id): void {
    const ed = this.edit; if (ed?.kind === 'task') ed.save();
    const ts = this.tasks.get(list) ?? [], i = after ? ts.findIndex((t) => t.id === after) : ts.length - 1, a = ts[i]?.order ?? 0, b = ts[i + 1]?.order ?? a + 2;
    const id = newId(); this.app.store.change('Aufgabe angelegt', (t) => t.put({ k: 'task', id, created: Date.now(), list, text: '', done: false, order: (a + b) / 2 })); this.editTask(id);
  }
  private editTask(id: Id, end = true): void {
    const task = this.app.store.get(id, 'task'); if (!task) return; const n = this.nodes.get(task.list), row = n?.body.querySelector<HTMLElement>(`[data-task="${CSS.escape(id)}"]`); if (!row) return;
    const a = this.area('task', id, row.children[2] as HTMLElement, task.text, 'Aufgabe', (v, s) => { const cur = this.app.store.get(id, 'task'), text = v.replace(/\n/g, ' '); if (cur && cur.text !== text) this.app.store.change('Aufgabe geändert', (t) => t.patch(id, 'task', { text }), 'aufgabe:' + s); }); this.edit!.list = task.list;
    if (!end) a.setSelectionRange(0, 0);
    a.addEventListener('paste', (e) => { const lines = (e.clipboardData?.getData('text/plain') ?? '').split(/\r?\n/).map((l) => l.replace(/^\s*(?:[-*•]|\[[ x]?\])\s*/i, '').trim()).filter(Boolean); if (lines.length < 2) return; e.preventDefault(); a.setRangeText(lines[0]!, a.selectionStart, a.selectionEnd, 'end'); this.edit!.save(); const cur = this.tasks.get(task.list)!, i = cur.findIndex((t) => t.id === id), lo = cur[i]!.order, hi = cur[i + 1]?.order ?? lo + lines.length; let last = id; this.app.store.change('Aufgaben eingefügt', (t) => lines.slice(1).forEach((text, k) => { last = newId(); t.put({ k: 'task', id: last, created: Date.now(), list: task.list, text, done: false, order: lo + ((hi - lo) * (k + 1)) / lines.length }); })); this.editTask(last); });
    a.addEventListener('keydown', (e) => {
      const ts = this.tasks.get(task.list) ?? [], i = ts.findIndex((t) => t.id === id);
      if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (a.value.trim()) this.newTask(task.list, id); else { this.commit(); this.nodes.get(task.list)?.el.focus({ preventScroll: true }); } }
      else if (e.key === 'Backspace' && !a.value) { e.preventDefault(); const p = ts[i - 1] ?? ts[i + 1]; this.commit(); if (p) this.editTask(p.id); else this.editTitle(task.list); }
      else if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); this.edit!.save(); this.reorder(id, i + (e.key === 'ArrowUp' ? -1 : 1)); }
      else if (e.key === 'ArrowUp' && a.selectionStart === 0) { e.preventDefault(); if (ts[i - 1]) this.editTask(ts[i - 1]!.id); else this.editTitle(task.list); }
      else if (e.key === 'ArrowDown' && a.selectionStart === a.value.length && ts[i + 1]) { e.preventDefault(); this.editTask(ts[i + 1]!.id); }
    });
  }
  private reorder(id: Id, to: number): void {
    const task = this.app.store.get(id, 'task'); if (!task) return; const rest = (this.tasks.get(task.list) ?? []).filter((t) => t.id !== id); to = clamp(to, 0, rest.length);
    const a = rest[to - 1]?.order, b = rest[to]?.order, order = a === undefined ? (b ?? 1) - 1 : b === undefined ? a + 1 : (a + b) / 2; if (order !== task.order) this.app.store.change('Reihenfolge geändert', (t) => t.patch(id, 'task', { order }));
  }
  private pickDue(id: Id, near: HTMLElement): void {
    const t = this.app.store.get(id, 'task'); if (!t) return; this.commit(); document.querySelector('.fristwahl')?.remove();
    const set = (due: string | undefined) => { box.remove(); this.app.store.change('Datum geändert', (x) => x.patch(id, 'task', { due: due || undefined })); };
    const day = (n: number) => { const d = this.app.now(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
    const input = h('input', { type: 'date', value: t.due ?? '', 'aria-label': 'Fällig am', onchange: () => { if (input.value) set(input.value); } });
    const box = h('div', { class: 'fristwahl', role: 'dialog', 'aria-label': 'Fällig' }, h('button', { onclick: () => set(day(0)) }, 'Heute'), h('button', { onclick: () => set(day(1)) }, 'Morgen'), input, t.due ? h('button', { onclick: () => set(undefined) }, 'Ohne Datum') : null);
    const r = near.getBoundingClientRect(); document.body.append(box); box.style.left = clamp(r.left, 8, innerWidth - box.offsetWidth - 8) + 'px'; box.style.top = (r.bottom + box.offsetHeight + 12 < innerHeight ? r.bottom + 6 : r.top - box.offsetHeight - 6) + 'px';
    (box.firstElementChild as HTMLElement).focus(); const out = (e: Event) => { if (!box.contains(e.target as Node)) { box.remove(); done(); } }, key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); box.remove(); done(); near.focus(); } }, done = () => { removeEventListener('pointerdown', out, true); removeEventListener('keydown', key, true); };
    addEventListener('pointerdown', out, true); addEventListener('keydown', key, true);
  }
  private rows(): void {
    this.world.addEventListener('click', (e) => {
      const t = e.target as Element, row = t.closest<HTMLElement>('.aufgabe'), id = row?.dataset.task, el = t.closest<HTMLElement>('.ding'); if (!el || e.shiftKey) return;
      if (id && t.closest('.abhaken')) { this.thread.check(id); return; }
      if (id && t.closest('.frist')) { this.pickDue(id, t.closest<HTMLElement>('.frist')!); return; }
      if (t.closest('.noch')) this.newTask(el.dataset.id!);
    });
    press<HTMLElement>(this.world, (e) => (e.target as Element).closest('.zieh')?.closest<HTMLElement>('.aufgabe') ?? null, (row, e0) => {
      this.commit(); const ul = row.parentElement!, all = [...ul.children] as HTMLElement[], tops = all.map((r) => r.offsetTop), i0 = all.indexOf(row), hh = row.offsetHeight; let to = i0; row.classList.add('gegriffen');
      return {
        move: (e) => { const dy = (e.clientY - e0.clientY) / this.v.z, mid = tops[i0]! + dy + hh / 2; row.style.transform = `translateY(${dy}px)`; to = all.filter((r, j) => r !== row && tops[j]! + r.offsetHeight / 2 < mid).length; all.forEach((r, j) => { if (r !== row) r.style.transform = `translateY(${j > i0 && j <= to ? -hh : j < i0 && j >= to ? hh : 0}px)`; }); },
        end: (e) => { row.classList.remove('gegriffen'); for (const r of all) r.style.transform = ''; if (e) this.reorder(row.dataset.task!, to); },
      };
    }, 0);
  }

  /* ---------- Auswahl ---------- */
  private select(ids: Iterable<Id>): void { const old = this.sel; this.sel = new Set(ids); for (const id of new Set([...old, ...this.sel])) this.nodes.get(id)?.el.classList.toggle('gewaehlt', this.sel.has(id)); this.fillBar(); }
  private fillBar(): void {
    const notes = [...this.sel].map((id) => this.app.store.get(id, 'note')).filter((n): n is Note => !!n);
    this.bar.replaceChildren(...(this.sel.size > 1 ? [h('span', { class: 'zahl' }, String(this.sel.size))] : []),
      ...(notes.length ? PAPERS.map((p) => h('button', { class: 'papier', 'data-papier': p.id, 'aria-label': p.name, title: p.name, 'aria-pressed': String(notes.every((n) => n.paper === p.id)), onclick: () => { this.app.store.change('Papier gewechselt', (t) => { for (const n of notes) t.patch(n.id, 'note', { paper: p.id }); }); this.fillBar(); } })) : []),
      h('button', { class: 'weg', 'aria-label': 'Löschen', title: 'Löschen (Entf)', onclick: () => this.remove() }, icon('loeschen'))); this.placeBar();
  }
  private placeBar(): void {
    const b = this.sel.size && !this.moving.size && !this.pinch ? bounds([...this.sel].map((id) => this.rects.get(id)).filter((r): r is Rect => !!r)) : null; this.bar.hidden = !b; if (!b) return;
    const { x, y, z } = this.v, w = this.bar.offsetWidth, hh = this.bar.offsetHeight, W = this.el.clientWidth, bottom = this.el.clientHeight - (this.thread?.height ?? 0) - 4;
    const L = b.x * z + x, T = b.y * z + y, B = (b.y + b.h) * z + y, above = T - hh - 10, below = B + 10, py = above > 76 ? above : below + hh < bottom ? below : clamp(above, 76, bottom - hh);
    this.bar.style.transform = `translate(${clamp(L + (b.w * z - w) / 2, 8, W - w - 8)}px, ${py}px)`;
  }
  remove(): void {
    const ids = [...this.sel]; if (!ids.length) return; this.edit && (this.edit = null); ids.forEach((id, i) => { const n = this.nodes.get(id); if (n) davon(n.el, i); }); const s = this.app.store, n = ids.length, one = s.get(ids[0]!, 'note') ? 'Notiz' : 'Liste';
    s.change('Gelöscht', (t) => { for (const id of ids) { for (const x of this.tasks.get(id) ?? []) t.del(x.id); t.del(id); } }); this.select([]); this.el.focus({ preventScroll: true });
    this.app.ui.toast(n > 1 ? `${n} Dinge gelöscht` : `${one} gelöscht`, { label: 'Rückgängig', run: () => this.app.undo() });
  }

  /* ---------- Finger, Maus, Rad ---------- */
  private pinch = false;
  private pointers(): void {
    const { el } = this, live = new Map<number, P>(); let stop: ((e: PointerEvent | null) => void) | null = null, moveFn: ((e: PointerEvent) => void) | null = null, tap = { t: 0, x: 0, y: 0, id: '' };
    let mouse = false, wheelT = 0;
    el.addEventListener('wheel', (e) => {
      e.preventDefault(); const now = performance.now(), wd = (e as unknown as { wheelDeltaY?: number }).wheelDeltaY ?? 0;
      if (now - wheelT > 250) mouse = e.deltaMode !== 0 || (!e.deltaX && Math.abs(e.deltaY) >= 50 && Math.abs(wd) % 120 === 0); wheelT = now; // ein Mausrad rastet, ein Trackpad gleitet
      const k = e.deltaMode === 1 ? 32 : 1;
      if (e.ctrlKey || e.metaKey) this.zoom(Math.exp(-clamp(e.deltaY * k, -60, 60) * .0095), e.clientX, e.clientY);
      else if (mouse && !e.shiftKey) this.zoom(e.deltaY < 0 ? 1.13 : 1 / 1.13, e.clientX, e.clientY);
      else this.pan(-(e.shiftKey ? e.deltaY + e.deltaX : e.deltaX) * k, e.shiftKey ? 0 : -e.deltaY * k);
    }, { passive: false });

    el.addEventListener('pointerdown', (e) => {
      if (e.button === 2) return; const t = e.target as Element; if (t.closest('.griffleiste, .heim')) return;
      live.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (live.size === 2) { stop?.(null); this.startPinch(live); return; } if (live.size > 2) return;
      const node = t.closest<HTMLElement>('.ding'), id = node?.dataset.id, touch = e.pointerType === 'touch';
      if (this.edit && t === this.edit.area) return;
      if (!this.space && e.button === 0 && t.closest('button, .zieh, input')) return;
      if (e.button === 1) e.preventDefault();
      const x0 = e.clientX, y0 = e.clientY; let started = false, hold = 0, drag: { move: (e: PointerEvent) => void; end: (e: PointerEvent | null) => void } | null = null;
      const begin = (m: PointerEvent) => {
        started = true; clearTimeout(hold); if (el.isConnected) try { el.setPointerCapture(e.pointerId); } catch { /* Finger schon weg */ }
        if (this.space || e.button === 1 || !id) drag = !id && e.shiftKey && !this.space ? this.marquee(x0, y0) : this.panning(m);
        else drag = t.closest('.ecke') ? this.resize(id, x0, y0) : this.lift(id, x0, y0);
      };
      moveFn = (m) => { if (!started && Math.hypot(m.clientX - x0, m.clientY - y0) > (touch ? 8 : 4)) begin(m); drag?.move(m); };
      stop = (u) => {
        clearTimeout(hold); moveFn = null; stop = null; if (started) { drag?.end(u); return; } if (!u) return;
        /* Ein Klick oder Tipp ohne Bewegung */
        const now = performance.now(), twice = now - tap.t < 380 && Math.hypot(u.clientX - tap.x, u.clientY - tap.y) < 24 && tap.id === (id ?? ''); tap = { t: twice ? 0 : now, x: u.clientX, y: u.clientY, id: id ?? '' };
        if (!id) { this.commit(); this.select([]); el.focus({ preventScroll: true }); if (twice) { const p = this.world2(u.clientX, u.clientY); this.add('note', { x: Math.round(p.x - 20), y: Math.round(p.y - 24) }); } return; }
        if (e.shiftKey) { this.commit(); const n = new Set(this.sel); if (!n.delete(id)) n.add(id); this.select(n); return; }
        const was = this.sel.has(id) && this.sel.size === 1; this.select([id]); if (touch && !was && !twice) { this.nodes.get(id)?.el.focus({ preventScroll: true }); return; } // Handy: erst antippen, dann schreiben
        const row = t.closest<HTMLElement>('.aufgabe'); if (row && t.closest('.text')) this.editTask(row.dataset.task!); else if (t.closest('.titel')) this.editTitle(id); else if (node!.classList.contains('notiz')) this.editNote(id); else this.commit();
      };
      if (touch) hold = window.setTimeout(() => { if (id && !started) { stop = null; moveFn = null; this.commit(); const n = new Set(this.sel); n.add(id); this.select(n); navigator.vibrate?.(8); stop = () => { stop = null; }; } }, 420); // lange drücken = dazu auswählen
      if (!(node && this.edit && node.contains(this.edit.area)) && !touch) { if (this.edit) this.commit(); }
      if (!touch && document.activeElement instanceof HTMLElement && typing(document.activeElement)) document.activeElement.blur();
      if (e.pointerType === 'mouse') e.preventDefault();
    });
    el.addEventListener('pointermove', (e) => { if (!live.has(e.pointerId)) return; live.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (this.pinch) this.movePinch(live); else moveFn?.(e); });
    const up = (e: PointerEvent, ok: boolean) => { if (!live.delete(e.pointerId)) return; if (this.pinch) { if (!live.size) { this.pinch = false; this.placeBar(); } return; } stop?.(ok ? e : null); };
    addEventListener('pointerup', (e) => up(e, true)); addEventListener('pointercancel', (e) => up(e, false));
    this.cancelDrag = () => { if (moveFn && stop) { stop(null); live.clear(); return true; } return false; };
    el.addEventListener('contextmenu', (e) => { if (!typing(e.target)) e.preventDefault(); });
    el.addEventListener('focusin', (e) => { const n = (e.target as Element); if (n.matches('.ding:focus-visible')) { const id = (n as HTMLElement).dataset.id!; if (!this.sel.has(id)) this.select([id]); this.reveal(id); } el.scrollTop = 0; el.scrollLeft = 0; });
    el.addEventListener('scroll', () => { el.scrollTop = 0; el.scrollLeft = 0; });
  }
  private cancelDrag: () => boolean = () => false;
  private p0 = { d: 1, x: 0, y: 0 };
  private startPinch(m: Map<number, P>): void { this.pinch = true; const [a, b] = [...m.values()] as [P, P]; this.p0 = { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; this.placeBar(); }
  private movePinch(m: Map<number, P>): void { if (m.size < 2) return; const [a, b] = [...m.values()] as [P, P], d = Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), x = (a.x + b.x) / 2, y = (a.y + b.y) / 2; this.pan(x - this.p0.x, y - this.p0.y); this.zoom(d / this.p0.d, x, y); this.p0 = { d, x, y }; }
  private panning(m: PointerEvent) { let x = m.clientX, y = m.clientY; this.el.classList.add('schiebt'); return { move: (e: PointerEvent) => { this.pan(e.clientX - x, e.clientY - y); x = e.clientX; y = e.clientY; }, end: () => this.el.classList.remove('schiebt') }; }
  private marquee(x0: number, y0: number) {
    this.commit(); const o = this.el.getBoundingClientRect(); this.frame.hidden = false;
    return {
      move: (e: PointerEvent) => { const x = Math.min(x0, e.clientX), y = Math.min(y0, e.clientY), w = Math.abs(e.clientX - x0), hh = Math.abs(e.clientY - y0); Object.assign(this.frame.style, { transform: `translate(${x - o.left}px, ${y - o.top}px)`, width: w + 'px', height: hh + 'px' }); const p = this.world2(x, y), r = { ...p, w: w / this.v.z, h: hh / this.v.z }; const ids = [...this.rects].filter(([, q]) => hits(q, r)).map(([id]) => id); if (ids.length !== this.sel.size || ids.some((i) => !this.sel.has(i))) this.select(ids); },
      end: () => { this.frame.hidden = true; },
    };
  }
  private resize(id: Id, x0: number, y0: number) {
    this.commit(); this.select([id]); const n = this.nodes.get(id)!, e = n.e, r = this.rects.get(id)!, w0 = r.w, h0 = r.h; let w = w0, hh = h0; n.el.classList.add('gegriffen');
    return {
      move: (m: PointerEvent) => { w = clamp(Math.round(w0 + (m.clientX - x0) / this.v.z), e.k === 'note' ? 120 : 220, 900); hh = clamp(Math.round(h0 + (m.clientY - y0) / this.v.z), 64, 1400); n.el.style.width = w + 'px'; if (e.k === 'note') n.el.style.minHeight = hh + 'px'; },
      end: (m: PointerEvent | null) => { n.el.classList.remove('gegriffen'); if (m) this.app.store.change('Größe geändert', (t) => { if (e.k === 'note') t.patch(id, 'note', { w, h: hh }); else t.patch(id, 'list', { w }); }); else this.paint(n); this.placeBar(); },
    };
  }
  /** Papier anheben: leicht größer, tieferer Schatten, Neigung aus der Bewegung. Beim Loslassen legt es sich ohne Wippen hin. */
  private lift(id: Id, x0: number, y0: number) {
    this.commit(); if (!this.sel.has(id)) this.select([id]);
    const ids = [...this.sel], from = new Map(ids.map((i) => { const r = this.rects.get(i)!; return [i, { x: r.x, y: r.y }]; })); for (const [i, p] of from) this.moving.set(i, { ...p });
    const ns = ids.map((i) => this.nodes.get(i)).filter((n): n is Node_ => !!n); this.placeBar(); let dx = 0, dy = 0, lastX = x0, v = 0, tilt = 0, raf = 0, time: string | null = null; const single = ids.length === 1 ? this.app.store.get(id, 'note') : undefined;
    for (const n of ns) n.el.classList.add('gegriffen');
    const lean = () => { v *= .82; tilt += (clamp(v * .55, -5, 5) - tilt) * .22; for (const n of ns) n.sheet.style.setProperty('--neigung', tilt.toFixed(2) + 'deg'); raf = Math.abs(tilt) > .02 || Math.abs(v) > .1 ? requestAnimationFrame(lean) : 0; };
    return {
      move: (e: PointerEvent) => {
        dx = (e.clientX - x0) / this.v.z; dy = (e.clientY - y0) / this.v.z; v = v * .5 + (e.clientX - lastX) * .5; lastX = e.clientX; if (!raf && !calm()) raf = requestAnimationFrame(lean);
        for (const [i, p] of from) { const q = { x: p.x + dx, y: p.y + dy }, r = this.rects.get(i); this.moving.set(i, q); if (r) { r.x = q.x; r.y = q.y; } const n = this.nodes.get(i); if (n) n.el.style.transform = `translate(${q.x}px, ${q.y}px)`; }
        const over = !!single && this.thread.below(e.clientX, e.clientY); if (over) time = this.thread.offer(e.clientX, e.clientY, firstLine(single!.text, 24) || 'Termin'); else if (time) { time = null; this.thread.withdraw(); }
        ns[0]?.el.classList.toggle('am-faden', over);
      },
      end: (e: PointerEvent | null) => {
        cancelAnimationFrame(raf); this.moving.clear(); this.thread.withdraw(); for (const n of ns) { n.el.classList.remove('gegriffen', 'am-faden'); n.sheet.style.setProperty('--neigung', '0deg'); }
        if (!e || (!dx && !dy)) { for (const [i, p] of from) Object.assign(this.rects.get(i) ?? {}, p); for (const n of ns) this.paint(n); }
        else if (time && single) { for (const [i, p] of from) Object.assign(this.rects.get(i) ?? {}, p); this.tie(single, time); }
        else { let z = this.top(); this.app.store.change('Verschoben', (t) => { for (const [i, p] of from) { const at = { x: Math.round(p.x + dx), y: Math.round(p.y + dy), z: z++ }; if (this.app.store.get(i, 'note')) t.patch(i, 'note', at); else if (this.app.store.get(i, 'list')) t.patch(i, 'list', at); } }); }
        this.placeBar();
      },
    };
  }
  /** Notiz an den Faden gehängt: Sie wird zum Termin (ein Rückgängig-Schritt) */
  private tie(n: Note, time: string): void {
    const title = firstLine(n.text, 120) || 'Termin', rest = n.text.trim().split('\n').slice(1).join('\n').trim();
    const ev: Ev = { k: 'event', id: newId(), created: Date.now(), title, day: this.app.today(), time, mins: Math.min(60, 1440 - minutesOf(time)), ...(rest ? { note: rest } : {}) };
    this.app.store.change('An den Faden gehängt', (t) => { t.del(n.id); t.put(ev); }); this.select([]);
    this.app.ui.toast(`„${firstLine(title, 28)}“ ist jetzt ein Termin um ${time}`, { label: 'Rückgängig', run: () => this.app.undo() });
  }

  /* ---------- Tasten ---------- */
  /** + − 0 1: gilt überall, solange die Fläche zu sehen ist */
  zoomKey(k: string): boolean { if (k === '+' || k === '=') this.zoom(1.2); else if (k === '-') this.zoom(1 / 1.2); else if (k === '0') this.fitAll(); else if (k === '1') this.zoom(1 / this.v.z); else return false; return true; }
  private keys(): void {
    addEventListener('keydown', (e) => { if (e.code === 'Space' && !typing(e.target) && !(e.target as Element).closest?.('button, dialog, .ebene.offen')) { this.space = true; this.el.classList.add('hand'); e.preventDefault(); } });
    addEventListener('keyup', (e) => { if (e.code === 'Space') { this.space = false; this.el.classList.remove('hand'); } }); addEventListener('blur', () => { this.space = false; this.el.classList.remove('hand'); });
    this.el.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { if (this.cancelDrag()) return; if (this.edit) { const id = this.edit.list ?? this.edit.id; this.commit(); this.nodes.get(id)?.el.focus({ preventScroll: true }); } else { this.select([]); this.el.focus({ preventScroll: true }); } e.stopPropagation(); return; }
      if (typing(e.target) || (e.target as Element).closest('button')) return; const mod = e.ctrlKey || e.metaKey, step = e.shiftKey ? 48 : 12;
      const arrow = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (arrow) {
        e.preventDefault(); const [ax, ay] = arrow as [number, number]; if (!this.sel.size) { this.pan(-ax * 80, -ay * 80); return; }
        const s = this.app.store, key = 'taste:' + [...this.sel].join() + (e.altKey ? 'g' : ''); s.change(e.altKey ? 'Größe geändert' : 'Verschoben', (t) => { for (const id of this.sel) { const n = s.get(id, 'note'), l = s.get(id, 'list'); if (e.altKey) { if (n) t.patch(id, 'note', { w: clamp(n.w + ax * step, 120, 900), h: clamp(n.h + ay * step, 64, 1400) }); else if (l) t.patch(id, 'list', { w: clamp(l.w + ax * step, 220, 900) }); } else { const o = n ?? l; if (o) t.patch(id, o.k, { x: o.x + ax * step, y: o.y + ay * step }); } } }, key); for (const id of this.sel) this.reveal(id); return;
      }
      if (mod && e.key.toLowerCase() === 'a') { e.preventDefault(); this.select(this.rects.keys()); return; }
      if (mod) { if (['+', '='].includes(e.key)) { e.preventDefault(); this.zoom(1.2); } else if (e.key === '-') { e.preventDefault(); this.zoom(1 / 1.2); } else if (e.key === '0') { e.preventDefault(); this.zoom(1 / this.v.z); } return; }
      if ((e.key === 'Delete' || e.key === 'Backspace') && this.sel.size) { e.preventDefault(); this.remove(); }
      else if (e.key === 'Enter' && this.sel.size === 1) { e.preventDefault(); const id = [...this.sel][0]!; if (this.app.store.get(id, 'note')) this.editNote(id); else { const f = this.tasks.get(id)?.[0]; if (f) this.editTask(f.id); else this.newTask(id); } }
    });
  }
}
