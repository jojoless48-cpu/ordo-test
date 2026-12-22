import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../server/src/app.js';
import { openPglite, type Db } from '../server/src/db.js';
import { OrdoClient } from '../client/src/client.js';
import { merge, Sync } from '../web/src/core/sync.js';
import { Store } from '../web/src/core/store.js';
import type { Rec } from '../web/src/core/vault.js';
import type { Note, Task } from '../web/src/core/model.js';

let app: FastifyInstance, db: Db, base: string; const FAST = { m: 8192, t: 1, p: 1 }, PW = 'richtig-langes-passwort';
beforeAll(async () => { db = await openPglite(); app = await buildApp({ db, serverSecret: 'test-secret-test-secret-test-secret' }); await app.listen({ port: 0, host: '127.0.0.1' }); base = `http://127.0.0.1:${(app.server.address() as { port: number }).port}`; }, 60_000);
afterAll(async () => { await app.close(); await db.close(); });
const note = (id: string, text: string, p: Partial<Note> = {}): Note => ({ k: 'note', id, created: 1, x: 0, y: 0, w: 200, h: 100, z: 1, paper: 'weiss', text, ...p });
const until = async (f: () => boolean, ms = 5000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error('kam nicht'); await new Promise((r) => setTimeout(r, 15)); } };

class Ws extends WebSocket { constructor(u: string) { super(u); this.on('error', () => {}); } } // Node meldet Abbrüche als Fehler, der Browser nicht
let nr = 0;
async function pair() {
  const email = `sync${nr++}@ordo.test`; const mk = () => new OrdoClient(base, { kdf: FAST, WebSocket: Ws as never });
  const a = mk(); await a.register(email, PW, 'A'); const b = mk(); await b.login(email, PW);
  return Promise.all([a, b].map(async (c) => device(c, (await c.personalSpace()).id)));
}
function device(c: OrdoClient, spaceId: string) {
  const store = new Store(), recs = new Map<string, Rec>(), notices: string[] = []; let off = false;
  const guard = <A extends unknown[], R>(f: (...a: A) => Promise<R>) => (...a: A) => off ? Promise.reject(new TypeError('fetch failed')) : f(...a);
  const client = { push: guard(c.push.bind(c)) as typeof c.push, pull: guard(c.pull.bind(c)) as typeof c.pull, connect: c.connect.bind(c) };
  const sync = new Sync({ client, spaceId, store, recs, cursor: 0, write: () => {}, onNotice: (t) => notices.push(t), delay: () => 40 });
  return { store, recs, notices, sync, net: (on: boolean) => { off = !on; }, texts: () => store.all('note').map((n) => n.text).sort() };
}
describe('Zusammenführen', () => {
  const b = note('nummer-1', 'Alt');
  it('verschiedene Felder passen zusammen', () => { const m = merge(b, { ...b, x: 90 }, { ...b, text: 'Neu' }); expect(m.copy).toBeUndefined(); expect(m.e).toMatchObject({ x: 90, text: 'Neu' }); });
  it('derselbe Text zweimal geändert: beide Fassungen', () => { const m = merge(b, { ...b, text: 'Ich' }, { ...b, text: 'Du' }); expect((m.e as Note).text).toBe('Ich'); expect((m.copy as Note).text).toBe('Du\n(anderes Gerät)'); expect(m.copy!.id).not.toBe(b.id); });
  it('entferntes Feld bleibt entfernt', () => { const t: Task = { k: 'task', id: 't', created: 1, list: 'l', text: 'x', done: false, order: 1, due: '2026-12-22' }, { due, ...ohne } = t; void due; expect(merge(t, ohne as Task, { ...t, text: 'y' }).e).toEqual({ ...ohne, text: 'y' }); });
});
describe('Abgleich mit echtem Server', () => {
  it('live auf das zweite Gerät, Löschen und Rückgängig nach dem Senden', async () => {
    const [a, b] = await pair(); await a!.sync.now(); await b!.sync.now();
    a!.store.change('neu', (t) => t.put(note('notiz-0001', 'Hallo'))); await until(() => b!.texts()[0] === 'Hallo');
    a!.store.change('weg', (t) => t.del('notiz-0001')); await until(() => !b!.texts().length);
    a!.store.undo(); await until(() => b!.texts()[0] === 'Hallo'); expect(a!.sync.state).toBe('aktuell'); expect(a!.notices).toEqual([]);
    a!.sync.stop(); b!.sync.stop();
  });
  it('offline weiterarbeiten, später nachholen; Konflikt behält beide Fassungen auf beiden Geräten', async () => {
    const [a, b] = await pair(); a!.store.change('neu', (t) => { t.put(note('notiz-0001', 'Start')); t.put(note('notiz-0002', 'Zwei')); }); await a!.sync.now(); await b!.sync.now(); await until(() => b!.texts().length === 2);
    b!.net(false); b!.store.change('b', (t) => { t.patch('notiz-0001', 'note', { text: 'Vom Handy' }); t.patch('notiz-0002', 'note', { x: 700 }); t.put(note('notiz-0003', 'Offline neu')); });
    await until(() => b!.sync.state === 'offline'); expect(b!.sync.pending).toBe(3);
    a!.store.change('a', (t) => { t.patch('notiz-0001', 'note', { text: 'Vom Laptop' }); t.patch('notiz-0002', 'note', { text: 'Zwei neu' }); }); await until(() => a!.sync.pending === 0);
    b!.net(true); await until(() => b!.sync.state === 'aktuell' && b!.sync.pending === 0 && a!.texts().length === 4);
    const all = ['Offline neu', 'Vom Handy', 'Vom Laptop\n(anderes Gerät)', 'Zwei neu']; expect(b!.texts()).toEqual(all); expect(a!.texts()).toEqual(all);
    expect(a!.store.get('notiz-0002', 'note')!.x).toBe(700); expect(b!.notices).toHaveLength(1); a!.sync.stop(); b!.sync.stop();
  });
  it('gelöscht gegen geändert: die Änderung überlebt', async () => {
    const [a, b] = await pair(); a!.store.change('neu', (t) => t.put(note('notiz-0001', 'Start'))); await a!.sync.now(); await b!.sync.now();
    b!.net(false); b!.store.change('weg', (t) => t.del('notiz-0001')); a!.store.change('a', (t) => t.patch('notiz-0001', 'note', { text: 'Wichtig' })); await until(() => a!.sync.pending === 0);
    b!.net(true); await until(() => b!.sync.state === 'aktuell' && b!.sync.pending === 0); expect(b!.texts()).toEqual(['Wichtig']); expect(a!.texts()).toEqual(['Wichtig']); a!.sync.stop(); b!.sync.stop();
  });
  it('Einstellungen bleiben auf dem Gerät; abgelaufene Sitzung wird gemeldet', async () => {
    const [a] = await pair(); a!.store.change('s', (t) => t.put({ k: 'settings', id: 'settings', created: 1, name: 'A', dark: 'an', ai: { on: false, url: '', model: '' } })); await a!.sync.now(); expect(a!.sync.pending).toBe(0); a!.sync.stop();
    const c = new OrdoClient(base, { WebSocket: Ws as never }); c.token = 'abgelaufen'; const s = new Sync({ client: { push: c.push.bind(c), connect: () => () => {}, pull: async () => { throw Object.assign(new Error(), { status: 401 }); } }, spaceId: 'x', store: new Store(), recs: new Map(), cursor: 0, write: () => {} }); await s.now(); expect(s.state).toBe('abgemeldet');
  });
});
