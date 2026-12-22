/* Tresor: alles auf diesem Gerät liegt nur verschlüsselt vor.
     Passwort --Argon2id--> masterKey --öffnet--> Zufallsschlüssel --öffnet--> jedes Objekt einzeln (AES-256-GCM, an seine id gebunden)
   Ein neues Passwort verpackt nur den Zufallsschlüssel neu. Nach dem Sperren gibt es im Arbeitsspeicher keinen Schlüssel mehr. */
import { pruefe } from './pruefe.js';
import * as C from '../../../client/src/crypto.js';
import type { Entity, Id } from './model.js';

/** Ein Eintrag im Tresor. v/b/d nutzt nur der Abgleich: Version beim Server, letzter gemeinsamer Stand, noch nicht gesendet */
export interface Rec { e: Entity | null; v?: number; b?: Entity | null; d?: 1 }
export type Mode = 'geraet' | 'konto';
export interface VaultMeta { v: 1; mode: Mode; kdf: C.Kdf; key: string }
export interface Row { id: string; ct: string }
/** Speicher darunter. `write` ist EINE Transaktion: ganz oder gar nicht. */
export interface Db {
  meta(): Promise<VaultMeta | null>;
  rows(): Promise<Row[]>;
  write(b: { meta?: VaultMeta; put?: Row[]; del?: string[] }): Promise<void>;
  wipe(): Promise<void>;
}
export interface Backup { ordo: 'sicherung'; v: 1; made: number; kdf: C.Kdf; key: string; rows: Row[] }
export class WrongPassword extends Error { constructor() { super('wrong_password'); } }

const KEY_AAD = 'ordo:tresor', aad = (id: string) => 'ordo:objekt:' + id;
const HIDDEN = '~'; // ids mit ~ sind Verwaltung (Konto, Abgleich-Stand), keine Objekte

async function unwrap(password: string, m: { kdf: C.Kdf; key: string }): Promise<Uint8Array> {
  const { masterKey } = await C.deriveFromPassword(password, m.kdf);
  try { return await C.open(masterKey, m.key, KEY_AAD); } catch { throw new WrongPassword(); }
}
async function wrap(password: string, raw: Uint8Array, kdf?: Partial<C.Kdf>): Promise<{ kdf: C.Kdf; key: string }> {
  const weak = C.passwordProblem(password); if (weak) throw new Error(weak);
  const k = C.newKdf(kdf), { masterKey } = await C.deriveFromPassword(password, k);
  return { kdf: k, key: await C.seal(masterKey, raw, KEY_AAD) };
}

export class Vault {
  private waiting = new Map<string, unknown | null>();
  private running: Promise<void> | null = null;
  private closed = false;
  /** Meldet, wenn das Schreiben scheitert (Speicher voll …) bzw. wieder klappt */
  onTrouble: (bad: boolean) => void = () => {};
  private constructor(private db: Db, private meta: VaultMeta, private key: CryptoKey, private kdf?: Partial<C.Kdf>) {}

  get mode(): Mode { return this.meta.mode; }

  static async create(db: Db, password: string, mode: Mode, kdf?: Partial<C.Kdf>): Promise<Vault> {
    const raw = C.newAesRaw(), meta: VaultMeta = { v: 1, mode, ...await wrap(password, raw, kdf) };
    const v = new Vault(db, meta, await C.importAes(raw), kdf); raw.fill(0);
    await db.wipe(); await db.write({ meta });
    return v;
  }
  /** Öffnet den Tresor und liefert alles, was darin liegt */
  static async unlock(db: Db, password: string, kdf?: Partial<C.Kdf>): Promise<{ vault: Vault; recs: Map<Id, Rec>; hidden: Map<string, unknown>; broken: number }> {
    const meta = await db.meta(); if (!meta) throw new Error('no_vault');
    const raw = await unwrap(password, meta), key = await C.importAes(raw); raw.fill(0);
    const recs = new Map<Id, Rec>(), hidden = new Map<string, unknown>(); let broken = 0;
    await Promise.all((await db.rows()).map(async (r) => {
      try { const x = await C.openJson<unknown>(key, r.ct, aad(r.id)); if (r.id.startsWith(HIDDEN)) hidden.set(r.id, x); else recs.set(r.id, x as Rec); } catch { broken++; }
    }));
    return { vault: new Vault(db, meta, key, kdf), recs, hidden, broken };
  }

  /** Vormerken; geschrieben wird sofort und gebündelt. Alles aus einem Aufruf landet in derselben Transaktion. */
  write(entries: Iterable<readonly [string, unknown | null]>): Promise<void> {
    if (this.closed) return Promise.resolve();
    for (const [id, v] of entries) this.waiting.set(id, v);
    return this.flush();
  }
  flush(): Promise<void> { return (this.running ??= this.run().finally(() => { this.running = null; })); }
  private async run(): Promise<void> {
    await null; // alles aus demselben Moment mitnehmen
    for (let tries = 0; this.waiting.size;) {
      const batch = this.waiting; this.waiting = new Map();
      try {
        const put: Row[] = [], del: string[] = [];
        await Promise.all([...batch].map(async ([id, v]) => { if (v === null) del.push(id); else put.push({ id, ct: await C.sealJson(this.key, v, aad(id)) }); }));
        await this.db.write({ put, del });
        if (tries) this.onTrouble(false); tries = 0;
      } catch {
        for (const [id, v] of batch) if (!this.waiting.has(id)) this.waiting.set(id, v); // nichts verlieren, Neueres gewinnt
        this.onTrouble(true);
        if (++tries > 5) return; // der nächste Schritt versucht es wieder
        await new Promise((r) => setTimeout(r, 300 * 2 ** tries));
      }
    }
  }
  get unsaved(): boolean { return this.waiting.size > 0 || !!this.running; }

  async checkPassword(password: string): Promise<boolean> { try { (await unwrap(password, this.meta)).fill(0); return true; } catch (e) { if (e instanceof WrongPassword) return false; throw e; } }
  async changePassword(old: string, fresh: string): Promise<void> {
    const raw = await unwrap(old, this.meta), meta: VaultMeta = { ...this.meta, ...await wrap(fresh, raw, this.kdf) }; raw.fill(0);
    await this.db.write({ meta }); this.meta = meta;
  }
  /** Verschlüsselte Sicherung: dieselben Chiffretexte, zu öffnen mit dem jetzigen Passwort. Kontodaten bleiben draußen. */
  async backup(): Promise<Backup> {
    await this.flush();
    return { ordo: 'sicherung', v: 1, made: Date.now(), kdf: this.meta.kdf, key: this.meta.key, rows: (await this.db.rows()).filter((r) => !r.id.startsWith(HIDDEN)) };
  }
  static async openBackup(b: Backup, password: string): Promise<Entity[]> {
    if (b?.ordo !== 'sicherung' || b.v !== 1 || !Array.isArray(b.rows) || b.rows.length > 200_000 || !(b.kdf?.m >= 8192 && b.kdf.m <= 262_144 && b.kdf.t >= 1 && b.kdf.t <= 10 && b.kdf.p >= 1 && b.kdf.p <= 4)) throw new Error('no_backup');
    const raw = await unwrap(password, b), key = await C.importAes(raw); raw.fill(0);
    return (await Promise.all(b.rows.map((r) => C.openJson<Rec>(key, r.ct, aad(r.id))))).flatMap((r) => { const e = pruefe(r?.e); return e ? [e] : []; });
  }
  /** Danach schreibt dieser Tresor nichts mehr */
  async close(): Promise<void> { await this.flush(); this.closed = true; }
  async destroy(): Promise<void> { this.closed = true; this.waiting.clear(); await this.running; await this.db.wipe(); }
}

/* ---------- IndexedDB ---------- */
const done = (t: IDBTransaction) => new Promise<void>((ok, no) => { t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error ?? new Error('idb')); });
const ask = <T,>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
export async function openIdb(name = 'ordo'): Promise<Db> {
  const r = indexedDB.open(name, 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('meta'); r.result.createObjectStore('objekte', { keyPath: 'id' }); };
  const db = await ask(r);
  return {
    meta: async () => (await ask(db.transaction('meta').objectStore('meta').get('tresor')) as VaultMeta | undefined) ?? null,
    rows: () => ask(db.transaction('objekte').objectStore('objekte').getAll()) as Promise<Row[]>,
    write: (b) => {
      const t = db.transaction(['meta', 'objekte'], 'readwrite', { durability: 'strict' }), end = done(t), o = t.objectStore('objekte');
      if (b.meta) t.objectStore('meta').put(b.meta, 'tresor');
      for (const x of b.put ?? []) o.put(x);
      for (const id of b.del ?? []) o.delete(id);
      return end;
    },
    wipe: () => { const t = db.transaction(['meta', 'objekte'], 'readwrite'), end = done(t); t.objectStore('meta').clear(); t.objectStore('objekte').clear(); return end; },
  };
}

/* ---------- Nur ein Tab schreibt ---------- */
/** Wartet, bis dieser Tab allein am Tresor ist. `busy` wird gerufen, wenn ein anderer Tab ihn hat; `take()` holt ihn herüber.
 *  `leave` läuft, wenn ein anderer Tab übernehmen will: zu Ende speichern und sperren. */
export function ownTab(o: { busy: (take: () => void) => void; got: () => void; leave: () => Promise<void> }): void {
  if (!navigator.locks) { o.got(); return; }
  const ch = new BroadcastChannel('ordo-tresor'); let mine = false;
  ch.onmessage = async (e) => { if (e.data === 'uebernehmen' && mine) { mine = false; await o.leave(); release(); } };
  let release = () => {};
  const hold = () => { mine = true; o.got(); return new Promise<void>((r) => { release = r; }); };
  void navigator.locks.request('ordo-tresor', { ifAvailable: true }, (l) => {
    if (l) return hold();
    o.busy(() => { void navigator.locks.request('ordo-tresor', hold); ch.postMessage('uebernehmen'); });
    return undefined;
  });
}
