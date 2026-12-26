/* Kalender: Woche (Handy: Tag) und Monat. In der Spalte von heute läuft der rote Faden senkrecht, sein Knoten steht bei „jetzt“. */
import { addDays, addMonths, columns, daysBetween, dueTasks, minutesOf, MONTHS, occurrences, timeFrom, weekday, WEEKDAYS, weekNumber, weekStart, type Occurrence } from '../core/calendar.js';
import type { Day } from '../core/model.js';
import type { App } from './app.js';
import { calm, clamp, h, icon, s } from './dom.js';
import { press } from './drag.js';
import { moveEvent } from './event-sheet.js';

const HOUR = 52, snap = (m: number) => Math.round(m / 15) * 15;
const longDay = (d: Day) => `${WEEKDAYS[weekday(d)]}, ${+d.slice(8)}. ${MONTHS[+d.slice(5, 7) - 1]}`;
export class CalendarView {
  el: HTMLElement; private head: HTMLElement; private body: HTMLElement; private day: Day; private mode: 'tag' | 'woche' | 'monat' = 'woche'; private occ = new Map<HTMLElement, Occurrence>(); private scrolled = false; private narrow = { el: null as HTMLElement | null, get matches() { return !!this.el?.closest('.schmal'); } };
  constructor(private app: App) {
    this.day = app.today(); this.head = h('header', { class: 'kal-kopf' }); this.body = h('div', { class: 'kal-inhalt' }); this.el = h('div', { class: 'kalender' }, this.head, this.body);
    this.narrow.el = this.el;
    this.el.addEventListener('keydown', (e) => { if ((e.target as Element).closest('input,select,textarea') || e.ctrlKey || e.metaKey) return; if (e.key === 'PageDown') { e.preventDefault(); this.go(1); } else if (e.key === 'PageUp') { e.preventDefault(); this.go(-1); } });
    this.drags();
    let wait = 0; new ResizeObserver(() => { cancelAnimationFrame(wait); wait = requestAnimationFrame(() => this.fit()); }).observe(this.body);
  }
  /** Nur ein Tag: im schmalen Teil immer, sonst auf Wunsch */
  private get einTag(): boolean { return this.narrow.matches || this.mode === 'tag'; }
  show(day?: Day): void { if (day) { this.day = day; if (this.mode === 'monat') this.mode = 'woche'; } this.scrolled = false; this.render(); }
  private step(n: number): Day { return this.mode === 'monat' ? addMonths(this.day, n, 1) : addDays(this.day, n * (this.einTag ? 1 : 7)); }
  private go(n: number): void { this.day = this.step(n); this.render(); if (!calm()) this.body.animate([{ transform: `translateX(${n * 28}px)`, opacity: .2 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.2,.7,.2,1)' }); }

  render(): void {
    const y = this.body.querySelector('.raster')?.scrollTop, act = document.activeElement as HTMLElement | null, key = act && this.el.contains(act) ? act.dataset.key : undefined;
    const { day } = this, today = this.app.today(), m = `${MONTHS[+day.slice(5, 7) - 1]} ${day.slice(0, 4)}`, tab = (id: 'tag' | 'woche' | 'monat', t: string) => h('button', { 'aria-pressed': String(this.mode === id || (this.narrow.matches && id === 'woche' && this.mode === 'tag')), 'data-key': id, onclick: () => { this.mode = id; this.scrolled = false; this.render(); } }, t);
    const unit = this.mode === 'monat' ? 'Monat' : this.einTag ? 'Tag' : 'Woche';
    this.head.replaceChildren(h('h2', {}, m, this.mode === 'woche' && !this.narrow.matches ? h('small', {}, 'KW ' + weekNumber(day)) : null),
      h('div', { class: 'blaettern' }, h('button', { 'aria-label': unit + ' zurück', 'data-key': 'z', onclick: () => this.go(-1) }, icon('links')), h('button', { class: 'heute', 'data-key': 'h', onclick: () => { this.day = today; this.scrolled = false; this.render(); } }, 'Heute'), h('button', { 'aria-label': unit + ' vor', 'data-key': 'v', onclick: () => this.go(1) }, icon('rechts'))),
      h('div', { class: 'umschalten', role: 'group', 'aria-label': 'Ansicht' }, this.narrow.matches ? null : tab('tag', 'Tag'), tab('woche', this.narrow.matches ? 'Tag' : 'Woche'), tab('monat', 'Monat')));
    this.occ.clear(); if (this.mode === 'monat') this.month(today); else this.week(today, y);
    if (key) (this.el.querySelector(`[data-key="${CSS.escape(key)}"]`) as HTMLElement | null)?.focus({ preventScroll: true });
  }
  /** Jede Minute: nur den Knoten versetzen */
  tick(): void { const l = this.body.querySelector<SVGElement>('.tagfaden'); if (l) l.replaceWith(this.line()); }
  private line(): SVGElement {
    const n = this.app.now(), y = ((n.getHours() * 60 + n.getMinutes()) / 60) * HOUR, H = 24 * HOUR; let slack = 'M7 0'; for (let i = 1, k = Math.max(1, Math.round(y / 70)); i <= k; i++) { const a = (y / k) * (i - .5), b = (y / k) * i; slack += `Q${7 + (i % 2 ? 4 : -4)} ${a} 7 ${b}`; }
    return s('svg', { class: 'tagfaden', width: 14, height: H, viewBox: `0 0 14 ${H}`, 'aria-hidden': 'true' }, s('path', { class: 'f-alt', d: slack }), s('path', { class: 'f-neu', d: `M7 ${y}V${H}` }), s('circle', { cx: 7, cy: y, r: 4.5 }));
  }
  private week(today: Day, y?: number): void {
    const one = this.einTag, from = one ? this.day : weekStart(this.day), days = Array.from({ length: one ? 1 : 7 }, (_, i) => addDays(from, i)), occ = occurrences(this.app.store.all('event'), from, days.at(-1)!), tasks = this.app.store.all('task');
    const strip = one ? h('div', { class: 'tagstreifen' }, ...Array.from({ length: 7 }, (_, i) => { const d = addDays(weekStart(this.day), i); return h('button', { class: (d === this.day ? 'an ' : '') + (d === today ? 'heute' : ''), 'aria-label': longDay(d), 'aria-current': d === this.day ? 'date' : undefined, 'data-key': d, onclick: () => { this.day = d; this.render(); } }, h('span', {}, WEEKDAYS[weekday(d)]!.slice(0, 2)), h('b', {}, String(+d.slice(8)))); })) : h('div', { class: 'tagkopf' }, h('span', {}), ...days.map((d) => h('button', { class: d === today ? 'heute' : '', 'aria-label': longDay(d), onclick: () => { this.app.newEvent({ day: d }); } }, h('span', {}, WEEKDAYS[weekday(d)]!.slice(0, 2)), h('b', {}, String(+d.slice(8))))));
    const loose = days.map((d) => ({ d, evs: occ.filter((o) => o.day === d && !o.event.time), ts: d >= today ? dueTasks(tasks, d).filter((t) => !t.done && (d === today || t.due === d)) : tasks.filter((t) => t.due === d && !t.done) })), any = loose.some((l) => l.evs.length + l.ts.length);
    const allDay = any ? h('div', { class: 'ohnezeit' }, h('span', {}), ...loose.map((l) => h('div', {}, ...l.evs.map((o) => this.block(o)), ...l.ts.map((t) => h('button', { class: 'faellig', title: t.text, onclick: () => this.app.ui.focus(t.id) }, h('i', {}), h('span', {}, t.text)))))) : null;
    const cols = days.map((d) => {
      const list = occ.filter((o) => o.day === d && o.event.time), spannen = list.map((o) => ({ start: minutesOf(o.event.time!), end: minutesOf(o.event.time!) + Math.max(20, o.event.mins) })), place = columns(spannen);
      /* In der Woche ist ab vier nebeneinander nichts mehr zu lesen: zwei zeigen, der Rest steht im Tag */
      const voll = (i: number) => !one && place[i]!.of > 3, mehr: { start: number; end: number; n: number; was: string[] }[] = [];
      list.map((_, i) => i).filter((i) => voll(i) && place[i]!.col > 1).sort((a, b) => spannen[a]!.start - spannen[b]!.start).forEach((i) => { const x = spannen[i]!, l = mehr.at(-1); if (l && x.start < l.end) { l.n++; l.end = Math.max(l.end, x.end); l.was.push(list[i]!.event.title); } else mehr.push({ ...x, n: 1, was: [list[i]!.event.title] }); });
      return h('div', { class: 'spalte' + (d === today ? ' heute' : ''), 'data-day': d }, ...(d === today ? [this.line() as unknown as HTMLElement] : []), h('div', { class: 'platz' }, ...list.flatMap((o, i) => { if (voll(i) && place[i]!.col > 1) return []; const b = this.block(o), p = voll(i) ? { col: place[i]!.col, of: 2.6 } : place[i]!, m = minutesOf(o.event.time!); Object.assign(b.style, { top: (m / 60) * HOUR + 'px', height: Math.max(20, (Math.min(o.event.mins, 1440 - m) / 60) * HOUR - 2) + 'px', left: (p.col / p.of) * 100 + '%', width: `calc(${100 / p.of}% - 3px)` }); return [b]; }), ...mehr.map((m) => { const b = h('button', { class: 'noch-mehr', title: m.was.join(', '), 'aria-label': `${m.n} weitere Termine am ${longDay(d)}`, onclick: () => { this.day = d; this.mode = 'tag'; this.scrolled = false; this.render(); } }, `+${m.n}`); Object.assign(b.style, { top: (m.start / 60) * HOUR + 'px', height: ((Math.min(1440, m.end) - m.start) / 60) * HOUR - 2 + 'px' }); return b; })));
    });
    const grid = h('div', { class: 'raster', tabindex: -1 }, h('div', { class: 'stundenraster', style: undefined }, h('div', { class: 'uhr', 'aria-hidden': 'true' }, ...Array.from({ length: 23 }, (_, i) => h('span', {}, `${i + 1}`))), ...cols)); (grid.firstChild as HTMLElement).style.height = 24 * HOUR + 'px';
    this.body.className = 'kal-inhalt woche' + (one ? ' eintag' : ''); this.body.replaceChildren(strip, ...(allDay ? [allDay] : []), grid);
    if (this.scrolled && y !== undefined) grid.scrollTop = y; else { const n = this.app.now().getHours(); grid.scrollTop = (days.includes(today) ? clamp(n - 3, 0, 14) : 7) * HOUR - 8; this.scrolled = true; }
  }
  private block(o: Occurrence): HTMLElement {
    const { event: e, day } = o, now = this.app.now(), today = this.app.today(), past = day < today || (day === today && !!e.time && minutesOf(e.time) + e.mins <= now.getHours() * 60 + now.getMinutes()), names = (e.with ?? []).map((id) => this.app.store.get(id, 'contact')?.name).filter(Boolean).join(', ');
    const b = h('button', { class: 'termin-block' + (past ? ' vorbei' : '') + (e.time && e.mins < 60 ? ' knapp' : ''), 'data-key': e.id + day, title: `${e.time ? e.time + ' ' : ''}${e.title}`, 'aria-label': `${longDay(day)}${e.time ? ', ' + e.time : ''}, ${e.title}`, onclick: () => this.app.openEvent(e, day), onkeydown: (k: KeyboardEvent) => this.nudge(k, o) }, h('b', {}, e.title), e.time ? h('span', {}, e.time + (e.mins >= 60 ? '–' + timeFrom(minutesOf(e.time) + e.mins) : '')) : null, names && e.mins >= 75 ? h('span', {}, names) : null, e.time ? h('i', { class: 'dauer', 'aria-hidden': 'true' }) : null);
    this.occ.set(b, o); return b;
  }
  private nudge(k: KeyboardEvent, o: Occurrence): void {
    if (!k.altKey || !k.key.startsWith('Arrow')) return; k.preventDefault(); const { event: e, day } = o, dd = k.key === 'ArrowLeft' ? -1 : k.key === 'ArrowRight' ? 1 : 0, dm = k.key === 'ArrowUp' ? -15 : k.key === 'ArrowDown' ? 15 : 0;
    if (dm && k.shiftKey) void moveEvent(this.app, e, day, { mins: Math.max(15, e.mins + dm) }); else void moveEvent(this.app, e, day, { day: addDays(day, dd), ...(e.time ? { time: timeFrom(clamp(minutesOf(e.time) + dm, 0, 1425)) } : {}) });
  }
  private month(today: Day): void {
    const first = this.day.slice(0, 8) + '01', from = weekStart(first), n = Math.ceil((daysBetween(from, addMonths(first, 1))) / 7) * 7, occ = occurrences(this.app.store.all('event'), from, addDays(from, n - 1)), few = this.narrow.matches;
    const cells = Array.from({ length: n }, (_, i) => {
      const d = addDays(from, i), list = occ.filter((o) => o.day === d);
      return h('div', { class: 'tag' + (d === today ? ' heute' : '') + (d.slice(0, 7) !== this.day.slice(0, 7) ? ' fremd' : ''), 'data-day': d }, h('button', { class: 'zahl', 'data-key': d, 'aria-label': longDay(d) + (list.length ? `, ${list.length} ${list.length > 1 ? 'Termine' : 'Termin'}` : ''), onclick: () => this.openDay(d) }, String(+d.slice(8)), few ? h('span', { class: 'striche', 'aria-hidden': 'true' }, ...list.slice(0, 4).map(() => h('i', {}))) : null), ...(few ? [] : list.map((o) => { const b = h('button', { class: 'zeilchen', title: o.event.title, onclick: () => this.app.openEvent(o.event, d) }, o.event.time ? h('span', {}, o.event.time) : null, o.event.title); this.occ.set(b, o); return b; })));
    });
    this.body.className = 'kal-inhalt monat'; this.body.replaceChildren(h('div', { class: 'tagkopf' }, ...[1, 2, 3, 4, 5, 6, 0].map((w) => h('span', {}, WEEKDAYS[w]!.slice(0, 2)))), h('div', { class: 'monatsraster', 'data-reihen': n / 7 }, ...cells)); this.fit();
  }
  private openDay(d: Day): void { this.day = d; this.mode = this.narrow.matches ? 'woche' : 'tag'; this.scrolled = false; this.render(); }
  /** Monat: so viele Termine zeigen, wie in das Feld passen; der Rest steht als „n weitere“ da und öffnet den Tag */
  private fit(): void {
    if (this.mode !== 'monat' || this.narrow.matches) return;
    for (const cell of this.body.querySelectorAll<HTMLElement>('.monatsraster .tag')) {
      cell.querySelector('.mehr')?.remove(); const items = [...cell.querySelectorAll<HTMLElement>('.zeilchen')]; items.forEach((x) => { x.hidden = false; });
      if (!items.length) continue;
      if (!cell.clientHeight || cell.scrollHeight <= cell.clientHeight + 1) continue;
      const d = cell.dataset.day!, more = h('button', { class: 'mehr', onclick: () => this.openDay(d) }); cell.append(more);
      let rest = 0; const label = () => { more.textContent = `${rest} weitere`; more.setAttribute('aria-label', `${rest} weitere ${rest > 1 ? 'Termine' : 'Termin'} am ${longDay(d)}`); };
      for (let i = items.length - 1; i >= 0 && (rest === 0 || cell.scrollHeight > cell.clientHeight + 1); i--) { items[i]!.hidden = true; rest++; label(); }
    }
  }

  /* ---------- Aufziehen, verschieben, Dauer ---------- */
  private drags(): void {
    const at = (e: PointerEvent) => { const cols = [...this.body.querySelectorAll<HTMLElement>('.spalte')]; let c = cols[0]!; for (const x of cols) if (e.clientX >= x.getBoundingClientRect().left) c = x; const r = c.getBoundingClientRect(); return { col: c, day: c.dataset.day!, m: clamp(((e.clientY - r.top) / HOUR) * 60, 0, 1440) }; };
    const edge = (e: PointerEvent) => { const g = this.body.querySelector('.raster'); if (!g) return; const r = g.getBoundingClientRect(); if (e.clientY < r.top + 28) g.scrollTop -= 10; else if (e.clientY > r.bottom - 28) g.scrollTop += 10; };
    this.body.addEventListener('click', (e) => { const t = e.target as HTMLElement; if (t.closest('button')) return; const c = t.closest<HTMLElement>('.spalte'); if (c) { const m = clamp(Math.floor((((e.clientY - c.getBoundingClientRect().top) / HOUR) * 60) / 30) * 30, 0, 1410); this.app.newEvent({ day: c.dataset.day!, time: timeFrom(m), mins: Math.min(60, 1440 - m) }); } else { const d = t.closest<HTMLElement>('.tag'); if (d) this.app.newEvent({ day: d.dataset.day! }); } });
    press(this.body, (e) => { const t = e.target as Element, b = t.closest<HTMLElement>('.termin-block, .zeilchen'); if (b && this.occ.get(b)?.event.konto) return null; if (b && this.occ.has(b)) return { b, size: !!t.closest('.dauer') }; return t.closest('.spalte') && !t.closest('button') ? { b: null, size: false } : null; }, ({ b, size }, e0) => {
      if (!b) {
        const a = at(e0), start = Math.floor(a.m / 15) * 15, box = h('div', { class: 'termin-block neu' }, h('span', {})); a.col.querySelector('.platz')!.append(box); let lo = start, hi = start + 15;
        return { move: (e) => { edge(e); const m = snap(clamp(((e.clientY - a.col.getBoundingClientRect().top) / HOUR) * 60, 0, 1440)); lo = Math.min(start, m); hi = Math.max(start + 15, m); if (m < start) hi = start; Object.assign(box.style, { top: (lo / 60) * HOUR + 'px', height: ((hi - lo) / 60) * HOUR - 2 + 'px', left: '0', width: 'calc(100% - 3px)' }); box.firstChild!.textContent = `${timeFrom(lo)}–${hi === 1440 ? '24:00' : timeFrom(hi)}`; }, end: (e) => { box.remove(); if (e) this.app.newEvent({ day: a.day, time: timeFrom(lo), mins: hi - lo }); } };
      }
      const o = this.occ.get(b)!, ev = o.event; b.classList.add('gegriffen');
      if (b.classList.contains('zeilchen')) {
        let to = o.day; const x0 = e0.clientX, y0 = e0.clientY, clear = () => this.body.querySelectorAll('.ziel').forEach((x) => x.classList.remove('ziel'));
        return { move: (e) => { b.style.transform = `translate(${e.clientX - x0}px, ${e.clientY - y0}px)`; clear(); const c = document.elementsFromPoint(e.clientX, e.clientY).find((x) => x.classList.contains('tag')) as HTMLElement | undefined; if (c) { c.classList.add('ziel'); to = c.dataset.day!; } }, end: (e) => { b.classList.remove('gegriffen'); b.style.transform = ''; clear(); if (e) void moveEvent(this.app, ev, o.day, { day: to }); } };
      }
      const m0 = ev.time ? minutesOf(ev.time) : 0, r0 = b.getBoundingClientRect(), grab = e0.clientY - r0.top, label = b.querySelector('span'); let day = o.day, m = m0, mins = ev.mins;
      if (size) return { move: (e) => { edge(e); mins = Math.max(15, snap(at(e).m) - m0); b.style.height = (mins / 60) * HOUR - 2 + 'px'; if (label) label.textContent = `${ev.time}–${timeFrom(m0 + mins)}`; }, end: (e) => { b.classList.remove('gegriffen'); if (e) void moveEvent(this.app, ev, o.day, { mins }).then(() => this.render()); else this.render(); } };
      return {
        move: (e) => { edge(e); const p = at(e); day = p.day; const top = p.col.getBoundingClientRect().top; if (ev.time) m = clamp(snap(((e.clientY - grab - top) / HOUR) * 60), 0, 1425); const slot = p.col.querySelector('.platz')!; if (ev.time && b.parentElement !== slot) slot.append(b); if (ev.time) { Object.assign(b.style, { top: (m / 60) * HOUR + 'px', left: '0', width: 'calc(100% - 3px)' }); if (label) label.textContent = timeFrom(m); } else b.style.transform = `translateX(${e.clientX - e0.clientX}px)`; },
        end: (e) => { b.classList.remove('gegriffen'); if (e) void moveEvent(this.app, ev, o.day, { day, ...(ev.time ? { time: timeFrom(m) } : {}) }).then(() => this.render()); else this.render(); },
      };
    });
  }
}
