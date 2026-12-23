// Prüft website/dist im echten Browser, hinter strenger CSP. Vorher: npm run build
import { createRequire } from 'node:module'; import { createServer } from 'node:http'; import { readFile } from 'node:fs/promises'; import { existsSync, readFileSync } from 'node:fs'; import { extname, join, normalize } from 'node:path';
const { chromium } = createRequire(existsSync('/opt/node-tools/package.json') ? '/opt/node-tools/' : import.meta.url)('playwright');
const DIST = new URL('../dist/', import.meta.url).pathname, TYP = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.woff2': 'font/woff2', '.woff': 'font/woff' };
const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; media-src 'self'; font-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'";
let antwort = () => [200, { status: 'gespeichert' }], post = [];
const srv = createServer(async (q, r) => {
  const u = new URL(q.url, 'http://x');
  if (u.pathname === '/api/public-routes/beta') { let s = ''; for await (const c of q) s += c; post.push(JSON.parse(s)); const [code, body, warte = 0] = antwort(); await new Promise((f) => setTimeout(f, warte)); r.writeHead(code, { 'content-type': 'application/json' }); return r.end(typeof body === 'string' ? body : JSON.stringify(body)); }
  try { const p = join(DIST, normalize(u.pathname === '/' ? 'index.html' : u.pathname)); const d = await readFile(p); r.writeHead(200, { 'content-type': TYP[extname(p)] ?? 'application/octet-stream', 'content-security-policy': CSP }); r.end(d); } catch { r.writeHead(404); r.end(); }
}).listen(0); await new Promise((f) => srv.once('listening', f)); const HOST = `http://localhost:${srv.address().port}/`;
let gut = 0, schlecht = 0; const ok = (w, n, zusatz = '') => { w ? gut++ : schlecht++; console.log(`${w ? '  ok ' : 'FEHLT'} ${n}${w ? '' : ' ' + zusatz}`); };
const br = await chromium.launch(); const fremd = new Set();
async function seite(o = {}, url = '', vor) {
  const c = await br.newContext({ viewport: { width: 1000, height: 700 }, ...o }), p = await c.newPage(); p.fehler = []; p.geladen = [];
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GL Driver|GPU stall|ordo-probe\.invalid/.test(m.text())) p.fehler.push(m.text()); }); p.on('pageerror', (e) => p.fehler.push(String(e))); p.on('request', (r) => { p.geladen.push(r.url()); if (!/^https:\/\/ordo-probe\.invalid/.test(r.url()) && !r.url().startsWith(HOST) && !/^(data|blob):/.test(r.url())) fremd.add(r.url()); });
  if (vor) await p.addInitScript(vor); await p.goto(HOST + url); return p;
}
const bis = async (p, js, ms = 15000) => { for (const e = Date.now() + ms; Date.now() < e; await p.waitForTimeout(100)) if (await p.evaluate(js)) return true; return false; };

console.log('\nFilme'); {
  const p = await seite(); ok(await bis(p, "document.querySelector('#anfang video').currentTime>0.3"), 'erster Film läuft von selbst');
  const n = await p.locator('.film').count(); ok(n === 8, 'acht Filme');
  for (let i = 0; i < n; i++) { const f = `document.querySelectorAll('.film')[${i}]`; await p.evaluate(`${f}.scrollIntoView({block:'center',behavior:'instant'})`); const da = await bis(p, `${f}.querySelector('video').currentTime>0.2`); ok(da, `Film ${i + 1} startet beim Hinscrollen`); }
  await p.evaluate("(()=>{const v=document.querySelector('#beta video');v.currentTime=v.duration-.1;v.play()})()"); ok(await bis(p, "!document.querySelector('#beta .nochmal').hidden"), 'am Ende erscheint „Nochmal ansehen“');
  await p.click('#beta .nochmal'); ok(await bis(p, "document.querySelector('#beta video').currentTime<1.5&&!document.querySelector('#beta video').paused"), '„Nochmal ansehen“ spielt neu');
  ok(await p.evaluate("[...document.querySelectorAll('.zeige')].filter(z=>{const r=z.getBoundingClientRect();return r.top<innerHeight*.8&&r.bottom>innerHeight*.2}).every(z=>z.classList.contains('da'))"), 'Texte sind eingeblendet'); ok(!p.geladen.some((u) => /welt|werkstatt/.test(u)), '3D wird nicht mehr geladen');
  ok(!p.fehler.length, 'keine Konsolenfehler, CSP eingehalten', p.fehler.join(' | ')); await p.context().close();
}
{ const p = await seite({ reducedMotion: 'reduce' }); await p.waitForTimeout(400); ok((await p.locator('#anfang .standbild').isVisible()) && (await p.evaluate("[...document.querySelectorAll('video')].every(v=>v.paused)")) && (await p.evaluate("[...document.querySelectorAll('.zeige')].every(z=>getComputedStyle(z).opacity==='1')")), 'wenig Bewegung: Schlussbilder statt Filme'); await p.context().close(); }
{ const c = await br.newContext({ javaScriptEnabled: false }), p = await c.newPage(); await p.goto(HOST); ok((await p.locator('h2').count()) === 10 && (await p.locator('#ki .karte').evaluate((k) => getComputedStyle(k).opacity).catch(() => '1')) === '1', 'ohne JavaScript ist aller Text da'); await c.close(); }
console.log('\nFormular'); {
  const p = await seite({}, ''); const mail = p.locator('#mail'), los = () => p.click('#senden'), m = () => p.textContent('#meldung'); post = [];
  await los(); ok((await p.textContent('#mail-fehler')).includes('Trag deine') && (await p.locator('#ja-fehler').isVisible()) && !post.length, 'leer: beide Hinweise, nichts gesendet'); ok((await p.evaluate('document.activeElement.id')) === 'mail', 'Fokus springt ins Feld');
  await mail.fill('hallo@'); await los(); ok((await p.textContent('#mail-fehler')).includes('nicht vollständig'), 'ungültige Adresse'); await mail.fill('hallo@beispiel.de'); await los(); ok(!post.length && (await p.locator('#ja-fehler').isVisible()), 'ohne Einwilligung geht nichts raus'); await p.check('#ja');
  antwort = () => [500, { error: 'x' }, 300]; const w = los(); await p.waitForTimeout(120); ok((await p.textContent('#senden')).includes('Wird gesendet') && (await p.isDisabled('#senden')), 'sendet'); await w; await p.waitForTimeout(400); ok((await m()).includes('nicht angekommen') && (await p.locator('#formular').isVisible()), 'Serverfehler ehrlich');
  for (const [n, a] of [['kein JSON', [200, '<html>']], ['unbekannter Status', [200, { status: 'toString' }]], ['zu viele', [429, {}]]]) { antwort = () => a; await los(); await p.waitForTimeout(200); ok((await p.locator('#formular').isVisible()) && (await p.getAttribute('#meldung', 'data-art')) === 'fehler', `${n}: kein Erfolg vorgetäuscht`); }
  await p.context().setOffline(true); await los(); await p.waitForTimeout(150); ok((await m()).includes('offline'), 'offline'); await p.context().setOffline(false);
  await p.route('**/api/public-routes/beta', (r) => r.abort()); await los(); await p.waitForTimeout(150); ok((await m()).includes('erreichen unseren Server'), 'Server nicht erreichbar'); await p.unroute('**/api/public-routes/beta');
  antwort = () => [200, { status: 'gespeichert' }]; post = []; await los(); await p.waitForTimeout(250); ok((await m()).includes('Deine Bewerbung ist da.'), 'gespeichert'); ok(JSON.stringify(post[0]) === JSON.stringify({ email: 'hallo@beispiel.de', wofuer: '', consent: true, website: '' }), 'Inhalt der Anfrage', JSON.stringify(post[0])); await p.context().close();
}
console.log('\nBreiten'); for (const [b, h] of [[320, 568], [390, 844], [768, 1024], [1024, 768], [1440, 900], [2560, 1440]]) for (const s of ['', 'impressum.html', 'datenschutz.html']) {
  const p = await seite({ viewport: { width: b, height: h } }, s); await p.waitForTimeout(200); const f = await p.evaluate(`(()=>{const f=[];if(document.documentElement.scrollWidth>innerWidth+1)f.push('läuft seitlich über');for(const e of document.querySelectorAll('h1,h2,p,button,input,td,th,li,dt,dd')){const r=e.getBoundingClientRect();if(r.width>1&&!e.closest('.falle,.tafel')&&(r.right>innerWidth+1||r.left<-1))f.push(e.tagName+' '+e.textContent.slice(0,20))}return f})()`);
  ok(!f.length, `${b}x${h} ${s || 'Startseite'}`, f.join(' | ')); await p.context().close(); }
{ const p = await seite({}, 'datenschutz.html'); ok(!/%[A-Z]+%|\[[A-Z]{3}/.test(await p.textContent('main')), 'Rechtliche Angaben ohne Lücken'); await p.context().close(); }
{ const p = await seite(); const t = await p.content(); ok(!/herunterladen|laden\.html|releases/i.test(t), 'kein Download auf der Seite'); ok(!/ORDO(?!-)/.test(await p.evaluate('document.body.innerText+document.title')), 'nirgends steht mehr ORDO'); await p.context().close(); }
ok(!fremd.size, 'keine Anfrage an fremde Hosts', [...fremd].join(' ')); console.log(`\n${gut} bestanden, ${schlecht} gescheitert`); await br.close(); srv.close(); process.exit(schlecht ? 1 : 0);
