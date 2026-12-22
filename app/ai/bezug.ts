/* Bezug: Welches vorhandene Objekt ist gemeint? Unscharfe Suche über den Entwurf; entscheidet nicht, sondern ordnet. */
import type { Contact, Day, Entity, Event, List, Note, Task } from '../web/src/core/model.js';
import { nextOccurrence, occursOn } from '../web/src/core/calendar.js';
import { aehnlich, key, tokens, type Tok } from './text.js';
import type { Entwurf } from './entwurf.js';
import { TEIL_SPANNE, type Zeit } from './zeit.js';

export type Ding = Note | List | Task | Event | Contact;
export type Sorte = Ding['k'];
export interface Treffer<E extends Ding = Ding> { e: E; p: number; day?: Day }

export const titel = (e: Entity): string => e.k === 'event' || e.k === 'list' ? e.title : e.k === 'task' ? e.text : e.k === 'contact' ? e.name : e.k === 'note' ? (e.text.split('\n').find((z) => z.trim()) ?? 'Leere Notiz').trim() : '';
/** Kurz und immer in Anführungszeichen, damit fremder Text als Text erkennbar bleibt */
export const zitat = (s: string, n = 60) => `„${s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s}“`;

function suchtext(d: Entwurf, e: Ding): string {
  switch (e.k) {
    case 'note': return e.text; case 'list': return e.title; case 'task': return e.text;
    case 'event': return [e.title, e.place, e.note, ...(e.with ?? []).map((id) => d.get(id, 'contact')?.name)].filter(Boolean).join(' ');
    case 'contact': return [e.name, e.firm, e.role, e.note, e.met].filter(Boolean).join(' ');
  }
}
const woerter = (s: string) => tokens(s).filter((t) => t.art !== 'zeichen').flatMap((t) => (t.t.includes('-') ? [t.t, ...t.t.split('-')] : [t.t]));
/** 0 … 1, wie gut die gesuchten Wörter auf den Text passen; lange Wörter zählen mehr */
export function passung(worte: readonly Tok[], text: string): number {
  if (!worte.length) return 0;
  const w = woerter(text), haupt = woerter(text.split('\n')[0] ?? ''); let summe = 0, gewicht = 0;
  for (const q of worte) { const g = Math.min(8, Math.max(2, q.t.length)); gewicht += g; let b = 0; for (const x of w) { const a = aehnlich(q.t, x); if (a > b) b = a; if (b === 1) break; } summe += g * b; }
  const p = summe / gewicht; return p >= 0.5 && haupt.length === worte.length ? p + 0.05 : p;
}
export function finde(d: Entwurf, worte: readonly Tok[], sorten: readonly Sorte[], heute: Day): Treffer[] {
  const out: Treffer[] = [];
  for (const k of sorten) for (const e of d.all(k) as Ding[]) {
    const p = passung(worte, suchtext(d, e)); if (p < 0.5) continue;
    out.push(e.k === 'event' ? { e, p, day: nextOccurrence(e, heute) ?? e.day } : { e, p });
  }
  return out.sort((a, b) => b.p - a.p);
}
/** Nur die besten, mit etwas Spielraum: mehr als einer heißt nachfragen */
export const beste = <E extends Ding>(t: Treffer<E>[], spiel = 0.09): Treffer<E>[] => t.filter((x) => x.p >= (t[0]?.p ?? 0) - spiel);

/** Passt ein Termin zu einer Zeitangabe? Liefert den Tag, an dem er stattfindet. */
export function amTag(e: Event, z: Zeit): Day | null {
  let tag: Day | null = null;
  if (z.day) { if (z.bis) { const n = nextOccurrence(e, z.day); if (!n || n > z.bis) return null; tag = n; } else { if (!occursOn(e, z.day)) return null; tag = z.day; } }
  if (z.time && !z.mins && e.time !== z.time) return null;
  if (z.teil && !z.time && (!e.time || e.time < TEIL_SPANNE[z.teil][0] || e.time > TEIL_SPANNE[z.teil][1])) return null;
  return tag;
}

const stamm = (s: string) => key(s).replace(/[^a-z0-9]/g, '').replace(/s?liste$/, '') || key(s);
/** Liste nach Namen: „Einkaufsliste“, „Einkauf“ und „Einkäufe“ meinen dasselbe */
export function listeNach(d: Entwurf, name: string): List[] {
  const q = stamm(name), alle = d.all('list'), genau = alle.filter((l) => stamm(l.title) === q); if (genau.length) return genau;
  return alle.map((l) => ({ l, p: Math.max(aehnlich(q, stamm(l.title)), passung(tokens(name), l.title) * 0.95) })).filter((x) => x.p >= 0.75).sort((a, b) => b.p - a.p).filter((x, _, r) => x.p >= r[0]!.p - 0.05).map((x) => x.l);
}
/** Menschen, die im Text vorkommen: nur bei vollem Vornamen/Nachnamen, nicht unscharf */
export function personenIn(d: Entwurf, text: string): Contact[] {
  const w = woerter(text), out: Contact[] = [];
  const passt = d.all('contact').map((c) => { const n = woerter(c.name); return { c, n: n.filter((x) => x.length > 2 && w.some((y) => y === x || y === x + 's')).length }; }).filter((x) => x.n);
  for (const x of passt) if (!passt.some((y) => y !== x && y.n >= x.n && woerter(y.c.name).some((a) => w.includes(a) && woerter(x.c.name).includes(a)))) out.push(x.c);
  return out;
}
