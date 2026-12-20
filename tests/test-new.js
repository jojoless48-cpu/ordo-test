const {chromium,devices}=require('playwright');const D=require('path').join(__dirname,'shots')+'/';let fails=0;function ok(c,m){console.log((c?'PASS ':'FAIL ')+m);if(!c)fails++;}
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1440,height:900},permissions:['clipboard-read','clipboard-write']});const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto('http://127.0.0.1:'+(process.argv[2]||8771)+'/');await p.evaluate(()=>localStorage.clear());await p.reload();await p.waitForTimeout(400);
await p.click('[data-role="Geschäftsführung"]');await p.click('#obGo');await p.waitForTimeout(1200);await p.click('#tourSkip');await p.waitForTimeout(700);
async function cmd(q){await p.fill('#cmd',q);await p.press('#cmd','Enter');await p.waitForTimeout(500);return (await p.isVisible('#toast'))?await p.textContent('#toastText'):'';}
await p.setInputFiles('#fileIn',D+'kontakte.vcf');await p.waitForTimeout(500);
ok(/1 Kontakte importiert, 1 mit vorhandenen/.test(await p.textContent('#toastText')),'vCard-Import mit Zusammenführen: '+await p.textContent('#toastText'));
ok(await p.evaluate(()=>S.contacts.find(c=>c.name==='Max Brandt').phone==='+49 40 555 0202'),'Vorhandene Daten nicht überschrieben');
await p.evaluate(()=>{const dt=new DataTransfer();dt.setData('text/plain','https://www.example.com/angebot');document.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt}));});await p.waitForTimeout(400);
ok(await p.locator('.it.k-link').count()===1,'Link einfügen erzeugt Link-Karte');
// lock
const st=p.locator('.it.k-sticky').first();await st.hover();await st.click();await p.click('.it.k-sticky.selected .dot-btn');await p.click('#itemMenu [data-im="lock"]');await p.waitForTimeout(200);
const b0=await st.boundingBox();await p.mouse.move(b0.x+30,b0.y+30);await p.mouse.down();await p.mouse.move(b0.x+200,b0.y+90,{steps:6});await p.mouse.up();await p.waitForTimeout(300);
const b1=await st.boundingBox();ok(Math.abs(b1.x-b0.x)<2,'Gesperrtes lässt sich nicht verschieben');
// group
await cmd('mach zwei Zettel mit Alpha, Beta');await p.keyboard.press('Escape');
const ids=await p.evaluate(()=>S.items.filter(i=>i.type==='sticky'&&/Alpha|Beta/.test(i.text)).map(i=>i.id));
await p.evaluate(ids=>setSel(ids),ids);await p.fill('#cmd','bereich aus auswahl');await p.press('#cmd','Enter');await p.waitForTimeout(300);
await p.fill('#dlgBody input','Griechisch');await p.click('#dlgActs .btn-dark');await p.waitForTimeout(400);
ok(await p.evaluate(()=>{const f=S.items.find(i=>i.title==='Griechisch');return f&&S.items.filter(i=>i.parent===f.id).length===2;}),'Auswahl als Bereich gruppiert');
// recurring in today
await cmd('täglich um 8 Standup');ok(await p.evaluate(()=>todayEvents().some(e=>e.t==='Standup')),'Täglicher Termin erscheint heute');
// weekly review
await p.evaluate(()=>{const t=S.items.find(i=>i.type==='tasks');t.tasks[0].d=true;t.tasks[0].doneAt=Date.now();});
ok(/1 Aufgabe erledigt/.test(await cmd('wochenrückblick')),'Wochenrückblick zählt Erledigtes');
// birthday
await cmd('Geburtstag von Clara am '+(()=>{const d=new Date(Date.now()+864e5);return d.getDate()+'.'+(d.getMonth()+1)+'.'})());
ok(/Clara Vogt morgen/.test(await cmd('wer hat geburtstag')),'Geburtstag morgen erkannt');
await p.evaluate(()=>engine());ok(await p.evaluate(()=>S.inbox.some(m=>m.type==='geburtstage')),'Geburtstags-Meldung');
// mail draft
await p.fill('#cmd','schreib eine Dankes-Mail an Winkler');await p.press('#cmd','Enter');await p.waitForTimeout(400);
ok(/vielen Dank/.test(await p.inputValue('#dlgBody textarea')),'Mail-Entwurf aus Notizen');await p.click('[data-dv="2"]');await p.waitForTimeout(200);ok(await p.isVisible('#gate'),'Senden geht durch die Schleuse');await p.click('#gateNo');
// snooze
await p.click('#meBtn');await p.click('#meMenu [data-panel="inbox"]');await p.waitForTimeout(300);const n0=await p.locator('#panelBody .msg').count();
if(n0){await p.click('#panelBody [data-msnooze]');await p.waitForTimeout(200);ok(await p.locator('#panelBody .msg').count()===n0-1,'Später blendet Meldung aus');}
await p.click('#panelClose');
// back
await cmd('zeig die messe');await p.waitForTimeout(600);const v1=await p.evaluate(()=>S.view.x);await cmd('zurück');await p.waitForTimeout(700);ok(await p.evaluate(v=>Math.abs(S.view.x-v)>20,v1),'Zurück springt zur vorigen Ansicht');
// contact detail bday/vcf
await p.click('#meBtn');await p.click('#meMenu [data-panel="contacts"]');await p.click('[data-copen]');await p.waitForTimeout(200);ok(await p.locator('[data-cbday]').count()===1&&await p.locator('[data-cact="vcf"]').count()===1,'Kontakt: Geburtstag und vCard');
await p.click('#panelClose');
// print
await p.evaluate(()=>{window.print=()=>{window._printed=1}});await cmd('drucke die messe');await p.waitForTimeout(200);ok(await p.evaluate(()=>window._printed===1&&/Messe/.test($('#print').innerHTML)),'Drucken/PDF vorbereitet');
console.log('ERRS',errs,'FAILS',fails);
// long press mobile
const c2=await b.newContext({...devices['iPhone 13']});const m=await c2.newPage();await m.goto('http://127.0.0.1:'+(process.argv[2]||8771)+'/');await m.evaluate(()=>{localStorage.clear()});await m.reload();await m.waitForTimeout(400);await m.tap('[data-role="Privat"]');await m.tap('#obGo');await m.waitForTimeout(1300);await m.tap('#tourSkip');await m.waitForTimeout(700);
const cdp=await c2.newCDPSession(m);const sb=await m.locator('.it.k-tasks .card-h').boundingBox();
await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:sb.x+30,y:sb.y+10}]});await m.waitForTimeout(700);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await m.waitForTimeout(300);
console.log((await m.isVisible('#itemMenu'))?'PASS Langes Drücken öffnet Menü':'FAIL Langes Drücken');
await b.close();})();