// Browser-Test der Anrufe: zwei Personen, echte WebRTC-Verbindung mit Bild und Ton (Testkamera), Signale nur verschlüsselt über den Server
import { chromium } from '../../node_modules/playwright/index.mjs';
import { build } from 'esbuild';
import { buildApp } from '../server/src/app.ts';
import { openPglite } from '../server/src/db.ts';

let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const harness = (await build({ entryPoints: [new URL('./call-harness.ts', import.meta.url).pathname], bundle: true, write: false, format: 'iife', target: 'es2020' })).outputFiles[0].text;
const db = await openPglite();
const app = await buildApp({ db, serverSecret: 'e2e-secret-e2e-secret-e2e-secret' });
await app.listen({ port: 0, host: '127.0.0.1' });
const U = 'http://127.0.0.1:' + app.server.address().port;
const b = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
const errs = [], frames = [];
async function page(name) {
  const p = await (await b.newContext({ permissions: ['camera', 'microphone'] })).newPage();
  p.on('pageerror', (e) => errs.push(name + ' ' + e.message));
  p.on('websocket', (ws) => { ws.on('framesent', (f) => frames.push(String(f.payload))); ws.on('framereceived', (f) => frames.push(String(f.payload))); });
  await p.goto(U + '/api/health'); await p.addScriptTag({ content: harness });
  return p;
}
const A = await page('A'), B = await page('B');
const setup = (email) => `(async () => {
  const c = new H.OrdoClient(location.origin, { kdf: { m: 8192, t: 1, p: 1 } });
  await c.register('${email}', 'richtig-langes-passwort', '${email}');
  window.C = c; window.log = []; window.remote = null;
  window.R = new H.CallRouter(c, async (from, space, s) => {
    log.push('ring ' + s.video);
    const local = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
    window.CALL = R.add(new H.OrdoCall(c, space, local, { onTrack: (p, st) => { window.remote = st; }, onState: (p, st) => log.push(st) }, s.call));
    await CALL.init(); await CALL.accept(from);
  });
  await new Promise((res) => c.connect((e) => { if (e.type === 'hello') res(); R.route(e); }));
  return c.userId;
})()`;
const bId = await B.evaluate(setup('callb@ordo.test'));
await A.evaluate(setup('calla@ordo.test'));
await A.evaluate(async (bId) => {
  const sp = await C.createTeamSpace('Anruf-Test'); await C.invite(sp.id, 'callb@ordo.test', 'editor');
  const local = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
  window.CALL = R.add(new H.OrdoCall(C, sp.id, local, { onTrack: (p, st) => { window.remote = st; }, onState: (p, st) => log.push(st) }));
  await CALL.init(); await CALL.ring(bId, 'A');
}, bId);
const connected = (p) => p.waitForFunction(() => window.CALL && window.CALL.peersList().length === 1 && window.CALL.state(window.CALL.peersList()[0]) === 'connected', null, { timeout: 20000 }).then(() => true, () => false);
ok(await B.waitForFunction(() => log.includes('ring true'), null, { timeout: 10000 }).then(() => true, () => false), 'Anruf klingelt beim Gegenüber (mit Video)');
ok(await connected(A) && await connected(B), 'Verbindung steht auf beiden Seiten');
const media = (p) => p.waitForFunction(() => window.remote && window.remote.getVideoTracks().length === 1 && window.remote.getAudioTracks().length === 1, null, { timeout: 10000 }).then(() => true, () => false);
ok(await media(A) && await media(B), 'Bild und Ton kommen auf beiden Seiten an');
const fps = await B.evaluate(async () => { const v = document.createElement('video'); v.muted = true; v.srcObject = remote; document.body.append(v); await v.play(); await new Promise((r) => setTimeout(r, 1500)); return v.videoWidth; });
ok(fps > 0, 'Video läuft (Breite ' + fps + ' px)');
const codeA = await A.evaluate(() => CALL.safetyCode(CALL.peersList()[0])), codeB = await B.evaluate(() => CALL.safetyCode(CALL.peersList()[0]));
ok(!!codeA && codeA === codeB, 'Sicherheitscode auf beiden Seiten gleich (' + codeA + ')');
const all = frames.join('\n');
ok(frames.length > 4 && !/a=fingerprint|candidate|v=0|"desc"|"ring"/.test(all), 'Server sieht nur verschlüsselte Signale (' + frames.length + ' Nachrichten geprüft)');
await A.evaluate(() => CALL.hangup());
ok(await B.waitForFunction(() => log.includes('ended'), null, { timeout: 5000 }).then(() => true, () => false), 'Auflegen beendet den Anruf beim Gegenüber');
console.log('ERRS', errs); console.log('FAILS', fails);
await b.close(); await app.close(); await db.close();
process.exit(fails ? 1 : 0);
