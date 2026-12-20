// Notizen an Zweigen (nur sichtbar bei offenem Zweig), Notizen-App und Widget, Test-Login mit Konto
const {chromium}=require('playwright');const PORT=process.argv[2]||8771;const U='http://127.0.0.1:'+PORT;let fails=0;
function ok(c,m){console.log((c?'PASS ':'FAIL ')+m);if(!c)fails++;}
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1440,height:900}});const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
async function start(){await p.goto(U+'/');await p.evaluate(()=>localStorage.clear());await p.reload();await p.waitForTimeout(400);await p.click('[data-role="Geschäftsführung"]');await p.click('#obGo');await p.waitForTimeout(1200);await p.click('#tourSkip');await p.waitForTimeout(500);}
async function cmd(q){await p.fill('#cmd',q);await p.press('#cmd','Enter');await p.waitForTimeout(400);}
await start();
ok(!(await p.isVisible('#auth')),'Ohne Konten startet ORDO wie bisher');
// Zweig-Notiz
const ids=await p.evaluate(()=>{const c=viewCenter();const n={id:uid(),type:'node',title:'Projekt Zweigtest',kids:[{label:'Ideen',kids:[{label:'Alt'}]},{label:'Budget'}],created:Date.now()};placeNew(n,{x:c.x-300,y:c.y},true);const s={id:uid(),type:'sticky',color:'sand',text:'Geheime Zweignotiz',created:Date.now()};placeNew(s,{x:c.x+250,y:c.y+150},true);attach(s.id,n.id,'0');setSel([]);Object.keys(rs).forEach(k=>delete rs[k]);renderRadials();return {n:n.id,s:s.id};});
await p.waitForTimeout(300);
ok(await p.evaluate(id=>itemEl(id).classList.contains('att-off'),ids.s),'Notiz am Zweig ist versteckt, solange der Zweig zu ist');
await p.evaluate(id=>activate(id,''),ids.n);await p.waitForTimeout(200);
ok(await p.evaluate(id=>itemEl(id).classList.contains('att-off'),ids.s),'Mindmap offen, aber Zweig „Ideen“ zu: Notiz bleibt versteckt');
await p.evaluate(id=>activate(id,'0'),ids.n);await p.waitForTimeout(200);
ok(await p.evaluate(id=>!itemEl(id).classList.contains('att-off'),ids.s),'Zweig „Ideen“ offen: Notiz erscheint');
const r=await p.locator('#board').boundingBox();await p.mouse.click(r.x+60,r.y+r.height-60);await p.waitForTimeout(300);
ok(await p.evaluate(id=>itemEl(id).classList.contains('att-off'),ids.s),'Klick daneben: Notiz verschwindet wieder');
const loose=await p.evaluate(()=>S.items.filter(i=>i.type==='sticky'&&!i.att).map(i=>i.id).filter(id=>itemEl(id)&&itemEl(id).classList.contains('att-off')).length);ok(loose===0,'Andere Notizen bleiben sichtbar');
// Notizen-App
await cmd(':notizen');ok(await p.evaluate(()=>AV.app==='notizen')&&await p.locator('.note-it').count()===await p.evaluate(()=>allNotes().length),'Notizen-App zeigt alle Notizen');
await p.click('[data-nf="zweig"]');await p.waitForTimeout(150);ok(await p.locator('.note-it').count()===1&&/Projekt Zweigtest › Ideen/.test(await p.textContent('.note-it .sub')),'Filter „An Zweigen“ mit Pfad');
await p.click('.note-it');await p.fill('[data-ned]','Geheime Zweignotiz geändert');await p.waitForTimeout(250);ok(await p.evaluate(id=>byId(id).text,ids.s)==='Geheime Zweignotiz geändert','Bearbeiten in der App ändert die Notiz auf dem Whiteboard');
await p.click('[data-nact2="show"]');await p.waitForTimeout(400);ok(!(await p.isVisible('#appview'))&&await p.evaluate(id=>!itemEl(id).classList.contains('att-off'),ids.s),'„Zeigen“ öffnet den Zweig und zeigt die Notiz');
await cmd(':notizen');await p.click('[data-nf=""]');await p.click('[data-nnew2]');await p.keyboard.type('Neue Notiz aus der App');await p.waitForTimeout(250);ok(await p.evaluate(()=>S.items.some(i=>i.type==='sticky'&&i.text==='Neue Notiz aus der App')),'Neue Notiz aus der App');
await p.fill('[data-nfq]','aus der App');await p.waitForTimeout(450);ok(await p.locator('.note-it').count()===1,'Suche in Notizen');
await p.click('[data-av="close"]');await p.evaluate(()=>addWidget('app:notizen'));await p.waitForTimeout(200);ok(/Notizen/.test(await p.evaluate(()=>itemEl(S.items[S.items.length-1].id).textContent)),'Notizen-Widget');
// Test-Login
await p.click('#meBtn');await p.click('[data-authm="in"]');await p.waitForTimeout(100);ok(await p.isVisible('#auth')&&/Konto erstellen/.test(await p.textContent('#authT')),'Konto erstellen');
await p.fill('#authForm [name=name]','Test Nutzer');await p.fill('#authForm [name=email]','test@ordo.test');await p.fill('#authForm [name=pw]','kurz');await p.click('#authForm button');await p.waitForTimeout(150);
ok(await p.isVisible('#auth'),'Zu kurzes Passwort wird abgelehnt');
await p.fill('#authForm [name=pw]','testpasswort1');await Promise.all([p.waitForNavigation(),p.click('#authForm button')]);await p.waitForTimeout(700);
ok(await p.evaluate(()=>AUTH.user&&AUTH.user.email==='test@ordo.test'&&KEY.endsWith('@test@ordo.test')),'Angemeldet mit eigenem Speicher');
ok(await p.evaluate(()=>S.items.some(i=>i.text==='Neue Notiz aus der App')),'Bisherige Daten übernommen');
ok(await p.evaluate(()=>!JSON.stringify(JSON.parse(localStorage.getItem('ordo-accounts'))).includes('testpasswort1')),'Passwort nur als Hash gespeichert');
await p.evaluate(()=>{S.items.push({id:uid(),type:'sticky',text:'Nur im Konto',x:0,y:0,created:Date.now()});save();});await p.waitForTimeout(300);
await p.click('#meBtn');await Promise.all([p.waitForNavigation(),p.click('[data-authm="out"]')]);await p.waitForTimeout(600);
ok(await p.isVisible('#auth')&&/Anmelden/.test(await p.textContent('#authT')),'Nach Abmelden erscheint die Anmeldung');
await p.fill('#authForm [name=email]','test@ordo.test');await p.fill('#authForm [name=pw]','falschfalsch');await p.click('#authForm button');await p.waitForTimeout(300);ok(/stimmt nicht/.test(await p.textContent('#authMsg')),'Falsches Passwort abgelehnt');
await p.click('[data-auth="skip"]');ok(!(await p.isVisible('#auth'))&&await p.evaluate(()=>!S.items.some(i=>i.text==='Nur im Konto')),'Ohne Konto: Kontodaten nicht sichtbar');
await p.click('#meBtn');await p.click('[data-authm="in"]');await p.fill('#authForm [name=email]','test@ordo.test');await p.fill('#authForm [name=pw]','testpasswort1');await Promise.all([p.waitForNavigation(),p.click('#authForm button')]);await p.waitForTimeout(600);
ok(await p.evaluate(()=>AUTH.user&&S.items.some(i=>i.text==='Nur im Konto')),'Wieder angemeldet: Kontodaten da');
console.log('ERRS',errs);console.log('FAILS',fails);await b.close();})();
