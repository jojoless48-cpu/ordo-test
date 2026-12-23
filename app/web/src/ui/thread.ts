/* Der Tagesfaden: der untere Saum der Fläche. Links von „jetzt“ liegt er schlaff, rechts ist er gespannt; was heute ist, hängt daran. */
import { changeEvent, dueTasks, minutesOf, occurrences, timeFrom, timeOf } from '../core/calendar.js';
import type { Event as Ev, Task, Time } from '../core/model.js';
import { hang, KNOT, minOf, Rope, xOf, type Hung, type Scale } from '../core/rope.js';
import type { App } from './app.js';
import { calm, clamp, firstLine, h, icon, s } from './dom.js';
import { press } from './drag.js';

interface Tag { id: string; ev?: Ev; task?: Task; el: HTMLElement; line: SVGElement; at: number | null; w: number; mini: number; x: number; ax: number; lane: number; tx: number; tax: number; tl: number; lift: number; past: boolean; text?: string }
const TOP = 38, COARSE = matchMedia('(pointer: coarse)'), lane = () => (COARSE.matches ? 50 : 40);
const snap = (m: number) => clamp(Math.round(m / 15) * 15, 0, 1425);

export class Thread {
  el: HTMLElement; private inner: HTMLElement; private svg: SVGElement; private hem: SVGElement; private past: SVGElement; private ply: SVGElement; private next: SVGElement; private knot: SVGElement; private clock: HTMLElement; private mehr: HTMLElement; private rechts = 0; private marks: SVGElement; private strings: SVGElement; private ghost: HTMLElement;
  private rope = new Rope(); private tags = new Map<string, Tag>(); private raf = 0; private last = 0;
  private scale: Scale = { from: 420, to: 1260, left: 24, right: 1000 }; private W = 0; private H = 0; private kx = 0; private held: string | null = null; private follow = true;
  private measure = document.createElement('canvas').getContext('2d')!;

  constructor(host: HTMLElement, private app: App) {
    this.hem = s('path', { class: 'saum' }); this.past = s('path', { class: 'f-alt' }); this.next = s('path', { class: 'f-neu' }); this.ply = s('path', { class: 'f-dreh' });
    this.knot = s('g', { class: 'knoten' }, s('path', { d: UNDER }), s('path', { class: 'k-grund', d: OVER }), s('path', { d: OVER })); this.marks = s('g', { class: 'stunden' }); this.strings = s('g', { class: 'schnuere' });
    this.svg = s('svg', { 'aria-hidden': 'true' }, this.hem, this.marks, this.strings, this.past, this.next, this.ply, this.knot);
    this.clock = h('span', { class: 'jetzt' }); this.ghost = h('div', { class: 'zettel geist', hidden: true, 'aria-hidden': 'true' });
    this.inner = h('div', { class: 'faden-lauf' }); this.inner.append(this.svg, this.clock, this.ghost);
    this.el = h('section', { class: 'faden', 'aria-label': 'Heute' }, this.inner);
    this.mehr = h('button', { class: 'heute-mehr', hidden: true, onclick: () => this.el.scrollTo({ left: this.mehr.dataset.zu === 'jetzt' ? this.kx - this.el.clientWidth * .3 : this.W, behavior: calm() ? 'auto' : 'smooth' }) });
    this.el.addEventListener('wheel', (e) => { if (this.W > this.el.clientWidth + 4) this.el.scrollLeft += e.deltaX || e.deltaY; }, { passive: true }); host.append(this.el, this.mehr);
    new ResizeObserver(() => this.refresh()).observe(this.el);
    this.el.addEventListener('scroll', () => { this.follow = false; this.zeigeMehr(); }, { passive: true });
    this.drags();
  }

  /** Höhe des Bereichs, den der Faden von der Fläche braucht */
  get height(): number { return this.H; }
  /** Liegt dieser Bildschirmpunkt am oder unter dem Faden? */
  below(x: number, y: number): boolean { const r = this.inner.getBoundingClientRect(); return y > r.top + TOP + this.rope.at(clamp(x - r.left, 0, this.W)) - 26; }
  timeAt(clientX: number): Time { return timeFrom(snap(minOf(clientX - this.inner.getBoundingClientRect().left, this.scale))); }

  refresh(): void {
    const { app } = this, now = app.now(), today = app.today(), mins = now.getHours() * 60 + now.getMinutes(), vw = this.el.clientWidth; if (!vw) return;
    const evs = occurrences(app.store.all('event'), today, today).map((o) => o.event), tasks = dueTasks(app.store.all('task'), today), seen = new Set<string>();
    let from = 7 * 60, to = 21 * 60;
    for (const e of evs) if (e.time) { const m = minutesOf(e.time); from = Math.min(from, Math.floor(m / 60) * 60); to = Math.max(to, Math.min(1440, m + 60)); }
    from = Math.min(from, Math.floor(mins / 60) * 60); to = Math.max(to, Math.min(1440, mins + 30));
    const lang = Math.round((to - from) * (vw < 700 ? 1.35 : .9)), W = this.W = lang < vw * 1.15 ? vw : lang;
    this.inner.style.width = W + 'px';
    /* Was keine Uhrzeit hat, hängt lesbar am Ende des Tages. Passt nicht alles hin, sagt der letzte Zettel, wie viel noch da ist. */
    const lose = [...evs.filter((e) => !e.time).map((ev) => ({ id: ev.id, ev, task: undefined as Task | undefined })), ...tasks.map((task) => ({ id: task.id, ev: undefined as Ev | undefined, task }))], L = vw < 700 ? 2 : 3, breit = lose.map((x) => this.breite(null, x.ev, x.task)); let hin = lose.length;
    const spalten = (n: number, plus: number) => { let w = 0; for (let i = 0; i < n + (plus ? 1 : 0); i += L) w += Math.max(...breit.slice(i, Math.min(n, i + L)), i + L > n ? plus : 0) + 8; return w; };
    if (spalten(hin, 0) > W * .36) { hin--; while (hin > 0 && spalten(hin, 120) > W * .36) hin--; }
    for (const e of evs) if (e.time) { seen.add(e.id); this.tag(e.id, minutesOf(e.time), e); }
    for (const x of lose.slice(0, hin)) { seen.add(x.id); this.tag(x.id, null, x.ev, x.task); }
    const alt = this.tags.get('~mehr'); this.tags.delete('~mehr'); if (hin < lose.length) { if (alt) this.tags.set('~mehr', alt); seen.add('~mehr'); this.tag('~mehr', null, undefined, undefined, hin ? `${lose.length - hin} weitere` : `${lose.length} heute`); } else if (alt) { alt.el.remove(); alt.line.remove(); }
    for (const [id, t] of this.tags) if (!seen.has(id)) { if (this.rope.width) this.rope.hit(t.ax, -90); t.el.remove(); t.line.remove(); this.tags.delete(id); }

    for (const t of this.tags.values()) t.past = t.at !== null && t.at + (t.ev?.mins ?? 0) <= mins;
    const list = [...this.tags.values()], { hung, scale, lanes } = hang(list, W, { from, to }, { lanes: vw < 700 ? 2 : 3, gap: 8, pad: 16, lead: 14 }); this.scale = scale; const kx = this.kx = clamp(xOf(mins, scale), KNOT, W - KNOT);
    const H = TOP + 36 + Math.max(lanes, 1) * lane() + 12; if (H !== this.H) { this.H = H; this.el.style.setProperty('--faden-h', H + 'px'); document.documentElement.style.setProperty('--faden-h', H + 'px'); this.svg.setAttribute('height', String(H)); }
    this.svg.setAttribute('width', String(W)); this.svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    this.place(hung); this.rechts = Math.min(W, ...hung.filter((p) => this.tags.get(p.id)!.at === null).map((p) => p.x)); this.mehr.dataset.n = String(W > vw + 4 ? lose.length : 0); this.zeigeMehr();
    const first = !this.rope.width; this.weigh(); if (first) { this.rope.settle(); if (!calm()) for (let x = 60; x < W; x += 60) this.rope.hit(x, x > kx ? 110 : 40); } // beim Öffnen strafft er sich einmal
    this.clock.textContent = timeOf(now); this.clock.style.transform = `translate(${clamp(kx - 22, 4, W - 50)}px, -1px)`;
    if (this.follow && W > vw) { this.el.scrollLeft = kx - vw * .3; requestAnimationFrame(() => { this.follow = true; }); }
    this.run();
  }
  /** Am Handy ist nur ein Stück des Tages zu sehen: Der Knopf bringt ans Ende, wo die Aufgaben hängen */
  private zeigeMehr(): void {
    const n = +(this.mehr.dataset.n ?? 0), l = this.el.scrollLeft, r = l + this.el.clientWidth, da = r > this.rechts + 60, weg = this.W > this.el.clientWidth + 4 && (this.kx < l || this.kx > r);
    this.mehr.hidden = !(n && !da) && !weg; this.mehr.dataset.zu = n && !da ? 'ende' : 'jetzt'; this.mehr.textContent = n && !da ? `${n} heute` : 'Jetzt';
  }
  private wort(ev?: Ev, task?: Task): string { return firstLine(ev?.title || task?.text || (ev ? 'Termin' : 'Aufgabe'), 40); }
  private breite(at: number | null, ev?: Ev, task?: Task, text?: string): number { this.measure.font = `500 14px ${getComputedStyle(this.el).fontFamily || 'system-ui'}`; return Math.min(at !== null ? 210 : 190, Math.ceil(this.measure.measureText(text ?? this.wort(ev, task)).width + (at !== null ? 48 : task ? 26 : 0) + 24)); }
  private tag(id: string, at: number | null, ev?: Ev, task?: Task, text?: string): Tag {
    let t = this.tags.get(id);
    const label = text ?? this.wort(ev, task), touch = COARSE.matches, w = this.breite(at, ev, task, text), mini = at !== null ? 56 : task ? 40 : 56;
    if (!t) {
      const el = h('div', { class: 'zettel' }); this.inner.append(el); const line = s('path'); this.strings.append(line);
      t = { id, el, line, at, w, mini, x: -1, ax: -1, lane: 0, tx: 0, tax: 0, tl: 0, lift: 0, past: false }; this.tags.set(id, t);
    } else if ((t.ev !== ev || t.task !== task)) { if (t.task && task && t.task.done !== task.done) this.rope.hit(t.ax, 150); if (t.at !== at) t.at = at; }
    const changed = t.ev !== ev || t.task !== task || t.w !== w || t.text !== text; Object.assign(t, { text, at, w, mini: touch ? Math.max(mini, 48) : mini, ev, task });
    if (changed || !t.el.childElementCount) {
      const focus = t.el.contains(document.activeElement) ? (document.activeElement as HTMLElement).className : null;
      t.el.replaceChildren(...(text ? [h('button', { class: 'z-termin', 'aria-label': `${text}: alles von heute im Kalender ansehen`, onclick: () => this.app.ui.show({ view: 'kalender', day: this.app.today() }) }, h('span', {}, label))] : task
        ? [h('button', { class: 'abhaken' + (task.done ? ' an' : ''), role: 'checkbox', 'aria-checked': String(task.done), 'aria-label': task.text, onclick: () => this.check(task.id) }, h('i', {}, icon('haken', 14))), h('button', { class: 'z-text', tabindex: -1, title: task.text, onclick: () => this.app.ui.focus(task.id) }, label)]
        : [h('button', { class: 'z-termin', title: `${ev!.time ? ev!.time + ' ' : ''}${ev!.title}`, 'aria-label': `${ev!.time ?? 'Heute'} ${ev!.title}`, onclick: () => this.app.openEvent(ev!, this.app.today()), onkeydown: (e: KeyboardEvent) => this.nudge(e, id) }, ev!.time ? h('b', {}, ev!.time) : null, h('span', {}, label))]));
      if (focus) (t.el.querySelector('.' + focus.split(' ')[0]!) as HTMLElement | null)?.focus();
    }
    t.el.classList.toggle('fertig', !!task?.done);
    return t;
  }
  private place(hung: Hung[]): void {
    for (const p of hung) {
      const t = this.tags.get(p.id)!; if (this.held === p.id) continue;
      t.tx = p.x; t.tax = p.ax; t.tl = p.lane; t.el.classList.toggle('mini', p.mini); t.el.style.width = p.w + 'px';
      t.el.classList.toggle('vorbei', t.past);
      if (t.x < 0) { t.x = p.x; t.ax = p.ax; t.lane = p.lane; if (this.rope.width) { t.lift = calm() ? 0 : -16; this.rope.hit(p.ax, 260); } }
      if (calm()) { t.x = p.x; t.ax = p.ax; t.lane = p.lane; }
    }
  }
  private weigh(): void { this.rope.setRest(this.W, this.kx, [...this.tags.values()].filter((t) => t.id !== this.held).map((t) => ({ x: t.tax, g: t.task?.done ? .4 : 1 }))); if (calm()) this.rope.settle(); }

  /* ---------- Bewegung: läuft nur, bis alles ruht ---------- */
  private run(): void { if (this.raf) return; this.last = performance.now(); this.raf = requestAnimationFrame(this.frame); }
  private frame = (t: number): void => {
    const dt = Math.min(.05, Math.max(.001, (t - this.last) / 1000)); this.last = t; let moving = this.rope.step(dt); const k = 1 - Math.exp(-dt * 13);
    for (const g of this.tags.values()) {
      if (g.id === this.held) { moving = true; continue; }
      for (const [c, z, eps] of [['x', 'tx', .3], ['ax', 'tax', .3], ['lane', 'tl', .01]] as const) { const d = g[z] - g[c]; if (Math.abs(d) < eps) g[c] = g[z]; else { g[c] += d * k; moving = true; } }
      if (Math.abs(g.lift) > .2) { g.lift *= 1 - k; moving = true; } else g.lift = 0;
    }
    this.draw(); this.raf = moving ? requestAnimationFrame(this.frame) : 0;
  };
  /** true, solange gerechnet wird (für Tests) */
  get moving(): boolean { return this.raf !== 0; }
  private draw(): void {
    const { rope, W, H, kx } = this, ky = (TOP + rope.at(kx)).toFixed(2), a = rope.path(0, Math.max(1, kx - KNOT), TOP), b = rope.path(Math.min(W - 1, kx + KNOT), W, TOP);
    this.hem.setAttribute('d', `${rope.path(0, W, TOP)}L${W} ${H}L0 ${H}Z`); this.past.setAttribute('d', a); this.next.setAttribute('d', b); this.ply.setAttribute('d', b);
    this.knot.setAttribute('transform', `translate(${kx.toFixed(1)} ${ky}) scale(1.3)`);
    for (const g of this.tags.values()) {
      const y0 = TOP + rope.at(g.ax), y = TOP + 20 + g.lane * lane() + rope.at(g.ax) * .9 + g.lift, hx = g.x + 14;
      g.el.style.transform = `translate(${g.x.toFixed(2)}px, ${y.toFixed(2)}px) rotate(${(rope.swing(g.ax) * .12).toFixed(2)}deg)`;
      g.line.setAttribute('d', `M${g.ax.toFixed(1)} ${y0.toFixed(1)}L${hx.toFixed(1)} ${(y + 7).toFixed(1)}`);
    }
  }
  private hours(on: boolean): void {
    this.el.classList.toggle('misst', on); if (!on) { this.marks.replaceChildren(); return; }
    const out: SVGElement[] = []; for (let m = Math.ceil(this.scale.from / 60) * 60; m <= this.scale.to; m += 60) { const x = xOf(m, this.scale), t = s('text', { x, y: 12, 'text-anchor': 'middle' }); t.textContent = String(m / 60); if (Math.abs(x - this.kx) > 30) out.push(t); out.push(s('path', { d: `M${x} 18v7` })); }
    this.marks.replaceChildren(...out);
  }

  /* ---------- Anfassen ---------- */
  check(id: string): void { const t = this.app.store.get(id, 'task'); if (t) this.app.store.change(t.done ? 'Wieder offen' : 'Erledigt', (tx) => tx.patch(id, 'task', { done: !t.done, doneAt: t.done ? undefined : this.app.now().getTime() })); }
  private retime(id: string, time: Time): void {
    const e = this.app.store.get(id, 'event'); if (!e || e.time === time) { this.refresh(); return; }
    this.app.store.change('Uhrzeit geändert', (tx) => changeEvent(tx, e, this.app.today(), 'one', { time }));
    this.app.ui.toast(`${firstLine(e.title, 30)}: ${e.repeat ? 'nur heute um' : 'jetzt um'} ${time}`, { label: 'Rückgängig', run: () => this.app.undo() });
  }
  private nudge(e: KeyboardEvent, id: string): void {
    const d = e.key === 'ArrowRight' ? 15 : e.key === 'ArrowLeft' ? -15 : 0, t = this.tags.get(id); if (!d || !t || t.at === null) return;
    e.preventDefault(); e.stopPropagation(); this.retime(id, timeFrom(snap(t.at + d)));
  }
  private drags(): void {
    press(this.inner, (e) => { const el = (e.target as Element).closest('.zettel'); return [...this.tags.values()].find((t) => t.el === el && t.ev && !t.ev.konto) ?? null; }, (t, e0) => {
      const left = this.inner.getBoundingClientRect(), dx = e0.clientX - left.left - t.x, y0 = e0.clientY, b = t.el.querySelector('b'); let time = t.ev!.time, minutes = t.at;
      this.held = t.id; t.el.classList.add('gegriffen'); this.weigh(); this.hours(true); this.run();
      return {
        move: (e) => {
          const r = this.inner.getBoundingClientRect(), x = clamp(e.clientX - r.left - dx, 0, this.W - t.w), ax = clamp(x + 14, this.scale.left, this.scale.right); minutes = snap(minOf(ax, this.scale)); time = timeFrom(minutes);
          const pull = clamp((e.clientY - y0) * .5, -18, 24); t.x = x; t.ax = xOf(minutes, this.scale); t.lane = t.tl + (e.clientY - y0) / lane(); this.rope.hold({ x: t.ax, y: 12 + pull });
          if (b) b.textContent = time; t.el.style.width = t.w + 'px'; t.el.classList.remove('mini'); this.run();
        },
        end: (e) => { this.held = null; t.el.classList.remove('gegriffen'); this.rope.hold(null); this.rope.hit(t.ax, 120); this.hours(false); if (e && time && minutes !== null) this.retime(t.id, time); else { if (b) b.textContent = t.ev!.time ?? ''; this.refresh(); } if (b && t.ev) b.textContent = t.ev.time ?? ''; },
      };
    });
  }

  /* ---------- Eine Notiz von der Fläche an den Faden halten ---------- */
  offer(clientX: number, clientY: number, label: string): Time {
    const r = this.inner.getBoundingClientRect(), time = this.timeAt(clientX), x = xOf(minutesOf(time), this.scale);
    if (this.ghost.hidden) { this.ghost.hidden = false; this.hours(true); this.ghost.replaceChildren(h('b', {}), h('span', {}, label)); }
    this.ghost.firstChild!.textContent = time; const y = clamp(clientY - r.top - TOP, 6, 26); this.rope.hold({ x, y }); this.run();
    this.ghost.style.transform = `translate(${clamp(x - 14, 0, this.W - 190)}px, ${TOP + y + 16}px)`; return time;
  }
  withdraw(): void { if (this.ghost.hidden) return; this.ghost.hidden = true; this.ghost.replaceChildren(); this.hours(false); this.rope.hold(null); this.run(); }
}
/* Ein echter Knoten: der erste Teil liegt unten, der zweite läuft darüber */
const UNDER = 'M-17 0C-10 0-7 5-1 7C7 9 12 3 9-3C6-9-3-10-7-5C-10-1-7 4-2 3', OVER = 'M-2 3C3 2 3-4 8-3C11-2 12 0 17 0';
