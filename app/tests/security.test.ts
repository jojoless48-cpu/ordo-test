/* Angriffe auf Server und Anmeldung: Raten, Ausspähen, Überlasten, gestohlene Sitzungen, Netzwerk */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import WebSocket from 'ws';
import type { FastifyInstance } from 'fastify';
import { buildApp, type AppOptions } from '../server/src/app.js';
import { openPglite, type Db } from '../server/src/db.js';
import { OrdoClient, SpaceSync } from '../client/src/client.js';
import * as C from '../client/src/crypto.js';

const FAST = { m: 8192, t: 1, p: 1 }, PW = 'richtig-langes-passwort', SECRET = 'test-secret-test-secret-test-secret';
const urlOf = (app: FastifyInstance) => { const a = app.server.address(); return `http://127.0.0.1:${typeof a === 'object' && a ? a.port : 0}`; };
async function serve(db: Db, o: Partial<AppOptions> = {}) { const app = await buildApp({ db, serverSecret: SECRET, limits: { registerPerHour: 1000 }, ...o }); await app.listen({ port: 0, host: '127.0.0.1' }); return { app, base: urlOf(app) }; }
let app: FastifyInstance, db: Db, base: string, clock = 0;
const logs: string[] = [];
const mk = (device = 'Test', b = base) => new OrdoClient(b, { kdf: FAST, device, WebSocket: WebSocket as never });
const post = (path: string, body: unknown, headers: Record<string, string> = {}, b = base) => fetch(b + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
const bearer = (c: OrdoClient) => ({ authorization: 'Bearer ' + c.token });
const key = () => C.b64(C.randomBytes(32));
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const wsUrl = () => base.replace('http', 'ws') + '/api/ws';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
beforeAll(async () => {
  db = await openPglite();
  ({ app, base } = await serve(db, { trustProxy: 'loopback', now: () => Date.now() + clock, logger: { stream: { write: (s: string) => { logs.push(s); } } } }));
});
afterAll(async () => { await app.close(); await db.close(); });

describe('Echtzeit-Kanal', () => {
  const close = (w: WebSocket) => new Promise<number>((res) => { w.on('close', res); w.on('error', () => {}); });
  it('nimmt das Token nicht mehr aus der Adresse', async () => {
    const a = mk(); await a.register('ws1@ordo.test', PW, 'A');
    let hello = false;
    const w = new WebSocket(wsUrl() + '?token=' + a.token); w.on('message', () => { hello = true; }); w.on('error', () => {});
    await wait(300); w.terminate();
    expect(hello).toBe(false);
    expect((await fetch(base + '/api/spaces?token=' + a.token)).status).toBe(401);
  });
  it('schließt, wer sich nicht rechtzeitig anmeldet', async () => {
    const t = Date.now();
    expect(await close(new WebSocket(wsUrl()))).toBe(4401);
    expect(Date.now() - t).toBeLessThan(7000);
  }, 10_000);
  it('fremde Webseiten dürfen keine Verbindung öffnen, die eigene schon', async () => {
    const status = (origin: string) => new Promise<number>((res) => { const w = new WebSocket(wsUrl(), { origin }); w.on('unexpected-response', (_q, r) => { res(r.statusCode ?? 0); w.terminate(); }); w.on('open', () => { res(101); w.close(); }); w.on('error', () => {}); });
    expect(await status('https://boese.example')).toBe(403);
    expect(await status('null')).toBe(403);
    expect(await status(base)).toBe(101);
  });
  it('Abmelden beendet auch die offene Verbindung', async () => {
    const a = mk(), b = mk(); await a.register('ws2@ordo.test', PW, 'A'); await b.login('ws2@ordo.test', PW);
    const closed = new Promise<string>((res) => { b.connect((e) => { if (e.type === 'hello') void a.sessions().then((s) => a.endSession(s.find((x) => !x.current)!.id)); if (e.type === 'closed') res('zu'); }); });
    expect(await closed).toBe('zu');
    await expect(b.listSpaces()).rejects.toMatchObject({ status: 401 });
  });
});

describe('Protokoll und Antworten', () => {
  it('im Protokoll stehen weder Token noch E-Mail noch Adressen', async () => {
    const a = mk(); await a.register('protokoll@ordo.test', PW, 'A');
    await fetch(base + '/api/gibtsnicht?token=' + a.token); await fetch(base + '/geheim-' + a.token); await fetch(base + '/api/spaces?email=protokoll@ordo.test', { headers: bearer(a) });
    await post('/api/auth/login', { email: 'protokoll@ordo.test', authKey: key() });
    const all = logs.filter((l) => !l.includes('listening')).join('\n'); expect(all.length).toBeGreaterThan(100);
    expect(all).not.toContain(a.token!); expect(all).not.toContain('protokoll@ordo.test'); expect(all).not.toContain('127.0.0.1');
  });
  it('strenge Schutz-Kopfzeilen auf jeder Antwort', async () => {
    for (const path of ['/api/health', '/gibtsnicht', '/api/spaces']) {
      const h = (await fetch(base + path)).headers, p = h.get('content-security-policy') ?? '';
      for (const x of ["default-src 'none'", "script-src 'self' 'wasm-unsafe-eval'", "style-src 'self'", "frame-ancestors 'none'", "base-uri 'none'"]) expect(p).toContain(x);
      expect(p).not.toContain('unsafe-inline'); expect(p).not.toContain("'unsafe-eval'");
      expect(h.get('strict-transport-security')).toContain('max-age='); expect(h.get('cross-origin-opener-policy')).toBe('same-origin'); expect(h.get('cross-origin-resource-policy')).toBe('same-origin');
    }
  });
});

describe('Zugang ohne Sitzung', () => {
  it('verschlüsselt geschriebene Adressen umgehen die Anmeldung nicht', async () => {
    const a = mk(); await a.register('umweg@ordo.test', PW, 'A');
    for (const p of ['/%61pi/spaces', '/%61pi/me', '/a%70i/account/kdf', '/%61pi/config']) expect((await fetch(base + p)).status, p).toBe(401);
    expect((await post('/%61pi/users/key', { email: 'umweg@ordo.test' })).status).toBe(401);
  });
  it('Unbekannte können keine großen Daten abladen', async () => {
    const big = { email: 'a@b.de', authKey: 'A'.repeat(300_000) };
    expect((await post('/api/auth/login', big)).status).toBe(413);
    expect((await post('/api/spaces/aaaaaaaaaaaa/items', { x: 'A'.repeat(3_000_000) })).status).toBe(401);
  });
});

describe('Raten von Passwörtern', () => {
  const from = (ip: string) => ({ 'x-forwarded-for': ip });
  const guess = (email: string, ip: string) => post('/api/auth/login', { email, authKey: key() }, from(ip)).then((r) => r.status);
  it('Fremde können ein Konto nicht aussperren', async () => {
    await mk().register('opfer@ordo.test', PW, 'O');
    for (let i = 0; i < 10; i++) expect(await guess('opfer@ordo.test', '203.0.113.7')).toBe(401);
    expect(await guess('opfer@ordo.test', '203.0.113.7')).toBe(429);
    await mk().login('opfer@ordo.test', PW); // andere Herkunft
  });
  it('die Bremse überlebt einen Neustart und wächst', async () => {
    const r = await post('/api/auth/login', { email: 'opfer@ordo.test', authKey: key() }, from('203.0.113.7'));
    expect(Number(r.headers.get('retry-after'))).toBeGreaterThan(0);
    const two = await serve(db, { trustProxy: 'loopback', now: () => Date.now() + clock });
    expect((await post('/api/auth/login', { email: 'opfer@ordo.test', authKey: key() }, from('203.0.113.7'), two.base)).status).toBe(429);
    await two.app.close();
    clock += 31_000; expect(await guess('opfer@ordo.test', '203.0.113.7')).toBe(401);
    clock += 31_000; expect(await guess('opfer@ordo.test', '203.0.113.7')).toBe(429); // jetzt eine Minute
    clock += 31_000; expect(await guess('opfer@ordo.test', '203.0.113.7')).toBe(401);
  });
  it('viele gleichzeitige Versuche kommen nicht an der Bremse vorbei', async () => {
    await mk().register('gleichzeitig@ordo.test', PW, 'G');
    const s = await Promise.all(Array.from({ length: 40 }, () => guess('gleichzeitig@ordo.test', '203.0.113.8')));
    expect(s.filter((x) => x === 401).length).toBeLessThanOrEqual(12);
  });
  it('ein Passwort bei vielen Konten probieren wird je Herkunft gebremst', async () => {
    const s: number[] = []; for (let i = 0; i < 55; i++) s.push(await guess(`viele${i}@ordo.test`, '203.0.113.9'));
    expect(s.at(-1)).toBe(429);
  }, 30_000);
  it('raten viele Rechner zugleich, kommt ein bekanntes Gerät trotzdem hinein', async () => {
    const login = async (ip: string) => { const { kdf } = await (await post('/api/auth/prelogin', { email: 'botnetz@ordo.test' })).json() as { kdf: C.Kdf }; return (await post('/api/auth/login', { email: 'botnetz@ordo.test', authKey: (await C.deriveFromPassword(PW, kdf)).authKey }, from(ip))).status; };
    await mk().register('botnetz@ordo.test', PW, 'B');
    expect(await login('198.51.100.1')).toBe(200);
    for (let i = 0; i < 100; i++) await guess('botnetz@ordo.test', `10.${i}.1.1`);
    expect(await guess('botnetz@ordo.test', '10.200.1.1')).toBe(429);
    expect(await login('198.51.100.1')).toBe(200);
  }, 40_000);
  it('ohne Proxy-Einstellung lässt sich die Herkunft nicht fälschen', async () => {
    const d = await openPglite(), x = await serve(d);
    const s: number[] = []; for (let i = 0; i < 12; i++) s.push((await post('/api/auth/login', { email: 'x@ordo.test', authKey: key() }, from(`10.0.0.${i}`), x.base)).status);
    expect(s.at(-1)).toBe(429);
    await x.app.close(); await d.close();
  });
  it('Registrieren ist begrenzt', async () => {
    const d = await openPglite(), x = await serve(d, { limits: { registerPerHour: 2 } });
    await mk('T', x.base).register('r1@ordo.test', PW, 'A'); await mk('T', x.base).register('r2@ordo.test', PW, 'A');
    await expect(mk('T', x.base).register('r3@ordo.test', PW, 'A')).rejects.toMatchObject({ status: 429 });
    await x.app.close(); await d.close();
  });
});

describe('Ausspähen von Konten', () => {
  it('das Schein-Salz sieht aus wie ein echtes', async () => {
    await mk().register('echt@ordo.test', PW, 'E');
    const kdf = async (email: string) => (await (await post('/api/auth/prelogin', { email })).json() as { kdf: C.Kdf }).kdf;
    const real = await kdf('echt@ordo.test'), fake = await kdf('niemand@ordo.test');
    expect(fake.salt.length).toBe(real.salt.length); expect(fake.salt.endsWith('==')).toBe(real.salt.endsWith('=='));
    expect(C.unb64(fake.salt)).toHaveLength(16); expect(Object.keys(fake)).toEqual(Object.keys(real));
  });
  it('unbekannte E-Mail braucht so lange wie ein falsches Passwort', async () => {
    const time = async (path: string, body: object) => { const t: number[] = []; for (let i = 0; i < 7; i++) { const s = performance.now(); await post(path, body); t.push(performance.now() - s); } return t.sort((a, b) => a - b)[3]!; };
    for (const [path, k] of [['/api/auth/login', 'authKey'], ['/api/auth/recover/start', 'recAuthKey']] as const) {
      const real = await time(path, { email: 'echt@ordo.test', [k]: key() }), none = await time(path, { email: 'niemand2@ordo.test', [k]: key() });
      expect(none / real).toBeGreaterThan(0.5);
    }
  });
});

describe('Passwort-Regeln', () => {
  it('lehnt Triviales ab, ohne Sonderzeichen zu verlangen', () => {
    for (const p of ['1234567890', 'passwort123', 'Passwort2026!', 'qwertzuiop', 'aaaaaaaaaaaa', 'abcabcabcabc', 'Sommer2026!', 'P@ssw0rt123', '0987654321', 'hallohallo1', 'abcdefghij', 'schalke1904']) expect(C.passwordProblem(p), p).toBe('password_too_easy');
    for (const p of [PW, 'zweites-passwort-1', 'neues-passwort-123', 'kaffee tasse regen dach', 'xK9#mQ2$vL7p', 'blauerelefanttanzt', 'Tz7rkw0qbn']) expect(C.passwordProblem(p), p).toBeNull();
    expect(C.passwordProblem('kurz')).toBe('password_too_short');
    expect(C.passwordProblem('claudia1984!', ['claudia@firma.de', 'Claudia'])).toBe('password_too_easy');
  });
  it('gilt beim Registrieren', async () => { await expect(mk().register('leicht@ordo.test', '1234567890', 'L')).rejects.toMatchObject({ code: 'password_too_easy' }); });
});

describe('Konto und Geräte', () => {
  it('Passwortwechsel erneuert das Token dieses Geräts und beendet alle anderen', async () => {
    const a = mk('Laptop'), b = mk('Handy'); await a.register('wechsel@ordo.test', PW, 'W'); await b.login('wechsel@ordo.test', PW);
    const old = a.token!; await a.changePassword(PW, 'zweites-passwort-1');
    expect(a.token).not.toBe(old);
    expect((await fetch(base + '/api/spaces', { headers: { authorization: 'Bearer ' + old } })).status).toBe(401);
    await a.listSpaces(); await expect(b.listSpaces()).rejects.toMatchObject({ status: 401 });
  });
  it('mit gestohlener Sitzung lässt sich das Passwort nicht durchprobieren', async () => {
    const a = mk(); await a.register('gestohlen@ordo.test', PW, 'G');
    const s: number[] = []; for (let i = 0; i < 11; i++) s.push((await post('/api/account/password', { oldAuthKey: key(), authKey: key(), kdf: C.newKdf(FAST), encDataKey: key() }, bearer(a))).status);
    expect(s.at(-1)).toBe(429);
  });
  it('Geräteliste zeigt Geräte, aber kein Geheimnis', async () => {
    const a = mk('Laptop'), b = mk('Handy'); await a.register('geraete@ordo.test', PW, 'G'); await b.login('geraete@ordo.test', PW);
    const l = await a.sessions(); expect(l.map((s) => s.device).sort()).toEqual(['Handy', 'Laptop']); expect(l.find((s) => s.current)?.device).toBe('Laptop');
    expect(JSON.stringify(l)).not.toContain(a.token!);
    const c = mk(); await c.register('geraete2@ordo.test', PW, 'X');
    await expect(c.endSession(l[0]!.id)).rejects.toMatchObject({ status: 404 }); // nicht die Sitzungen anderer
  });
  it('Konto löschen: nur mit Passwort, danach ist alles weg; geteilte Flächen erst nach Bestätigung', async () => {
    const a = mk(), b = mk(); await a.register('weg@ordo.test', PW, 'W'); await b.register('bleibt@ordo.test', PW, 'B');
    const t = await a.createTeamSpace('Team'); await a.invite(t.id, 'bleibt@ordo.test', 'editor'); await b.acceptInvite(t.id);
    const id = a.userId!;
    await expect(a.deleteAccount('falsches-passwort-9')).rejects.toMatchObject({ status: 401 });
    await expect(a.deleteAccount(PW)).rejects.toMatchObject({ code: 'owns_shared_spaces' });
    await a.deleteAccount(PW, { deleteShared: true });
    for (const [q, p] of [['SELECT 1 FROM users WHERE id=$1', id], ['SELECT 1 FROM sessions WHERE user_id=$1', id], ['SELECT 1 FROM spaces WHERE owner_id=$1', id], ['SELECT 1 FROM members WHERE user_id=$1', id]] as const) expect(await db.query(q, [p])).toHaveLength(0);
    expect((await b.listSpaces()).map((s) => s.kind)).toEqual(['personal']);
    await expect(mk().login('weg@ordo.test', PW)).rejects.toMatchObject({ status: 401 });
  });
  it('gleichzeitiges Registrieren derselben E-Mail: genau eines klappt, das andere bekommt eine klare Antwort', async () => {
    const r = await Promise.allSettled([1, 2, 3].map(() => mk().register('rennen@ordo.test', PW, 'R')));
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    for (const x of r) if (x.status === 'rejected') expect(x.reason).toMatchObject({ status: 409, code: 'email_taken' });
  });
});

describe('Mengen', () => {
  it('mehr als 5000 Objekte kommen vollständig an', async () => {
    const a = mk(); await a.register('viel@ordo.test', PW, 'V'); const sp = await a.personalSpace();
    for (let i = 0; i < 11; i++) await a.push(sp.id, Array.from({ length: 500 }, (_, n) => ({ id: `objekt-${i}-${n}`.padEnd(12, '_'), baseVersion: 0, data: n })));
    const b = mk(); await b.login('viel@ordo.test', PW); const s = new SpaceSync<number>(b, sp.id); await s.pull();
    expect(s.items.size).toBe(5500); expect(s.version).toBe(5500);
  }, 60_000);
  it('eine Ladung über 4 MB wird aufgeteilt', async () => {
    const a = mk(); await a.register('gross@ordo.test', PW, 'V'); const sp = await a.personalSpace();
    const r = await a.push(sp.id, Array.from({ length: 60 }, (_, n) => ({ id: `gross-000-${n}`, baseVersion: 0, data: 'x'.repeat(100_000) })));
    expect(r.accepted).toHaveLength(60); expect((await a.pull(sp.id)).items).toHaveLength(60);
  }, 30_000);
  it('Obergrenzen für Flächen, Objekte und Speicher; Löschen geht trotzdem', async () => {
    const d = await openPglite(), x = await serve(d, { limits: { spaces: 2, itemsPerSpace: 3, bytesPerUser: 5000 } }), a = mk('T', x.base);
    await a.register('grenze@ordo.test', PW, 'G'); const sp = await a.personalSpace();
    await a.createTeamSpace('eins'); await expect(a.createTeamSpace('zwei')).rejects.toMatchObject({ code: 'quota_spaces' });
    const p = await a.push(sp.id, [1, 2, 3].map((n) => ({ id: 'grenze-000' + n, baseVersion: 0, data: n })));
    await expect(a.push(sp.id, [{ id: 'grenze-0004', baseVersion: 0, data: 4 }])).rejects.toMatchObject({ code: 'quota_storage' });
    await expect(a.push(sp.id, [{ id: 'grenze-0001', baseVersion: 1, data: 'x'.repeat(6000) }])).rejects.toMatchObject({ code: 'quota_storage' });
    expect((await a.pull(sp.id)).items).toHaveLength(3);                                    // nichts halb geschrieben
    expect((await a.push(sp.id, [{ id: 'grenze-0002', baseVersion: p.accepted[1]!.version, deleted: true }])).accepted).toHaveLength(1);
    await x.app.close(); await d.close();
  });
});
