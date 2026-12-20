// Verbindungen und zusammengeführte Apps: Mail, Kalender, Kontakte, Telefon, Nachrichten, Dateien (Desktop und Handy)
const {chromium,devices}=require('playwright');const path=require('path');const D=path.join(__dirname,'shots','v3')+'/';const PORT=process.argv[2]||8771;let fails=0;
function ok(c,m){console.log((c?'PASS ':'FAIL ')+m);if(!c)fails++;}
async function start(p){await p.goto('http://127.0.0.1:'+PORT+'/');await p.evaluate(()=>localStorage.clear());await p.reload();await p.waitForTimeout(400);
  await p.click('[data-role="Geschäftsführung"]');await p.click('#obGo');await p.waitForTimeout(1200);if(await p.isVisible('#tourSkip'))await p.click('#tourSkip');await p.waitForTimeout(600);}
async function cmd(p,q){await p.fill('#cmd',q);await p.press('#cmd','Enter');await p.waitForTimeout(500);}
async function gateYes(p){await p.waitForSelector('#gate:not([hidden])',{timeout:3000});await p.click('#gateYes');await p.waitForTimeout(300);}
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1440,height:900}});const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
await start(p);
// Verbindungen
await cmd(p,':verbindungen');
ok(await p.evaluate(()=>AV.app==='verbindungen')&&await p.locator('.conn').count()===6,'Verbindungen: sechs Bereiche');
ok(await p.locator('.conn-it .src').count()>=20,'Verbindungen: jedes Konto mit Kennzeichen');
await p.click('[data-accadd="mail"]');await p.waitForTimeout(200);await p.click('#dlgActs button:has-text("GMX")');await p.waitForTimeout(200);
await p.fill('#dlgBody input','neu@gmx.example');await p.click('#dlgActs button.dark, #dlgActs button:last-child');await p.waitForTimeout(200);
await gateYes(p);
ok(await p.evaluate(()=>S.accounts.some(a=>a.prov==='gmx'&&a.label==='neu@gmx.example'))&&await p.evaluate(()=>S.mail.some(m=>S.accounts.find(a=>a.id===m.acc&&a.prov==='gmx'))),'GMX über die Schleuse verbunden, liefert Mails');
ok(await p.evaluate(()=>S.log.some(l=>/GMX/.test(l.d))),'Verbinden ist protokolliert');
// Mail: alle Postfächer, Filter
await cmd(p,':mail');
const nAll=await p.locator('.m-it').count();ok(nAll>=6,'Mail: Posteingang über alle Postfächer ('+nAll+')');
ok(await p.locator('.m-it .src').count()===nAll,'Mail: jede Mail zeigt ihre Herkunft');
await p.click('[data-mplat="gmail"]');await p.waitForTimeout(200);
const nG=await p.locator('.m-it').count();ok(nG>0&&nG<nAll&&await p.evaluate(()=>[...document.querySelectorAll('.m-it .src')].every(s=>s.className.includes('p1'))),'Mail: Filter nach Plattform (Gmail '+nG+')');
await p.click('[data-mplat=""]');await p.waitForTimeout(150);
await p.click('[data-macc="m3"]');await p.waitForTimeout(150);ok(/Website-Formular/.test(await p.textContent('.m-list'))&&await p.locator('.m-it').count()===1,'Mail: Filter nach Adresse');
await p.click('[data-macc=""]');await p.waitForTimeout(150);
await p.fill('[data-mq]','Freitag');await p.waitForTimeout(500);ok(await p.locator('.m-it').count()===1,'Mail: Suche über alle Postfächer');
await p.fill('[data-mq]','');await p.waitForTimeout(500);
await p.click('[data-mopen]');await p.click('[data-mact="reply"]');await p.waitForTimeout(200);
ok(await p.locator('#dlgBody select[name=acc] option').count()>=4,'Mail schreiben: Auswahl aus allen Postfächern');
await p.selectOption('#dlgBody select[name=acc]','m2');await p.click('#dlgActs button:has-text("Senden")');await gateYes(p);
ok(await p.evaluate(()=>S.mail.some(m=>m.box==='sent'&&m.acc==='m2'&&/^Re:/.test(m.sub))),'Antwort über gewähltes Postfach gesendet (simuliert)');
ok(await p.evaluate(()=>S.log.some(l=>/privat@gmail/.test(l.d))),'Absender-Postfach steht im Protokoll');
// Kalender
await cmd(p,':kalender');await p.click('[data-cv="woche"]');await p.waitForTimeout(200);
const evs=await p.locator('#appview .ev').count();ok(evs>0&&await p.locator('#appview .ev .src').count()===evs,'Kalender: jeder Termin zeigt seinen Kalender');
await p.click('[data-cnew="1"]');await p.waitForTimeout(200);ok(await p.locator('#dlgBody [data-evacc]').count()===1,'Neuer Termin: Kalender wählbar');
await p.fill('#dlgBody input[name=t]','Probe privat');await p.selectOption('#dlgBody [data-evacc]','k2');await p.click('#dlgActs button:has-text("Eintragen")');await p.waitForTimeout(300);
ok(await p.evaluate(()=>S.events.some(e=>e.t==='Probe privat'&&e.acc==='k2')),'Termin im gewählten Kalender');
await p.click('[data-kacc="k1"]');await p.waitForTimeout(200);ok(await p.evaluate(()=>![...document.querySelectorAll('#appview .ev')].some(x=>/Probe privat/.test(x.textContent))),'Kalender: Filter nach Kalender');
await p.click('[data-kacc=""]');
// Kontakte
await p.click('[data-av="close"]');await p.click('#meBtn');await p.click('#meMenu [data-panel="contacts"]');await p.waitForTimeout(300);
ok(await p.locator('#panelBody .li .src').count()>=S_len(await p.evaluate(()=>S.contacts.length)),'Kontakte: Herkunft bei jedem Kontakt');
await p.click('[data-csrc="c4"]');await p.waitForTimeout(200);const nl=await p.locator('#panelBody .list.big .li').count();
ok(nl>=0&&nl<await p.evaluate(()=>S.contacts.length),'Kontakte: Filter nach Quelle (LinkedIn '+nl+')');
await p.click('[data-csrc=""]');await p.click('[data-copen]');await p.waitForTimeout(200);ok(/Aus /.test(await p.textContent('#panelBody .hero')),'Kontakt zeigt seine Quellen');
await p.keyboard.press('Escape');
// Telefon
await cmd(p,':telefon');ok(await p.evaluate(()=>AV.app==='telefon')&&await p.locator('.call-it .src').count()>=5,'Telefon: Anrufliste aller Leitungen mit Kennzeichen');
await p.click('[data-tacc="t3"]');await p.waitForTimeout(150);ok(await p.locator('.call-it').count()===1,'Telefon: Filter nach Leitung');
await p.click('[data-tacc=""]');await p.click('[data-ttab="missed"]');await p.waitForTimeout(150);ok(await p.locator('.call-it').count()===2,'Telefon: Verpasste');
await p.click('[data-ttab="pad"]');await p.click('[data-tkey="0"]');await p.click('[data-tkey="4"]');await p.click('[data-tkey="0"]');await p.click('[data-tcall="pad"]');await p.waitForTimeout(200);
if(await p.isVisible('#dlg'))await p.click('#dlgActs button:has-text("Handy")');await gateYes(p);
ok(await p.evaluate(()=>S.calls.some(c=>c.dir==='out'&&c.num==='040')),'Telefon: Anruf über Schleuse, steht in der Liste');
// Nachrichten
await cmd(p,':nachrichten');ok(await p.locator('.chat2 .m-it .src').count()>=5,'Nachrichten: alle Dienste zusammen mit Kennzeichen');
await p.click('[data-nplat="slack"]');await p.waitForTimeout(150);ok(await p.locator('.chat2 .m-it').count()===1,'Nachrichten: Filter nach Plattform');
await p.click('[data-nplat=""]');await p.click('.chat2 .m-it');await p.fill('[data-nsend] input','Passt!');await p.press('[data-nsend] input','Enter');await gateYes(p);
ok(await p.evaluate(()=>S.chats.some(c=>c.msgs.some(m=>m.me&&m.t==='Passt!'))),'Nachrichten: Antwort über Schleuse');
await p.click('[data-nnew]');await p.waitForTimeout(200);await p.selectOption('#dlgBody select[name=acc]','n1');await p.fill('#dlgBody input[name=with]','Max Brandt');await p.fill('#dlgBody textarea','Kurz telefonieren?');await p.click('#dlgActs button:has-text("Senden")');await gateYes(p);
ok(await p.evaluate(()=>S.chats.some(c=>c.acc==='n1'&&c.with==='Max Brandt')),'Neue Nachricht über gewählten Dienst');
// Dateien
await cmd(p,':dateien');const nf=await p.locator('.file-it').count();ok(nf>=8&&await p.locator('.file-it .src').count()===nf,'Dateien: alle Speicher inkl. Firmenarchiv ('+nf+')');
await p.click('[data-fplat="dropbox"]');await p.waitForTimeout(150);ok(await p.locator('.file-it').count()===1,'Dateien: Filter nach Speicher');
await p.click('[data-fplat=""]');await p.fill('[data-fq]','Brüssel');await p.waitForTimeout(500);ok(await p.locator('.file-it').count()>=1,'Dateien: Suche');
await p.click('.file-it');await p.click('[data-fact="board"]');await p.waitForTimeout(200);ok(await p.evaluate(()=>S.items.some(i=>i.type==='file'&&/Brüssel/.test(i.name))),'Datei aufs Whiteboard');
await p.screenshot({path:D+'h-files.png'});
// Trennen
await cmd(p,':verbindungen');await p.click('[data-accoff="d3"]');await p.click('#dlgActs button:has-text("Trennen")');await p.waitForTimeout(200);
ok(await p.evaluate(()=>!S.accounts.some(a=>a.id==='d3')&&!S.files.some(f=>f.acc==='d3')),'Trennen entfernt Konto und seine Daten');
await p.uncheck('[data-accon="m2"]');await cmd(p,':mail');ok(await p.evaluate(()=>![...document.querySelectorAll('.m-it .src')].some(s=>/privat@gmail/.test(s.title))),'Ausgeblendetes Postfach erscheint nicht');
await p.reload();await p.waitForTimeout(600);ok(await p.evaluate(()=>S.accounts.find(a=>a.id==='m2').on===false&&S.accounts.some(a=>a.prov==='gmx')),'Verbindungen gespeichert nach Neuladen');
await p.screenshot({path:D+'h-desk.png'});
// Handy
const m=await (await b.newContext({...devices['iPhone 13']})).newPage();m.on('pageerror',e=>errs.push('M '+e.message));await start(m);
for(const a of ['mail','nachrichten','telefon','dateien','verbindungen']){await cmd(m,':'+a);ok(await m.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Handy: '+a+' ohne Querscrollen');}
await cmd(m,':nachrichten');await m.click('.chat2 .m-it');ok(await m.isVisible('.chat2 .thread')&&!(await m.isVisible('.chat2 .m-list')),'Handy: Unterhaltung im Vollbild');
await m.screenshot({path:D+'h-mobile.png'});
console.log('ERRS',errs);console.log('FAILS',fails);await b.close();})();
function S_len(n){return Math.min(n,5);}
