/* Die strenge Richtlinie im echten Browser: Argon2 (WebAssembly), Verschlüsselung und WebSocket laufen, fremde und eingebettete Skripte nicht */
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { build } from 'esbuild';
import { chromium, type Browser } from 'playwright';
import { buildApp } from '../server/src/app.js';
import { openPglite, type Db } from '../server/src/db.js';

const there = (() => { try { return existsSync(chromium.executablePath()); } catch { return false; } })();
let app: FastifyInstance, db: Db, dir: string, base: string, b: Browser, model: Server, port = 0;
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
beforeAll(async () => {
  if (!there) return;
  dir = mkdtempSync(join(tmpdir(), 'ordo-csp-'));
  const js = (await build({ stdin: { contents: "import { OrdoClient } from './client/src/client.ts'; window.OrdoClient = OrdoClient;", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'iife', target: 'es2022' })).outputFiles[0]!.text;
  writeFileSync(join(dir, 'app.js'), js); writeFileSync(join(dir, 'app.css'), 'body{color:rgb(1,2,3)}');
  writeFileSync(join(dir, 'index.html'), '<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="app.css"><script>window.boese=1</script><script src="app.js"></script>');
  db = await openPglite(); app = await buildApp({ db, serverSecret: 'test-secret-test-secret-test-secret', webRoot: dir });
  await app.listen({ port: 0, host: '127.0.0.1' }); const a = app.server.address(); base = `http://127.0.0.1:${typeof a === 'object' && a ? a.port : 0}`;
  model = createServer((_q, r) => { r.writeHead(200, { 'access-control-allow-origin': '*' }); r.end('modell'); }); await new Promise<void>((r) => model.listen(0, '127.0.0.1', r)); port = (model.address() as { port: number }).port;
  b = await chromium.launch();
});
afterAll(async () => { if (!there) return; await b.close(); model.close(); await app.close(); await db.close(); rmSync(dir, { recursive: true }); });

it.skipIf(!there)('Anmeldung mit vollem Argon2id, Abgleich und Echtzeit laufen; Eingeschleustes nicht', async () => {
  const p = await b.newPage(); await p.goto(base);
  const r = await p.evaluate(async (port) => {
    const W = window as any, c = new W.OrdoClient(location.origin); await c.register('csp@ordo.test', 'richtig-langes-passwort', 'C');
    const hello = await new Promise((res) => c.connect((e: { type: string }) => res(e.type)));
    const id = (await c.personalSpace()).id; await c.push(id, [{ id: 'notiz-0001', baseVersion: 0, data: 'da' }]);
    const el = document.createElement('div'); el.style.color = 'rgb(4,5,6)'; document.body.append(el);
    document.body.insertAdjacentHTML('beforeend', '<img src=x onerror="window.boese=2">'); await new Promise((r) => setTimeout(r, 200));
    let evil = ''; try { (0, eval)('1'); evil = 'eval'; } catch { /* gut */ }
    return { hello, data: (await c.pull(id)).items[0].data, css: getComputedStyle(document.body).color, cssom: getComputedStyle(el).color, boese: W.boese, evil,
      model: await fetch(`http://127.0.0.1:${port}/`).then((x) => x.text(), () => 'nein'), out: await fetch('https://example.com/').then(() => 'ja', () => 'nein'), oben: window.isSecureContext };
  }, port);
  expect(r).toEqual({ hello: 'hello', data: 'da', css: 'rgb(1, 2, 3)', cssom: 'rgb(4, 5, 6)', boese: undefined, evil: '', model: 'modell', out: 'nein', oben: true });
});
