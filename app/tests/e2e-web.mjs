// Ende-zu-Ende-Test der Web-App im Browser: Konto, Wiederherstellungsschlüssel, ORDO startet, Sync zwischen zwei Geräten
import { chromium } from '../../node_modules/playwright/index.mjs';
import { buildApp } from '../server/src/app.ts';
import { openPglite } from '../server/src/db.ts';

let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const db = await openPglite();
const app = await buildApp({ db, serverSecret: 'e2e-secret-e2e-secret-e2e-secret' });
await app.listen({ port: 0, host: '127.0.0.1' });
const U = 'http://127.0.0.1:' + app.server.address().port;
const b = await chromium.launch();
const errs = [];
const A = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); A.on('pageerror', (e) => errs.push('A ' + e.message));
await A.goto(U + '/');
await A.waitForSelector('#ogForm');
ok(/Anmelden/.test(await A.textContent('#ogT')), 'Anmeldemaske erscheint zuerst');
await A.click('[data-og="register"]');
await A.fill('[name=name]', 'Test Person'); await A.fill('[name=email]', 'web@ordo.test'); await A.fill('[name=pw]', 'web-passwort-123');
await A.click('.og-go');
await A.waitForSelector('#ogKey', { timeout: 20000 });
const rk = await A.textContent('#ogKey');
ok(/^([0-9A-Z]{4}-){12}[0-9A-Z]{4}$/.test(rk.trim()), 'Wiederherstellungsschlüssel wird angezeigt');
ok(await A.isDisabled('#ogNext'), 'Weiter erst nach Bestätigung');
await A.check('#ogOk'); await A.click('#ogNext');
await A.waitForSelector('[data-role="Geschäftsführung"]', { timeout: 15000 });
ok(true, 'ORDO-Oberfläche startet nach der Anmeldung');
await A.click('[data-role="Geschäftsführung"]'); await A.click('#obGo'); await A.waitForTimeout(1200);
if (await A.isVisible('#tourSkip')) await A.click('#tourSkip');
await A.waitForFunction(() => window.S && S.role && Array.isArray(S.items), null, { timeout: 10000 });
await A.waitForTimeout(800);
await A.evaluate(() => { placeNew({ id: uid(), type: 'sticky', color: 'sand', text: 'Geheime Notiz vom Laptop', created: Date.now() }, null, true); save(); });
await A.waitForTimeout(2500);
ok(/Synchronisiert/.test(await A.textContent('.og-status')), 'Status: synchronisiert');
const dump = JSON.stringify(await db.query('SELECT * FROM items'));
ok(dump.length > 1000 && !dump.includes('Geheime Notiz') && !dump.includes('Test Person'), 'Server speichert nur Verschlüsseltes');
// zweites Gerät
const B = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage(); B.on('pageerror', (e) => errs.push('B ' + e.message));
await B.goto(U + '/'); await B.waitForSelector('#ogForm');
await B.fill('[name=email]', 'web@ordo.test'); await B.fill('[name=pw]', 'falsch-falsch-1'); await B.click('.og-go');
await B.waitForTimeout(1500); ok(/stimmt nicht/.test(await B.textContent('#ogErr')), 'Falsches Passwort wird abgelehnt');
await B.fill('[name=pw]', 'web-passwort-123'); await B.click('.og-go');
await B.waitForFunction(() => window.S && S.items && S.items.some((i) => i.text === 'Geheime Notiz vom Laptop'), null, { timeout: 20000 }).then(() => ok(true, 'Zweites Gerät sieht die Notiz'), () => ok(false, 'Zweites Gerät sieht die Notiz'));
await B.evaluate(() => { const n = S.items.find((i) => i.text === 'Geheime Notiz vom Laptop'); n.text = 'Vom Handy geändert'; renderOne(n); save(); });
await A.waitForFunction(() => S.items.some((i) => i.text === 'Vom Handy geändert'), null, { timeout: 15000 }).then(() => ok(true, 'Änderung kommt live auf dem ersten Gerät an'), () => ok(false, 'Änderung kommt live auf dem ersten Gerät an'));
ok(await A.evaluate(() => [...document.querySelectorAll('#items .it')].some((e) => /Vom Handy geändert/.test(e.textContent))), 'Whiteboard zeigt die Änderung');
// Neu laden: angemeldet bleiben
await A.reload(); await A.waitForFunction(() => window.S && S.items, null, { timeout: 20000 });
ok(!(await A.isVisible('#ordoGate')) && await A.evaluate(() => S.items.some((i) => i.text === 'Vom Handy geändert')), 'Nach Neuladen angemeldet, Daten da');
// Abmelden
await A.click('#meBtn'); await Promise.all([A.waitForNavigation(), A.click('[data-ogm="out"]')]); await A.waitForSelector('#ogForm');
ok(true, 'Abmelden führt zur Anmeldemaske');
await A.screenshot({ path: '/tmp/e2e-login.png' });
await B.screenshot({ path: '/tmp/e2e-app.png' });
console.log('ERRS', errs); console.log('FAILS', fails);
await b.close(); await app.close(); await db.close();
process.exit(fails ? 1 : 0);
