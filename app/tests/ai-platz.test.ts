/* Neues aus der Zeile landet im freien, sichtbaren Teil der Fläche – nicht unter Kopf und Zeile, nicht auf anderen Karten. */
import { describe, expect, it } from 'vitest';
import { Store } from '../web/src/core/store.js';
import type { Note, List } from '../web/src/core/model.js';
import type { Ui } from '../web/src/core/ports.js';
import { createAssistant } from '../ai/index.js';
import { hits } from '../web/src/core/space.js';

const ui: Ui = { toast() {}, show() {}, focus() {}, startCall() {} };
const SICHT = { x: -500, y: 300, w: 358, h: 900 };   // Handy herausgezoomt, Fläche verschoben

describe('Platz für Neues aus der Zeile', () => {
  it('Notizen und Listen liegen ganz im Sichtbaren und überlappen nicht', async () => {
    const store = new Store(); store.load([]);
    const ki = createAssistant({ store, ui, now: () => new Date(2026, 2, 11, 10), sicht: () => SICHT });
    for (const s of ['Notiz Einkauf Milch Brot', 'Notiz zweite Idee mit etwas mehr Text', 'Neue Liste Packen']) expect((await ki.ask(s)).kind).toBe('done');
    const ds = [...store.all('note'), ...store.all('list')] as (Note | List)[], r = ds.map((d) => ({ x: d.x, y: d.y, w: d.w, h: d.k === 'note' ? d.h : 150 }));
    expect(ds.length).toBe(3);
    for (const a of r) { expect(a.x).toBeGreaterThanOrEqual(SICHT.x); expect(a.x + a.w).toBeLessThanOrEqual(SICHT.x + SICHT.w); expect(a.y).toBeGreaterThanOrEqual(SICHT.y); expect(a.y + a.h).toBeLessThanOrEqual(SICHT.y + SICHT.h); }
    for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) expect(hits(r[i]!, r[j]!)).toBe(false);
  });
  it('ohne Sicht (Prüfskript, Modell) bleibt die alte Reihe', async () => {
    const store = new Store(); store.load([]);
    const ki = createAssistant({ store, ui, now: () => new Date(2026, 2, 11, 10) });
    await ki.ask('Notiz Hallo'); const n = store.all('note')[0]!; expect([n.x, n.y]).toEqual([0, 0]);
  });
});
