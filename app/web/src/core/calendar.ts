/* Kalender-Regeln ohne Oberfläche. Tage sind Texte ('YYYY-MM-DD', Ortszeit) und werden in UTC gerechnet:
   So gibt es an Tagen mit Zeitumstellung keinen verlorenen oder doppelten Tag. */
import type { Day, Event, Repeat, Task, Time } from './model.js';
import { newId } from './model.js';
import type { Tx } from './store.js';

export interface Occurrence { event: Event; day: Day }
export interface Slot { from: Time; to: Time; mins: number }

const DAY_MS = 864e5;
const p2 = (n: number) => String(n).padStart(2, '0');
const utc = (d: Day) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const iso = (ms: number): Day => new Date(ms).toISOString().slice(0, 10);

/* ---------- Tage und Uhrzeiten ---------- */
export const dayOf = (d: Date): Day => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const timeOf = (d: Date): Time => `${p2(d.getHours())}:${p2(d.getMinutes())}`;
export const addDays = (d: Day, n: number): Day => iso(utc(d) + n * DAY_MS);
export const daysBetween = (a: Day, b: Day): number => Math.round((utc(b) - utc(a)) / DAY_MS);
/** 0 = Sonntag … 6 = Samstag */
export const weekday = (d: Day): number => new Date(utc(d)).getUTCDay();
export const weekStart = (d: Day): Day => addDays(d, -((weekday(d) + 6) % 7));
export const minutesOf = (t: Time): number => +t.slice(0, 2) * 60 + +t.slice(3, 5);
export const timeFrom = (m: number): Time => { const x = Math.max(0, Math.min(1439, Math.round(m))); return `${p2(Math.floor(x / 60))}:${p2(x % 60)}`; };
export const lastOfMonth = (d: Day): number => new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7), 0)).getUTCDate();
/** Gleicher Tag n Monate später; gibt es ihn dort nicht, der letzte Tag des Monats */
export function addMonths(d: Day, n: number, dayOfMonth = +d.slice(8, 10)): Day {
  const m = +d.slice(0, 4) * 12 + +d.slice(5, 7) - 1 + n, first = `${String(Math.floor(m / 12)).padStart(4, '0')}-${p2((m % 12) + 1)}-01`;
  return first.slice(0, 8) + p2(Math.min(dayOfMonth, lastOfMonth(first)));
}
/** ISO-Kalenderwoche */
export function weekNumber(d: Day): number { const th = addDays(weekStart(d), 3); return 1 + Math.floor(daysBetween(th.slice(0, 4) + '-01-01', th) / 7); }

/* ---------- Wiederholung ---------- */
/** Findet der Termin an diesem Tag statt? Der Abstand zählt ab der Woche bzw. dem Monat des ersten Tags. */
export function occursOn(e: Event, d: Day): boolean {
  const r = e.repeat; if (!r) return d === e.day;
  if (d < e.day || (r.until && d > r.until) || r.skip?.includes(d)) return false;
  const every = Math.max(1, Math.floor(r.every) || 1);
  if (r.unit === 'day') return daysBetween(e.day, d) % every === 0;
  if (r.unit === 'week') return (r.weekdays?.length ? r.weekdays : [weekday(e.day)]).includes(weekday(d)) && (daysBetween(weekStart(e.day), weekStart(d)) / 7) % every === 0;
  const months = (+d.slice(0, 4) - +e.day.slice(0, 4)) * 12 + +d.slice(5, 7) - +e.day.slice(5, 7);
  return months % every === 0 && addMonths(e.day, months) === d;
}
/** Alle Termine von `from` bis `to` (beide Tage zählen mit), nach Tag und Uhrzeit sortiert; ohne Uhrzeit zuerst */
export function occurrences(events: readonly Event[], from: Day, to: Day): Occurrence[] {
  const out: Occurrence[] = [];
  for (const event of events) {
    if (!event.repeat) { if (event.day >= from && event.day <= to) out.push({ event, day: event.day }); continue; }
    const end = event.repeat.until && event.repeat.until < to ? event.repeat.until : to;
    for (let d = event.day > from ? event.day : from; d <= end; d = addDays(d, 1)) if (occursOn(event, d)) out.push({ event, day: d });
  }
  return out.sort((a, b) => a.day.localeCompare(b.day) || (a.event.time ?? '').localeCompare(b.event.time ?? '') || a.event.created - b.event.created);
}
/** Nächster Tag ab `from` (einschließlich), an dem der Termin stattfindet; null, wenn keiner mehr kommt */
export function nextOccurrence(e: Event, from: Day): Day | null {
  if (!e.repeat) return e.day >= from ? e.day : null;
  const every = Math.max(1, Math.floor(e.repeat.every) || 1), span = every * (e.repeat.unit === 'day' ? 1 : e.repeat.unit === 'week' ? 7 : 31);
  const start = e.day > from ? e.day : from, tries = span * ((e.repeat.skip?.length ?? 0) + 2);
  for (let i = 0, d = start; i <= tries; i++, d = addDays(d, 1)) { if (e.repeat.until && d > e.repeat.until) return null; if (occursOn(e, d)) return d; }
  return null;
}
/** Freie Zeiten eines Tages, die mindestens `mins` lang sind (üblicher Tag 8–18 Uhr). Termine über Mitternacht zählen auch am Folgetag. */
export function freeSlots(events: readonly Event[], day: Day, mins: number, window: { from: Time; to: Time } = { from: '08:00', to: '18:00' }): Slot[] {
  const busy = occurrences(events, addDays(day, -1), day).filter((o) => o.event.time).map((o) => { const s = minutesOf(o.event.time!) - (o.day === day ? 0 : 1440); return [s, s + Math.max(1, o.event.mins)] as const; }).sort((a, b) => a[0] - b[0]);
  const end = minutesOf(window.to), out: Slot[] = []; let at = minutesOf(window.from);
  const add = (to: number) => { if (to - at >= mins && to > at) out.push({ from: timeFrom(at), to: timeFrom(to), mins: to - at }); };
  for (const [s, e] of busy) { if (e <= at) continue; if (s >= end) break; add(Math.min(s, end)); at = Math.max(at, e); if (at >= end) break; }
  if (at < end) add(end);
  return out;
}

/* ---------- Serien ändern: nur dieser / ab hier / alle ---------- */
export type Scope = 'one' | 'from' | 'all';
export type EventPatch = Partial<Omit<Event, 'id' | 'k' | 'created'>>;
const without = <T extends object>(o: T): T => { const r = { ...o } as Record<string, unknown>; for (const k of Object.keys(r)) if (r[k] === undefined) delete r[k]; return r as T; };
const shiftDays = (ds: number[] | undefined, by: number) => ds?.map((w) => (((w + by) % 7) + 7) % 7).sort((a, b) => a - b);
/** Zieht den Rhythmus mit, wenn ein Termin der Serie auf einen anderen Tag gelegt wird */
function movedRepeat(r: Repeat, from: Day, to: Day): Repeat {
  const by = daysBetween(from, to); if (!by) return r;
  return without({ ...r, weekdays: r.unit === 'week' ? shiftDays(r.weekdays, by) : r.weekdays, skip: r.skip?.map((d) => addDays(d, by)) });
}
/** Ändert einen Termin. `day` ist der angefasste Tag der Serie; `p.day` der neue Tag. Liefert die id des Termins, der danach an diesem Tag gilt. */
export function changeEvent(tx: Tx, e: Event, day: Day, scope: Scope, p: EventPatch): string {
  if (!e.repeat) { tx.patch(e.id, 'event', p); return e.id; }
  const first = nextOccurrence(e, e.day) ?? e.day;
  if (scope === 'from' && day <= first) scope = 'all';
  if (scope === 'one') {
    const one = without({ ...e, ...p, id: newId(), created: Date.now(), day: p.day ?? day, repeat: undefined }) as Event;
    tx.patch(e.id, 'event', { repeat: { ...e.repeat, skip: [...(e.repeat.skip ?? []), day].sort() } });
    tx.put(one); return one.id;
  }
  const to = p.day ?? day, ownRhythm = 'repeat' in p && JSON.stringify(p.repeat) !== JSON.stringify(e.repeat);
  const base = ownRhythm ? p.repeat : movedRepeat(e.repeat, day, to);
  if (scope === 'from') {
    const until = addDays(day, -1), skip = e.repeat.skip?.filter((d) => d <= until);
    tx.patch(e.id, 'event', { repeat: without({ ...e.repeat, until, skip: skip?.length ? skip : undefined }) });
    const later = base?.skip?.filter((d) => d >= to);
    const next = without({ ...e, ...p, id: newId(), created: Date.now(), day: to, repeat: base && without({ ...base, skip: later?.length ? later : undefined }) }) as Event;
    tx.put(next); return next.id;
  }
  if (!base) { tx.patch(e.id, 'event', { ...p, day: to, repeat: undefined }); return e.id; }
  /* Alle: Der erste Tag wandert um denselben Abstand mit. Bei Monaten zählt der Tag im Monat, nicht der Abstand. */
  let start = addDays(e.day, daysBetween(day, to));
  if (base.unit === 'month') { const m = (+to.slice(0, 4) - +day.slice(0, 4)) * 12 + +to.slice(5, 7) - +day.slice(5, 7); start = to === day ? e.day : addMonths(e.day, m, +to.slice(8, 10)); }
  tx.patch(e.id, 'event', { ...p, day: start, repeat: base }); return e.id;
}
export function deleteEvent(tx: Tx, e: Event, day: Day, scope: Scope): void {
  if (!e.repeat || scope === 'all') { tx.del(e.id); return; }
  if (scope === 'one') { const n = { ...e, repeat: { ...e.repeat, skip: [...(e.repeat.skip ?? []), day].sort() } }; if (nextOccurrence(n, e.day)) tx.put(n); else tx.del(e.id); return; }
  if (day <= (nextOccurrence(e, e.day) ?? e.day)) tx.del(e.id); else tx.patch(e.id, 'event', { repeat: { ...e.repeat, until: addDays(day, -1) } });
}

/* ---------- In Worten ---------- */
export const WEEKDAYS = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
export const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
export function dayWords(d: Day, today: Day): string {
  const n = daysBetween(today, d);
  if (n === 0) return 'heute'; if (n === 1) return 'morgen'; if (n === -1) return 'gestern';
  if (n > 1 && n < 7) return WEEKDAYS[weekday(d)]!;
  return `${WEEKDAYS[weekday(d)]!.slice(0, 2)}, ${+d.slice(8)}. ${MONTHS[+d.slice(5, 7) - 1]}${d.slice(0, 4) === today.slice(0, 4) ? '' : ' ' + d.slice(0, 4)}`;
}
export function repeatWords(e: Event): string {
  const r = e.repeat; if (!r) return '';
  const n = r.every > 1 ? r.every : 0; let s: string;
  if (r.unit === 'day') s = n ? `alle ${n} Tage` : 'täglich';
  else if (r.unit === 'month') s = `${n ? `alle ${n} Monate` : 'monatlich'} am ${+e.day.slice(8)}.`;
  else {
    const w = [...(r.weekdays?.length ? r.weekdays : [weekday(e.day)])].sort((a, b) => (a + 6) % 7 - (b + 6) % 7);
    const names = w.join() === '1,2,3,4,5' ? 'werktags' : w.map((x) => (w.length > 2 ? WEEKDAYS[x]!.slice(0, 2) : WEEKDAYS[x]!)).join(w.length === 2 ? ' und ' : ', ');
    s = n ? `alle ${n} Wochen, ${names}` : names === 'werktags' ? names : 'jeden ' + names;
  }
  return r.until ? `${s} bis ${+r.until.slice(8)}.${+r.until.slice(5, 7)}.` : s;
}

/** Was heute am Tagesfaden hängt: Termine und fällige Aufgaben (Überfälliges von früher, solange es offen ist) */
export function dueTasks(tasks: readonly Task[], day: Day): Task[] {
  return tasks.filter((t) => t.due && (t.due === day || (t.due < day && !t.done))).sort((a, b) => a.due!.localeCompare(b.due!) || a.order - b.order);
}

/** Gleichzeitige Termine nebeneinander: Spalte und Zahl der Spalten je Termin (Reihenfolge wie übergeben) */
export function columns(items: readonly { start: number; end: number }[]): { col: number; of: number }[] {
  const idx = items.map((_, i) => i).sort((a, b) => items[a]!.start - items[b]!.start || items[b]!.end - items[a]!.end), out = items.map(() => ({ col: 0, of: 1 }));
  let group: number[] = [], ends: number[] = [], until = -1;
  const close = () => { for (const i of group) out[i]!.of = ends.length; group = []; ends = []; };
  for (const i of idx) { const it = items[i]!; if (it.start >= until) close(); let c = ends.findIndex((e) => e <= it.start); if (c < 0) c = ends.length; ends[c] = it.end; out[i]!.col = c; group.push(i); until = Math.max(until, it.end); }
  close(); return out;
}
