/* Feste Ausgangslage für die Prüfsätze und das Prüfskript: klein, aber mit Fallen (zwei Tims, eine Serie, ein alter Termin). */
import { Store } from '../web/src/core/store.js';
import type { Contact, Entity, Event, List, Note, Settings, Task } from '../web/src/core/model.js';
import type { Reply, Ui } from '../web/src/core/ports.js';
import { createAssistant } from '../ai/index.js';

export const JETZT = new Date(2026, 2, 11, 10, 0);
const c0 = JETZT.getTime() - 1e9; let n = 0;
const con = (id: string, name: string, p: Partial<Contact> = {}): Contact => ({ k: 'contact', id, created: c0 + n++, name, ...p });
const li = (id: string, title: string, x: number): List => ({ k: 'list', id, created: c0 + n++, title, x, y: 0, w: 280, z: 1 });
const ta = (id: string, list: string, text: string, p: Partial<Task> = {}): Task => ({ k: 'task', id, created: c0 + n, list, text, done: false, order: n++, ...p });
const ev = (id: string, title: string, day: string, time: string | undefined, mins: number, p: Partial<Event> = {}): Event => ({ k: 'event', id, created: c0 + n++, title, day, ...(time ? { time } : {}), mins, ...p });
const no = (id: string, text: string, y: number): Note => ({ k: 'note', id, created: c0 + n++, text, x: 900, y, w: 240, h: 160, paper: 'weiss', z: 1 });
export const WELT: Entity[] = [
  con('c-mira', 'Mira Schulz', { firm: 'Nordlicht', phone: '0151 2345678', email: 'mira@nordlicht.de' }), con('c-tom', 'Tom Berger'), con('c-anna', 'Anna Keller'), con('c-jonas', 'Jonas Weber'), con('c-tim1', 'Tim Albrecht'), con('c-tim2', 'Tim Vogel'),
  li('l-auf', 'Aufgaben', 0), li('l-ein', 'Einkauf', 300), li('l-url', 'Urlaub', 600),
  ta('t-rech', 'l-auf', 'Rechnung an Nordlicht schreiben', { due: '2026-03-10' }), ta('t-steu', 'l-auf', 'Steuererklärung abgeben', { due: '2026-03-20' }), ta('t-muell', 'l-auf', 'Müll rausbringen', { due: '2026-03-11' }),
  ta('t-milch', 'l-ein', 'Milch'), ta('t-brot', 'l-ein', 'Brot'), ta('t-eier', 'l-ein', 'Eier', { done: true, doneAt: c0 }), ta('t-flug', 'l-url', 'Flüge buchen'),
  ev('e-zahn', 'Zahnarzt', '2026-03-13', '15:00', 60), ev('e-team', 'Team-Meeting', '2026-03-02', '09:00', 45, { repeat: { unit: 'week', every: 1, weekdays: [1] } }), ev('e-mit', 'Mittagessen mit Mira', '2026-03-12', '12:30', 90, { with: ['c-mira'] }),
  ev('e-fri', 'Friseur', '2026-03-18', '17:00', 45), ev('e-oma', 'Geburtstag Oma', '2026-03-21', undefined, 60), ev('e-elt', 'Elternabend', '2026-03-11', '19:00', 90), ev('e-alt', 'Kundengespräch Weber', '2026-03-05', '11:00', 60),
  no('n-wlan', 'WLAN Passwort\nSonnenblume42', 0), no('n-web', 'Ideen für die Website\nNeue Startseite, weniger Text', 200),
];
export function welt(extra: Entity[] = [], ai?: Settings['ai']) {
  const store = new Store(), anrufe: (string | undefined)[] = [], sicht: unknown[] = [];
  store.load([...WELT, ...extra, ...(ai ? [{ k: 'settings', id: 'settings', created: 0, name: 'Test', dark: 'auto', ai } as Settings] : [])].map((e) => ({ id: e.id, e: structuredClone(e) })));
  const ui: Ui = { toast() {}, show: (t) => { sicht.push(t); }, focus: (id) => { sicht.push(id); }, startCall: (id) => { anrufe.push(id && store.get(id, 'contact')?.name); } };
  const vorher = new Map(store.entities().map((e) => [e.id, structuredClone(e)])); let schritte = 0; store.onChange((_c, o) => { if (o === 'local') schritte++; });
  return { store, ui, anrufe, sicht, ki: createAssistant({ store, ui, now: () => JETZT }), diff: () => diff(vorher, store), schritte: () => schritte };
}
function zeig(s: Store, e: Entity, alt: Map<string, Entity>): string {
  const name = (id: string) => (s.get(id, 'contact') ?? alt.get(id) as Contact | undefined)?.name;
  switch (e.k) {
    case 'event': { const r = e.repeat; return `termin ${e.title} ${e.day} ${e.time ?? '-'} ${e.mins}${e.with?.length ? ' mit ' + e.with.map(name).join(', ') : ''}${r ? ` ${r.unit}/${r.every}${r.weekdays ? '/' + r.weekdays.join(',') : ''}${r.until ? ' bis ' + r.until : ''}${r.skip ? ' ohne ' + r.skip.join(',') : ''}` : ''}`; }
    case 'task': return `aufgabe ${e.text}${alt.has(e.id) ? (e.done ? ' erledigt' : ' offen') : ''} @${s.get(e.list, 'list')?.title}${e.due ? ' bis ' + e.due : ''}`;
    case 'note': return `notiz ${e.text.replace(/\n/g, '⏎')}`; case 'list': return `liste ${e.title}`;
    case 'contact': return `kontakt ${e.name} ${e.phone ?? '-'} ${e.email ?? '-'} ${e.firm ?? '-'}`; default: return e.k;
  }
}
export function diff(alt: Map<string, Entity>, s: Store): string[] {
  const out: string[] = [];
  for (const e of s.entities()) { const a = alt.get(e.id); if (!a) out.push('+' + zeig(s, e, alt)); else if (JSON.stringify(a) !== JSON.stringify(e)) out.push('~' + zeig(s, e, alt)); }
  for (const [id, a] of alt) if (!s.entities().some((e) => e.id === id)) out.push('-' + (a.k === 'event' ? `termin ${a.title}` : a.k === 'task' ? `aufgabe ${a.text}` : a.k === 'note' ? `notiz ${a.text.replace(/\n/g, '⏎')}` : a.k === 'list' ? `liste ${a.title}` : a.k === 'contact' ? `kontakt ${a.name}` : a.k));
  return out.sort();
}
export type Reply_ = Reply;
