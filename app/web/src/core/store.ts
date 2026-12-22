/* Speicher im Arbeitsspeicher mit Rückgängig. Kennt weder Oberfläche noch Verschlüsselung:
   Tresor (Gerät) und Sync (Server) hängen sich über `onChange` ein. */
import type { Entity, Id, Kind, Of } from './model.js';

/** Eine Änderung an einem Objekt; before/after = null heißt „gab es nicht“ / „gelöscht“ */
export interface Change { id: Id; before: Entity | null; after: Entity | null }
export type Origin = 'local' | 'remote';
export interface Tx {
  put<E extends Entity>(e: E): E;
  patch<K extends Kind>(id: Id, k: K, p: Partial<Omit<Of<K>, 'id' | 'k'>>): Of<K>;
  del(id: Id): void;
}
interface Step { label: string; changes: Change[] }
const copy = <T,>(v: T): T => structuredClone(v);

export class Store {
  private m = new Map<Id, Entity>();
  private undoS: Step[] = [];
  private redoS: Step[] = [];
  private subs = new Set<(c: Change[], o: Origin) => void>();

  get<K extends Kind>(id: Id, k: K): Of<K> | undefined { const e = this.m.get(id); return e?.k === k ? e as Of<K> : undefined; }
  all<K extends Kind>(k: K): Of<K>[] { const out: Of<K>[] = []; for (const e of this.m.values()) if (e.k === k) out.push(e as Of<K>); return out; }
  entities(): Entity[] { return [...this.m.values()]; }

  /** Ein zusammengehöriger Schritt: entweder ganz oder gar nicht; genau ein „Rückgängig“. Wirft fn, bleibt alles, wie es war. */
  change<T>(label: string, fn: (tx: Tx) => T): T {
    const seen = new Map<Id, Entity | null>(), now = new Map<Id, Entity | null>();
    const cur = (id: Id) => now.has(id) ? now.get(id)! : this.m.get(id) ?? null;
    const set = (id: Id, e: Entity | null) => { if (!seen.has(id)) seen.set(id, this.m.get(id) ?? null); now.set(id, e); };
    const r = fn({
      put: (e) => { set(e.id, copy(e)); return e; },
      patch: (id, k, p) => {
        const e = cur(id); if (!e || e.k !== k) throw new Error('Objekt fehlt: ' + id);
        const n = { ...e, ...p } as Record<string, unknown>;
        for (const key of Object.keys(n)) if (n[key] === undefined) delete n[key];
        set(id, copy(n) as unknown as Entity); return n as never;
      },
      del: (id) => { if (cur(id)) set(id, null); },
    });
    const changes = [...now].map(([id, after]) => ({ id, before: seen.get(id) ?? null, after })).filter((c) => JSON.stringify(c.before) !== JSON.stringify(c.after));
    if (changes.length) { this.undoS.push({ label, changes }); if (this.undoS.length > 200) this.undoS.shift(); this.redoS = []; this.apply(changes, 'local'); }
    return r;
  }
  undo(): string | null { return this.step(this.undoS, this.redoS, 'before'); }
  redo(): string | null { return this.step(this.redoS, this.undoS, 'after'); }
  get canUndo() { return this.undoS.length > 0; }
  get canRedo() { return this.redoS.length > 0; }

  /** Stand von Tresor oder Server übernehmen: kein Rückgängig-Schritt */
  load(entries: { id: Id; e: Entity | null }[]): void {
    this.apply(entries.map(({ id, e }) => ({ id, before: this.m.get(id) ?? null, after: e })), 'remote');
  }
  clear(): void { this.m.clear(); this.undoS = []; this.redoS = []; }
  onChange(fn: (c: Change[], o: Origin) => void): () => void { this.subs.add(fn); return () => this.subs.delete(fn); }

  private step(from: Step[], to: Step[], side: 'before' | 'after'): string | null {
    const s = from.pop(); if (!s) return null; to.push(s);
    this.apply(s.changes.map((c) => ({ id: c.id, before: this.m.get(c.id) ?? null, after: c[side] })), 'local');
    return s.label;
  }
  private apply(cs: Change[], o: Origin): void {
    for (const c of cs) if (c.after) this.m.set(c.id, c.after); else this.m.delete(c.id);
    for (const f of this.subs) f(cs, o);
  }
}
