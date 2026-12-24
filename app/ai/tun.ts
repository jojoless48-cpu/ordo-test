/* Ausführen: macht aus einer Absicht Änderungen am Entwurf und einen Antwortsatz. Speichert selbst nichts.
   Auch die Werkzeuge des Modells laufen über diese Funktionen – es gibt nur einen Weg, wie Daten entstehen. */
import type { Aussehen } from '../web/src/core/aussehen.js';
import { newId, type Contact, type Day, type Event, type Id, type List, type Note, type Task, type Time } from '../web/src/core/model.js';
import { addDays, addMonths, changeEvent, dayOf, dayWords, daysBetween, deleteEvent, dueTasks, freeSlots, minutesOf, MONTHS, nextOccurrence, occurrences, repeatWords, timeFrom, timeOf, weekday, WEEKDAYS, type EventPatch, type Occurrence, type Scope } from '../web/src/core/calendar.js';
import { key, tokens, type Tok } from './text.js';
import { TEIL_SPANNE, TEIL_ZEIT, type Zeit } from './zeit.js';
import type { Ui } from '../web/src/core/ports.js';
import { freePlace, type Rect } from '../web/src/core/space.js';
import type { Absicht, Art, ListeRef } from './absicht.js';
import type { Entwurf } from './entwurf.js';
import { amTag, beste, finde, listeNach, personenIn, titel, zitat, type Ding, type Sorte, type Treffer } from './bezug.js';

export type Wirkung = ({ art: 'kontakte' } & Parameters<NonNullable<Ui['kontakte']>>[0]) | { art: 'brief'; an: string; betreff: string; text: string } | { art: 'aussehen'; aendern: Aussehen } | { art: 'anruf'; id?: Id } | { art: 'zeigen'; ziel: 'flaeche' | 'kalender' | 'kontakte' | 'einstellungen'; day?: Day } | { art: 'fokus'; id: Id } | { art: 'undo' } | { art: 'redo' };
export type Erg =
  | { k: 'ok'; text: string; refs: Id[]; frage?: string; wirkung?: Wirkung }        // frage = vorher bestätigen lassen
  | { k: 'sag'; text: string; refs?: Id[]; verstanden: boolean; wirkung?: Wirkung }
  | { k: 'wahl'; text: string; optionen: { label: string; weiter: (d: Entwurf, u: Umfeld) => Erg }[] };
/** sicht = freier sichtbarer Teil der Fläche (zwischen Zeile und Faden) in Flächenpunkten; neue Notizen und Listen landen dort */
export interface Umfeld { jetzt: Date; heute: Day; zuletzt: Id[]; sicht?: Rect }
export const umfeld = (jetzt: Date, zuletzt: Id[] = [], sicht?: Rect | null): Umfeld => ({ jetzt, heute: dayOf(jetzt), zuletzt, ...(sicht ? { sicht } : {}) });

const sag = (text: string, refs?: Id[], wirkung?: Wirkung): Erg => ({ k: 'sag', text, verstanden: true, ...(refs?.length ? { refs } : {}), ...(wirkung ? { wirkung } : {}) });
const unklar = (text: string): Erg => ({ k: 'sag', text, verstanden: false });
const ok = (text: string, refs: Id[], frage?: string): Erg => ({ k: 'ok', text, refs, ...(frage ? { frage } : {}) });
const SORTE: Record<Art, Sorte> = { termin: 'event', aufgabe: 'task', notiz: 'note', liste: 'list', kontakt: 'contact' };
const NAME: Record<Sorte, string> = { event: 'Termin', task: 'Aufgabe', note: 'Notiz', list: 'Liste', contact: 'Kontakt' };
const viele = (n: number, eins: string, mehr: string) => (n === 1 ? eins : `${n} ${mehr}`);

/* ---------- Worte für Zeiten ---------- */
export function tagText(d: Day, u: Umfeld): string { const n = daysBetween(u.heute, d), s = `${+d.slice(8)}. ${MONTHS[+d.slice(5, 7) - 1]}`; return n >= -1 && n <= 1 ? dayWords(d, u.heute) : `${WEEKDAYS[weekday(d)]}, ${s}${d.slice(0, 4) === u.heute.slice(0, 4) ? '' : ' ' + d.slice(0, 4)}`; }
export const uhrText = (t: Time, mins?: number) => (mins && mins !== 60 ? `${t}–${timeFrom((minutesOf(t) + mins) % 1440)}` : t);
export const terminText = (e: Event, day: Day, u: Umfeld) => `${tagText(day, u)}${e.time ? ', ' + uhrText(e.time, e.mins) : ''}`;
export const beschreibe = (d: Entwurf, e: Ding, u: Umfeld, day?: Day): string => {
  switch (e.k) {
    case 'event': return `${NAME.event} ${zitat(e.title)}, ${e.repeat && !day ? repeatWords(e) : terminText(e, day ?? e.day, u)}`;
    case 'task': return `${NAME.task} ${zitat(e.text)}${e.done ? ' (erledigt)' : ''}${d.get(e.list, 'list') ? ' in ' + zitat(d.get(e.list, 'list')!.title) : ''}`;
    default: return `${NAME[e.k]} ${zitat(titel(e))}`;
  }
};

/* ---------- Anlegen: die einzigen Stellen, an denen neue Objekte entstehen ---------- */
function platz(d: Entwurf, u: Umfeld, w: number, h: number): { x: number; y: number; z: number } {
  const da = [...d.all('note').map((n) => ({ x: n.x, y: n.y, w: n.w, h: n.h, z: n.z })), ...d.all('list').map((l) => ({ x: l.x, y: l.y, w: l.w, h: 90 + 40 * d.all('task').filter((t) => t.list === l.id).length, z: l.z }))];
  const x0 = da.length ? Math.min(...da.map((r) => r.x)) : 0, y0 = da.length ? Math.min(...da.map((r) => r.y)) : 0, z = Math.max(0, ...da.map((r) => r.z)) + 1;
  if (u.sicht) return { ...freePlace(da, w, h, u.sicht), z };
  for (let zeile = 0; zeile < 60; zeile++) for (let sp = 0; sp < 5; sp++) { const x = x0 + sp * 300, y = y0 + zeile * 60; if (!da.some((r) => x < r.x + r.w + 20 && x + w + 20 > r.x && y < r.y + r.h + 20 && y + h + 20 > r.y)) return { x, y, z }; }
  return { x: x0, y: Math.max(...da.map((r) => r.y + r.h)) + 20, z };
}
const nach = (d: Entwurf, u: Umfeld) => Math.max(u.jetzt.getTime(), ...d.all('task').map((t) => t.created + 1));
export function neueListe(d: Entwurf, u: Umfeld, title: string): List { return d.tx.put<List>({ k: 'list', id: newId(), created: u.jetzt.getTime(), ...platz(d, u, 280, 200), w: 280, title }); }
export function neueNotiz(d: Entwurf, u: Umfeld, text: string): Note { const h = Math.min(420, Math.max(160, 80 + 24 * Math.ceil(text.length / 24))); return d.tx.put<Note>({ k: 'note', id: newId(), created: u.jetzt.getTime(), ...platz(d, u, 240, h), w: 240, h, text, paper: 'butter' }); }
export function neueAufgabe(d: Entwurf, u: Umfeld, list: Id, text: string, due?: Day): Task { const order = Math.max(-1, ...d.all('task').filter((t) => t.list === list).map((t) => t.order)) + 1; return d.tx.put<Task>({ k: 'task', id: newId(), created: nach(d, u), list, text, done: false, order, ...(due ? { due } : {}) }); }
export function neuerTermin(d: Entwurf, u: Umfeld, title: string, z: Zeit, kurz = false): Event {
  const time = z.ganz ? undefined : z.time ?? (z.teil ? TEIL_ZEIT[z.teil] : undefined); let day = z.day;
  if (!day) day = time && minutesOf(time) <= minutesOf(timeOf(u.jetzt)) ? addDays(u.heute, 1) : u.heute;
  const mit = personenIn(d, title).map((c) => c.id), repeat = z.repeat ?? (z.bis && z.bis > day ? { unit: 'day' as const, every: 1, until: z.bis } : undefined);
  return d.tx.put<Event>({ k: 'event', id: newId(), created: u.jetzt.getTime(), title, day, mins: z.mins ?? (kurz ? 15 : 60), ...(time ? { time } : {}), ...(mit.length ? { with: mit } : {}), ...(repeat ? { repeat } : {}) });
}
export function neuerKontakt(d: Entwurf, u: Umfeld, k: Pick<Contact, 'name' | 'phone' | 'email' | 'firm' | 'met'>): Contact { return d.tx.put<Contact>({ k: 'contact', id: newId(), created: u.jetzt.getTime(), ...k }); }
/** Ohne genannte Liste: zuletzt besprochene, sonst „Aufgaben“ (wird bei Bedarf angelegt) */
function standardListe(d: Entwurf, u: Umfeld): List { return listeNach(d, 'Aufgaben')[0] ?? neueListe(d, u, 'Aufgaben'); }
const listeSchoen = (n: string) => n[0]!.toUpperCase() + n.slice(1);

export function zeitProblem(z: Zeit): Erg | null {
  if (z.unmoeglich) return sag(`Das kann der Kalender noch nicht wiederholen: ${z.unmoeglich}. Möglich sind Tage, Wochen, feste Wochentage und ein fester Tag im Monat.`);
  if (z.unklar) return sag(`Den Tag ${z.unklar} gibt es nicht. Sag mir bitte das richtige Datum.`);
  return null;
}
const parallel = (d: Entwurf, e: Event, day: Day): string => {
  if (!e.time) return ''; const s = minutesOf(e.time), x = occurrences(d.all('event').filter((o) => o.id !== e.id && o.time), day, day).find((o) => minutesOf(o.event.time!) < s + e.mins && minutesOf(o.event.time!) + o.event.mins > s);
  return x ? ` Achtung: Zur selben Zeit liegt ${zitat(x.event.title)}.` : '';
};

/* ---------- Auswählen ---------- */
type Weiter<E extends Ding> = (d: Entwurf, u: Umfeld, t: Treffer<E>) => Erg;
/** Genau eines finden, sonst nachfragen. */
function eines(d: Entwurf, u: Umfeld, ziel: { worte: Tok[]; art?: Art; liste?: ListeRef; z?: Zeit }, sorten: Sorte[], weiter: Weiter<Ding>, filter: (e: Ding) => boolean = () => true): Erg {
  const erl = (e: Ding) => sorten.includes(e.k) && filter(e), genannt = ziel.worte.map((w) => w.raw).join(' ');
  const wahl = (text: string, ts: Treffer[]): Erg => ({ k: 'wahl', text, optionen: ts.slice(0, 6).map((t) => ({ label: beschreibe(d, t.e, u, t.day), weiter: (d2, u2) => { const e = d2.get(t.e.id, t.e.k) as Ding | undefined; return e ? weiter(d2, u2, { ...t, e }) : sag('Das gibt es inzwischen nicht mehr.'); } })) });
  let kand: Treffer[];
  if (ziel.worte.length) {
    kand = finde(d, ziel.worte, sorten, u.heute).filter((t) => filter(t.e));
    if (ziel.liste?.name) { const l = listeNach(d, ziel.liste.name).map((x) => x.id), drin = kand.filter((t) => t.e.k !== 'task' || l.includes(t.e.list)); if (l.length && drin.length) kand = drin; }
  } else {
    const alt = u.zuletzt.map((id) => alleArten(d, id)).filter((e): e is Ding => !!e && erl(e)).map((e): Treffer => ({ e, p: 1, ...(e.k === 'event' ? { day: nextOccurrence(e, u.heute) ?? e.day } : {}) }));
    if (alt.length && !ziel.z?.fund) kand = alt;
    else {
      kand = sorten.flatMap((k) => d.all(k) as Ding[]).filter(filter).map((e) => ({ e, p: 1, ...(e.k === 'event' ? { day: nextOccurrence(e, u.heute) ?? e.day } : {}) }));
      kand = kand.filter((t) => t.e.k !== 'event' || !!nextOccurrence(t.e, u.heute)).filter((t) => t.e.k !== 'task' || !t.e.done);
      if (!ziel.z?.fund) {
        if (!kand.length) return unklar(sorten.length === 1 ? `Es gibt noch keinen Eintrag dieser Art (${NAME[sorten[0]!]}).` : 'Ich weiß nicht, was du meinst. Nenn es bitte beim Namen.');
        if (kand.length === 1 && sorten.length === 1) return weiter(d, u, kand[0]!);
        return sorten.length > 2 ? unklar('Ich weiß nicht, was du meinst. Nenn es bitte beim Namen.') : wahl(`Was meinst du?`, kand.sort((a, b) => (a.day ?? '').localeCompare(b.day ?? '')));
      }
    }
  }
  if (ziel.z?.fund) {                                                              // „den Zahnarzt am Freitag“
    const passt = kand.flatMap((t): Treffer[] => { if (t.e.k === 'event') { const tag = amTag(t.e, ziel.z!); return tag || (!ziel.z!.day && (!ziel.z!.time || t.e.time === ziel.z!.time)) ? [{ ...t, day: tag ?? t.day }] : []; } return t.e.k === 'task' ? (!ziel.z!.day || t.e.due === ziel.z!.day ? [t] : []) : [t]; });
    if (!passt.length && kand.length) return wahl(`${ziel.z.day ? tagText(ziel.z.day, u)[0]!.toUpperCase() + tagText(ziel.z.day, u).slice(1) + ' finde ich das nicht' : 'So finde ich das nicht'}. Meinst du das hier?`, beste(kand));
    kand = passt;
  }
  if (!kand.length) return unklar(genannt ? `${zitat(genannt)} finde ich nicht. Es wurde nichts geändert.` : 'Dazu finde ich nichts. Es wurde nichts geändert.');
  let b = beste(kand);
  if (b.length > 1 && !ziel.z?.day) { const kommt = b.filter((t) => t.e.k !== 'event' || nextOccurrence(t.e, u.heute)); if (kommt.length) b = kommt; }
  if (b.length > 1) { const offen = b.filter((t) => t.e.k !== 'task' || !t.e.done); if (offen.length) b = offen; }
  if (b.length > 1 && ziel.worte.length) { const kern = b.filter((t) => key(titel(t.e)) === key(genannt)); if (kern.length === 1) b = kern; }
  return b.length === 1 ? weiter(d, u, b[0]!) : wahl(`Davon gibt es mehrere. Was meinst du?`, b);
}
function alleArten(d: Entwurf, id: Id): Ding | undefined { return d.get(id, 'event') ?? d.get(id, 'task') ?? d.get(id, 'note') ?? d.get(id, 'list') ?? d.get(id, 'contact'); }
/** Bei einer Serie fragen, was gemeint ist */
function serie(e: Event, day: Day, u: Umfeld, weiter: (d: Entwurf, u: Umfeld, s: Scope) => Erg): Erg | null {
  if (!e.repeat) return null;
  return { k: 'wahl', text: `${zitat(e.title)} wiederholt sich (${repeatWords(e)}). Was soll ich ändern?`, optionen: [{ label: `Nur ${tagText(day, u)}`, weiter: (d, v) => weiter(d, v, 'one') }, { label: 'Ab hier alle', weiter: (d, v) => weiter(d, v, 'from') }, { label: 'Die ganze Serie', weiter: (d, v) => weiter(d, v, 'all') }] };
}

/* ---------- Ändern: auch vom Modell genutzt ---------- */
const FERN = (e: Event): Erg => ({ k: 'sag', text: `${zitat(e.title)} kommt aus einem verbundenen Kalender und lässt sich nur dort ändern.`, verstanden: true, refs: [e.id] });
export function legeUm(d: Entwurf, u: Umfeld, t: Treffer<Event>, z: Zeit): Erg {
  const e = t.e, tag = t.day ?? e.day, p = zeitProblem(z); if (p) return p; if (e.konto) return FERN(e);
  let day = z.day ?? tag, time = z.time ?? (z.teil && !e.time ? TEIL_ZEIT[z.teil] : z.teil && e.time && z.teil !== 'nacht' ? (e.time >= TEIL_SPANNE[z.teil][0] && e.time <= TEIL_SPANNE[z.teil][1] ? e.time : TEIL_ZEIT[z.teil]) : e.time);
  if (z.wt !== undefined) { const w = addDays(tag, (z.wt + 6) % 7 - (weekday(tag) + 6) % 7); if (w >= u.heute) day = w; }                 // „auf Donnerstag“ meint die Woche des Termins
  if (z.halbtag && z.time && e.time && e.time >= '17:00') time = timeFrom(minutesOf(z.time) + 720);                     // Abendtermin „auf halb acht“ bleibt abends
  if (z.schub) {
    const s = z.schub.zeichen ?? 1;
    if (z.schub.tage) day = addDays(tag, s * z.schub.tage); if (z.schub.monate) day = addMonths(tag, s * z.schub.monate);
    if (z.schub.minuten) { if (!e.time) return sag(`${zitat(e.title)} hat keine Uhrzeit. Sag mir bitte, wann er beginnen soll.`, [e.id]); const m = minutesOf(e.time) + s * z.schub.minuten; day = addDays(tag, Math.floor(m / 1440)); time = timeFrom(((m % 1440) + 1440) % 1440); }
  }
  if (z.ganz) time = undefined;
  if (!z.day && !z.time && !z.schub && !z.teil && !z.ganz) return { k: 'wahl', text: `Wohin soll ${zitat(e.title)}?`, optionen: vorschlaege(d, u, e.mins).map((s) => ({ label: s.label, weiter: (d2, u2) => legeUm(d2, u2, t, s.z) })) };
  const mach = (d2: Entwurf, u2: Umfeld, sc: Scope): Erg => {
    const patch: EventPatch = { day, time, ...(z.mins ? { mins: z.mins } : {}) }, id = changeEvent(d2.tx, e, tag, sc, patch), n = d2.get(id, 'event')!;
    return ok(`${zitat(e.title)} ist jetzt ${terminText(n, day, u2)}${e.repeat && sc !== 'one' ? ' (Serie)' : ''}.${parallel(d2, n, day)}`, [id]);
  };
  if (day === tag && time === e.time && !z.mins) return sag(`${zitat(e.title)} liegt schon dort.`, [e.id]);
  return serie(e, tag, u, mach) ?? mach(d, u, 'all');
}
export function loesche(d: Entwurf, u: Umfeld, ts: Treffer[], ganzeSerie = false): Erg {
  const fern = ts.find((t) => t.e.k === 'event' && t.e.konto); if (fern) return FERN(fern.e as Event);
  const weg = (d2: Entwurf, u2: Umfeld, t: Treffer, sc: Scope = 'all') => {
    if (t.e.k === 'event') deleteEvent(d2.tx, t.e, t.day ?? t.e.day, sc);
    else { if (t.e.k === 'list') for (const x of d2.all('task')) if (x.list === t.e.id) d2.tx.del(x.id); if (t.e.k === 'contact') for (const x of d2.all('event')) if (x.with?.includes(t.e.id)) { const w = x.with.filter((i) => i !== t.e.id); d2.tx.patch(x.id, 'event', { with: w.length ? w : undefined }); } d2.tx.del(t.e.id); }
  };
  if (ts.length === 1) {
    const t = ts[0]!, name = beschreibe(d, t.e, u, t.day);
    const einer = (d2: Entwurf, u2: Umfeld, sc: Scope): Erg => { const n = t.e.k === 'list' ? d2.all('task').filter((x) => x.list === t.e.id).length : 0; weg(d2, u2, t, sc); const was = t.e.k === 'event' && t.e.repeat ? `${zitat(t.e.title)} ${sc === 'one' ? 'nur ' + tagText(t.day ?? t.e.day, u2) : sc === 'from' ? 'ab ' + tagText(t.day ?? t.e.day, u2) : 'als ganze Serie'}` : name; return ok(`Gelöscht: ${was}.`, [], `${was}${n ? ` mit ${viele(n, 'einer Aufgabe', 'Aufgaben')}` : ''} löschen?`); };
    return (t.e.k === 'event' ? serie(t.e, t.day ?? t.e.day, u, einer) : null) ?? einer(d, u, 'all');
  }
  const kurz = ts.slice(0, 5).map((t) => zitat(titel(t.e), 30)).join(', ') + (ts.length > 5 ? ` und ${ts.length - 5} weitere` : ''); for (const t of ts) weg(d, u, t, t.e.k === 'event' && t.e.repeat && !ganzeSerie ? 'one' : 'all');
  return ok(`${ts.length} Einträge gelöscht.`, [], `${ts.length} Einträge löschen? ${kurz}.`);
}
export function aendereKontakt(d: Entwurf, c: Contact, p: Partial<Pick<Contact, 'name' | 'phone' | 'email' | 'firm' | 'met'>>): Erg {
  const feld = { name: 'Name', phone: 'Nummer', email: 'Mail', firm: 'Firma', met: 'kennengelernt' }, s: string[] = [];
  for (const [k, v] of Object.entries(p) as [keyof typeof feld, string][]) if (v && c[k] !== v) s.push(`${feld[k]}: ${c[k] ? c[k] + ' → ' : ''}${v}`);
  if (!s.length) return sag(`Das steht schon bei ${c.name}.`, [c.id]);
  d.tx.patch(c.id, 'contact', p); return ok(`${c.name} – ${s.join(', ')}.`, [c.id]);
}
export function aufListe(d: Entwurf, u: Umfeld, l: List, neuListe: boolean, punkte: string[], due?: Day): Erg {
  const neu: string[] = [], da: string[] = [], verlegt: string[] = [], refs: Id[] = [l.id];
  for (const p of punkte) {
    const alt = d.all('task').find((t) => t.list === l.id && key(t.text) === key(p));
    if (alt && !alt.done && due && alt.due !== due) { d.tx.patch(alt.id, 'task', { due }); verlegt.push(alt.text); refs.push(alt.id); } else if (alt && !alt.done) { da.push(p); refs.push(alt.id); } else if (alt) { d.tx.patch(alt.id, 'task', { done: false, doneAt: undefined, ...(due ? { due } : {}) }); neu.push(p); refs.push(alt.id); } else { refs.push(neueAufgabe(d, u, l.id, p, due).id); neu.push(p); }
  }
  if (!neu.length && verlegt.length) return ok(`${verlegt.map((x) => zitat(x)).join(', ')} ist jetzt fällig ${tagText(due!, u)}.`, refs);
  if (!neu.length) return sag(`${da.map((x) => zitat(x)).join(', ')} steht schon auf ${zitat(l.title)}.`, refs);
  return ok(`Auf ${neuListe ? 'der neuen Liste ' : ''}${zitat(l.title)}: ${neu.map((x) => zitat(x)).join(', ')}${due ? `, fällig ${tagText(due, u)}` : ''}.${da.length ? ` ${da.map((x) => zitat(x)).join(', ')} stand schon drauf.` : ''}`, refs);
}
function vorschlaege(d: Entwurf, u: Umfeld, mins: number): { label: string; z: Zeit }[] {
  const out: { label: string; z: Zeit }[] = [];
  for (let i = 0; i < 14 && out.length < 4; i++) { const day = addDays(u.heute, i); if (weekday(day) % 6 === 0) continue; const s = frei(d, u, day, mins)[0]; if (s) out.push({ label: `${tagText(day, u)}, ${s.from}`, z: { day, time: s.from, rest: [], fund: true } }); }
  return out;
}
export function frei(d: Entwurf, u: Umfeld, day: Day, mins: number, w?: { from: Time; to: Time }) {
  if (day < u.heute) return [];
  const f = w ?? { from: '08:00', to: '18:00' }; if (day === u.heute) { const jetzt = timeFrom(Math.ceil((minutesOf(timeOf(u.jetzt)) + 1) / 15) * 15); if (jetzt >= f.to) return []; if (jetzt > f.from) return freeSlots(d.all('event'), day, mins, { from: jetzt, to: f.to }); }
  return freeSlots(d.all('event'), day, mins, f);
}

/* ---------- Auskunft ---------- */
export function zeile(d: Entwurf, o: Occurrence): string { return `${o.event.time ? uhrText(o.event.time, o.event.mins) + ' ' : ''}${o.event.title}${o.event.place ? ` (${o.event.place})` : ''}`; }
function agenda(d: Entwurf, u: Umfeld, a: Extract<Absicht, { a: 'agenda' }>): Erg {
  const p = zeitProblem(a.z); if (p) return p;
  const von = a.z.day ?? u.heute, offenEnde = !a.z.day && (a.was === 'termine' || a.worte.length > 0), bis = a.z.bis ?? (offenEnde ? addDays(von, 60) : von), sp = a.z.teil ? TEIL_SPANNE[a.z.teil] : a.z.time && a.z.ab ? [a.z.time, '23:59'] : null;
  let os = a.was === 'aufgaben' ? [] : occurrences(d.all('event'), von, bis).filter((o) => !sp || (o.event.time && o.event.time >= sp[0]! && o.event.time <= sp[1]!));
  if (a.z.time && !sp) os = os.filter((o) => o.event.time && minutesOf(o.event.time) <= minutesOf(a.z.time!) && minutesOf(o.event.time) + o.event.mins > minutesOf(a.z.time!));
  let as = a.was === 'termine' || sp || a.z.time ? [] : von === bis ? (von === u.heute ? dueTasks(d.all('task'), von).filter((t) => !t.done) : d.all('task').filter((t) => t.due === von && !t.done)) : d.all('task').filter((t) => t.due && t.due >= von && t.due <= bis && !t.done);
  if (a.worte.length) { const m = finde(d, a.worte, ['event', 'task'], u.heute).map((t) => t.e.id); if (m.length) { os = os.filter((o) => m.includes(o.event.id)); as = as.filter((t) => m.includes(t.id)); } else { os = []; as = []; } }
  const wann = offenEnde ? 'In den nächsten zwei Monaten' : von === bis ? tagText(von, u) : `${tagText(von, u)} bis ${tagText(bis, u)}`, Wann = wann[0]!.toUpperCase() + wann.slice(1);
  if (!os.length && !as.length) return sag(`${Wann} steht nichts an${a.worte.length ? ' mit ' + zitat(a.worte.map((w) => w.raw).join(' ')) : ''}.`);
  if (a.zahl) return sag(`${Wann}: ${[os.length ? viele(os.length, 'ein Termin', 'Termine') : '', as.length ? viele(as.length, 'eine Aufgabe', 'Aufgaben') : ''].filter(Boolean).join(' und ')}.`, [...os.map((o) => o.event.id), ...as.map((t) => t.id)]);
  const zeig = os.slice(0, offenEnde ? 5 : 15), tage = [...new Set(zeig.map((o) => o.day))];
  const teile = von === bis ? [`${Wann}: ${[...zeig.map((o) => zeile(d, o)), ...as.map((t) => `${t.text}${t.due! < u.heute ? ' (überfällig)' : ''}`)].join(' · ')}`] : [...tage.map((t) => `${tagText(t, u)}: ${zeig.filter((o) => o.day === t).map((o) => zeile(d, o)).join(' · ')}`), ...(as.length ? [`Aufgaben: ${as.map((t) => `${t.text} (${tagText(t.due!, u)})`).join(' · ')}`] : [])];
  return sag(teile.map((s) => s[0]!.toUpperCase() + s.slice(1)).join('\n'), [...new Set([...zeig.map((o) => o.event.id), ...as.map((t) => t.id)])]);
}
function wannFrei(d: Entwurf, u: Umfeld, z: Zeit): Erg {
  const p = zeitProblem(z); if (p) return p;
  if (z.time) {
    const day = z.day ?? u.heute, s = minutesOf(z.time), e = s + (z.mins ?? 60), x = occurrences(d.all('event'), day, day).find((o) => o.event.time && minutesOf(o.event.time) < e && minutesOf(o.event.time) + o.event.mins > s);
    return x ? sag(`Nein, ${tagText(day, u)} um ${z.time} liegt ${zitat(x.event.title)} (${uhrText(x.event.time!, x.event.mins)}).`, [x.event.id]) : sag(`Ja, ${tagText(day, u)} um ${z.time} ist frei.`);
  }
  const mins = z.mins ?? 30, w = z.teil ? (z.teil === 'abend' || z.teil === 'nacht' ? { from: '18:00', to: '22:00' } : { from: TEIL_SPANNE[z.teil][0] < '08:00' ? '08:00' : TEIL_SPANNE[z.teil][0], to: TEIL_SPANNE[z.teil][1] }) : undefined;
  const tage: Day[] = []; if (z.day) for (let x = z.day; x <= (z.bis ?? z.day) && tage.length < 7; x = addDays(x, 1)) tage.push(x); else for (let x = u.heute; tage.length < 3; x = addDays(x, 1)) if (weekday(x) % 6) tage.push(x);
  const zeilen = tage.map((t) => ({ t, s: frei(d, u, t, mins, w) })).filter((x) => x.s.length).map((x) => `${tagText(x.t, u)}: ${x.s.map((s) => `${s.from}–${s.to}`).join(', ')}`);
  return zeilen.length ? sag('Frei bist du\n' + zeilen.join('\n')) : sag(`${z.day ? tagText(z.day, u) + (z.bis ? ' bis ' + tagText(z.bis, u) : '') : 'In den nächsten Tagen'} finde ich keine freie Zeit${z.mins ? ` von ${z.mins} Minuten` : ''}.`.replace(/^./, (c) => c.toUpperCase()));
}
export function kontaktText(c: Contact): string { return `${c.name}${c.role || c.firm ? ', ' + [c.role, c.firm].filter(Boolean).join(', ') : ''}${c.phone ? '. Telefon ' + c.phone : ''}${c.email ? '. Mail ' + c.email : ''}${c.met ? '. Kennengelernt: ' + c.met : ''}${c.note ? '. ' + c.note : ''}`; }
function suche(d: Entwurf, u: Umfeld, worte: Tok[], art: Art | undefined): Erg {
  const s = worte.map((w) => w.raw).join(' '); if (!worte.length) return unklar('Wonach soll ich suchen?');
  const t = beste(finde(d, worte, art ? [SORTE[art]] : ['note', 'list', 'task', 'event', 'contact'], u.heute), 0.2).slice(0, 6);
  if (!t.length) return unklar(`Zu ${zitat(s)} habe ich nichts gefunden.`);
  if (t.length === 1) { const e = t[0]!.e; const w: Wirkung | undefined = e.k === 'note' || e.k === 'list' ? { art: 'fokus', id: e.id } : undefined; return sag(e.k === 'note' ? e.text.slice(0, 300) : e.k === 'contact' ? kontaktText(e) : e.k === 'list' ? listeText(d, e) : e.k === 'event' ? `${zitat(e.title)}: ${terminText(e, t[0]!.day!, u)}${e.repeat ? ` (${repeatWords(e)})` : ''}${e.place ? ', ' + e.place : ''}.` : beschreibe(d, e, u) + '.', [e.id], w); }
  return sag(t.map((x) => beschreibe(d, x.e, u, x.day)).join('\n'), t.map((x) => x.e.id));
}
export function listeText(d: Entwurf, l: List): string { const ts = d.all('task').filter((t) => t.list === l.id).sort((a, b) => a.order - b.order), o = ts.filter((t) => !t.done), f = ts.length - o.length; return `${l.title}: ${o.length ? o.map((t) => t.text).join(' · ') : ts.length ? 'alles erledigt' : 'leer'}${f && o.length ? ` (${f} erledigt)` : ''}`; }

const HILFE = 'Schreib mir einfach, was ansteht. Zum Beispiel: „Zahnarzt morgen um halb drei“, „Milch und Brot auf die Einkaufsliste“, „Verschieb den Zahnarzt auf Freitag“, „Was steht heute an?“, „Wann habe ich Zeit?“ oder „Ruf Mira an“.';

/* ---------- Verteiler ---------- */
export function ausfuehren(d: Entwurf, u: Umfeld, a: Absicht): Erg {
  switch (a.a) {
    case 'nichts': return sag(a.text);
    case 'hilfe': return sag(HILFE);
    case 'rueckgaengig': return { ...sag('Zurückgenommen.'), wirkung: { art: 'undo' } } as Erg;
    case 'wiederholen': return { ...sag('Wiederhergestellt.'), wirkung: { art: 'redo' } } as Erg;
    case 'zeigen': return sag({ flaeche: 'Hier ist deine Fläche.', kalender: 'Hier ist dein Kalender.', kontakte: 'Hier sind deine Kontakte.', einstellungen: 'Hier sind die Einstellungen.' }[a.was], undefined, { art: 'zeigen', ziel: a.was, ...(a.z.day ? { day: a.z.day } : {}) });

    case 'anlegen': {
      const p = zeitProblem(a.z); if (p) return p;
      if (a.art === 'notiz') { if (!a.text) return unklar('Was soll in der Notiz stehen?'); const n = neueNotiz(d, u, a.text); return ok(`Notiz angelegt: ${zitat(a.text)}.`, [n.id]); }
      const wann = !!(a.z.day || a.z.time || a.z.repeat);
      if (a.art === 'termin' && !wann) { const text = a.text || 'Termin'; return { k: 'wahl', text: `Wann soll ${a.text ? zitat(a.text) : 'der Termin'} sein?`, optionen: vorschlaege(d, u, a.z.mins ?? 60).map((s) => ({ label: s.label, weiter: (d2, u2) => ausfuehren(d2, u2, { ...a, text, z: { ...a.z, ...s.z } }) })) }; }
      if (a.art === 'termin' || (a.art === null && wann)) {
        if (a.erinnern && a.z.bis && !a.z.repeat) a.z.bis = undefined;
        const title = a.text || 'Termin', e = neuerTermin(d, u, title, a.z, a.erinnern);
        const alt = d.all('event').find((o) => o.id !== e.id && key(o.title) === key(title) && o.day === e.day && o.time === e.time && !o.repeat); if (alt) { d.tx.del(e.id); return sag(`${zitat(title)} steht schon im Kalender: ${terminText(alt, alt.day, u)}.`, [alt.id]); }
        return ok(`Termin ${zitat(title)}: ${terminText(e, e.day, u)}${e.repeat ? `, ${repeatWords(e).replace(/\.$/, '')}` : ''}.${parallel(d, e, e.day)}${a.erinnern ? ' Er hängt an deinem Tagesfaden.' : ''}`, [e.id]);
      }
      if (!a.text) return unklar('Was soll die Aufgabe sein?');
      if (a.art === null) return { k: 'wahl', text: `Was soll ich mit ${zitat(a.text)} machen?`, optionen: [{ label: 'Als Aufgabe', weiter: (d2, u2) => ausfuehren(d2, u2, { ...a, art: 'aufgabe' }) }, { label: 'Als Notiz', weiter: (d2, u2) => ausfuehren(d2, u2, { ...a, art: 'notiz' }) }] };
      let l: List, neu = false; if (a.liste?.name) { const x = listeNach(d, a.liste.name)[0]; neu = !x; l = x ?? neueListe(d, u, listeSchoen(a.liste.name)); } else l = standardListe(d, u);
      const text = a.z.time ? `${a.text} (${a.z.time})` : a.text; return aufListe(d, u, l, neu, [text], a.z.bis ?? a.z.day);
    }
    case 'liste': {
      if (!a.name) return unklar('Wie soll die Liste heißen?');
      const da = listeNach(d, a.name).find((l) => key(l.title) === key(a.name)); if (da && !a.punkte.length) return sag(`Die Liste ${zitat(da.title)} gibt es schon.`, [da.id]);
      const l = da ?? neueListe(d, u, a.name); if (a.punkte.length) return aufListe(d, u, l, !da, a.punkte); return ok(`Liste ${zitat(a.name)} angelegt.`, [l.id]);
    }
    case 'punkte': {
      const p = zeitProblem(a.z); if (p) return p; const due = a.z.bis ?? a.z.day, setz = (id: Id) => (d2: Entwurf, u2: Umfeld) => aufListe(d2, u2, d2.get(id, 'list')!, false, a.punkte, due);
      if (a.liste.name) { const x = listeNach(d, a.liste.name); if (x.length > 1) return { k: 'wahl', text: 'Auf welche Liste?', optionen: x.map((l) => ({ label: l.title, weiter: setz(l.id) })) }; return aufListe(d, u, x[0] ?? neueListe(d, u, listeSchoen(a.liste.name)), !x.length, a.punkte, due); }
      const alt = u.zuletzt.map((id) => d.get(id, 'list') ?? d.get(d.get(id, 'task')?.list ?? '', 'list')).find(Boolean), alle = d.all('list'); if (alt || alle.length === 1) return aufListe(d, u, (alt ?? alle[0])!, false, a.punkte, due);
      if (!alle.length) return aufListe(d, u, standardListe(d, u), true, a.punkte, due);
      return { k: 'wahl', text: 'Auf welche Liste?', optionen: alle.slice(0, 6).map((l) => ({ label: l.title, weiter: setz(l.id) })) };
    }
    case 'kontakt': {
      const { a: _a, neu, ...k } = a, t = finde(d, tokens(a.name), ['contact'], u.heute).filter((x) => x.p >= 0.9) as Treffer<Contact>[];
      const p = { ...(k.phone ? { phone: k.phone } : {}), ...(k.email ? { email: k.email } : {}), ...(k.firm ? { firm: k.firm } : {}), ...(k.met ? { met: k.met } : {}) };
      const voll = t.filter((x) => key(x.e.name) === key(a.name)); const kand = voll.length ? voll : neu && a.name.includes(' ') ? [] : beste(t);
      if (kand.length === 1 && (Object.keys(p).length)) return aendereKontakt(d, kand[0]!.e, p); if (kand.length === 1) return sag(`${kand[0]!.e.name} steht schon in deinen Kontakten.`, [kand[0]!.e.id]);
      if (kand.length > 1) return { k: 'wahl', text: `Welcher Kontakt?`, optionen: kand.map((x) => ({ label: x.e.name + (x.e.firm ? ', ' + x.e.firm : ''), weiter: (d2) => aendereKontakt(d2, d2.get(x.e.id, 'contact')!, p) })) };
      const name = a.name.replace(/^(\p{L}{4,})s$/u, (m0, w) => (neu ? m0 : w)); const c = neuerKontakt(d, u, { ...k, name }); return ok(`Kontakt angelegt: ${kontaktText(c)}.`, [c.id]);
    }

    case 'abhaken': {
      const l = a.ziel.liste, li = l?.name ? listeNach(d, l.name)[0] : undefined;
      if (a.ziel.alle && (li || l)) { const zl = li ?? d.all('list').find((x) => u.zuletzt.includes(x.id)); if (!zl) return unklar('Welche Liste meinst du?'); const ts = d.all('task').filter((t) => t.list === zl.id && t.done === a.offen); if (!ts.length) return sag(`Auf ${zitat(zl.title)} ist nichts ${a.offen ? 'erledigt' : 'offen'}.`, [zl.id]); for (const t of ts) d.tx.patch(t.id, 'task', a.offen ? { done: false, doneAt: undefined } : { done: true, doneAt: u.jetzt.getTime() }); return ok(`${viele(ts.length, 'Eine Aufgabe', 'Aufgaben')} auf ${zitat(zl.title)} ${a.offen ? 'wieder offen' : 'erledigt'}.`, [zl.id], ts.length > 1 ? `${ts.length} Aufgaben auf ${zitat(zl.title)} ${a.offen ? 'wieder öffnen' : 'abhaken'}?` : undefined); }
      const setz = (d2: Entwurf, u2: Umfeld, t: Treffer): Erg => { const e = t.e as Task; if (e.done !== a.offen) return sag(`${zitat(e.text)} ist schon ${a.offen ? 'offen' : 'erledigt'}.`, [e.id]); d2.tx.patch(e.id, 'task', a.offen ? { done: false, doneAt: undefined } : { done: true, doneAt: u2.jetzt.getTime() }); return ok(`${a.offen ? 'Wieder offen' : 'Erledigt'}: ${zitat(e.text)}.`, [e.id]); };
      /* mehrere auf einmal: „hak Milch und Brot ab“ */
      const einzeln = a.ziel.worte.length > 1 ? a.ziel.worte.map((w) => beste(finde(d, [w], ['task'], u.heute).filter((t) => (t.e as Task).done === a.offen && (!li || (t.e as Task).list === li.id)))) : [];
      const zusammen = finde(d, a.ziel.worte, ['task'], u.heute).filter((t) => t.p >= 0.8); if (einzeln.length && !zusammen.length && einzeln.every((x) => x.length === 1) && new Set(einzeln.map((x) => x[0]!.e.id)).size === einzeln.length) { const ts = einzeln.map((x) => x[0]!); for (const t of ts) setz(d, u, t); return ok(`Erledigt: ${ts.map((t) => zitat(titel(t.e))).join(', ')}.`, ts.map((t) => t.e.id), `${ts.map((t) => zitat(titel(t.e))).join(' und ')} abhaken?`); }
      if (a.vorsichtig) { const t = beste(finde(d, a.ziel.worte, ['task'], u.heute).filter((x) => !(x.e as Task).done && x.p >= 0.7)); if (t.length !== 1) return unklar('Dazu finde ich keine offene Aufgabe. Es wurde nichts geändert.'); return setz(d, u, t[0]!); }
      return eines(d, u, a.ziel, ['task'], setz, (e) => e.k !== 'task' || a.ziel.worte.length > 0 || e.done === a.offen);
    }

    case 'verschieben': {
      const p = zeitProblem(a.nach); if (p) return p;
      const sorten: Sorte[] = a.ziel.art === 'aufgabe' ? ['task'] : a.ziel.art === 'termin' || a.nach.time || a.nach.schub?.minuten || !a.ziel.worte.length && !u.zuletzt.length ? ['event'] : ['event', 'task'];
      if (a.ziel.alle && a.ziel.art === 'termin' && a.ziel.z?.day && a.nach.day) {
        const ts = (d.all('event') as Event[]).flatMap((e): Treffer<Event>[] => { const day = amTag(e, a.ziel.z!); return day ? [{ e, p: 1, day }] : []; }); if (!ts.length) return sag('Da liegt kein Termin. Es wurde nichts geändert.');
        for (const t of ts) changeEvent(d.tx, t.e, t.day!, 'one', { day: a.nach.day }); return ok(`${viele(ts.length, 'Ein Termin liegt', 'Termine liegen')} jetzt ${tagText(a.nach.day, u)}.`, ts.map((t) => t.e.id), `${ts.map((t) => zitat(t.e.title)).join(', ')} auf ${tagText(a.nach.day, u)} verschieben?`);
      }
      return eines(d, u, a.ziel, sorten, (d2, u2, t) => {
        if (t.e.k === 'event') return legeUm(d2, u2, t as Treffer<Event>, a.nach);
        const e = t.e as Task, s = a.nach.schub, due = s ? (s.monate ? addMonths(e.due ?? u2.heute, (s.zeichen ?? 1) * s.monate) : addDays(e.due ?? u2.heute, (s.zeichen ?? 1) * (s.tage ?? 0))) : a.nach.day; if (!due) return unklar('Auf welchen Tag?');
        d2.tx.patch(e.id, 'task', { due }); return ok(`${zitat(e.text)} ist jetzt fällig ${tagText(due, u2)}.`, [e.id]);
      });
    }
    case 'loeschen': {
      const zi = a.ziel, erledigt = zi.worte.some((w) => w.t.startsWith('erledigt')), worte = zi.worte.filter((w) => !w.t.startsWith('erledigt')), li = zi.liste?.name ? listeNach(d, zi.liste.name) : [];
      if (zi.alle || (erledigt && !worte.length)) {
        const so: Sorte = zi.art ? SORTE[zi.art] : 'task'; if (!zi.art && !erledigt && !zi.liste && !zi.z?.fund && !worte.length) return sag('Alles auf einmal lösche ich nicht. Sag mir bitte, welche Art gemeint ist, zum Beispiel „lösch alle erledigten Aufgaben“.');
        let ts: Treffer[] = worte.length ? finde(d, worte, [so], u.heute) : (d.all(so) as Ding[]).map((e) => ({ e, p: 1, ...(e.k === 'event' ? { day: nextOccurrence(e, u.heute) ?? e.day } : {}) }));
        if (erledigt) ts = ts.filter((t) => t.e.k === 'task' && t.e.done); if (li.length) ts = ts.filter((t) => t.e.k !== 'task' || t.e.list === li[0]!.id);
        if (zi.z?.fund) ts = ts.flatMap((t) => { if (t.e.k !== 'event') return t.e.k === 'task' && t.e.due === zi.z!.day ? [t] : []; const day = amTag(t.e, zi.z!); return day ? [{ ...t, day }] : []; });
        return ts.length ? loesche(d, u, ts, !zi.z?.fund) : unklar('Dazu finde ich nichts. Es wurde nichts gelöscht.');
      }
      if (zi.art === 'liste' || (zi.liste && !worte.length)) { const n = zi.liste?.name ?? worte.map((w) => w.raw).join(' '); if (n) { const x = listeNach(d, n); if (!x.length) return unklar(`Die Liste ${zitat(n)} finde ich nicht. Es wurde nichts gelöscht.`); if (x.length === 1) return loesche(d, u, [{ e: x[0]!, p: 1 }]); } return eines(d, u, { worte: n ? tokens(n) : [] }, ['list'], (d2, u2, t) => loesche(d2, u2, [t])); }
      if (worte.length > 1 && !zi.z?.fund) {                                            // „lösch Milch und Brot“
        const so: Sorte[] = zi.art ? [SORTE[zi.art]] : ['event', 'task', 'note', 'list'], je = worte.map((w) => beste(finde(d, [w], so, u.heute).filter((t) => t.p >= 0.8)));
        if (!finde(d, worte, so, u.heute).some((t) => t.p >= 0.75) && je.every((x) => x.length === 1) && new Set(je.map((x) => x[0]!.e.id)).size === je.length) return loesche(d, u, je.map((x) => x[0]!));
      }
      const nichtDa = !worte.length && !zi.art && !zi.z?.fund && !u.zuletzt.length;
      if (nichtDa) return unklar('Was soll ich löschen? Nenn es bitte beim Namen.');
      return eines(d, u, { ...zi, worte }, zi.art ? [SORTE[zi.art]] : zi.z?.fund && !worte.length ? ['event'] : ['event', 'task', 'note', 'list', 'contact'], (d2, u2, t) => loesche(d2, u2, [t]));
    }
    case 'umbenennen': {
      if (!a.neu) return unklar('Wie soll es heißen?'); const li = a.ziel.liste ?? (a.ziel.art === 'liste' ? { name: a.ziel.worte.map((w) => w.raw).join(' ') || null } : undefined);
      const um = (d2: Entwurf, _u: Umfeld, t: Treffer): Erg => { const e = t.e, alt = titel(e); if (e.k === 'list' || e.k === 'event') d2.tx.patch(e.id, e.k, { title: a.neu }); else if (e.k === 'task') d2.tx.patch(e.id, 'task', { text: a.neu }); else if (e.k === 'contact') d2.tx.patch(e.id, 'contact', { name: a.neu }); else d2.tx.patch(e.id, 'note', { text: e.text.replace(alt, () => a.neu) }); return ok(`${zitat(alt)} heißt jetzt ${zitat(a.neu)}.`, [e.id]); };
      if (li?.name) { const x = listeNach(d, li.name); if (x.length === 1) return um(d, u, { e: x[0]!, p: 1 }); }
      return eines(d, u, a.ziel, a.ziel.art ? [SORTE[a.ziel.art]] : ['event', 'task', 'list', 'note', 'contact'], um);
    }
    case 'ergaenzen': return eines(d, u, a.ziel, ['note'], (d2, _u, t) => { const n = t.e as Note; d2.tx.patch(n.id, 'note', { text: n.text.trimEnd() + '\n' + a.text }); return ok(`${zitat(a.text)} steht jetzt in der Notiz ${zitat(titel(n))}.`, [n.id]); });
    case 'dauer': return eines(d, u, a.ziel, ['event'], (d2, u2, t) => {
      const e = t.e as Event, mins = a.rel ? e.mins + a.rel * a.mins : a.mins; if (mins < 5 || mins > 1440) return sag('Diese Dauer passt nicht.', [e.id]);
      const tag = t.day ?? e.day, m = (d3: Entwurf, u3: Umfeld, sc: Scope): Erg => { const id = changeEvent(d3.tx, e, tag, sc, { mins }), n = d3.get(id, 'event')!; return ok(`${zitat(e.title)} dauert jetzt ${mins} Minuten: ${tagText(tag, u3)}${n.time ? ', ' + uhrText(n.time, mins) : ''}.${parallel(d3, n, tag)}`, [id]); };
      return serie(e, tag, u2, m) ?? m(d2, u2, 'all');
    });

    case 'anruf': {
      const los = (_d: Entwurf, _u: Umfeld, t: Treffer): Erg => sag(`Ich rufe ${titel(t.e)} an.`, [t.e.id], { art: 'anruf', id: t.e.id });
      if (!a.worte.length) { const c = u.zuletzt.map((id) => d.get(id, 'contact') ?? d.get(d.get(id, 'event')?.with?.[0] ?? '', 'contact')).find(Boolean); return c ? los(d, u, { e: c, p: 1 }) : unklar('Wen soll ich anrufen?'); }
      const name = a.worte.map((w) => w.raw).join(' '), aufgabe = { label: `Aufgabe: ${name} anrufen`, weiter: (d2: Entwurf, u2: Umfeld) => aufListe(d2, u2, standardListe(d2, u2), false, [`${listeSchoen(name)} anrufen`]) };
      const t = beste(finde(d, a.worte, ['contact'], u.heute).filter((x) => x.p >= 0.7));
      if (!t.length) return a.fragen ? aufgabe.weiter(d, u) : { k: 'wahl', text: `${zitat(name)} steht nicht in deinen Kontakten.`, optionen: [aufgabe] };
      if (t.length === 1 && !a.fragen) return los(d, u, t[0]!);
      return { k: 'wahl', text: t.length > 1 ? 'Wen meinst du?' : 'Jetzt anrufen oder merken?', optionen: [...t.map((x) => ({ label: `${titel(x.e)} jetzt anrufen`, weiter: (d2: Entwurf, u2: Umfeld) => los(d2, u2, x) })), ...(a.fragen ? [aufgabe] : [])] };
    }

    case 'agenda': return agenda(d, u, a);
    case 'frei': return wannFrei(d, u, a.z);
    case 'datum': { const t = a.z.day ?? u.heute; return a.uhr ? sag(`Es ist ${timeOf(u.jetzt)} Uhr.`) : sag(`${t === u.heute ? 'Heute ist ' : ''}${WEEKDAYS[weekday(t)]}, der ${+t.slice(8)}. ${MONTHS[+t.slice(5, 7) - 1]} ${t.slice(0, 4)}.`); }
    case 'offen': {
      const li = a.liste?.name ? listeNach(d, a.liste.name) : null; let ts = d.all('task').filter((t) => !t.done && (!li || li.some((l) => l.id === t.list))); if (a.ueberfaellig) ts = ts.filter((t) => t.due && t.due < u.heute);
      if (!ts.length) return sag(a.ueberfaellig ? 'Nichts ist überfällig.' : 'Es ist nichts offen.'); ts.sort((x, y) => (x.due ?? '9').localeCompare(y.due ?? '9') || x.order - y.order);
      return sag(`${a.ueberfaellig ? 'Überfällig' : 'Offen'}: ${ts.slice(0, 12).map((t) => `${t.text}${t.due ? ` (${tagText(t.due, u)})` : ''}`).join(' · ')}${ts.length > 12 ? ` · und ${ts.length - 12} weitere` : ''}`, ts.slice(0, 12).map((t) => t.id));
    }
    case 'wann': {
      const jetzt = timeOf(u.jetzt), kommt = (e: Event): Day | null => { const n = nextOccurrence(e, u.heute); return n === u.heute && e.time && timeFrom(minutesOf(e.time) + e.mins) <= jetzt ? nextOccurrence(e, addDays(u.heute, 1)) : n; };
      let es = (a.worte.length ? beste(finde(d, a.worte, ['event'], u.heute), 0.15).map((t) => t.e as Event) : d.all('event')).map((e) => ({ e, n: kommt(e) }));
      const zuk = es.filter((x) => x.n).sort((x, y) => x.n!.localeCompare(y.n!) || (x.e.time ?? '').localeCompare(y.e.time ?? ''));
      if (zuk.length) { const z = a.naechster ? zuk.slice(0, 1) : zuk.slice(0, 3); return sag(z.map((x) => `${zitat(x.e.title)}: ${terminText(x.e, x.n!, u)}${x.e.repeat ? ` (${repeatWords(x.e)})` : ''}${x.e.place ? ', ' + x.e.place : ''}.`).join('\n'), z.map((x) => x.e.id)); }
      if (es.length && a.worte.length) { es = es.sort((x, y) => y.e.day.localeCompare(x.e.day)); const e = es[0]!.e; return sag(`${zitat(e.title)} war ${tagText(e.day, u)}${e.time ? ', ' + e.time : ''}. Ein neuer Termin steht nicht an.`, [e.id]); }
      if (!a.worte.length) return sag('Es steht kein Termin an.'); const t = finde(d, a.worte, ['task', 'note'], u.heute)[0]; if (t?.e.k === 'task' && t.e.due) return sag(`${zitat(t.e.text)} ist fällig ${tagText(t.e.due, u)}.`, [t.e.id]);
      if (t?.e.k === 'note') return sag(t.e.text.slice(0, 300), [t.e.id]); return unklar(`Zu ${zitat(a.worte.map((w) => w.raw).join(' '))} finde ich keinen Termin.`);
    }
    case 'wer': {
      const t = beste(finde(d, a.worte, ['contact'], u.heute).filter((x) => x.p >= 0.6)) as Treffer<Contact>[], name = zitat(a.worte.map((w) => w.raw).join(' '));
      if (!a.worte.length) { const c = u.zuletzt.map((id) => d.get(id, 'contact')).find(Boolean); if (c) t.push({ e: c, p: 1 }); else return unklar('Wen meinst du?'); }
      if (!t.length) return unklar(`${name} steht nicht in deinen Kontakten.`);
      return sag(t.slice(0, 4).map(({ e: c }) => (a.feld ? (c[a.feld] ? `${c.name}: ${c[a.feld]}` : `Bei ${c.name} ist keine ${a.feld === 'phone' ? 'Nummer' : 'Mailadresse'} gespeichert.`) : kontaktText(c) + '.')).join('\n'), t.slice(0, 4).map((x) => x.e.id));
    }
    case 'inhalt': {
      const x = a.liste.name ? listeNach(d, a.liste.name) : u.zuletzt.map((id) => d.get(id, 'list')).filter((l): l is List => !!l); if (!x.length && !a.liste.name && d.all('list').length === 1) x.push(d.all('list')[0]!);
      if (!x.length) return unklar(a.liste.name ? `Die Liste ${zitat(a.liste.name)} gibt es noch nicht.` : 'Welche Liste meinst du?'); return sag(x.map((l) => listeText(d, l)).join('\n'), x.map((l) => l.id), x.length === 1 ? { art: 'fokus', id: x[0]!.id } : undefined);
    }
    case 'suche': return suche(d, u, a.worte, a.art);
  }
}
