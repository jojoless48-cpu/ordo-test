// Browser-Test: echte Verbindung zu Microsoft 365 (gegen einen nachgebauten Microsoft-Server): PKCE-Anmeldung im eigenen Fenster,
// Kontakte, Termine und Mails einlesen, erneut abgleichen ohne Doppelte, Zugang nur verschlüsselt beim ORDO-Server
import { chromium } from '../../node_modules/playwright/index.mjs';
import Fastify from 'fastify';
import { createHash } from 'node:crypto';
import { buildApp } from '../server/src/app.ts';
import { openPglite } from '../server/src/db.ts';

let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
/* ---- nachgebauter Microsoft-Server ---- */
const ms = Fastify(); const codes = new Map(); let contacts = [
  { id: 'k1', displayName: 'Erika Muster', companyName: 'Muster AG', jobTitle: 'Einkauf', emailAddresses: [{ address: 'erika@muster.example' }], mobilePhone: '+49 170 1' },
  { id: 'k2', displayName: 'Jonas Beispiel', companyName: 'Beispiel GmbH', emailAddresses: [{ address: 'jonas@beispiel.example' }], businessPhones: ['+49 40 2'] },
  { id: 'k3', displayName: 'Lea Probe', companyName: '', emailAddresses: [] },
];
let tokenCalls = 0, badVerifier = 0;
ms.addHook('onRequest', async (req, rep) => { rep.header('access-control-allow-origin', '*'); rep.header('access-control-allow-headers', 'authorization, content-type, prefer'); if (req.method === 'OPTIONS') return rep.code(204).send(); });
ms.addContentTypeParser('application/x-www-form-urlencoded', { parseAs: 'string' }, (_r, body, done) => done(null, Object.fromEntries(new URLSearchParams(body))));
ms.get('/common/oauth2/v2.0/authorize', async (req, rep) => {
  const q = req.query; if (q.client_id !== 'test-client' || q.code_challenge_method !== 'S256') return rep.code(400).send('bad');
  const code = 'code-' + Math.random().toString(36).slice(2); codes.set(code, q);
  return rep.redirect(q.redirect_uri + '?code=' + code + '&state=' + encodeURIComponent(q.state));
});
ms.post('/common/oauth2/v2.0/token', async (req, rep) => {
  tokenCalls++; const b = req.body;
  if (b.grant_type === 'authorization_code') {
    const q = codes.get(b.code); codes.delete(b.code);
    const ch = createHash('sha256').update(b.code_verifier ?? '').digest('base64url');
    if (!q || ch !== q.code_challenge || b.redirect_uri !== q.redirect_uri) { badVerifier++; return rep.code(400).send({ error: 'invalid_grant' }); }
    return { access_token: 'GEHEIMER-ZUGANG-123', refresh_token: 'R1', expires_in: 3600 };
  }
  return rep.code(400).send({ error: 'unsupported' });
});
const auth = (req, rep) => { if (req.headers.authorization !== 'Bearer GEHEIMER-ZUGANG-123') { rep.code(401).send({}); return false; } return true; };
ms.get('/v1.0/me', async (req, rep) => auth(req, rep) && { mail: 'du@firma.example', displayName: 'Du' });
ms.get('/v1.0/me/contacts', async (req, rep) => {
  if (!auth(req, rep)) return; const page2 = req.query.page === '2', base = 'http://127.0.0.1:' + ms.server.address().port + '/v1.0';
  return page2 ? { value: contacts.slice(2) } : { value: contacts.slice(0, 2), ...(contacts.length > 2 ? { '@odata.nextLink': base + '/me/contacts?page=2' } : {}) };
});
ms.get('/v1.0/me/calendarview', async (req, rep) => auth(req, rep) && { value: [{ id: 'e1', subject: 'Angebot besprechen', start: { dateTime: new Date(Date.now() + 864e5).toISOString().slice(0, 10) + 'T10:30:00' }, end: { dateTime: 'x T11:00:00' }, isAllDay: false, attendees: [{ emailAddress: { name: 'Erika Muster' } }] }] });
ms.get('/v1.0/me/mailFolders/inbox/messages', async (req, rep) => auth(req, rep) && { value: [{ id: 'm1', subject: 'Rückfrage Angebot', from: { emailAddress: { name: 'Erika Muster', address: 'erika@muster.example' } }, receivedDateTime: new Date().toISOString(), isRead: false, body: { content: 'Hallo, kurze Rückfrage.' } }] });
/* nachgebautes Google (Token-Verfahren, Kontakte über zwei Seiten, Kalender) */
const gAuth = (req, rep) => { if (req.headers.authorization !== 'Bearer G-ZUGANG-456') { rep.code(401).send({}); return false; } return true; };
ms.get('/g/auth', async (req, rep) => { const q = req.query; if (q.client_id !== 'g-client' || q.response_type !== 'token') return rep.code(400).send('bad'); return rep.redirect(q.redirect_uri + '#access_token=G-ZUGANG-456&token_type=Bearer&expires_in=3599&state=' + encodeURIComponent(q.state)); });
ms.get('/g/userinfo', async (req, rep) => gAuth(req, rep) && { email: 'du@gmail.example' });
ms.get('/g/people/v1/people/me/connections', async (req, rep) => gAuth(req, rep) && (req.query.pageToken === 'p2'
  ? { connections: [{ resourceName: 'people/c3', names: [{ displayName: 'Mia Google' }], emailAddresses: [{ value: 'mia@gmail.example' }] }] }
  : { connections: [{ resourceName: 'people/c1', names: [{ displayName: 'Tom Google' }], organizations: [{ name: 'Tom AG', title: 'Chef' }], phoneNumbers: [{ value: '+49 151 9' }] }], nextPageToken: 'p2' }));
ms.get('/g/cal/calendars/primary/events', async (req, rep) => gAuth(req, rep) && { items: [
  { id: 'ge1', status: 'confirmed', summary: 'Zahnarzt', start: { dateTime: new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 10) + 'T08:15:00+01:00' }, end: { dateTime: new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 10) + 'T09:00:00+01:00' } },
  { id: 'ge2', status: 'confirmed', summary: 'Urlaub', start: { date: '2027-01-05' }, end: { date: '2027-01-10' } },
  { id: 'ge3', status: 'cancelled', summary: 'Abgesagt', start: { date: '2027-01-02' } }] });
await ms.listen({ port: 0, host: '127.0.0.1' });
const MSU = 'http://127.0.0.1:' + ms.server.address().port;

/* ---- ORDO ---- */
const db = await openPglite();
const app = await buildApp({ db, serverSecret: 'e2e-secret-e2e-secret-e2e-secret', providers: { microsoft: { clientId: 'test-client', authority: MSU + '/common', api: MSU + '/v1.0' }, google: { clientId: 'g-client', auth: MSU + '/g/auth', people: MSU + '/g/people', calendar: MSU + '/g/cal', userinfo: MSU + '/g/userinfo' } } });
await app.listen({ port: 0, host: '127.0.0.1' });
const U = 'http://127.0.0.1:' + app.server.address().port;
const b = await chromium.launch(); const errs = [];
const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
const A = await ctx.newPage(); A.on('pageerror', (e) => errs.push(e.message));
await A.goto(U + '/'); await A.waitForSelector('#ogForm');
await A.click('[data-og="register"]'); await A.fill('[name=name]', 'Konto Test'); await A.fill('[name=email]', 'konto@ordo.test'); await A.fill('[name=pw]', 'web-passwort-123');
await A.click('.og-go'); await A.waitForSelector('#ogKey', { timeout: 20000 }); await A.check('#ogOk'); await A.click('#ogNext');
await A.waitForSelector('[data-role="Geschäftsführung"]', { timeout: 15000 }); await A.click('[data-role="Geschäftsführung"]'); await A.click('#obGo'); await A.waitForTimeout(1200);
if (await A.isVisible('#tourSkip')) await A.click('#tourSkip');
async function connect(cat, prov) {
  await A.evaluate(([c, p]) => window.ordoConnect(c, p), [cat, prov]);
  await A.waitForSelector('#gate:not([hidden])');
  ok(/Microsoft|Google/.test(await A.textContent('#gateBody')), 'Schleuse zeigt vorher, was ' + prov + ' bekommt');
  const [pop] = await Promise.all([ctx.waitForEvent('page'), A.click('#gateYes')]);
  await pop.waitForEvent('close', { timeout: 10000 }).catch(() => {});
}
await connect('kontakte', 'ocon');
ok(await A.waitForFunction(() => S.contacts.length === 3, null, { timeout: 10000 }).then(() => true, () => false), 'Kontakte eingelesen (3, über zwei Seiten)');
ok(await A.evaluate(() => { const e = S.contacts.find((c) => c.name === 'Erika Muster'); return e && e.firm === 'Muster AG' && e.email === 'erika@muster.example' && e.phone === '+49 170 1' && e.src.length === 2; }), 'Kontaktfelder richtig übernommen');
ok(badVerifier === 0 && tokenCalls === 1, 'PKCE-Prüfung beim Anbieter bestanden');
await connect('kalender', 'ocal');
ok(await A.waitForFunction(() => S.events.some((e) => e.t === 'Angebot besprechen' && e.time === '10:30' && /Erika/.test(e.who)), null, { timeout: 10000 }).then(() => true, () => false), 'Termin eingelesen');
await connect('mail', 'outlook');
ok(await A.waitForFunction(() => S.mail.some((m) => m.sub === 'Rückfrage Angebot' && m.box === 'in' && !m.read && /kurze Rückfrage/.test(m.body)), null, { timeout: 10000 }).then(() => true, () => false), 'Mail eingelesen');
ok(await A.evaluate(() => S.accounts.filter((a) => a.real).length === 3 && S.accounts.every((a) => a.prov === 'ordo' || a.real)), 'Drei echte Konten, keine Beispielkonten');
// erneut abgleichen: nichts doppelt, beim Anbieter Gelöschtes verschwindet
contacts = contacts.slice(0, 2);
await A.evaluate(() => window.ordoSyncNow()); await A.waitForTimeout(800);
ok(await A.evaluate(() => S.contacts.length === 2 && S.events.length === 1 && S.mail.length === 1), 'Erneuter Abgleich: keine Doppelten, Gelöschtes entfernt');
// Mail-App zeigt das echte Konto
await A.evaluate(() => openApp('mail')); await A.waitForTimeout(400);
ok(/Rückfrage Angebot/.test(await A.textContent('#appview')), 'Mail-App zeigt die echte Mail');
// Google
await connect('kontakte', 'gcon');
ok(await A.waitForFunction(() => S.contacts.filter((c) => c.where === 'Google').length === 2, null, { timeout: 10000 }).then(() => true, () => false), 'Google-Kontakte eingelesen (2, über zwei Seiten)');
ok(await A.evaluate(() => { const t = S.contacts.find((c) => c.name === 'Tom Google'); return t && t.firm === 'Tom AG' && t.role === 'Chef' && t.phone === '+49 151 9'; }), 'Google-Kontaktfelder richtig');
await connect('kalender', 'gcal');
ok(await A.waitForFunction(() => S.events.some((e) => e.t === 'Zahnarzt' && e.time === '08:15' && e.end === '09:00') && S.events.some((e) => e.t === 'Urlaub' && e.day === '2027-01-05' && e.time === '') && !S.events.some((e) => e.t === 'Abgesagt'), null, { timeout: 10000 }).then(() => true, () => false), 'Google-Termine: Uhrzeit, ganztägig, Abgesagtes weggelassen');
await A.evaluate(() => window.ordoConnect('mail', 'gmail')); await A.waitForTimeout(300);
ok(/Gmail kommt später/.test(await A.textContent('#toastText')), 'Gmail: ehrlicher Hinweis statt Scheinverbindung');
await A.evaluate(() => { const a = S.accounts.find((x) => x.prov === 'gcal'); S.secrets[a.id].exp = Date.now() - 1000; });
await A.evaluate(() => window.ordoSyncNow()); await A.waitForTimeout(600);
ok(/neu verbinden/.test(await A.textContent('#toastText')) && await A.evaluate(() => S.events.some((e) => e.t === 'Zahnarzt')), 'Abgelaufener Google-Zugang: Bitte um neue Anmeldung, Daten bleiben');
await A.waitForTimeout(2500);
const dump = JSON.stringify(await db.query('SELECT * FROM items'));
ok(dump.length > 1000 && !dump.includes('GEHEIMER-ZUGANG') && !dump.includes('G-ZUGANG') && !dump.includes('Erika') && !dump.includes('Zahnarzt') && !dump.includes('Rückfrage'), 'ORDO-Server speichert Zugang und Daten nur verschlüsselt');
console.log('ERRS', errs); console.log('FAILS', fails);
await b.close(); await app.close(); await ms.close(); await db.close();
process.exit(fails ? 1 : 0);
