/* Etappe 4: Anruf-Signale. Nur zwischen Mitgliedern einer Fläche, Ende-zu-Ende verschlüsselt, nicht fälschbar, nicht wiederholbar. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../server/src/app.js';
import { openPglite, type Db } from '../server/src/db.js';
import { OrdoClient } from '../client/src/client.js';

let app: FastifyInstance, db: Db, base: string;
const FAST = { m: 8192, t: 1, p: 1 };
const mk = () => new OrdoClient(base, { kdf: FAST, WebSocket: WebSocket as never });
beforeAll(async () => {
  db = await openPglite();
  app = await buildApp({ db, serverSecret: 'test-secret-test-secret-test-secret', ice: { stun: ['stun:stun.ordo.test:3478'], turn: ['turn:turn.ordo.test:3478?transport=udp'], turnSecret: 'turn-geheim' } });
  await app.listen({ port: 0, host: '127.0.0.1' });
  const a = app.server.address(); base = `http://127.0.0.1:${typeof a === 'object' && a ? a.port : 0}`;
});
afterAll(async () => { await app.close(); await db.close(); });

const open = (c: OrdoClient, got: unknown[]) => new Promise<void>((res) => { c.connect((e) => { if (e.type === 'hello') res(); else if (e.type === 'signal') got.push(e); }); });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('Anruf-Signale', () => {
  it('nur Mitglieder, verschlüsselt, manipulations- und wiederholungssicher', async () => {
    const a = mk(), b = mk(), x = mk();
    await a.register('ca@ordo.test', 'richtig-langes-passwort', 'A'); await b.register('cb@ordo.test', 'richtig-langes-passwort', 'B'); await x.register('cx@ordo.test', 'richtig-langes-passwort', 'X');
    const space = (await a.createTeamSpace('Anruf')).id;
    await a.invite(space, 'cb@ordo.test', 'editor');
    const ga: any[] = [], gb: any[] = [], gx: any[] = [];
    await Promise.all([open(a, ga), open(b, gb), open(x, gx)]);
    await a.sendSignal(space, b.userId!, { k: 'ring', call: 'c1', video: true });
    await wait(300);
    expect(gb).toHaveLength(1);
    expect(gb[0].from).toBe(a.userId);
    expect(JSON.stringify(gb[0])).not.toContain('ring');                         // Server sieht keinen Inhalt
    expect(await b.openSignal(gb[0])).toEqual({ k: 'ring', call: 'c1', video: true });
    await expect(b.openSignal(gb[0])).rejects.toMatchObject({ code: 'signal_replay' });   // keine Wiederholung
    const bad = { ...gb[0], ct: gb[0].ct.slice(0, -4) + (gb[0].ct.endsWith('AAAA') ? 'BBBB' : 'AAAA') };
    await expect(b.openSignal(bad)).rejects.toBeTruthy();                       // keine Manipulation
    await expect(b.openSignal({ ...gb[0], from: x.userId! })).rejects.toBeTruthy(); // Absender nicht fälschbar
    // Außenstehender kann weder senden noch empfangen
    (x as any).spaces.set(space, (await (a as any).space(space)));             // selbst MIT gestohlenem Schlüssel …
    await x.sendSignal(space, b.userId!, { k: 'ring', call: 'c2', video: false });
    await wait(300);
    expect(gb).toHaveLength(1);                                                 // … leitet der Server nicht weiter
    expect(gx).toHaveLength(0);
  });
  it('liefert STUN und kurzlebigen TURN-Zugang (coturn-Verfahren)', async () => {
    const a = mk(); await a.register('ice@ordo.test', 'richtig-langes-passwort', 'I');
    const ice = await a.iceServers();
    expect(ice[0]).toEqual({ urls: ['stun:stun.ordo.test:3478'] });
    const [exp, user] = ice[1]!.username!.split(':');
    expect(user).toBe(a.userId);
    expect(Number(exp)).toBeGreaterThan(Date.now() / 1000);
    const { createHmac } = await import('node:crypto');
    expect(ice[1]!.credential).toBe(createHmac('sha1', 'turn-geheim').update(ice[1]!.username!).digest('base64'));
  });
});
