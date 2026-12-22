/* Entwurf: alle Änderungen eines Satzes sammeln, bevor irgendetwas gespeichert wird.
   Lesen sieht den Entwurf mit. Übernommen wird alles in EINEM store.change-Schritt – oder gar nichts. */
import type { Entity, Id, Kind, Of } from '../web/src/core/model.js';
import type { Store, Tx } from '../web/src/core/store.js';

export class Entwurf {
  private neu = new Map<Id, Entity | null>();
  private basis = new Map<Id, string>();
  constructor(private store: Store) {}

  get<K extends Kind>(id: Id, k: K): Of<K> | undefined { const e = this.neu.has(id) ? this.neu.get(id) : this.store.get(id, k); return e?.k === k ? e as Of<K> : undefined; }
  all<K extends Kind>(k: K): Of<K>[] {
    const out = this.store.all(k).filter((e) => !this.neu.has(e.id)) as Of<K>[];
    for (const e of this.neu.values()) if (e?.k === k) out.push(e as Of<K>);
    return out.sort((a, b) => a.created - b.created);
  }
  private war(id: Id): Entity | null { for (const k of ['note', 'list', 'task', 'event', 'contact', 'log', 'settings'] as Kind[]) { const e = this.store.get(id, k); if (e) return e; } return null; }
  private set(id: Id, e: Entity | null) { if (!this.basis.has(id)) this.basis.set(id, JSON.stringify(this.war(id))); this.neu.set(id, e); }
  /** gleiche Form wie Tx, damit die Kalender-Regeln (changeEvent …) auch auf dem Entwurf laufen */
  readonly tx: Tx = {
    put: (e) => { this.set(e.id, structuredClone(e)); return e; },
    patch: (id, k, p) => {
      const e = this.get(id, k); if (!e) throw new Error('Objekt fehlt: ' + id);
      const n = structuredClone({ ...e, ...p }) as Record<string, unknown>; for (const x of Object.keys(n)) if (n[x] === undefined) delete n[x];
      this.set(id, n as unknown as Entity); return n as never;
    },
    del: (id) => this.set(id, null),
  };
  private echte() { return [...this.neu].filter(([id, e]) => JSON.stringify(e) !== this.basis.get(id)); }
  get leer() { return this.echte().length === 0; }
  /** Was der Entwurf mit bereits Vorhandenem macht – Grundlage dafür, ob nachgefragt wird */
  get umfang() {
    let angelegt = 0, geaendert = 0, geloescht = 0;
    for (const [id, e] of this.echte()) { const gab = this.basis.get(id) !== 'null'; if (!e) { if (gab) geloescht++; } else if (gab) geaendert++; else angelegt++; }
    return { angelegt, geaendert, geloescht };
  }
  /** false: Etwas davon hat sich inzwischen geändert; dann passiert nichts. */
  uebernehmen(label: string): boolean {
    for (const [id, vorher] of this.basis) if (JSON.stringify(this.war(id)) !== vorher) return false;
    const teile = this.echte(); if (!teile.length) return true;
    this.store.change(label, (tx) => { for (const [id, e] of teile) if (e) tx.put(e); else tx.del(id); });
    return true;
  }
}
