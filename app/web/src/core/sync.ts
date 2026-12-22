/* Abgleich mit dem Konto: ein Objekt = ein verschlüsselter Eintrag. Offline wird vorgemerkt und später nachgeholt.
   Haben zwei Geräte dasselbe Feld geändert, bleiben beide Fassungen; Lage und Größe auf der Fläche gelten nicht als Inhalt. */
import { pruefe } from './pruefe.js';
import type { OrdoClient, OrdoError } from '../../../client/src/client.js';
import type { Entity, Id } from './model.js';
import { newId } from './model.js';
import type { Store } from './store.js';
import type { Rec } from './vault.js';

/** angehalten = der Server zeigt etwas, das nicht stimmen kann (älterer Stand, fremder Schlüssel): lieber stehen bleiben als Falsches übernehmen */
export type SyncState = 'aktuell' | 'sendet' | 'offline' | 'abgemeldet' | 'angehalten';
const final = (s: SyncState) => s === 'abgemeldet' || s === 'angehalten';
export const CURSOR = '~abgleich';
type Fields = Record<string, unknown>;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** Bleibt auf dem Gerät: Aussehen und KI-Adresse gehören zu diesem Rechner */
const LOCAL_ONLY = new Set(['settings', 'konto', 'brief', 'bild']);
const LAYOUT = new Set(['x', 'y', 'w', 'h', 'z', 'order', 'paper', 'created', 'doneAt']);
const NAME: Record<string, string> = { note: 'text', task: 'text', list: 'title', event: 'title', contact: 'name' };

/** Führt zwei Fassungen zusammen. `copy` ist die zweite Fassung, wenn beide denselben Inhalt verschieden geändert haben. */
export function merge(base: Entity | null, mine: Entity, theirs: Entity): { e: Entity; copy?: Entity } {
  const b = (base ?? {}) as unknown as Fields, m = mine as unknown as Fields, t = theirs as unknown as Fields, out: Fields = {}, clash: string[] = [];
  for (const k of new Set([...Object.keys(t), ...Object.keys(m)])) {
    let v = m[k];
    if (!same(m[k], t[k])) { if (same(m[k], b[k])) v = t[k]; else if (!same(t[k], b[k]) && !LAYOUT.has(k)) clash.push(k); }
    if (v !== undefined) out[k] = v;
  }
  const e = out as unknown as Entity; if (!clash.length) return { e };
  if (e.k === 'list') return { e: { ...e, title: `${m.title} / ${t.title} (anderes Gerät)` } }; // eine zweite, leere Liste hilft niemandem
  const f = NAME[e.k], copy: Fields = { ...t, id: newId() };
  if (f) copy[f] = e.k === 'note' ? `${t[f]}\n(anderes Gerät)` : `${t[f]} (anderes Gerät)`;
  if (e.k === 'note') { copy.x = Number(t.x) + Number(t.w) + 24; }
  if (e.k === 'task') copy.order = Number(t.order) + .5;
  return { e, copy: copy as unknown as Entity };
}

export interface SyncOptions {
  client: Pick<OrdoClient, 'push' | 'pull' | 'connect'>; spaceId: string; store: Store; recs: Map<Id, Rec>; cursor: number;
  write: (entries: Iterable<readonly [string, unknown | null]>) => unknown;
  onState?: (s: SyncState) => void; onNotice?: (text: string, id?: Id) => void; onEvent?: (e: { type: string }) => void;
  /** Wartezeit nach dem n-ten Fehlversuch in ms */
  delay?: (n: number) => number;
}
export class Sync {
  state: SyncState = 'sendet'; reason = '';
  private damaged = new Map<Id, number>();
  private busy: Promise<void> | null = null; private again = false; private fails = 0; private timer: ReturnType<typeof setTimeout> | undefined;
  private disconnect: (() => void) | null = null; private stopped = false; private off: () => void;
  constructor(private o: SyncOptions) { this.off = o.store.onChange((cs, origin) => { if (origin === 'local') this.local(cs); }); }

  get pending(): number { let n = 0; for (const r of this.o.recs.values()) if (r.d) n++; return n; }
  /** Verbinden und abgleichen; auch nach „wieder online“ aufrufen */
  now(): Promise<void> { clearTimeout(this.timer); this.again = true; return (this.busy ??= this.loop().finally(() => { this.busy = null; })); }
  private dropped(): void { if (this.stopped || !this.disconnect) return; this.disconnect = null; this.retry(); }
  /** Nach erneutem Anmelden weitermachen */
  resume(): void { this.fails = 0; this.set('sendet'); void this.now(); }
  stop(): void { this.stopped = true; clearTimeout(this.timer); this.off(); this.disconnect?.(); this.disconnect = null; }

  private local(cs: { id: Id; before: Entity | null; after: Entity | null }[]): void {
    const w: [string, unknown | null][] = [];
    for (const c of cs) {
      const old = this.o.recs.get(c.id);
      const r: Rec = LOCAL_ONLY.has(c.id) ? { e: c.after } : { e: c.after, v: old?.v ?? 0, b: old?.d ? old.b : c.before, d: 1 };
      if (!c.after && !r.v && !this.sending.has(c.id)) { this.o.recs.delete(c.id); w.push([c.id, null]); continue; } // war nie beim Server
      this.o.recs.set(c.id, r); w.push([c.id, r]);
    }
    this.o.write(w);
    if (!this.stopped && !final(this.state) && !(this.state === 'offline' && this.timer)) void this.now();
  }
  private set(s: SyncState) { if (s !== this.state) { this.state = s; this.o.onState?.(s); } }
  private retry() {
    if (this.stopped || final(this.state)) return;
    this.set('offline'); clearTimeout(this.timer);
    const n = this.fails++; this.timer = setTimeout(() => { this.timer = undefined; void this.now(); }, this.o.delay?.(n) ?? Math.min(60_000, 1000 * 2 ** n) * (.7 + Math.random() * .6));
  }
  private async loop(): Promise<void> {
    try {
      while (this.again && !this.stopped) {
        this.again = false; if (this.state !== 'offline') this.set('sendet');
        await this.pull(); // klappt das nicht, lohnt auch die Echtzeit-Verbindung nicht
        // „hello“ = Verbindung steht: einmal nachsehen, was seit dem Holen dazukam
        if (!this.disconnect && !this.stopped) this.disconnect = this.o.client.connect((e) => { if (e.type === 'closed') this.dropped(); else if (e.type === 'changed' || e.type === 'hello' || e.type === 'spaces') void this.now(); if (e.type !== 'changed') this.o.onEvent?.(e); });
        for (let i = 0; i < 20 && await this.push(); i++) await this.pull();
      }
      if (this.stopped) return;
      this.fails = 0; this.timer = undefined; this.set('aktuell');
    } catch (e) {
      if (this.stopped) return;
      this.disconnect?.(); this.disconnect = null; const x = e as OrdoError;
      if (x.status === 401) this.set('abgemeldet'); else if (x.status === 409 || (x.status === 502 && x.code !== 'error')) { this.reason = x.code; this.set('angehalten'); } else this.retry();
    }
  }

  private async pull(): Promise<void> {
    const r = await this.o.client.pull<Entity>(this.o.spaceId, this.o.cursor); if (this.stopped) return;
    const w: [string, unknown | null][] = [], show: { id: Id; e: Entity | null }[] = [];
    const take = (id: Id, rec: Rec, e: Entity | null) => { this.o.recs.set(id, rec); w.push([id, rec]); show.push({ id, e }); };
    for (const i of r.items) {
      const old = this.o.recs.get(i.id), theirs = i.deleted ? null : pruefe(i.data); if (!i.deleted && !theirs) continue; // fremde oder kaputte Form: hier nichts ändern
      if (old && (old.v ?? 0) >= i.version) continue;
      if (!old?.d) { take(i.id, { e: theirs, v: i.version }, theirs); continue; }
      if (same(old.e, theirs)) { take(i.id, { e: theirs, v: i.version }, theirs); continue; }
      if (!old.e) { take(i.id, { e: theirs, v: i.version }, theirs); this.o.onNotice?.('Ein anderes Gerät hat das gerade noch geändert. Es bleibt deshalb da.', i.id); continue; }
      if (!theirs) { take(i.id, { e: old.e, v: i.version, b: null, d: 1 }, old.e); this.o.onNotice?.('Auf einem anderen Gerät gelöscht, hier geändert: Deine Fassung bleibt.', i.id); continue; }
      const m = merge(old.b ?? null, old.e, theirs), clean = same(m.e, theirs);
      take(i.id, clean ? { e: m.e, v: i.version } : { e: m.e, v: i.version, b: theirs, d: 1 }, m.e);
      if (m.copy) { take(m.copy.id, { e: m.copy, v: 0, b: null, d: 1 }, m.copy); this.o.onNotice?.('Auf zwei Geräten zugleich geändert. Beide Fassungen sind da.', m.copy.id); }
    }
    const fresh = r.damaged.filter((d) => !this.damaged.has(d.id)); for (const d of r.damaged) this.damaged.set(d.id, d.version);
    if (fresh.length) this.o.onNotice?.(`${fresh.length === 1 ? 'Ein Eintrag' : fresh.length + ' Einträge'} vom Server ${fresh.length === 1 ? 'ist' : 'sind'} beschädigt und wurde${fresh.length === 1 ? '' : 'n'} nicht übernommen. Hier bleibt der letzte gute Stand.`);
    const cursor = Math.max(this.o.cursor, r.version);
    if (cursor !== this.o.cursor) { this.o.cursor = cursor; w.push([CURSOR, { v: cursor }]); }
    if (w.length) this.o.write(w); // Stand und Merker in einer Transaktion
    if (show.length) this.o.store.load(show);
  }
  private sending = new Set<Id>();
  /** Sendet Vorgemerktes. true = es ist noch etwas zu tun (Konflikt oder mehr als eine Ladung) */
  private async push(): Promise<boolean> {
    const batch = [...this.o.recs].filter(([, r]) => r.d).slice(0, 200); if (!batch.length) return false;
    for (const [id] of batch) this.sending.add(id);
    try {
      const r = await this.o.client.push<Entity>(this.o.spaceId, batch.map(([id, x]) => ({ id, baseVersion: Math.max(x.v ?? 0, this.damaged.get(id) ?? 0), ...(x.e ? { data: x.e } : { deleted: true }) })));
      if (this.stopped) return false;
      const sent = new Map(batch), w: [string, unknown | null][] = [];
      for (const a of r.accepted) {
        const cur = this.o.recs.get(a.id), was = sent.get(a.id)!; if (!cur) continue;
        const rec: Rec = cur.e === was.e ? { e: cur.e, v: a.version } : { e: cur.e, v: a.version, b: was.e, d: 1 };
        this.o.recs.set(a.id, rec); w.push([a.id, rec]);
      }
      this.o.write(w);
      for (const a of r.accepted) this.damaged.delete(a.id);
      return this.pending > 0;
    } finally { for (const [id] of batch) this.sending.delete(id); }
  }
}
