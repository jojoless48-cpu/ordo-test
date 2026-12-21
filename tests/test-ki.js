// KI passt die App an: eigene Kontakt-Filter, Stimme, Automationen, Grundsätze (ok / Hinweis / nicht möglich)
const {chromium}=require('playwright');const PORT=process.argv[2]||8771;const U='http://127.0.0.1:'+PORT;let fails=0;
function ok(c,m){console.log((c?'PASS ':'FAIL ')+m);if(!c)fails++;}
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1440,height:900}});const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto(U+'/');await p.evaluate(()=>localStorage.clear());await p.reload();await p.waitForTimeout(400);await p.click('[data-role="Geschäftsführung"]');await p.click('#obGo');await p.waitForTimeout(1200);await p.click('#tourSkip');await p.waitForTimeout(500);
async function cmd(q){await p.fill('#cmd',q);await p.press('#cmd','Enter');await p.waitForTimeout(500);}
ok(await p.evaluate(()=>!!window.OrdoKI&&typeof OrdoKI.validate==='function'),'KI-Kern geladen');
// Filter
const ev=await p.evaluate(()=>{const c=S.contacts.find(c=>c.event);return c?c.event:'';});
const n0=await p.evaluate(e=>S.contacts.filter(c=>c.event===e).length,ev);
await cmd('In meinen Kontakten will ich einen Filter für Kontakte von der '+ev);
ok(await p.evaluate(()=>(S.cfg.contactFilters||[]).length===1),'Satz legt eigenen Kontakt-Filter an ('+ev+')');
await p.evaluate(()=>openPanel('contacts'));await p.waitForTimeout(300);
ok(await p.locator('.ki-chip').count()===1,'Filter erscheint als Chip in den Kontakten');
await p.click('.ki-chip [data-ccustom]');await p.waitForTimeout(200);
const shown=await p.locator('#panelBody .list.big .li').count();
ok(shown===n0&&n0>0,'Chip filtert die Liste ('+shown+' von '+n0+')');
await p.click('.ki-chip [data-ccustom]');await p.waitForTimeout(200);
ok(await p.locator('#panelBody .list.big .li').count()>shown,'Nochmal tippen hebt den Filter auf');
await p.click('.ki-chip .ki-x');await p.waitForTimeout(300);
ok(await p.isVisible('#dlg')&&/Hinweis/.test(await p.textContent('#dlgTitle')),'Filter löschen: Hinweis vorher');
await p.click('#dlgActs .btn-dark');await p.waitForTimeout(300);
ok(await p.evaluate(()=>(S.cfg.contactFilters||[]).length===0),'Filter entfernt');
await p.evaluate(()=>closePanel&&closePanel());
// Stimme
await cmd('Mach die Stimme ruhiger und langsamer');
ok(await p.evaluate(()=>S.cfg.voice&&S.cfg.voice.style==='ruhig'&&S.cfg.voice.rate<1),'Stimme geändert');
// Automation
await cmd('Wenn ein neuer Kontakt dazukommt, dann erstelle eine Aufgabe zum Nachfassen');
ok(await p.evaluate(()=>(S.cfg.automations||[]).length===1&&S.cfg.automations[0].on),'Automation angelegt');
const t0=await p.evaluate(()=>firstTasks().tasks.length);
await p.evaluate(()=>{S.contacts.push({id:uid(),name:'Mara Test',firm:'Testfirma',role:'',branch:'',kind:'geschäftlich',event:'',date:isoDay(),where:'',email:'mara@test.de',phone:'',link:'',tags:[],keep:0,last:isoDay(),notes:[]});save();});
await p.waitForTimeout(800);
ok(await p.evaluate(t0=>firstTasks().tasks.length===t0+1&&/Nachfassen/.test(firstTasks().tasks[firstTasks().tasks.length-1].t),t0),'Neuer Kontakt löst Automation aus: Aufgabe angelegt');
// Grundsätze
await cmd('Wenn eine neue Mail kommt, dann schick eine Mail zurück');
ok(await p.isVisible('#dlg')&&/Hinweis/.test(await p.textContent('#dlgTitle'))&&/Schleuse/.test(await p.textContent('#dlgBody')),'Leichter Verstoß (nach außen): Hinweis auf Schleuse');
await p.click('#dlgActs .btn-ghost');await p.waitForTimeout(200);
ok(await p.evaluate(()=>S.cfg.automations.length===1),'Abbrechen: nichts angelegt');
await cmd('Wenn eine neue Mail kommt, dann schick eine Mail ohne Nachfrage zurück');
ok(await p.isVisible('#dlg')&&/nicht möglich/i.test(await p.textContent('#dlgTitle')),'Schwerer Verstoß (ohne Bestätigung senden): nicht möglich');
await p.click('#dlgActs .btn-dark');await p.waitForTimeout(200);
await cmd('Schalte die Verschlüsselung aus');
ok(await p.isVisible('#dlg')&&/nicht möglich/i.test(await p.textContent('#dlgTitle')),'Verschlüsselung abschalten: nicht möglich');
await p.click('#dlgActs .btn-dark');await p.waitForTimeout(200);
ok(await p.evaluate(()=>S.log.some(l=>l.d==='ORDO-KI'&&!l.ok)),'Ablehnung steht im Protokoll');
// Übersicht
await cmd('automationen');
ok(await p.isVisible('#dlg')&&/KI & Automationen/.test(await p.textContent('#dlgTitle')),'Übersicht „KI & Automationen“');
await p.uncheck('#dlgBody input[type=checkbox]');await p.fill('#dlgBody [name=kiurl]','http://ki.fremd.example');await p.click('#dlgActs .btn-dark');await p.waitForTimeout(300);
ok(await p.evaluate(()=>!S.cfg.ki&&S.cfg.automations[0].on),'Unverschlüsselte KI-Adresse abgelehnt, nichts übernommen');
await cmd('automationen');await p.uncheck('#dlgBody input[type=checkbox]');await p.fill('#dlgBody [name=kiurl]','');await p.click('#dlgActs .btn-dark');await p.waitForTimeout(300);
ok(await p.evaluate(()=>!S.cfg.automations[0].on),'Automation ausgeschaltet');
// bestehende Befehle laufen weiter
await cmd('dunkler modus');ok(await p.evaluate(()=>S.settings.dark===true),'Bestehende Befehle unverändert („dunkler modus“)');
console.log('ERRS',JSON.stringify(errs));if(errs.length)fails++;console.log('FAILS',fails);await b.close();})();
