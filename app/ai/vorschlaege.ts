/* Vorschläge beim Tippen: sofort, ohne Modell, nur aus Beispielen und vorhandenen Namen. */
import type { Store } from '../web/src/core/store.js';
import { dayOf, nextOccurrence, timeOf } from '../web/src/core/calendar.js';
import { key } from './text.js';

const BEISPIELE = ['Was steht heute an?', 'Wann habe ich morgen Zeit?', 'Welche Aufgaben sind offen?', 'Was steht diese Woche an?', 'Neue Notiz: ', 'Neuer Termin ', 'Erinner mich morgen an ', 'Nimm das zurück'];
export function vorschlaege(store: Store, jetzt: Date, prefix: string): { label: string; text: string }[] {
  const p = key(prefix.trimStart()), heute = dayOf(jetzt), out = new Map<string, string>(), nimm = (label: string, text = label) => { if (out.size < 6 && !out.has(label)) out.set(label, text); };
  if (!p) { const e = store.all('event').some((x) => nextOccurrence(x, heute) === heute && (!x.time || x.time > timeOf(jetzt))); for (const b of [BEISPIELE[e ? 0 : 1]!, BEISPIELE[e ? 1 : 0]!, BEISPIELE[2]!, BEISPIELE[4]!]) nimm(b.trim(), b); return [...out].map(([label, text]) => ({ label, text })); }
  if (p.length < 2) return BEISPIELE.filter((b) => key(b).startsWith(p)).slice(0, 4).map((b) => ({ label: b.trim(), text: b }));
  const wort = (s: string) => key(s).split(/[^a-z0-9]+/).some((w) => w.startsWith(p)) || key(s).startsWith(p);
  for (const c of store.all('contact')) if (wort(c.name)) { nimm(`${c.name} anrufen`, `Ruf ${c.name} an`); nimm(`Wann treffe ich ${c.name}?`); }
  for (const l of store.all('list')) if (wort(l.title)) nimm(`Was steht auf der Liste ${l.title}?`, `Was steht auf der Liste ${l.title}?`);
  for (const e of store.all('event')) if (wort(e.title) && nextOccurrence(e, heute)) { nimm(`Wann ist ${e.title}?`); nimm(`${e.title} verschieben`, `Verschieb ${e.title} auf `); }
  for (const b of BEISPIELE) if (key(b).startsWith(p) || key(b).includes(' ' + p)) nimm(b.trim(), b);
  return [...out].map(([label, text]) => ({ label, text }));
}
