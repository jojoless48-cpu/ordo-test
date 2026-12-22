/* Etappe 1: Konten, Ende-zu-Ende-Verschlüsselung, Flächen, Rechte, Sync, Echtzeit */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import WebSocket from 'ws';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../server/src/app.js';
import { openPglite, type Db } from '../server/src/db.js';
import { OrdoClient, OrdoError, SpaceSync } from '../client/src/client.js';

let app: FastifyInstance, db: Db, base: string;
const FAST = { m: 8192, t: 1, p: 1 }; // kleinere Argon2-Werte nur für Tests
const mk = (device = 'Test') => new OrdoClient(base, { kdf: FAST, device, WebSocket: WebSocket as never });
const PW = 'richtig-langes-passwort';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
beforeAll(async () => {
  db = await openPglite();
  app = await buildApp({ db, serverSecret: 'test-secret-test-secret-test-secret' });
  await app.listen({ port: 0, host: '127.0.0.1' });
  const a = app.server.address();
  base = `http://127.0.0.1:${typeof a === 'object' && a ? a.port : 0}`;
});
afterAll(async () => { await app.close(); await db.close(); });

describe('Konto', () => {
  it('registriert, meldet ab und wieder an (anderes Gerät)', async () => {
    const a = mk('Laptop');
    await a.register('anna@ordo.test', PW, 'Anna Beispiel');
    expect(a.token).toBeTruthy();
    const b = mk('Handy');
    await b.login('Anna@Ordo.test', PW);
    expect(b.userId).toBe(a.userId);
    expect(b.name).toBe('Anna Beispiel');
    expect(b.publicKey).toBe(a.publicKey);
  });
  it('lehnt falsches Passwort ab, ohne zu verraten, ob es das Konto gibt', async () => {
    const c = mk();
    await expect(c.login('anna@ordo.test', 'falsches-passwort-123')).rejects.toMatchObject({ status: 401, code: 'wrong_login' });
    await expect(c.login('niemand@ordo.test', 'falsches-passwort-123')).rejects.toMatchObject({ status: 401, code: 'wrong_login' });
    const r1 = await (await fetch(base + '/api/auth/prelogin', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'niemand@ordo.test' }) })).json();
    const r2 = await (await fetch(base + '/api/auth/prelogin', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'niemand@ordo.test' }) })).json();
    expect(r1.kdf.salt).toBe(r2.kdf.salt); // stabiles Schein-Salz
  });
  it('doppelte E-Mail und zu kurzes Passwort werden abgelehnt', async () => {
    await expect(mk().register('anna@ordo.test', PW, 'X')).rejects.toMatchObject({ status: 409 });
    await expect(mk().register('kurz@ordo.test', 'kurz', 'X')).rejects.toBeInstanceOf(OrdoError);
  });
  it('bremst Passwort-Raten nach 10 Fehlversuchen', async () => {
    const e = mk(); await e.register('raten@ordo.test', PW, 'R');
    for (let i = 0; i < 10; i++) await expect(mk().login('raten@ordo.test', 'falsch-falsch-' + i)).rejects.toMatchObject({ status: 401 });
    await expect(mk().login('raten@ordo.test', PW)).rejects.toMatchObject({ status: 429 });
  });
  it('ohne Sitzung kein Zugriff, Abmelden beendet die Sitzung', async () => {
    expect((await fetch(base + '/api/spaces')).status).toBe(401);
    const a = mk(); await a.login('anna@ordo.test', PW);
    const tok = a.token!;
    await a.logout();
    expect((await fetch(base + '/api/spaces', { headers: { authorization: 'Bearer ' + tok } })).status).toBe(401);
  });
});

describe('Ende-zu-Ende-Verschlüsselung', () => {
  it('der Server speichert keinen Klartext und kein Passwort', async () => {
    const a = mk(); await a.login('anna@ordo.test', PW);
    const sp = await a.personalSpace();
    await a.push(sp.id, [{ id: 'notiz-geheim-01', baseVersion: 0, data: { text: 'Streng geheimer Plan Nordwerk' } }]);
    const dump = JSON.stringify(await db.query('SELECT * FROM items')) + JSON.stringify(await db.query('SELECT * FROM users')) + JSON.stringify(await db.query('SELECT * FROM spaces'));
    for (const s of ['Streng geheimer', 'Nordwerk', 'Anna Beispiel', 'Meine Fläche', PW]) expect(dump).not.toContain(s);
    const back = await a.pull<{ text: string }>(sp.id);
    expect(back.items.find((i) => i.id === 'notiz-geheim-01')?.data?.text).toBe('Streng geheimer Plan Nordwerk');
  });
  it('vertauschte Chiffretexte werden erkannt (an Objekt gebunden)', async () => {
    const a = mk(); await a.login('anna@ordo.test', PW);
    const sp = await a.personalSpace();
    await a.push(sp.id, [{ id: 'objekt-a-0001', baseVersion: 0, data: { v: 'A' } }, { id: 'objekt-b-0001', baseVersion: 0, data: { v: 'B' } }]);
    const rows = await db.query<{ id: string; ct: string }>("SELECT id, ct FROM items WHERE id IN ('objekt-a-0001','objekt-b-0001')");
    await db.query("UPDATE items SET ct = $1 WHERE id = 'objekt-a-0001'", [rows.find((r) => r.id === 'objekt-b-0001')!.ct]);
    const r = await a.pull(sp.id);
    expect(r.damaged).toEqual([expect.objectContaining({ id: 'objekt-a-0001', reason: 'unreadable' })]);  // gemeldet, nicht übernommen
    expect(r.items.some((i) => i.id === 'objekt-a-0001')).toBe(false);
    expect(r.items.some((i) => i.id === 'objekt-b-0001')).toBe(true);                                     // der Rest bleibt benutzbar
    await db.query("UPDATE items SET ct = $1 WHERE id = 'objekt-a-0001'", [rows.find((r) => r.id === 'objekt-a-0001')!.ct]);
  });
});

describe('Teamflächen und Rechte', () => {
  let anna: OrdoClient, ben: OrdoClient, cem: OrdoClient, team: string;
  beforeAll(async () => {
    anna = mk(); await anna.login('anna@ordo.test', PW);
    ben = mk(); await ben.register('ben@ordo.test', PW, 'Ben');
    cem = mk(); await cem.register('cem@ordo.test', PW, 'Cem');
    team = (await anna.createTeamSpace('Projekt Nordwerk')).id;
    await anna.push(team, [{ id: 'aufgabe-00001', baseVersion: 0, data: { t: 'Angebot schreiben' } }]);
  });
  it('eingeladenes Mitglied entschlüsselt die Fläche, Fingerabdruck passt', async () => {
    const inv = await anna.invite(team, 'ben@ordo.test', 'editor');
    expect(inv.fingerprint).toBe(await ben.myFingerprint());
    expect((await ben.listSpaces()).some((s) => s.id === team)).toBe(false); // erst nach Zustimmung
    await expect(ben.pull(team)).rejects.toMatchObject({ status: 404 });
    await ben.acceptInvite(team);
    const sps = await ben.listSpaces();
    expect(sps.find((s) => s.id === team)?.name).toBe('Projekt Nordwerk');
    expect((await ben.pull<{ t: string }>(team)).items[0]?.data?.t).toBe('Angebot schreiben');
  });
  it('Nicht-Mitglieder sehen nichts, Lesende dürfen nicht schreiben', async () => {
    await expect(cem.pull(team)).rejects.toMatchObject({ status: 404 });
    await anna.invite(team, 'cem@ordo.test', 'viewer'); await cem.acceptInvite(team);
    expect((await cem.pull(team)).items.length).toBeGreaterThan(0);
    await expect(cem.push(team, [{ id: 'aufgabe-00002', baseVersion: 0, data: { t: 'x' } }])).rejects.toMatchObject({ status: 403 });
  });
  it('nur der Besitzer lädt ein; persönliche Flächen kann man nicht teilen', async () => {
    await expect(ben.invite(team, 'cem@ordo.test', 'editor')).rejects.toMatchObject({ status: 403 });
    const own = await ben.personalSpace();
    await expect(ben.invite(own.id, 'anna@ordo.test', 'viewer')).rejects.toMatchObject({ status: 400 });
  });
  it('entferntes Mitglied verliert den Zugriff sofort', async () => {
    await anna.removeMember(team, cem.userId!);
    await expect(cem.pull(team)).rejects.toMatchObject({ status: 404 });
    expect((await cem.listSpaces()).some((s) => s.id === team)).toBe(false);
  });
});

describe('Sync und Echtzeit', () => {
  it('zwei Geräte: Änderung kommt live an, Konflikte überschreiben nichts', async () => {
    const laptop = mk('Laptop'); await laptop.login('ben@ordo.test', PW);
    const handy = mk('Handy'); await handy.login('ben@ordo.test', PW);
    const sp = await laptop.personalSpace();
    const sA = new SpaceSync<{ text: string }>(laptop, sp.id), sB = new SpaceSync<{ text: string }>(handy, sp.id);
    await sA.pull(); await sB.pull();
    const got = new Promise<{ type: string; space?: string }>((res) => { const off = handy.connect((e) => { if (e.type === 'changed') { off(); res(e); } }); });
    await new Promise((r) => setTimeout(r, 150));
    expect(await sA.save('notiz-sync-001', { text: 'vom Laptop' })).toBe('ok');
    const ev = await got;
    expect(ev.space).toBe(sp.id);
    await sB.pull();
    expect(sB.items.get('notiz-sync-001')?.data?.text).toBe('vom Laptop');
    // beide ändern gleichzeitig dieselbe Notiz
    expect(await sA.save('notiz-sync-001', { text: 'Laptop 2' })).toBe('ok');
    expect(await sB.save('notiz-sync-001', { text: 'Handy 2' })).toBe('conflict');
    expect(sB.items.get('notiz-sync-001')?.data?.text).toBe('Laptop 2'); // nichts still überschrieben
    expect(await sB.save('notiz-sync-001', { text: 'Handy 3' })).toBe('ok');
    expect(await sA.remove('notiz-sync-001')).toBe('conflict');
    await sA.pull();
    expect(await sA.remove('notiz-sync-001')).toBe('ok');
    await sB.pull();
    expect(sB.list().some((i) => i.id === 'notiz-sync-001')).toBe(false);
  });
  it('Echtzeit-Kanal ohne gültige Sitzung wird abgewiesen', async () => {
    const code = await new Promise<number>((res) => { const w = new WebSocket(base.replace('http', 'ws') + '/api/ws'); w.on('open', () => w.send(JSON.stringify({ type: 'auth', token: 'falsch' }))); w.on('close', res); });
    expect(code).toBe(4401);
  });
  it('ungültige Eingaben werden sauber abgelehnt', async () => {
    const r = await fetch(base + '/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'kaputt' }) });
    expect(r.status).toBe(400);
  });
});

describe('Wiederherstellung und Passwort', () => {
  it('Passwort vergessen: mit Wiederherstellungsschlüssel neues Passwort, Daten bleiben lesbar', async () => {
    const a = mk();
    const { recoveryKey } = await a.register('dora@ordo.test', PW, 'Dora');
    expect(recoveryKey).toMatch(/^([0-9A-Z]{4}-){12}[0-9A-Z]{4}$/);
    const sp = await a.personalSpace();
    await a.push(sp.id, [{ id: 'notiz-dora-001', baseVersion: 0, data: { t: 'bleibt erhalten' } }]);
    const b = mk();
    await expect(b.recover('dora@ordo.test', recoveryKey.replace(/^.{4}/, 'ZZZZ'), 'neues-passwort-123')).rejects.toBeTruthy();
    await b.recover('dora@ordo.test', recoveryKey.toLowerCase(), 'neues-passwort-123');
    expect((await b.pull<{ t: string }>((await b.personalSpace()).id)).items[0]?.data?.t).toBe('bleibt erhalten');
    await expect(mk().login('dora@ordo.test', PW)).rejects.toMatchObject({ status: 401 });
    expect((await fetch(base + '/api/spaces', { headers: { authorization: 'Bearer ' + a.token } })).status).toBe(401); // alte Sitzung beendet
  });
  it('Passwort ändern: altes muss stimmen, neues funktioniert', async () => {
    const a = mk(); await a.register('emil@ordo.test', PW, 'Emil');
    await expect(a.changePassword('falsches-passwort-1', 'zweites-passwort-1')).rejects.toMatchObject({ status: 401 });
    await a.changePassword(PW, 'zweites-passwort-1');
    await mk().login('emil@ordo.test', 'zweites-passwort-1');
    await expect(mk().login('emil@ordo.test', PW)).rejects.toMatchObject({ status: 401 });
  });
});
