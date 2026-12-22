/* Angriffe auf die Verschlüsselung: bösartiger Server (hier: direkt in der Datenbank oder in den Antworten), entferntes und bösartiges Mitglied */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../server/src/app.js';
import { openPglite, type Db } from '../server/src/db.js';
import { KeyChangedError, OrdoClient, SpaceSync, type Space } from '../client/src/client.js';
import * as C from '../client/src/crypto.js';

const FAST = { m: 8192, t: 1, p: 1 }, PW = 'richtig-langes-passwort';
let app: FastifyInstance, db: Db, base: string, n = 0;
const mk = () => new OrdoClient(base, { kdf: FAST });
async function person(name = 'P') { const c = mk(), email = `k${++n}@ordo.test`; const { recoveryKey } = await c.register(email, PW, name); return Object.assign(c, { recoveryKey }); }
async function team(size = 1) { const owner = await person('Besitzer'), sp = await owner.createTeamSpace('Team'), others = []; for (let i = 0; i < size; i++) { const m = await person(); await owner.invite(sp.id, m.email, 'editor'); await m.acceptInvite(sp.id); others.push(m); } return { owner, id: sp.id, others }; }
/* Der bösartige Server: verändert Antworten auf dem Weg zum Gerät */
function evil(match: string, change: (j: any) => any) {
  const real = globalThis.fetch;
  const spy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (u, o) => { const r = await real(u, o); if (!String(u).includes(match)) return r; return new Response(JSON.stringify(change(await r.json())), { status: r.status }); });
  return () => spy.mockRestore();
}
const raw = (sp: Space) => sp.raw;

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
beforeAll(async () => { db = await openPglite(); app = await buildApp({ db, serverSecret: 'test-secret-test-secret-test-secret', limits: { registerPerHour: 1000 } }); await app.listen({ port: 0, host: '127.0.0.1' }); const a = app.server.address(); base = `http://127.0.0.1:${typeof a === 'object' && a ? a.port : 0}`; });
afterAll(async () => { await app.close(); await db.close(); });

describe('Anmeldung bei einem bösartigen Server', () => {
  it('zu schwache Rechenwerte: das Gerät schickt nichts, woraus sich das Passwort raten ließe', async () => {
    const a = await person(), strong = new OrdoClient(base); let sent = 0;
    const real = globalThis.fetch, spy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (u, o) => { if (String(u).includes('/login')) sent++; return real(u, o); });
    await expect(strong.login(a.email, PW)).rejects.toMatchObject({ code: 'weak_kdf' }); // Konto hat Test-Werte, das normale Gerät verlangt 64 MiB
    spy.mockRestore(); expect(sent).toBe(0);
    const good = C.newKdf();
    expect(C.checkKdf(good)).toBe(good);
    for (const bad of [{ m: 8192 }, { t: 1 }, { m: 1 << 30 }, { t: 9999 }, { salt: 'AAAA' }, { alg: 'md5' }]) expect(() => C.checkKdf({ ...good, ...bad } as C.Kdf)).toThrow('weak_kdf');
  });
  it('untergeschobener eigener öffentlicher Schlüssel wird erkannt', async () => {
    const a = await person(), eve = await C.newKeyPair();
    const off = evil('/auth/login', (j) => ({ ...j, keys: { ...j.keys, publicKey: eve.publicKey } }));
    await expect(mk().login(a.email, PW)).rejects.toMatchObject({ code: 'server_key_mismatch' }); off();
  });
  it('untergeschobener Flächenschlüssel: der Server kann keine Fläche mit eigenem Schlüssel liefern', async () => {
    const a = await person(), id = (await a.personalSpace()).id, k = C.newAesRaw(), key = await C.importAes(k);
    await db.query('UPDATE members SET wrapped_key=$2 WHERE space_id=$1', [id, await C.wrapSpaceKey(k, a.publicKey!, id)]);
    await db.query('UPDATE spaces SET meta_ct=$2 WHERE id=$1', [id, await C.sealJson(key, { name: 'Meine Fläche' }, 'meta:' + id)]);
    const fresh = mk(); await fresh.login(a.email, PW); // ganz neues Gerät, ohne Gemerktes
    await expect(fresh.personalSpace()).rejects.toBeTruthy(); await expect(a.personalSpace()).rejects.toBeTruthy();
    await expect(fresh.push(id, [{ id: 'geheim-0001', baseVersion: 0, data: 'x' }])).rejects.toBeTruthy();
  });
  it('eine geteilte Fläche lässt sich nicht als persönliche ausgeben', async () => {
    const { owner, id } = await team(); await db.query("UPDATE spaces SET kind='personal' WHERE id=$1", [id]);
    await owner.listSpaces(); expect(owner.problems.has(id)).toBe(true);
  });
});

describe('Schlüssel von Personen', () => {
  it('Schlüsselwechsel einer bekannten Person: keine Einladung, bis man ausdrücklich zustimmt', async () => {
    const a = await person(), b = await person(), sp = await a.createTeamSpace('Eins'), sp2 = await a.createTeamSpace('Zwei');
    const i = await a.invite(sp.id, b.email, 'editor'); expect(i.trust).toBe('new');
    await a.markVerified(b.userId!, await b.myFingerprint());
    await expect(a.markVerified(b.userId!, '0000 1111')).rejects.toMatchObject({ code: 'fingerprint_mismatch' });
    expect((await a.members(sp.id)).find((m) => m.userId === b.userId)?.trust).toBe('verified');
    const eve = await person('Eve');
    /* auch die Verwechslung mit einem anderen echten Konto fällt auf */
    let off = evil('/users/key', () => ({ userId: eve.userId, publicKey: eve.publicKey }));
    const e = await a.invite(sp2.id, b.email, 'editor').catch((x) => x); off();
    expect(e).toBeInstanceOf(KeyChangedError); expect((await a.members(sp2.id))).toHaveLength(1);
    /* gemerkt über Geräte-Neustart hinweg */
    const again = mk(); await again.login(a.email, PW); again.importTrust(JSON.parse(JSON.stringify(a.exportTrust())));
    off = evil('/users/key', () => ({ userId: b.userId, publicKey: eve.publicKey }));
    const e2 = await again.invite(sp2.id, b.email, 'editor').catch((x) => x) as KeyChangedError; off();
    expect(e2.code).toBe('key_changed');
    again.acceptNewKey({ userId: b.userId!, email: b.email, publicKey: b.publicKey! });
    expect((await again.invite(sp2.id, b.email, 'editor')).trust).toBe('seen');
  });
  it('gefälschte Einladung im Namen einer anderen Person wird nicht angeboten', async () => {
    const a = await person(), b = await person(), id = C.randomId(), k = C.newAesRaw(), key = await C.importAes(k), eve = await C.newKeyPair();
    await db.query("INSERT INTO spaces (id,kind,owner_id,meta_ct,created_at) VALUES ($1,'team',$2,$3,0)", [id, a.userId, await C.sealJson(key, { name: 'Falle' }, 'meta:' + id)]);
    await db.query("INSERT INTO members (space_id,user_id,role,wrapped_key,added_at,status,invited_by) VALUES ($1,$2,'editor',$3,0,'invited',$4)", [id, b.userId, await C.wrapFor(k, b.publicKey!, id, 1, eve), a.userId]);
    expect(await b.invitations()).toEqual([]); await expect(b.acceptInvite(id)).rejects.toBeTruthy();
    await db.query("UPDATE members SET status='active' WHERE space_id=$1", [id]); expect((await b.listSpaces()).some((s) => s.id === id)).toBe(false);
  });
  it('der Server kann beim Schlüsselwechsel niemanden dazuschmuggeln', async () => {
    const { owner, id } = await team(), eve = await person('Eve');
    await db.query("INSERT INTO members (space_id,user_id,role,wrapped_key,added_at) VALUES ($1,$2,'editor','AAAA',0)", [id, eve.userId]);
    await expect(owner.rekey(id)).rejects.toMatchObject({ code: 'unknown_member' });
  });
});

describe('Entferntes Mitglied', () => {
  it('bekommt neue Inhalte auch mit gestohlener Datenbank nicht auf; alte Objekte sind umgeschlüsselt', async () => {
    const { owner, id, others: [ben, cem] } = await team(2);
    await owner.push(id, [{ id: 'alt-objekt-1', baseVersion: 0, data: 'alt' }, { id: 'alt-objekt-2', baseVersion: 0, data: 'weg' }]); await owner.push(id, [{ id: 'alt-objekt-2', baseVersion: 2, deleted: true }]);
    const old = raw((await cem!.listSpaces()).find((s) => s.id === id)!);
    await owner.removeMember(id, cem!.userId!);
    await ben!.push(id, [{ id: 'neu-objekt-1', baseVersion: 0, data: 'neu und geheim' }]); // hat noch den alten Schlüssel, holt sich den neuen
    const rows = await db.query<{ id: string; ct: string; key_version: number }>('SELECT id, ct, key_version FROM items WHERE space_id=$1', [id]), k = await C.importAes(old);
    expect(rows.every((r) => r.key_version === 2)).toBe(true);
    for (const r of rows) for (const aad of [`item2:${id}:${r.id}:1`, `item2:${id}:${r.id}:2`, `item:${id}:${r.id}`]) await expect(C.open(k, r.ct, aad)).rejects.toBeTruthy();
    const fresh = mk(); await fresh.login(ben!.email, PW); const p = await fresh.pull<string>(id);
    expect(p.damaged).toEqual([]); expect(Object.fromEntries(p.items.map((i) => [i.id, i.data]))).toEqual({ 'alt-objekt-1': 'alt', 'alt-objekt-2': null, 'neu-objekt-1': 'neu und geheim' });
    expect((await ben!.pull(id)).damaged).toEqual([]);                                     // Gerät mit Gemerktem: kein Fehlalarm
    expect((await owner.listSpaces()).find((s) => s.id === id)).toMatchObject({ keyVersion: 2, name: 'Team' });
    expect((await db.query<{ prev_ct: string | null }>('SELECT prev_ct FROM spaces WHERE id=$1', [id]))[0]!.prev_ct).toBeNull();
  });
  it('Gerät mit alter Schlüssel-Version wird abgewiesen', async () => {
    const { owner, id } = await team(); await owner.rekey(id);
    const r = await fetch(`${base}/api/spaces/${id}/items`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + owner.token }, body: JSON.stringify({ keyVersion: 1, changes: [{ id: 'altes-geraet', baseVersion: 0, ct: 'AAAA' }] }) });
    expect(r.status).toBe(409); expect(await r.json()).toMatchObject({ error: 'key_outdated', keyVersion: 2 });
  });
  it('Abbruch mitten im Umschlüsseln: alles bleibt lesbar, später geht es weiter', async () => {
    const { owner, id, others: [ben] } = await team();
    await owner.push(id, Array.from({ length: 700 }, (_, i) => ({ id: `viele-obj-${i}`, baseVersion: 0, data: i })));
    const real = globalThis.fetch; let calls = 0;
    const spy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (u, o) => { if (String(u).endsWith('/rekey/items') && o?.method === 'POST' && ++calls === 2) throw new TypeError('Netz weg'); return real(u, o); });
    await expect(owner.rekey(id)).rejects.toThrow('Netz weg'); spy.mockRestore();
    const mixed = await db.query<{ key_version: number }>('SELECT DISTINCT key_version FROM items WHERE space_id=$1', [id]); expect(mixed).toHaveLength(2);
    const p = await ben!.pull(id); expect(p.items).toHaveLength(700); expect(p.damaged).toEqual([]);
    const fresh = mk(); await fresh.login(owner.email, PW); expect((await fresh.listSpaces()).find((s) => s.id === id)?.rekey).toBe('unfinished');
    await fresh.resumeRekeys();
    expect(await db.query('SELECT 1 FROM items WHERE space_id=$1 AND key_version<2', [id])).toHaveLength(0);
    expect((await fresh.listSpaces()).find((s) => s.id === id)?.rekey).toBeUndefined();
  }, 30_000);
  it('wer selbst geht, löst beim Besitzer den Wechsel aus', async () => {
    const { owner, id, others: [ben] } = await team(); await ben!.removeMember(id, ben!.userId!);
    expect((await owner.listSpaces()).find((s) => s.id === id)?.rekey).toBe('needed');
    await owner.resumeRekeys(); expect((await owner.listSpaces()).find((s) => s.id === id)).toMatchObject({ keyVersion: 2 });
  });
  it('gleichzeitige Einladung und Entfernung: niemand bleibt ohne passenden Schlüssel', async () => {
    const { owner, id, others: [ben] } = await team(), two = mk(), dora = await person(); await two.login(owner.email, PW); await two.listSpaces();
    await Promise.all([owner.removeMember(id, ben!.userId!), two.invite(id, dora.email, 'editor')]);
    await dora.acceptInvite(id); await owner.push(id, [{ id: 'nachher-001', baseVersion: 0, data: 'ja' }]);
    expect((await dora.pull(id)).items[0]?.data).toBe('ja');
  });
});

describe('Bösartiges Mitglied', () => {
  it('kann sich nicht zum Einladenden machen, den Besitzer nicht herabstufen, nicht umschlüsseln', async () => {
    const { owner, id, others: [ben] } = await team();
    await expect(ben!.rekey(id)).rejects.toMatchObject({ status: 403 });
    await expect(ben!.removeMember(id, owner.userId!)).rejects.toMatchObject({ status: 403 });
    await expect(owner.invite(id, owner.email, 'viewer')).rejects.toBeTruthy();
    expect((await owner.listSpaces()).find((s) => s.id === id)?.role).toBe('owner');
  });
  it('ein unlesbares Objekt legt die Fläche nicht lahm und lässt sich ersetzen', async () => {
    const { owner, id, others: [ben] } = await team(); const s = new SpaceSync<string>(owner, id); await s.save('gut-000001', 'gut');
    await fetch(`${base}/api/spaces/${id}/items`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + ben!.token }, body: JSON.stringify({ keyVersion: 1, changes: [{ id: 'muell-0001', baseVersion: 0, ct: 'AAAA' }] }) });
    await s.pull(); expect(s.items.get('gut-000001')?.data).toBe('gut'); expect(s.damaged.get('muell-0001')?.reason).toBe('unreadable');
    expect(await s.repair('muell-0001', 'heil')).toBe('ok'); await s.pull(); expect(s.damaged.size).toBe(0);
  });
  it('Einladen an unbekannte Kennung oder doppelte Flächen-ID: klare Antwort statt Serverfehler', async () => {
    const { owner, id } = await team(), h = { 'content-type': 'application/json', authorization: 'Bearer ' + owner.token };
    expect((await fetch(`${base}/api/spaces/${id}/members`, { method: 'POST', headers: h, body: JSON.stringify({ userId: 'gibtesnicht', role: 'editor', wrappedKey: 'AAAA', keyVersion: 1, ownKey: 'AAAA', ownKeyWas: 'AAAA' }) })).status).toBe(404);
    expect((await fetch(`${base}/api/spaces`, { method: 'POST', headers: h, body: JSON.stringify({ id, metaCt: 'AAAA', wrappedKey: 'AAAA' }) })).status).toBe(409);
  });
});

describe('Server liefert Altes, Fehlendes oder Erfundenes', () => {
  async function three() {
    const a = await person(), id = (await a.personalSpace()).id, s = new SpaceSync<string>(a, id);
    await s.save('objekt-0001', 'erste'); const first = (await db.query<{ ct: string }>('SELECT ct FROM items WHERE space_id=$1', [id]))[0]!.ct;
    await s.save('objekt-0001', 'zweite'); await s.save('objekt-0002', 'andere');
    return { a, id, s, first };
  }
  it('alte Fassung mit neuer Nummer', async () => {
    const { a, id, first } = await three();
    await db.query("UPDATE items SET ct=$2, version=9 WHERE space_id=$1 AND id='objekt-0001'", [id, first]); await db.query('UPDATE spaces SET version=9 WHERE id=$1', [id]);
    const p = await a.pull(id); expect(p.damaged).toEqual([{ id: 'objekt-0001', version: 9, reason: 'rollback' }]); expect(p.items.map((i) => i.id)).toEqual(['objekt-0002']);
  });
  it('alte Fassung mit gleicher Nummer', async () => {
    const { a, id, first } = await three(); await db.query("UPDATE items SET ct=$2 WHERE space_id=$1 AND id='objekt-0001'", [id, first]);
    expect((await a.pull(id)).damaged[0]).toMatchObject({ reason: 'rollback' });
  });
  it('ganze Fläche zurückgedreht – auch nach Neustart mit gemerktem Stand; bewusst annehmen geht', async () => {
    const { a, id } = await three(), trust = a.exportTrust();
    await db.query("DELETE FROM items WHERE space_id=$1 AND id='objekt-0002'", [id]); await db.query('UPDATE spaces SET version=2 WHERE id=$1', [id]);
    const b = mk(); await b.login(a.email, PW); b.importTrust(trust);
    await expect(b.pull(id)).rejects.toMatchObject({ code: 'rollback' });
    b.acceptRollback(id); expect((await b.pull(id)).items).toHaveLength(1);
  });
  it('verschwundenes Objekt', async () => {
    const { a, id } = await three(); await db.query("DELETE FROM items WHERE space_id=$1 AND id='objekt-0002'", [id]);
    expect((await a.pull(id)).damaged).toEqual([expect.objectContaining({ id: 'objekt-0002', reason: 'withheld' })]);
  });
  it('erfundene Löschung', async () => {
    const { s, id } = await three(); await db.query("UPDATE items SET deleted=TRUE, ct='', version=9 WHERE space_id=$1 AND id='objekt-0002'", [id]); await db.query('UPDATE spaces SET version=9 WHERE id=$1', [id]);
    await s.pull(); expect(s.items.get('objekt-0002')?.data).toBe('andere'); expect(s.damaged.has('objekt-0002')).toBe(true);
  });
  it('kein Fehlalarm bei gleichzeitigem Schreiben und Lesen', async () => {
    const { a, id } = await three(), b = mk(); await b.login(a.email, PW); const sb = new SpaceSync<string>(b, id), sa = new SpaceSync<string>(a, id); await sa.pull(); await sb.pull();
    for (let i = 0; i < 15; i++) await Promise.all([sa.save('objekt-0001', 'a' + i), sb.save('objekt-0002', 'b' + i), sa.pull(), sb.pull(), a.listSpaces()]);
    await sa.pull(); await sb.pull(); expect(sa.damaged.size + sb.damaged.size).toBe(0); expect(sa.items.get('objekt-0002')?.data).toBe(sb.items.get('objekt-0002')?.data);
  }, 20_000);
});

describe('Bestehende Konten und Datenbanken', () => {
  it('Konto von vor der Umstellung bleibt nutzbar und stellt beim Schlüsselwechsel um', async () => {
    const a = await person('Alt'), id = (await a.personalSpace()).id, k = C.newAesRaw(), key = await C.importAes(k), dk = a.exportSession().dataKey;
    /* so sah es früher aus */
    const u = (await db.query<{ enc_priv_key: string }>('SELECT enc_priv_key FROM users WHERE id=$1', [a.userId]))[0]!;
    await db.query('UPDATE users SET enc_priv_key=$2 WHERE id=$1', [a.userId, await C.seal(dk, await C.open(dk, u.enc_priv_key, 'privkey2'), 'privkey')]);
    await db.query('UPDATE spaces SET meta_ct=$2, version=3, used_bytes=NULL, used_items=NULL WHERE id=$1', [id, await C.sealJson(key, { name: 'Meine Fläche' }, 'meta:' + id)]);
    await db.query('UPDATE members SET wrapped_key=$2 WHERE space_id=$1', [id, await C.wrapSpaceKey(k, a.publicKey!, id)]);
    await db.query("INSERT INTO items (space_id,id,version,ct,deleted,updated_by,updated_at) VALUES ($1,'alt-000001',2,$2,FALSE,$3,0),($1,'alt-000002',3,'',TRUE,$3,0)", [id, await C.sealJson(key, 'von früher', `item:${id}:alt-000001`), a.userId]);
    const b = mk(); await b.login(a.email, PW); const s = new SpaceSync<string>(b, id); await s.pull();
    expect(s.list().map((i) => i.data)).toEqual(['von früher']); expect(s.damaged.size).toBe(0);
    expect(await s.save('alt-000001', 'neu')).toBe('ok'); expect(await b.rekey(id)).toEqual({ done: true });
    await s.pull(); expect(s.damaged.size).toBe(0);
    const c = mk(); await c.login(a.email, PW); const p = await c.pull<string>(id); expect(p.items.filter((i) => !i.deleted).map((i) => i.data)).toEqual(['neu']); expect(p.damaged).toEqual([]);
  });
});
