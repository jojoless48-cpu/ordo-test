/* Anrufe ohne Browser: Schlüssel, versiegelte Signale, Sicherheitscode, Tischstand, Relais-Server, Klingeln über den Client. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../server/src/app.js';
import { openPglite, type Db } from '../server/src/db.js';
import { OrdoClient } from '../client/src/client.js';
import { Sealer, commitOf, decodeSecret, encodeSecret, exportIdentity, fingerprintOf, importIdentity, newIdentity, random, roomKeys, safetyCode, toUrl, type Half, type Identity, type RoomKeys } from '../client/src/call-crypto.js';
import { LIMITS, TableState, cleanName, type Entry } from '../client/src/call-state.js';
import { FLOOR, loudness, side } from '../web/src/call/klang.js';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('Schlüssel und Signale', () => {
  it('Link enthält Raumschlüssel und Gastgeber; Raum-ID, Nachweis und Signal-Schlüssel sind getrennt', async () => {
    const key = random(32), me = await newIdentity(), text = encodeSecret({ key, host: me.id });
    expect(text).toMatch(/^[\w-]{64}$/); expect(decodeSecret(text)).toEqual({ key, host: me.id });
    for (const bad of ['', 'abc', text + 'A', text.slice(1), text.slice(0, 63) + '!']) expect(decodeSecret(bad)).toBeNull();
    const k = await roomKeys(key), parts = [toUrl(key), k.room, k.proof, toUrl(k.mix)];
    expect(new Set(parts).size).toBe(4); expect(k.proof).not.toContain(k.room); expect(await roomKeys(key)).toEqual(k);
    const other = key.slice(); other[0]! ^= 1; expect((await roomKeys(other)).room).not.toBe(k.room);
    const again = await importIdentity(await exportIdentity(me)); expect([again.id, again.pub]).toEqual([me.id, me.pub]);
  });
  it('verwirft veränderte, wiederholte, alte, umadressierte und fremde Signale', async () => {
    const k = await roomKeys(random(32)), [a, b, x] = await Promise.all([newIdentity(), newIdentity(), newIdentity()]) as [Identity, Identity, Identity];
    let t = 1_000_000; const clock = () => t, A = new Sealer(k, a, clock), B = new Sealer(k, b, clock), X = new Sealer(k, x, clock);
    const ct = await A.seal(b, { k: 'sdp', d: 'v=0' }); expect(ct).not.toContain('sdp'); expect(await B.open(a, ct)).toEqual({ k: 'sdp', d: 'v=0' });
    await expect(B.open(a, ct)).rejects.toMatchObject({ code: 'replay' });
    const c2 = await A.seal(b, 1), i = 30; await expect(B.open(a, c2.slice(0, i) + (c2[i] === 'A' ? 'B' : 'A') + c2.slice(i + 1))).rejects.toMatchObject({ code: 'broken' });
    await expect(B.open(x, c2)).rejects.toMatchObject({ code: 'broken' });              // falscher Absender
    await expect(X.open(a, c2)).rejects.toMatchObject({ code: 'broken' });              // an jemand anderen, auch wenn der den Link kennt
    await expect(A.open(b, c2)).rejects.toMatchObject({ code: 'broken' });              // zurückgespiegelt
    await expect(new Sealer(k, b, clock).open({ id: x.id, pub: a.pub }, c2)).rejects.toMatchObject({ code: 'identity' }); // Schlüssel passt nicht zur Kennung
    const other: RoomKeys = { ...k, room: 'x'.repeat(22) }; await expect(new Sealer(other, b, clock).open(a, c2)).rejects.toMatchObject({ code: 'broken' });
    await expect(new Sealer({ ...k, mix: random(32) }, b, clock).open(a, c2)).rejects.toMatchObject({ code: 'broken' }); // ohne Raumschlüssel nützt auch der richtige Platz nichts
    t += 91_000; await expect(B.open(a, c2)).rejects.toMatchObject({ code: 'stale' });
    await expect(A.seal(b, 'x'.repeat(70_000))).rejects.toMatchObject({ code: 'size' });
  });
  it('Sicherheitscode: gleich auf beiden Seiten, anders bei jedem Eingriff, ohne bevorzugte Ziffern', async () => {
    const h = (id: string): Half => ({ id, fp: 'sha-256 AA:' + id, nonce: toUrl(random(16)) }), a = h('a'), b = h('b');
    const c = await safetyCode('raum', a, b); expect(c).toMatch(/^\d{4} \d{4}$/); expect(await safetyCode('raum', b, a)).toBe(c);
    for (const v of [{ ...b, fp: 'sha-256 BB' }, { ...b, nonce: 'x' }, { ...b, id: 'c' }]) { expect(await safetyCode('raum', a, v)).not.toBe(c); expect(await commitOf(v)).not.toBe(await commitOf(b)); }
    const n = Array<number>(10).fill(0); for (let i = 0; i < 2500; i++) for (const d of (await safetyCode('r' + i, a, b)).replace(' ', '')) n[Number(d)]!++;
    const chi = n.reduce((s, x) => s + (x - 2000) ** 2 / 2000, 0); expect(chi).toBeLessThan(33.7); // 9 Freiheitsgrade, p ≈ 0,0001
    expect(fingerprintOf('a=fingerprint:sha-256 AB:CD\r\nm=audio\r\na=fingerprint:sha-256 ab:cd\r\n')).toBe('sha-256 AB:CD');
    expect(fingerprintOf('a=fingerprint:sha-256 AB:CD\r\na=fingerprint:sha-256 EE:FF\r\n')).toBeNull(); expect(fingerprintOf('v=0')).toBeNull(); expect(fingerprintOf('a=fingerprint:sha-1 AB:CD\r\n')).toBeNull();
  });
});

describe('Tischstand', () => {
  const ids = ['anna-00', 'ben-000', 'cem-000'];
  it('kommt bei jeder Reihenfolge und bei Doppelten zum selben Stand; Neue bekommen alles', () => {
    const s = ids.map((i) => new TableState(i)), sent: [string, Entry][] = []; const put = (n: number, k: string, v: unknown) => { const e = s[n]!.set(k, v); if (e) sent.push([ids[n]!, e]); };
    put(0, 'k/karte1', { art: 'liste', by: ids[0], paper: 'butter' }); put(0, 'k/karte1/t', 'A'); put(1, 'k/karte1', { art: 'liste', by: ids[1], paper: 'rose' }); put(1, 'k/karte1/t', 'B'); put(2, 'k/karte1/t', 'C'); put(2, 'k/karte1/i/punkt1', { t: 'x', done: false, o: 1 }); put(1, 'n/knoten1', { art: 'frage', t: 'Wann?', name: 'Ben', at: 5 });
    s.forEach((t, i) => { const o = [...sent, ...sent].sort((a, b) => ((JSON.stringify(a).length * (i + 3)) % 7) - ((JSON.stringify(b).length * (i + 3)) % 7)); for (const [from, e] of o) t.merge(from, [e]); });
    const view = (t: TableState) => JSON.stringify([t.cards(), t.knots()]); expect(view(s[1]!)).toBe(view(s[0]!)); expect(view(s[2]!)).toBe(view(s[0]!)); expect(s[0]!.card('karte1')!.text).toBe('B'); // höchster Zähler
    const fresh = new TableState('neu-0000'); for (const p of s[0]!.snapshot(200)) fresh.merge(ids[0]!, p); expect(view(fresh)).toBe(view(s[0]!));
    expect(fresh.set('k/karte1/t', 'D')![2]).toBeGreaterThan(sent.find(([, e]) => e[1] === 'B')![1][2]); // spätere Änderung gewinnt auch als Neue
  });
  it('Platz und Zustand ändert nur die Person selbst; Unsinn und Übergroßes wird verworfen oder gekürzt', () => {
    const t = new TableState(ids[0]!), m = (k: unknown, v: unknown, c: unknown = 1, by: unknown = ids[1]) => t.merge(ids[1]!, [[k, v, c, by]]).length;
    expect(m('d/' + ids[2], { mic: true })).toBe(0); expect(m('s/' + ids[0], [1])).toBe(0); expect(m('s/' + ids[1], [99])).toBe(1); expect(t.seat(ids[1]!)).toBe(7); expect(m('d/' + ids[1], { mic: true, hand: 'x' })).toBe(1); expect(t.presence(ids[1]!)).toMatchObject({ mic: true, hand: 0, away: false });
    for (const [k, v, c, by] of [['__proto__', 1], ['k/x', {}], ['k/karte1', { art: 'skript' }], ['k/karte1/t', 5], ['k/karte1/x', [NaN, 1, 1]], ['k/karte1/t', 'x', 0], ['k/karte1/t', 'x', 1.5], ['k/karte1/t', 'x', LIMITS.jump * 2], ['k/karte1/t', 'x', 1, 7], [5, 5]] as unknown[][]) expect(m(k, v, c ?? 1, by ?? ids[1])).toBe(0);
    expect(t.merge(ids[1]!, 'quatsch')).toEqual([]); m('k/karte1', { art: 'notiz', paper: 'url(x)' }); m('k/karte1/t', 'a\u202Eb\u0000' + 'x'.repeat(9000)); expect(t.card('karte1')!.paper).toBe('weiss'); expect(t.card('karte1')!.text.startsWith('abx')).toBe(true); expect(t.card('karte1')!.text).toHaveLength(LIMITS.text);
    for (let i = 0; i < 60; i++) m('k/karte-' + i, { art: 'notiz' }); expect(t.cards()).toHaveLength(LIMITS.cards); for (let i = 0; i < 200; i++) m('n/knoten-' + i, { art: 'frage', t: '', at: i }); expect(t.knots()).toHaveLength(LIMITS.knots);
    expect(cleanName('  Mia\n \u202E Moor')).toBe('Mia Moor'); expect(cleanName('x'.repeat(90))).toHaveLength(LIMITS.name);
  });
  it('Knoten: niemand knüpft unter fremdem Namen, Urheber und Zeit bleiben beim Ändern', () => {
    const here = new Set([ids[0]!, ids[1]!, ids[2]!]), names: Record<string, string> = { [ids[0]!]: 'Anna', [ids[1]!]: 'Ben', [ids[2]!]: 'Cem' };
    const t = new TableState(ids[0]!, { here: (i) => here.has(i), name: (i) => names[i] }), k = (by: string, name: string, t = 'x', at = 5) => ({ art: 'aufgabe', t, by, name, at });
    expect(t.merge(ids[2]!, [['n/knoten-a', k(ids[1]!, 'Ben'), 1, ids[2]]])).toEqual([]); // Cem gibt sich als Ben aus, Ben sitzt am Tisch
    expect(t.merge(ids[2]!, [['n/knoten-b', k(ids[0]!, 'Anna'), 1, ids[2]]])).toEqual([]); // und nicht als ich
    expect(t.merge(ids[2]!, [['n/knoten-c', k(ids[2]!, 'Chefin'), 1, ids[2]]])).toHaveLength(1); expect(t.knots()[0]).toMatchObject({ by: ids[2], name: 'Cem' }); // eigener Knoten, aber Name vom Gastgeber
    t.merge(ids[1]!, [['n/knoten-d', k(ids[1]!, 'Ben', 'Plan', 9), 1, ids[1]]]);
    t.merge(ids[2]!, [['n/knoten-d', k(ids[2]!, 'Cem', 'Mein Plan', 1), 2, ids[2]]]); expect(t.knots().find((n) => n.id === 'knoten-d')).toMatchObject({ by: ids[1], name: 'Ben', at: 9, t: 'Mein Plan' }); // Text darf jeder ändern
    t.merge(ids[2]!, [['n/knoten-d', null, 3, ids[2]]]); t.merge(ids[2]!, [['n/knoten-d', k(ids[2]!, 'Cem', 'Plan', 1), 4, ids[2]]]); expect(t.knots().find((n) => n.id === 'knoten-d')).toMatchObject({ by: ids[1], at: 9 }); // gelöst und wieder geknüpft
    here.delete(ids[1]!); expect(t.merge(ids[2]!, [['n/knoten-e', k(ids[1]!, 'Ben'), 5, ids[1]]])).toHaveLength(1); // wer gegangen ist, kommt nur weitergereicht an
    expect(t.set('n/knoten-f', k(ids[1]!, 'Ben'))).toBeNull(); expect(t.set('n/knoten-g', { art: 'frage', t: '', name: 'egal', at: 1 })![1]).toMatchObject({ by: ids[0], name: 'Anna' });
  });
  it('Meldungen in der Reihenfolge, in der die Hände hochgingen', () => {
    const t = new TableState(ids[0]!), p = { mic: true, cam: true, away: false, whisper: false, screen: false, writes: '' }; t.set('d/' + ids[0], { ...p, hand: 30 }); t.merge(ids[1]!, [['d/' + ids[1], { ...p, hand: 10 }, 1, ids[1]]]); t.merge(ids[2]!, [['d/' + ids[2], { ...p, hand: 20 }, 1, ids[2]]]);
    expect(t.hands(ids)).toEqual([ids[1], ids[2], ids[0]]); t.forget(ids[1]!); expect(t.hands(ids)).toEqual([ids[2], ids[0]]);
  });
  it('Nähe: näher ist lauter, aber niemand wird unhörbar', () => {
    let last = 2; for (let d = 0; d <= 2.4; d += 0.1) { const v = loudness(d, 4); expect(v).toBeLessThanOrEqual(last); expect(v).toBeGreaterThanOrEqual(FLOOR); last = v; }
    expect(loudness(0.6, 4)).toBeGreaterThan(loudness(2, 4) * 1.8); expect(loudness(2, 2)).toBeGreaterThan(0.8); expect(Math.abs(side(9))).toBeLessThanOrEqual(0.6);
  });
});

/* ---------- Server ---------- */
let app: FastifyInstance, db: Db, base: string;
const FAST = { m: 8192, t: 1, p: 1 }, PW = 'richtig-langes-passwort';
const mk = () => new OrdoClient(base, { kdf: FAST, WebSocket: WebSocket as never });
beforeAll(async () => {
  db = await openPglite();
  app = await buildApp({ db, serverSecret: 'test-secret-test-secret-test-secret', ice: { stun: ['stun:stun.ordo.test:3478'], turn: ['turn:turn.ordo.test:3478?transport=udp'], turnSecret: 'turn-geheim' } });
  await app.listen({ port: 0, host: '127.0.0.1' });
  const a = app.server.address(); base = `http://127.0.0.1:${typeof a === 'object' && a ? a.port : 0}`;
}, 60_000);
afterAll(async () => { await app.close(); await db.close(); });

interface Line { ws: WebSocket; got: any[]; say(m: unknown): void; last(t: string): any; me: Identity }
async function line(k: RoomKeys, me: Identity, token?: string, seat = toUrl(random(32)), change: object = {}): Promise<Line> {
  const ws = new WebSocket(base.replace('http', 'ws') + '/tisch/ws'), got: any[] = []; ws.on('message', (d) => got.push(JSON.parse(String(d)))); ws.on('error', () => {});
  await new Promise((r, x) => { ws.on('open', r); ws.on('close', x); }).catch(() => {});
  const say = (m: unknown) => ws.send(JSON.stringify(m)); say({ t: token === undefined ? 'join' : 'open', room: k.room, proof: k.proof, id: me.id, pub: me.pub, seat, ...(token === undefined ? {} : { token }), ...change });
  for (let i = 0; i < 100 && !got.length; i++) await wait(10); await wait(30);
  return { ws, got, say, me, last: (t) => got.filter((x) => x.t === t).at(-1) };
}

describe('Relais für Anrufe', () => {
  it('öffnen nur mit Konto, beitreten nur mit Nachweis; Wartende erreichen nur den Gastgeber; TURN erst am Tisch', async () => {
    const c = mk(); await c.register('raum@ordo.test', PW, 'R'); const k = await roomKeys(random(32)), h = await newIdentity(), [g1, g2, g3] = await Promise.all([newIdentity(), newIdentity(), newIdentity()]) as [Identity, Identity, Identity];
    expect((await line(k, g1)).last('err').code).toBe('no_room');
    expect((await line(k, h, 'falsch')).last('err').code).toBe('no_session');
    const H = await line(k, h, c.token!); expect(H.last('ok').role).toBe('host'); expect(H.last('ice').servers).toHaveLength(2);
    expect((await line(k, g1, undefined, undefined, { proof: toUrl(random(32)) })).last('err').code).toBe('bad_proof');
    expect((await line(k, h, c.token!)).last('err').code).toBe('bad_proof');                        // Platz des Gastgebers ohne sein Platzgeheimnis
    const seat = toUrl(random(32)), A = await line(k, g1, undefined, seat), B = await line(k, g2), ct = 'x'.repeat(60);
    expect(A.last('ok').role).toBe('waiting'); expect(A.last('ice')).toBeUndefined(); expect(A.last('here').here).toEqual([{ id: h.id, pub: h.pub }]); expect(A.last('here').waiting).toBeUndefined();
    A.say({ t: 'ice' }); A.say({ t: 'msg', to: g2.id, ct }); A.say({ t: 'admit', id: g1.id }); A.say({ t: 'remove', id: g2.id }); A.say({ t: 'msg', to: h.id, ct }); await wait(80);
    expect(B.last('msg')).toBeUndefined(); expect(A.last('ice')).toBeUndefined(); expect(A.last('here').role).toBe('waiting'); expect(H.last('msg')).toEqual({ t: 'msg', from: g1.id, ct });
    H.say({ t: 'admit', id: g1.id }); await wait(80); expect(A.last('here').role).toBe('seated');
    const [exp, user] = A.last('ice').servers[1].username.split(':'); expect(Number(exp)).toBeGreaterThan(Date.now() / 1000); expect(user).toMatch(/^t[0-9a-f]{16}$/); expect(user).not.toContain(c.userId!);
    A.say({ t: 'msg', to: g2.id, ct }); B.say({ t: 'msg', to: g1.id, ct }); await wait(80); expect(B.last('msg')).toBeUndefined(); expect(A.last('msg')).toBeUndefined(); // am Tisch ↔ wartend: nichts
    const A2 = await line(k, g1, undefined, seat); expect(A2.last('ok').role).toBe('seated'); expect(A.last('err').code).toBe('replaced');  // derselbe Platz kommt zurück
    expect((await line(k, g1)).last('err').code).toBe('bad_proof');                                 // fremder Zugriff auf den Platz
    H.say({ t: 'remove', id: g2.id }); await wait(80); expect(B.last('err').code).toBe('removed'); void g3;
    H.say({ t: 'leave' }); A2.say({ t: 'leave' }); await wait(80); expect((await line(k, g3)).last('err').code).toBe('no_room');
  });
  it('höchstens sechs am Tisch, begrenzter Warteraum, zu große und kaputte Nachrichten', async () => {
    const c = mk(); await c.register('voll@ordo.test', PW, 'V'); const k = await roomKeys(random(32)), H = await line(k, await newIdentity(), c.token!), gs: Line[] = [];
    for (let i = 0; i < 6; i++) gs.push(await line(k, await newIdentity())); for (const g of gs) H.say({ t: 'admit', id: g.me.id }); await wait(120);
    expect(gs.filter((g) => g.last('here').role === 'seated')).toHaveLength(5); expect(H.last('err').code).toBe('table_full');
    for (let i = 0; i < 7; i++) await line(k, await newIdentity()); expect((await line(k, await newIdentity())).last('err').code).toBe('full');
    const g = gs[0]!, n = gs[1]!.got.length; g.ws.send('{kaputt'); g.say({ t: 'msg', to: gs[1]!.me.id, ct: '<script>' }); g.say({ t: 'open' }); g.say({ t: 'msg', to: gs[1]!.me.id }); await wait(80); expect(gs[1]!.got).toHaveLength(n);
    g.ws.send(JSON.stringify({ t: 'msg', to: gs[1]!.me.id, ct: 'x'.repeat(70_000) })); await wait(120); expect(g.ws.readyState).toBeGreaterThan(1);
    const f = gs[2]!, m0 = gs[3]!.got.length; for (let i = 0; i < 600; i++) f.say({ t: 'msg', to: gs[3]!.me.id, ct: 'y'.repeat(50) }); await wait(300); expect(gs[3]!.got.length - m0).toBeLessThan(400); // Bremse greift
  });
});

describe('Klingeln über den Client', () => {
  it('nur Mitglieder, verschlüsselt, manipulations- und wiederholungssicher', async () => {
    const a = mk(), b = mk(), x = mk(); await a.register('ca@ordo.test', PW, 'A'); await b.register('cb@ordo.test', PW, 'B'); await x.register('cx@ordo.test', PW, 'X');
    const space = (await a.createTeamSpace('ORDO Anruf')).id; await a.invite(space, 'cb@ordo.test', 'editor');
    const open = (c: OrdoClient, got: any[]) => new Promise<void>((res) => { c.connect((e) => { if (e.type === 'hello') res(); else if (e.type === 'signal') got.push(e); }); }), gb: any[] = [], gx: any[] = [];
    await Promise.all([open(a, []), open(b, gb), open(x, gx)]); const ring = { k: 'tisch', s: 'geheim', p: 'p', n: 'A' };
    await a.sendSignal(space, b.userId!, ring); await wait(200); expect(gb).toHaveLength(0);          // vor dem Erlauben klingelt nichts
    await b.acceptInvite(space); await a.sendSignal(space, b.userId!, ring); await wait(300);
    expect(gb).toHaveLength(1); expect(gb[0].from).toBe(a.userId); expect(JSON.stringify(gb[0])).not.toMatch(/tisch|geheim/); expect(await b.openSignal(gb[0])).toEqual(ring);
    await expect(b.openSignal(gb[0])).rejects.toMatchObject({ code: 'signal_replay' });
    await expect(b.openSignal({ ...gb[0], ct: gb[0].ct.slice(0, -8) + 'AAAAAAA=' })).rejects.toBeTruthy(); await expect(b.openSignal({ ...gb[0], from: x.userId! })).rejects.toBeTruthy();
    expect(gx).toHaveLength(0);
  }, 30_000);
});
