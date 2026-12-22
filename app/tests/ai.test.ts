/* Prüfsätze gegen den Endzustand: erst wie geantwortet wird, dann was wirklich gespeichert ist. */
import { describe, expect, it } from 'vitest';
import { ENTWICKLUNG, STICHPROBE, ZURUECKGEHALTEN, type Fall } from './ai-saetze.js';
import { welt } from './ai-welt.js';

async function pruefe(f: Fall): Promise<void> {
  const w = welt(), saetze = Array.isArray(f.s) ? f.s : [f.s];
  for (const s of saetze.slice(0, -1)) await w.ki.ask(s);
  const mitte = w.diff(), vorSchritte = w.schritte(), r = await w.ki.ask(saetze.at(-1)!), jetzt = { art: r.kind, text: r.text };
  if (f.text) expect(r.text).toMatch(f.text);
  if (f.art === 'nichts') { expect(r.kind, r.text).not.toBe('confirm'); if (r.kind === 'choose') expect(r.text).toBe('keine Rückfrage'); expect(w.diff()).toEqual([]); expect(w.anrufe).toEqual([]); return; }
  expect(jetzt).toEqual({ art: f.art, text: r.text });
  if (r.kind === 'confirm') { expect(w.diff()).toEqual(mitte); const n = await r.run(); expect(n.kind).toBe('done'); await r.run(); }
  if (r.kind === 'choose') { expect(w.diff()).toEqual(mitte); expect(r.options.length).toBeGreaterThan(0); if (f.wahl !== undefined) await r.options[f.wahl]!.run(); }
  expect(w.diff()).toEqual([...(f.soll ?? [])].sort());
  expect(w.anrufe).toEqual(f.anruf ? [f.anruf] : []);
  expect(w.schritte() - vorSchritte).toBeLessThanOrEqual(1);                         // ein Satz = ein Rückgängig-Schritt
}
const name = (f: Fall) => (Array.isArray(f.s) ? f.s.join(' → ') : f.s) || '(leer)';
describe('Prüfsätze zum Entwickeln', () => { for (const f of ENTWICKLUNG) it(name(f), () => pruefe(f)); });
describe('Zurückgehaltene Prüfsätze', () => { it('es gibt mindestens 250 Sätze', () => expect(ENTWICKLUNG.length + ZURUECKGEHALTEN.length).toBeGreaterThanOrEqual(250)); for (const f of ZURUECKGEHALTEN) it(name(f), () => pruefe(f)); });
describe('Zweite Stichprobe', () => { for (const f of STICHPROBE) it(name(f), () => pruefe(f)); });
