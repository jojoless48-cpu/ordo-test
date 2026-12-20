const {chromium}=require('playwright');const D=require('path').join(__dirname,'shots','v3')+'/';
const PORT=process.argv[2]||8771;let fails=0;
function ok(c,m){console.log((c?'PASS ':'FAIL ')+m);if(!c)fails++;}
(async()=>{const b=await chromium.launch();
const p=await b.newPage({viewport:{width:1440,height:900}});const errs=[];p.on('pageerror',e=>errs.push('PE '+e.message));p.on('console',m=>{if(m.type()==='error'&&!/TUNNEL|fonts|Failed to load resource/.test(m.text()))errs.push(m.text())});
p.on('dialog',d=>d.accept());
await p.goto('http://127.0.0.1:'+PORT+'/');await p.evaluate(()=>localStorage.clear());await p.reload();await p.waitForTimeout(400);
await p.click('[data-role="Geschäftsführung"]');await p.click('#obGo');await p.waitForTimeout(1300);
await p.click('#tourSkip');await p.waitForTimeout(800);
const ov=()=>p.evaluate(()=>{const els=[...document.querySelectorAll('#items > .it:not(.hidden-in-frame)')];const bs=els.map(e=>{const id=e.dataset.id,it=byId(id);return {id,b:boxOf(it),p:it.parent,t:it.type}}).filter(x=>x.b);let bad=[];for(let i=0;i<bs.length;i++)for(let j=i+1;j<bs.length;j++){const a=bs[i],c=bs[j];if(a.t==='frame'&&c.t==='frame'){}else if(a.t==='frame'||c.t==='frame'){const F=a.t==='frame'?a:c,O=a.t==='frame'?c:a;if(O.p===F.id)continue;}const A=a.b,B=c.b;if(A.x<B.x+B.w&&A.x+A.w>B.x&&A.y<B.y+B.h&&A.y+A.h>B.y)bad.push(headingOf(byId(a.id))+' x '+headingOf(byId(c.id)));}return bad;});
ok((await ov()).length===0,'Startlayout ohne Überlappung '+JSON.stringify(await ov()));
// Mindmap
await p.hover('.it.k-node:has-text("Kunde Nordwerk") .node-t');await p.waitForTimeout(700);
const rad=await p.evaluate(()=>{const it=S.items.find(i=>i.title==='Kunde Nordwerk'),el=itemEl(it.id),r=el.querySelector('.node-t').getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;const ks=[...el.querySelectorAll('.rk:not(.gone):not(.bye)')].map(k=>{const q=k.getBoundingClientRect();return {t:k.textContent,x:q.left+q.width/2-cx,y:q.top+q.height/2-cy,r:q}});
 const others=[...document.querySelectorAll('#items > .it:not(.hidden-in-frame)')].filter(e=>e!==el).map(e=>e.getBoundingClientRect());
 let hit=0;ks.forEach(k=>{others.forEach(o=>{if(k.r.left<o.right&&k.r.right>o.left&&k.r.top<o.bottom&&k.r.bottom>o.top)hit++;});});
 let self=0;for(let i=0;i<ks.length;i++)for(let j=i+1;j<ks.length;j++){const a=ks[i].r,c=ks[j].r;if(a.left<c.right&&a.right>c.left&&a.top<c.bottom&&a.bottom>c.top)self++;}
 return {ks:ks.map(k=>({t:k.t,x:Math.round(k.x),y:Math.round(k.y)})),hit,self,focus:board.classList.contains('focusing')};});
console.log(JSON.stringify(rad.ks));
ok(rad.ks.length===4,'4 Zweige sichtbar');
ok(rad.ks[0].x<0&&rad.ks[0].y<0,'Erster Zweig oben links');
ok(rad.ks[1].x>rad.ks[0].x||rad.ks[1].y<rad.ks[0].y,'Zweiter im Uhrzeigersinn');
ok(rad.hit===0,'Zweige überlappen keine anderen Objekte ('+rad.hit+')');ok(rad.self===0,'Zweige überlappen sich nicht');ok(rad.focus,'Rest wird abgedunkelt');
await p.screenshot({path:D+'f-radial.png'});
await p.hover('.rk:has-text("Angebote")');await p.waitForTimeout(600);
const vis=await p.$$eval('.rk:not(.gone):not(.bye)',a=>a.map(x=>x.textContent));
ok(vis.includes('Angebot 2026')&&!vis.includes('Calls'),'Unterzweige auf, Geschwister zu: '+vis.join('|'));
await p.screenshot({path:D+'f-radial2.png'});
await p.mouse.click(1000,780);await p.waitForTimeout(400);
ok(await p.locator('.it.r-open').count()===0,'Klick daneben schließt');
await p.dblclick('.it.k-node:has-text("Recherche") .node-t');await p.waitForTimeout(500);await p.mouse.click(1000,780);await p.waitForTimeout(400);
ok(await p.locator('.it.pinned.r-open').count()===1,'Doppelklick fixiert');
await p.dblclick('.it.k-node:has-text("Recherche") .node-t');await p.waitForTimeout(300);await p.mouse.click(1000,780);await p.waitForTimeout(400);
// Messe hover
await p.hover('.it.k-frame .frame-t:has-text("Messe")');await p.waitForTimeout(700);
ok((await p.$$eval('.it.k-frame .rk:not(.gone):not(.bye)',a=>a.map(x=>x.textContent))).length>=4,'Messe zeigt Überschriften beim Hovern');
await p.mouse.click(1000,780);await p.waitForTimeout(300);
// Drag sticky onto calc -> should settle
const st=p.locator('.it.k-sticky').first();const sb=await st.boundingBox();const cb=await p.locator('.it.k-calc').boundingBox();
await p.mouse.move(sb.x+30,sb.y+30);await p.mouse.down();await p.mouse.move(cb.x+40,cb.y+40,{steps:10});await p.mouse.up();await p.waitForTimeout(500);
ok((await ov()).length===0,'Nach Loslassen keine Überlappung '+JSON.stringify(await ov()));
// undo
await p.keyboard.press('Control+z');await p.waitForTimeout(400);
const sb2=await st.boundingBox();ok(Math.abs(sb2.x-sb.x)<3,'Rückgängig stellt Position wieder her');
// resize via handle
await st.click();await p.waitForTimeout(200);const rsb=await p.locator('.it.k-sticky.selected .rs').boundingBox();
await p.mouse.move(rsb.x+8,rsb.y+8);await p.mouse.down();await p.mouse.move(rsb.x+120,rsb.y+60,{steps:6});await p.mouse.up();await p.waitForTimeout(400);
const w=await p.evaluate(()=>S.items.find(i=>i.type==='sticky'&&!i.parent).w);ok(w>250,'Größer ziehen: Breite '+w);
ok((await ov()).length===0,'Nach Größe ändern keine Überlappung '+JSON.stringify(await ov()));
// dot menu sticker
await st.hover();await p.click('.it.k-sticky.selected .dot-btn');await p.waitForTimeout(250);
ok(await p.isVisible('#itemMenu'),'Punkt-Menü offen');
const imTxt=await p.textContent('#itemMenu');ok(/Verknüpft/.test(imTxt),'Menü zeigt automatische Verknüpfungen');
await p.screenshot({path:D+'f-menu.png'});
await p.click('#itemMenu [data-im="stk:Wichtig"]');await p.waitForTimeout(200);
ok(await p.locator('.it.k-sticky .stk:has-text("Wichtig")').count()===1,'Sticker gesetzt');
// attach by drag onto branch
await p.mouse.click(1000,780);
const sb3=await st.boundingBox();await p.mouse.move(sb3.x+30,sb3.y+30);await p.mouse.down();
const nt=await p.locator('.it.k-node:has-text("Kunde Nordwerk") .node-t').boundingBox();
await p.mouse.move(nt.x+nt.width/2,nt.y+nt.height/2,{steps:10});await p.waitForTimeout(400);
const nb=await p.locator('.rk:has-text("Notizen")').boundingBox();
await p.mouse.move(nb.x+nb.width/2,nb.y+nb.height/2,{steps:8});await p.waitForTimeout(300);await p.mouse.up();await p.waitForTimeout(400);
ok(/Angehängt an Kunde Nordwerk › Notizen/.test(await p.textContent('#toastText')),'Notiz an Zweig gehängt');
await p.mouse.click(1000,780);await p.waitForTimeout(300);
// KI commands
async function cmd(q,wait){await p.fill('#cmd',q);await p.press('#cmd','Enter');await p.waitForTimeout(wait||500);return (await p.isVisible('#toast'))?await p.textContent('#toastText'):'';}
const tests=[
 ['mach drei gelbe Zettel mit meinen Aufgaben für heute',/3 Zettel/],
 ['erinnere mich morgen um 9 an das Angebot',/morgen um 09:00/],
 ['aufgabe Rechnung prüfen bis übermorgen',/Aufgabe angelegt/],
 ['termin Zahnarzt am 3.1. um 10 mit Brandt',/Termin eingetragen.*Max Brandt/],
 ['mindmap Urlaub: Strand, Packliste, Budget',/3 Zweigen/],
 ['mindmap zu Nordwerk',/Mindmap „Nordwerk“/],
 ['19% von 2400',/456/],
 ['2400 netto in brutto',/2\.856/],
 ['rechne 12 mal 7 plus 1',/85/],
 ['wie viele tage bis 31.12.',/Tage/],
 ['was steht heute an',/Termin|Aufgabe/],
 ['wer ist Winkler',/Jonas Winkler/],
 ['wann habe ich Brandt kennengelernt',/02\.09\.2026/],
 ['verknüpfe Idee mit Messe',/Verknüpft/],
 ['kleb Erledigt-Sticker auf Messe',/Sticker/],
 ['fass die Messe zusammen',/Messe Brüssel 2026: \d+ Inhalte/],
 ['Messe morgen als Start',/öffnet ORDO direkt/],
 ['ab 19 uhr keine meldungen',/Ab 19 Uhr/],
 ['zeig mir immer den erweiterten rechner',/immer erweitert/],
 ['sag mir bescheid wenn Winkler schreibt',/Gemerkt/],
 ['timer 25 minuten',/Timer läuft/],
 ['notizz: Testnotiz mit Tippfehler',/Notiz erstellt/],
 ['räum auf',/Aufgeräumt/],
 ['notfall knopf einbauen',/ORDO-Team/],
 ['bereich Kunde Wolf',/angelegt/],
 ['notiz: Angebot schicken und dann aufgabe Angebot schicken bis morgen',/Notiz erstellt.*Aufgabe angelegt/],
 ['xyzqq blub',/nicht verstanden|Meintest/]
];
for(const [q,re] of tests){const r=await cmd(q,650);ok(re.test(r),'KI: '+q+' → '+r.slice(0,110));if(await p.isVisible('#panel'))await p.click('#panelClose');if(await p.isVisible('#dlg'))await p.click('#dlgActs button');}
ok((await ov()).length===0,'Nach allen KI-Befehlen keine Überlappung '+JSON.stringify(await ov()));
await p.screenshot({path:D+'f-afterai.png'});
// suggestions
await p.fill('#cmd','winkl');await p.waitForTimeout(300);ok(/Jonas Winkler/.test(await p.textContent('#sugg')),'Vorschlagsliste findet Kontakt');
await p.press('#cmd','Escape');
// gate
const g=await cmd('teile Idee auf linkedin',400);ok(await p.isVisible('#gate'),'Schleuse erscheint beim Teilen');await p.click('#gateNo');await p.waitForTimeout(200);
// contacts panel
await p.click('#meBtn');await p.click('#meMenu [data-panel="contacts"]');await p.waitForTimeout(400);
const n0=await p.locator('#panelBody .li').count();ok(n0===7,'Kontakte-Liste '+n0);
await p.click('[data-cmore]');await p.selectOption('[data-cf="event"]','Messe Brüssel 2026');await p.waitForTimeout(200);
ok(await p.locator('#panelBody .li').count()===2,'Filter Ereignis');
await p.click('[data-csave]');await p.waitForTimeout(300);ok(await p.locator('.it.k-contactsw').count()>=2,'Filter als Widget gespeichert');
await p.click('[data-creset]');await p.click('[data-copen]');await p.waitForTimeout(300);ok(await p.isVisible('.hero'),'Kontakt-Detail');
await p.fill('[data-cnote] input','Rückruf bis Freitag');await p.press('[data-cnote] input','Enter');await p.waitForTimeout(300);
ok(/Rückruf bis Freitag/.test(await p.textContent('#panelBody')),'Notiz am Kontakt');
await p.click('[data-cback]');await p.click('[data-cnew]');await p.fill('#cform [name=name]','Max Brant');await p.click('#cform button[type=submit]');await p.waitForTimeout(300);
ok(await p.isVisible('#dlg')&&/gibt es schon/.test(await p.textContent('#dlgTitle')),'Dubletten-Erkennung');await p.click('#dlgActs .btn-dark');await p.waitForTimeout(300);
await p.click('#panelClose');
// card
await p.click('#meBtn');await p.click('#meMenu [data-panel="card"]');await p.waitForTimeout(1500);
const k1=await p.locator('#panelBody .sec').first().locator('.kv').count();await p.click('[data-lvl="4"]');await p.waitForTimeout(300);const k4=await p.locator('#panelBody .sec').first().locator('.kv').count();
ok(k4>k1,'Karten-Stufen zeigen mehr Felder ('+k1+'→'+k4+')');
console.log('QR:',(await p.innerHTML('#qrBox')).slice(0,60));
await p.click('#panelClose');
// inbox
await p.click('#meBtn');await p.click('#meMenu [data-panel="inbox"]');await p.waitForTimeout(300);ok(await p.locator("#panelBody .msg").count()>=1,'Meldungen da');ok(/Weil|Fristen|Du /.test(await p.textContent('#panelBody .why')),'Begründung pro Meldung');
await p.click('#panelBody [data-mless]');await p.waitForTimeout(200);await p.click('#panelClose');
// archive
await p.click('#meBtn');await p.click('#meMenu [data-panel="archive"]');await p.waitForTimeout(300);
await p.click('[data-aopen="f1"]');await p.waitForTimeout(1900);ok(/Vertrag Kessler/.test(await p.textContent('#panelBody')),'Vier-Augen-Ordner geöffnet');
await p.click('[data-aback]');await p.click('[data-aok]');await p.waitForTimeout(200);await p.click('#panelClose');
// integrations
await p.click('#meBtn');await p.click('#meMenu [data-panel="integrations"]');await p.waitForTimeout(300);await p.click('[data-icon="Notion"]');await p.waitForTimeout(200);ok(await p.isVisible('#gate'),'Integration über Schleuse');await p.click('#gateYes');await p.waitForTimeout(600);
ok(await p.locator('.it.k-node:has-text("Notion")').count()===1,'Integration als Mindmap');if(await p.isVisible('#panel'))await p.click('#panelClose');
// templates
await p.click('#meBtn');await p.click('#meMenu [data-panel="templates"]');await p.waitForTimeout(300);await p.click('[data-tpl="1"]');await p.waitForTimeout(800);
ok(await p.locator('.it.k-frame:has-text("Team-Meeting")').count()>=2,'Vorlage eingefügt');
// security
await p.click('#meBtn');await p.click('#meMenu [data-panel="security"]');await p.waitForTimeout(300);ok(await p.locator('#panelBody .log li').count()>3,'Protokoll gefüllt');await p.click('#panelClose');
// settings dark
await p.click('#meBtn');await p.click('#meMenu [data-panel="settings"]');await p.waitForTimeout(300);await p.click('[data-theme="dark"]');await p.waitForTimeout(300);
ok(await p.evaluate(()=>document.documentElement.classList.contains('dark')),'Dunkler Modus');await p.click('#panelClose');await p.screenshot({path:D+'f-dark.png'});
await p.click('#meBtn');await p.click('#meMenu [data-panel="settings"]');await p.click('[data-theme="light"]');await p.click('#panelClose');
// marquee select + delete + undo
const cnt0=await p.evaluate(()=>S.items.length);
await p.keyboard.down('Shift');await p.mouse.move(80,120);await p.mouse.down();await p.mouse.move(700,500,{steps:8});await p.mouse.up();await p.keyboard.up('Shift');await p.waitForTimeout(200);
const selN=await p.evaluate(()=>sel.length);ok(selN>=1,'Mehrfachauswahl per Shift-Ziehen ('+selN+')');
await p.keyboard.press('Delete');await p.waitForTimeout(300);await p.keyboard.press('Control+z');await p.waitForTimeout(400);
ok(await p.evaluate(()=>S.items.length)===cnt0,'Löschen und Rückgängig');
// call
await p.click('#meBtn');await p.click('#meMenu [data-act="call"]');await p.waitForTimeout(800);
ok(!(await p.locator('#callSide.open').count()),'Call: Übersicht zuerst versteckt');
await p.screenshot({path:D+'f-call.png'});
await p.waitForTimeout(2200);await p.hover('#callDot');await p.waitForTimeout(600);ok(await p.locator('#callSide.open').count()===1,'Hover auf Punkt öffnet Übersicht');
await p.click('[data-ctab="req"]');await p.waitForTimeout(200);ok(/KI mithören/.test(await p.textContent('#callSide')),'KI-Vertretung-Anfrage');await p.click('[data-creq="ai-yes"]');await p.waitForTimeout(200);
await p.click('[data-ctab="chat"]');await p.fill('[data-cchat] input','Hallo');await p.press('[data-cchat] input','Enter');await p.waitForTimeout(300);
await p.click('[data-ctab="pins"]');await p.fill('[data-cpin] input','Budget 2027 klären');await p.press('[data-cpin] input','Enter');
await p.click('[data-ctab="info"]');await p.click('[data-cconsent]');await p.waitForTimeout(2400);
await p.click('[data-ctab="people"]');await p.click('[data-cp="Max Brandt"]');await p.waitForTimeout(200);ok(/Kennengelernt/.test(await p.textContent('#callSide')),'Profil per Klick im Call');
await p.screenshot({path:D+'f-call2.png'});
await p.mouse.click(300,500);await p.mouse.move(700,700);await p.waitForTimeout(150);await p.click("[data-c=end]");await p.waitForTimeout(800);
ok(!(await p.isVisible('#call')),'Call beendet');ok(/Zusammenfassung/.test(await p.textContent('#toastText')),'Zusammenfassung nach Zustimmung');
if(await p.isVisible('#dlg'))await p.click('#dlgActs button');
// messe mode
await p.click('#meBtn');await p.click('#meMenu [data-act="messe"]');await p.waitForTimeout(800);
await p.fill('#mForm [name=name]','Paula Neumann');await p.fill('#mForm [name=firm]','Neumann Logistik');await p.click('#mForm button[type=submit]');await p.waitForTimeout(300);
ok(await p.evaluate(()=>S.contacts.some(c=>c.name==='Paula Neumann'&&c.event==='Messe Brüssel 2026')),'Messe-Modus legt Kontakt mit Ereignis an');
await p.screenshot({path:D+'f-messe.png'});await p.click('[data-mx]');
// upload
await p.setInputFiles('#fileIn',[D+'../foto.jpg',D+'../notiz.txt']);await p.waitForTimeout(900);
ok(await p.locator('.it.k-image').count()===1&&await p.locator('.it.k-file').count()>=1,'Foto und Datei hochgeladen');
ok((await ov()).length===0,'Am Ende keine Überlappung '+JSON.stringify(await ov()));
await p.click('#zoomVal');await p.keyboard.press('Shift+Digit1');await p.waitForTimeout(800);await p.screenshot({path:D+'f-all.png'});
await p.reload();await p.waitForTimeout(600);ok(await p.evaluate(()=>S.contacts.some(c=>c.name==='Paula Neumann')),'Gespeichert nach Neuladen');
console.log('ERRS',errs);console.log('FAILS',fails);
await b.close();})();