// Browser-Test der echten App: zwei Konten, Person einladen, Sicherheitsnummern, Videoanruf über die Oberfläche annehmen und auflegen
import { chromium } from '../../node_modules/playwright/index.mjs';
import { buildApp } from '../server/src/app.ts';
import { openPglite } from '../server/src/db.ts';

let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const db = await openPglite();
const app = await buildApp({ db, serverSecret: 'e2e-secret-e2e-secret-e2e-secret' });
await app.listen({ port: 0, host: '127.0.0.1' });
const U = 'http://127.0.0.1:' + app.server.address().port;
const b = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
const errs = [];
async function account(name, email) {
  const p = await (await b.newContext({ viewport: { width: 1280, height: 800 }, permissions: ['camera', 'microphone'] })).newPage();
  p.on('pageerror', (e) => errs.push(name + ' ' + e.message));
  await p.goto(U + '/'); await p.waitForSelector('#ogForm');
  await p.click('[data-og="register"]');
  await p.fill('[name=name]', name); await p.fill('[name=email]', email); await p.fill('[name=pw]', 'web-passwort-123');
  await p.click('.og-go'); await p.waitForSelector('#ogKey', { timeout: 20000 }); await p.check('#ogOk'); await p.click('#ogNext');
  await p.waitForSelector('[data-role="Geschäftsführung"]', { timeout: 15000 }); await p.click('[data-role="Geschäftsführung"]'); await p.click('#obGo'); await p.waitForTimeout(1200);
  if (await p.isVisible('#tourSkip')) await p.click('#tourSkip');
  await p.waitForTimeout(500);
  return p;
}
const A = await account('Anna', 'anna@ordo.test'), B = await account('Ben', 'ben@ordo.test');
await A.click('#meBtn'); await A.click('[data-ogm="people"]');
await A.waitForSelector('#ocInv');
ok(/Noch niemand/.test(await A.textContent('.oc-list')), 'Personen: anfangs leer, eigene Sicherheitsnummer sichtbar');
await A.fill('#ocInv [name=e]', 'niemand@ordo.test'); await A.click('#ocInv .og-go'); await A.waitForTimeout(800);
ok(/kein ORDO-Konto/.test(await A.textContent('#ocErr')), 'Unbekannte E-Mail: klare Meldung');
await A.fill('#ocInv [name=e]', 'ben@ordo.test'); await A.click('#ocInv .og-go');
await A.waitForFunction(() => /ben@ordo\.test/.test(document.querySelector('.oc-list')?.textContent ?? ''), null, { timeout: 10000 });
const fpBenSeenByAnna = (await A.textContent('.oc-list small')).replace('Sicherheitsnummer ', '').trim();
await B.click('#meBtn'); await B.click('[data-ogm="people"]'); await B.waitForSelector('#ocInv');
const benOwn = (await B.textContent('.oc-fp')).trim();
ok(fpBenSeenByAnna === benOwn && benOwn.length > 10, 'Sicherheitsnummer stimmt auf beiden Geräten überein');
ok(/anna@ordo\.test/.test(await B.textContent('.oc-list')), 'Eingeladene Person sieht die Einladende');
await B.click('#ocClose');
await A.click('.oc-list [data-v="1"]');
await B.waitForSelector('#ocYes', { timeout: 10000 }).then(() => ok(true, 'Eingehender Videoanruf erscheint'), () => ok(false, 'Eingehender Videoanruf erscheint'));
ok(/Anna|anna@ordo\.test/.test(await B.textContent('#ocR')), 'Anrufer wird genannt');
await B.click('#ocYes');
const live = (p) => p.waitForFunction(() => { const v = document.querySelector('#ocGrid video'); return v && v.videoWidth > 0 && /Verbunden/.test(document.querySelector('#ocInfo')?.textContent ?? ''); }, null, { timeout: 20000 }).then(() => true, () => false);
ok(await live(A) && await live(B), 'Beide sehen das Video des anderen, Status „Verbunden“');
await A.waitForTimeout(800);
const ca = await A.textContent('#ocCode'), cb = await B.textContent('#ocCode');
ok(/Sicherheitscode \d\d \d\d \d\d/.test(ca) && ca === cb, 'Gleicher Sicherheitscode angezeigt (' + ca + ')');
await A.screenshot({ path: '/tmp/e2e-call.png' });
await A.click('#ocMic'); ok(await A.evaluate(() => document.querySelector('#ocMic').getAttribute('aria-pressed') === 'true'), 'Mikro stumm schalten');
await B.click('#ocEnd');
ok(await A.waitForFunction(() => document.getElementById('ordoCall').hidden, null, { timeout: 8000 }).then(() => true, () => false) && await B.evaluate(() => document.getElementById('ordoCall').hidden), 'Auflegen schließt den Anruf auf beiden Seiten');
// Ablehnen
await A.click('#meBtn'); await A.click('[data-ogm="people"]'); await A.waitForSelector('.oc-list [data-v="0"]'); await A.click('.oc-list [data-v="0"]');
await B.waitForSelector('#ocNo', { timeout: 10000 }); await B.click('#ocNo');
ok(await A.waitForFunction(() => document.getElementById('ordoCall').hidden, null, { timeout: 8000 }).then(() => true, () => false), 'Ablehnen beendet den Anruf beim Anrufer');
console.log('ERRS', errs); console.log('FAILS', fails);
await b.close(); await app.close(); await db.close();
process.exit(fails ? 1 : 0);
