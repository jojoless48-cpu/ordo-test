// Tests für: „:“-Befehle, Markieren, Startscreen, Geräte-Screens, Splitscreen, Fenstergrößen,
// Widgets (öffnen, anpassen, zu allem), Apps (Kalender, Mail, Aufgaben), Mindmap-Listen, KI-Abdeckung,
// interaktive Einführung und große Einrichtung. Aufruf: node test-v2.js <port>
const {chromium,devices}=require('playwright');const PORT=process.argv[2]||8771;let fails=0;
function ok(c,m){console.log((c?'PASS ':'FAIL ')+m);if(!c)fails++;}
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1440,height:900}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
p.on('console',m=>{if(m.type()==='error'&&!/fonts|Failed to load/.test(m.text()))errs.push(m.text())});
await p.goto('http://127.0.0.1:'+PORT+'/');await p.evaluate(()=>localStorage.clear());await p.reload();await p.waitForTimeout(400);
await p.click('[data-role="Geschäftsführung"]');await p.click('#obGo');await p.waitForTimeout(1300);
// interaktive Einführung: Fläche verschieben schaltet selbst weiter
ok(await p.isVisible('#tour')&&/Fläche verschieben/.test(await p.textContent('#tourText')),'Einführung hat Aufgabe zum Mitmachen');
await p.mouse.move(300,480);await p.mouse.down();await p.mouse.move(160,430,{steps:6});await p.mouse.up();await p.waitForTimeout(1500);
ok(/Frag ORDO/.test(await p.textContent('#tourTitle')),'Erledigte Aufgabe führt automatisch weiter');
await p.click('#tourSkip');await p.waitForTimeout(700);
async function cmd(q){await p.evaluate(()=>{$('#toast').hidden=true});await p.fill('#cmd',q);await p.press('#cmd','Enter');await p.waitForTimeout(500);return (await p.isVisible('#toast'))?await p.textContent('#toastText'):'';}
ok(!(await p.isVisible('.dock')),'Seitenleiste mit Werkzeugen ist weg');
await p.fill('#cmd',':');await p.waitForTimeout(250);ok(await p.locator('#sugg .sg').count()>=6&&/:malen/.test(await p.textContent('#sugg')),'„:“ zeigt Werkzeuge');
await cmd(':malen');ok(await p.isVisible('#toolPill')&&/Malen/.test(await p.textContent('#tpName')),':malen startet Stift mit Leiste');
const st0=await p.evaluate(()=>S.strokes.length);await p.mouse.move(600,780);await p.mouse.down();await p.mouse.move(700,800,{steps:6});await p.mouse.up();await p.waitForTimeout(200);
ok(await p.evaluate(()=>S.strokes.length)===st0+1,'Zeichnen funktioniert');await p.click('#tpDone');ok(!(await p.isVisible('#toolPill')),'Fertig beendet Werkzeug');
await cmd(':markieren');await p.mouse.move(180,170);await p.mouse.down();await p.mouse.move(760,460,{steps:8});await p.mouse.up();await p.waitForTimeout(300);
ok(await p.isVisible('#markBar')&&/2 Objekte/.test(await p.textContent('#markBar')),'Markieren wählt Ausschnitt mit Objekten');
await p.click('[data-mk="start"]');await p.waitForTimeout(300);ok(await p.evaluate(()=>!!S.home&&S.home.w>300),'Ausschnitt als Startscreen');
let r=await cmd('zeig mir den startscreen');ok(/Startscreen/.test(r),'Startscreen anzeigen: '+r);await p.waitForTimeout(800);
ok(await p.evaluate(()=>{const h=S.home,c=viewCenter();return Math.abs(c.x-(h.x+h.w/2))<60;}),'Startscreen ist im Bild');
await cmd(':handy');ok(await p.isVisible('#dlg'),'Handy-Screen: Rückfrage');await p.click('#dlgActs .btn-dark');await p.waitForTimeout(700);
ok(await p.evaluate(()=>{const f=byId(S.devices.phone);return f&&f.device==='phone'&&f.w===390&&S.items.filter(i=>i.parent===f.id).length===2;}),'Handy-Screen mit Inhalt angelegt');
// Splitscreen
await cmd(':split');await p.waitForTimeout(400);
ok(await p.isVisible('#pane2')&&await p.evaluate(()=>!!SP&&document.querySelectorAll('#mworld .it').length>5),'Splitscreen zeigt zweite Stelle');
const bw=await p.evaluate(()=>board.getBoundingClientRect().width);ok(bw>600&&bw<800,'Whiteboard nimmt eine Hälfte');
const v0=await p.evaluate(()=>S.view.x);await p.mouse.click(1100,820);await p.waitForTimeout(400);
ok(await p.evaluate(v=>S.view.x!==v&&!SP.boardFirst,v0),'Tippen in die andere Hälfte wechselt dorthin');
const dv=await p.locator('#splitDiv').boundingBox();await p.mouse.move(dv.x+7,450);await p.mouse.down();await p.mouse.move(dv.x-180,450,{steps:6});await p.mouse.up();
ok(await p.evaluate(()=>Math.abs(SP.f-0.5)>0.08),'Trennlinie lässt sich ziehen');
r=await cmd('splitscreen mit kalender');ok(await p.evaluate(()=>SP&&SP.kind==='app'&&SP.app==='kalender')&&await p.locator('#p2In .mgrid, #p2In .wgrid, #p2In .dayv').count()===1,'Splitscreen mit Kalender');
await cmd(':split');ok(await p.evaluate(()=>!SP)&&!(await p.isVisible('#pane2')),':split schließt');
// Widgets öffnen sich komplett
await p.evaluate(()=>goHome());await p.waitForTimeout(700);
await p.click('.it.k-today .card-h');await p.waitForTimeout(500);ok(await p.isVisible('#appview')&&await p.evaluate(()=>AV.app==='kalender'),'Klick auf Kalender-Widget öffnet Kalender komplett');
await p.click('[data-cv="monat"]');await p.waitForTimeout(200);ok(await p.locator('.mgrid .mc').count()>=28,'Monatsansicht');
await p.click('[data-cnew="1"]');await p.waitForTimeout(200);await p.fill('#dlgBody [name="t"]','Testtermin');await p.click('#dlgActs .btn-dark');await p.waitForTimeout(300);
ok(await p.evaluate(()=>S.events.some(e=>e.t==='Testtermin')),'Termin im Kalender angelegt');
await p.keyboard.press('Escape');await p.waitForTimeout(300);ok(!(await p.isVisible('#appview')),'Esc schließt App');
await cmd(':mail');await p.click('.m-it');await p.waitForTimeout(200);ok(/Angebot 2027/.test(await p.textContent('.m-read')),'Mail lesen');
await p.click('[data-mact="reply"]');await p.waitForTimeout(200);await p.click('#dlgActs .btn-dark');await p.waitForTimeout(300);ok(await p.isVisible('#gate'),'Antwort geht nur über die Schleuse');await p.click('#gateNo');
await p.keyboard.press('Escape');await p.waitForTimeout(200);
await cmd(':aufgaben');ok(await p.locator('.av-aufgaben .ta').count()>=3,'Aufgaben-App');await p.fill('.ta-add input','Testaufgabe bis Freitag');await p.press('.ta-add input','Enter');await p.waitForTimeout(400);
ok(await p.evaluate(()=>allTasks().some(x=>x.t.t==='Testaufgabe'&&x.t.due)),'Aufgabe in der App mit Frist');await p.keyboard.press('Escape');
// Widgets: Galerie, anpassen, zu allem
await cmd(':widget');await p.click('[data-wg="mail"]');await p.waitForTimeout(500);ok(await p.evaluate(()=>S.items.some(i=>i.type==='mail')),'Mail-Widget aus Galerie');
const wid=await p.evaluate(()=>S.items.find(i=>i.type==='today').id);
await p.evaluate(id=>openWidgetSettings(byId(id)),wid);await p.waitForTimeout(200);await p.selectOption('#dlgBody [name="view"]','monat');await p.selectOption('#dlgBody [name="style"]','tint');await p.click('#dlgActs .btn-dark');await p.waitForTimeout(300);
ok(await p.evaluate(id=>!!itemEl(id).querySelector('.mini-m')&&!!itemEl(id).querySelector('.card.w-tint'),wid),'Widget anpassen: Monat und Darstellung');
r=await cmd('Widget für Clara');ok(await p.evaluate(()=>S.items.some(i=>i.type==='ref'&&i.opt.kind==='contact')),'Widget zu einem Kontakt: '+r);
r=await cmd('mach ein widget aus den verträgen');ok(await p.evaluate(()=>S.items.some(i=>i.type==='ref'&&i.opt.kind==='folder')),'Widget zu einem Archiv-Ordner: '+r);
r=await cmd('stell den kalender auf woche');ok(await p.evaluate(id=>byId(id).opt.view==='woche',wid),'KI stellt Kalender-Widget um');
r=await cmd('mach den kalender größer');ok(/größer/.test(r),'KI macht Widget größer');
// Fenstergrößen
await cmd(':kontakte');const pw0=await p.evaluate(()=>$('#panel').offsetWidth);const g=await p.locator('#panel .grip.g-l').boundingBox();
await p.mouse.move(g.x+5,g.y+60);await p.mouse.down();await p.mouse.move(g.x-200,g.y+60,{steps:6});await p.mouse.up();
ok(await p.evaluate(w=>$('#panel').offsetWidth>w+150,pw0),'Seitenleiste lässt sich breiter ziehen');
await p.click('#panelMax');ok(await p.evaluate(()=>$('#panel').classList.contains('max')),'Seitenleiste groß öffnen');await p.click('#panelClose');
// Mindmap: Liste schräg darunter
await p.evaluate(()=>{const n=S.items.find(i=>i.title==='Kunde Nordwerk');flyToItem(n);});await p.waitForTimeout(700);
await p.hover('.it.k-node:has-text("Kunde Nordwerk") .node-t');await p.waitForTimeout(700);await p.hover('.rk:text-is("Kontakte")');await p.waitForTimeout(900);
const lay=await p.evaluate(()=>{const ks=[...document.querySelectorAll('.rk:not(.gone):not(.bye)')];const li=ks.filter(k=>k.classList.contains('rk-li')).map(k=>k.getBoundingClientRect());const par=ks.find(k=>k.textContent.trim()==='Kontakte').getBoundingClientRect();let self=0;const rs2=ks.map(k=>k.getBoundingClientRect());for(let i=0;i<rs2.length;i++)for(let j=i+1;j<rs2.length;j++){const a=rs2[i],c=rs2[j];if(a.left<c.right&&a.right>c.left&&a.top<c.bottom&&a.bottom>c.top)self++;}
 return {n:li.length,below:li.every(r=>r.top>=par.bottom-2),stacked:li.length>1&&Math.abs(li[0].left-li[1].left)<2||Math.abs(li[0].right-li[1].right)<2,ordered:li.length>1&&li[1].top>li[0].bottom-2,self};});
ok(lay.n===2&&lay.below&&lay.stacked&&lay.ordered&&lay.self===0,'Unterzweige als Liste schräg unten, untereinander, ohne Überlappung '+JSON.stringify(lay));
// KI kann, was man von Hand kann
r=await cmd('markiere Clara als wichtig');ok(await p.evaluate(()=>S.contacts.find(c=>/Clara/.test(c.name)).vip),'KI: Kontakt wichtig');
r=await cmd('Notiz zu Brandt: will Demo am Montag');ok(await p.evaluate(()=>S.contacts.find(c=>c.name==='Max Brandt').notes.some(n=>/Demo/.test(n.t))),'KI: Notiz an Kontakt');
r=await cmd('alle meldungen gelesen');ok(await p.evaluate(()=>S.inbox.every(m=>m.read)),'KI: Meldungen gelesen');
r=await cmd('sperre die Idee');ok(await p.evaluate(()=>S.items.some(i=>i.locked)),'KI: sperren');
r=await cmd('raster einrasten an');ok(await p.evaluate(()=>S.settings.snap===true),'KI: Einrasten');
await p.evaluate(()=>openCall(S.contacts[1]));await p.waitForTimeout(300);r=await cmd('mikro aus');ok(await p.evaluate(()=>CS&&!CS.mic),'KI: Mikro im Call');r=await cmd('auflegen');ok(await p.evaluate(()=>!CS),'KI: Call beenden');
if(await p.isVisible('#dlg'))await p.mouse.click(4,450);
r=await cmd('ich will malen');ok(await p.evaluate(()=>tool==='pen'),'KI: Malen per Satz');await p.keyboard.press('Escape');
// Einrichtung
await cmd(':einrichtung');ok(await p.isVisible('#coach'),'Einrichtung startet');await p.click('#coach [data-co="o0"]');await p.waitForTimeout(300);
await p.fill('#coach [name="name"]','Jana Test');await p.click('#coach [data-co="save"]');await p.waitForTimeout(300);ok(await p.evaluate(()=>S.card.name==='Jana Test'),'Einrichtung: Name übernommen');
await p.click('#coach [data-cm="Handy"]');await p.click('#coach [data-co="save"]');await p.waitForTimeout(300);
ok(/Handy-Screen/.test(await p.textContent('#coach h3')),'Einrichtung fragt nach Handy-Screen');
await p.evaluate(()=>{S.setup.i=SETUP.findIndex(s=>/LinkedIn-Profil zum Übertragen/.test(s.t));showSetup();});await p.waitForTimeout(300);
await p.click('#coach [data-co="o0"]');await p.waitForTimeout(1800);
ok(await p.evaluate(()=>S.card.name==='Lena Hartmann'&&S.card.fields.some(f=>f.k==='Über mich')),'LinkedIn-Daten übernommen (Beispiel)');
ok(await p.evaluate(()=>!!SP&&SP.app==='linkedin'),'LinkedIn im Splitscreen daneben');
await p.click('#coach [data-co="pause"]');await p.waitForTimeout(200);ok(!(await p.isVisible('#coach')),'Einrichtung pausierbar');
if(await p.evaluate(()=>!!SP))await p.evaluate(()=>closeSplit());
await p.evaluate(()=>{closePanel();S.items.forEach(i=>{if(i.type==='frame')i.collapsed=true});render();});await p.waitForTimeout(300);
const ov=await p.evaluate(()=>{const els=[...document.querySelectorAll('#items > .it:not(.hidden-in-frame)')];const bs=els.map(e=>{const it=byId(e.dataset.id);return {t:it.type,p:it.parent,id:it.id,b:boxOf(it)}}).filter(x=>x.b);let bad=[];for(let i=0;i<bs.length;i++)for(let j=i+1;j<bs.length;j++){const a=bs[i],c=bs[j];if(a.t==='frame'||c.t==='frame'){const F=a.t==='frame'?a:c,O=a.t==='frame'?c:a;if(O.p===F.id)continue;}const A=a.b,B=c.b;if(A.x<B.x+B.w&&A.x+A.w>B.x&&A.y<B.y+B.h&&A.y+A.h>B.y)bad.push(headingOf(byId(a.id))+' x '+headingOf(byId(c.id)));}return bad;});
ok(ov.length===0,'Nichts überlappt '+JSON.stringify(ov));
// Handy
const c2=await b.newContext({...devices['iPhone 13']});const m=await c2.newPage();const merr=[];m.on('pageerror',e=>merr.push(e.message));
await m.goto('http://127.0.0.1:'+PORT+'/');await m.evaluate(()=>localStorage.clear());await m.reload();await m.waitForTimeout(400);await m.tap('[data-role="Privat"]');await m.tap('#obGo');await m.waitForTimeout(1300);await m.tap('#tourSkip');await m.waitForTimeout(600);
await m.evaluate(()=>{makeDeviceScreen('phone',true);goHome();});await m.waitForTimeout(800);
ok(await m.evaluate(()=>{const f=byId(S.devices.phone),c=viewCenter();return Math.abs(c.x-(f.x+f.w/2))<40&&S.view.z>0.8;}),'Handy öffnet den Handy-Screen');
await m.fill('#cmd',':split');await m.press('#cmd','Enter');await m.waitForTimeout(600);
ok(await m.evaluate(()=>{const a=board.getBoundingClientRect(),q=$('#pane2').getBoundingClientRect();return a.width===innerWidth&&q.top>=a.bottom-1;}),'Splitscreen am Handy oben/unten');
await m.fill('#cmd',':split');await m.press('#cmd','Enter');await m.waitForTimeout(300);
await m.fill('#cmd',':einrichtung');await m.press('#cmd','Enter');await m.waitForTimeout(600);
ok(await m.evaluate(()=>{const r=$('#coach').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight;}),'Einrichtung passt aufs Handy');
await m.fill('#cmd',':mail');await m.press('#cmd','Enter');await m.waitForTimeout(500);
ok(await m.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Mail am Handy ohne Querscrollen');
console.log('ERRS',errs,merr);ok(errs.length===0&&merr.length===0,'keine Konsolenfehler');console.log('FAILS',fails);await b.close();})();
