// Terminserien: einzelne Termine verschieben, ausfallen lassen, ab einem Tag ändern, Serie beenden (Fenster und Sätze)
const {chromium}=require('playwright');const PORT=process.argv[2]||8771;const U='http://127.0.0.1:'+PORT;let fails=0;
function ok(c,m){console.log((c?'PASS ':'FAIL ')+m);if(!c)fails++;}
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1440,height:900}});const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
// Feste Uhr (Mittwoch, 6.1.2027, 7 Uhr), damit Wochentage und „nächster Termin“ immer gleich sind
await p.clock.install({time:new Date(2027,0,6,7,0,0)});
await p.goto(U+'/');await p.evaluate(()=>localStorage.clear());await p.reload();await p.waitForTimeout(400);await p.click('[data-role="Geschäftsführung"]');await p.click('#obGo');await p.waitForTimeout(1200);await p.click('#tourSkip');await p.waitForTimeout(400);
async function cmd(q){await p.evaluate(()=>{document.querySelector('#toastText').textContent='';});await p.fill('#cmd',q);await p.press('#cmd','Enter');await p.waitForTimeout(300);return p.textContent('#toastText');}
const on=(d,t)=>p.evaluate(([d,t])=>eventsOn(d).filter(e=>e.t===t).map(e=>e.time).join(','),[d,t]);
const reset=()=>p.evaluate(()=>{S.events=S.events.filter(e=>!e.rep&&!e.sid);save();render();});
const pick=async l=>{await p.locator('#dlgActs button',{hasText:l}).first().click();await p.waitForTimeout(250);};
let r;
// Tägliche Serie, Sätze
await cmd('täglich um 8 Standup');ok(await on('2027-01-07','Standup')==='08:00','Tägliche Serie angelegt');
r=await cmd('Verschiebe den Standup morgen auf 10 Uhr');ok(/Verschoben: Standup auf morgen, 10:00/.test(r)&&await on('2027-01-07','Standup')==='10:00'&&await on('2027-01-08','Standup')==='08:00','Nur morgen verschoben: '+r);
r=await cmd('Verschiebe den Standup morgen auf 11 Uhr');ok(await on('2027-01-07','Standup')==='11:00'&&await p.evaluate(()=>S.events.filter(e=>e.t==='Standup').length)===2,'Herausgelöster Termin wird selbst verschoben: '+r);
r=await cmd('Standup am Freitag fällt aus');ok(/Fällt aus/.test(r)&&await on('2027-01-08','Standup')===''&&await on('2027-01-09','Standup')==='08:00','Einzelner Tag fällt aus: '+r);
await p.click('#toastAct');await p.waitForTimeout(250);ok(await on('2027-01-08','Standup')==='08:00','Rückgängig holt den Tag zurück');
r=await cmd('Übermorgen fällt der Standup aus');ok(await on('2027-01-08','Standup')==='','Satzstellung „Übermorgen fällt … aus“: '+r);
r=await cmd('Standup am Freitag findet doch statt');ok(await on('2027-01-08','Standup')==='08:00','Findet doch statt: '+r);
r=await cmd('Standup morgen findet wieder statt');ok(await on('2027-01-07','Standup')==='08:00','Verschobener Termin zurück in die Serie: '+r);
r=await cmd('Sag den Standup am 12.1. ab');ok(await on('2027-01-12','Standup')==='','„Sag … am 12.1. ab“: '+r);
r=await cmd('Verschiebe den Standup auf 9 Uhr');ok(await p.isVisible('#dlg')&&await p.locator('#dlgActs button').count()===4,'Ohne Tag: Rückfrage Nur/Ab/Alle');
await p.screenshot({path:__dirname+'/shots/v3/serie-frage.png'});await pick('Alle');ok(await on('2027-01-20','Standup')==='09:00'&&await on('2027-01-12','Standup')==='','Alle verschoben, Ausfall bleibt');
r=await cmd('Verschiebe den Standup ab 15.1. auf 7 Uhr');ok(await on('2027-01-14','Standup')==='09:00'&&await on('2027-01-15','Standup')==='07:00','Ab 15.1. andere Uhrzeit: '+r);
ok(await p.evaluate(()=>upcoming(30).filter(x=>x.e.t==='Standup').length)===30,'Kein Tag doppelt oder verloren (31 Tage, 1 Ausfall)');
r=await cmd('Welche Serien habe ich?');ok(/Standup \(täglich/.test(r),'Serien auflisten: '+r);
r=await cmd('Lösche den Termin Standup');ok(await p.isVisible('#dlg'),'Löschen fragt nach');await p.mouse.click(4,450);await p.waitForTimeout(200);ok(await on('2027-01-07','Standup')==='09:00','Daneben klicken ändert nichts');
await reset();
// Wöchentliche Serie, Wochentag, Ende
r=await cmd('jeden Montag 9 Uhr Teamrunde bis 8.2.');ok(/bis 08\.02\.2027/.test(r)&&await on('2027-02-08','Teamrunde')==='09:00'&&await on('2027-02-15','Teamrunde')==='','Serie mit Ende: '+r);
r=await cmd('Verschiebe die Teamrunde am Montag auf Dienstag 10 Uhr');ok(await on('2027-01-11','Teamrunde')===''&&await on('2027-01-12','Teamrunde')==='10:00'&&await on('2027-01-18','Teamrunde')==='09:00','Montag auf Dienstag derselben Woche: '+r);
r=await cmd('Teamrunde am Mittwoch fällt aus');ok(/gibt es keinen Termin/.test(r),'Falscher Tag wird erklärt: '+r);
r=await cmd('Verschiebe alle Termine Teamrunde auf Donnerstag');ok(await on('2027-01-21','Teamrunde')==='09:00'&&await on('2027-01-18','Teamrunde')===''&&await on('2027-01-14','Teamrunde')===''&&await on('2027-01-12','Teamrunde')==='10:00','Alle auf Donnerstag, Einzeltermin bleibt: '+r);
r=await cmd('Beende die Serie Teamrunde am 22.1.');ok(await on('2027-01-21','Teamrunde')==='09:00'&&await on('2027-01-28','Teamrunde')==='','Serie beenden: '+r);
await reset();
// Fenster
await cmd('täglich um 8 Standup');await cmd('öffne kalender');await p.evaluate(()=>{AV.view='woche';rerenderApps();});await p.waitForTimeout(200);
const open=async d=>{await p.locator('#appview [data-evday="'+d+'"]',{hasText:'Standup'}).first().click();await p.waitForTimeout(200);};
await open('2027-01-08');ok(await p.inputValue('#dlgBody [name="day"]')==='2027-01-08'&&await p.inputValue('#dlgBody [name="scope"]')==='one'&&!(await p.isVisible('#dlgBody [name="rep"]')),'Fenster zeigt den angeklickten Tag, Vorgabe „Nur diesen Termin“');
await p.screenshot({path:__dirname+'/shots/v3/serie-fenster.png'});
await p.fill('#dlgBody [name="time"]','12:30');await pick('Speichern');ok(await on('2027-01-08','Standup')==='12:30'&&await on('2027-01-09','Standup')==='08:00','Fenster: nur dieser Termin');
await open('2027-01-08');ok(/Aus der Serie gelöst, ursprünglich 08\.01\.2027/.test(await p.textContent('#dlgBody')),'Herausgelöster Termin nennt seine Serie');await p.screenshot({path:__dirname+'/shots/v3/serie-einzeln.png'});await pick('Zurück in die Serie');ok(await on('2027-01-08','Standup')==='08:00','Zurück in die Serie');
await open('2027-01-09');await pick('Löschen');ok(await on('2027-01-09','Standup')===''&&await on('2027-01-10','Standup')==='08:00','Fenster: nur dieser Tag gelöscht');
await open('2027-01-10');await p.click('[data-evback="2027-01-09"]');await p.waitForTimeout(150);ok(await on('2027-01-09','Standup')==='08:00'&&await p.isVisible('#dlg')&&!(await p.isVisible('[data-evoff]')),'Ausgefallenen Tag im Fenster zurückholen');
await p.selectOption('#dlgBody [name="scope"]','from');ok(await p.isVisible('#dlgBody [name="until"]'),'Ab diesem: Wiederholung und Ende einstellbar');await p.fill('#dlgBody [name="until"]','2027-01-15');await p.fill('#dlgBody [name="time"]','08:30');await pick('Speichern');
ok(await on('2027-01-09','Standup')==='08:00'&&await on('2027-01-10','Standup')==='08:30'&&await on('2027-01-15','Standup')==='08:30'&&await on('2027-01-16','Standup')==='','Fenster: ab diesem mit Ende');
await open('2027-01-07');await p.selectOption('#dlgBody [name="scope"]','all');await p.selectOption('#dlgBody [name="rep"]','');await pick('Speichern');ok(await on('2027-01-07','Standup')==='08:00'&&await on('2027-01-08','Standup')==='','Wiederholung abschalten');
await p.click('[data-cnew="1"]');await p.fill('#dlgBody [name="t"]','Jour fixe');await p.fill('#dlgBody [name="day"]','2027-01-07');await p.selectOption('#dlgBody [name="rep"]','w');await pick('Eintragen');ok(await on('2027-01-14','Jour fixe')==='10:00'&&await on('2027-01-15','Jour fixe')==='','Neue wöchentliche Serie im Fenster');
await p.evaluate(()=>eventDialog({t:'Aus einer Mail',day:'2027-01-08',time:'10:00'}));await pick('Eintragen');ok(await on('2027-01-08','Aus einer Mail')==='10:00','Vorausgefüllter Termin (z. B. aus einer Mail) wird wirklich eingetragen');
// Normale Termine bleiben unberührt
await p.click('[data-av="close"]');await cmd('Termin morgen 15 Uhr Friseur');r=await cmd('Verschiebe den Termin Friseur auf Donnerstag 16 Uhr');ok(/Verschoben: Friseur/.test(r)&&!(await p.isVisible('#dlg')),'Einzeltermin wie bisher: '+r);
ok(await p.evaluate(()=>{flushSave();return JSON.parse(localStorage.getItem(KEY)).events.some(e=>e.t==='Jour fixe'&&e.rep==='w');}),'Serie ist gespeichert');
// Handy
const m=await b.newPage({viewport:{width:390,height:844}});m.on('pageerror',e=>errs.push(e.message));await m.goto(U+'/');await m.evaluate(()=>localStorage.clear());await m.reload();await m.waitForTimeout(400);await m.click('[data-role="Geschäftsführung"]');await m.click('#obGo');await m.waitForTimeout(1200);await m.click('#tourSkip');
await m.evaluate(()=>{const e={id:uid(),t:'Standup',day:isoDay(),time:'08:00',rep:'d'};S.events.push(e);const o=seriesDetach(e,isoDay(addDays(1)),{time:'09:00'});eventDialog(o);});await m.waitForTimeout(300);await m.screenshot({path:__dirname+'/shots/v3/serie-handy.png'});
ok(await m.evaluate(()=>{const f=document.querySelector('#dlg .modal').getBoundingClientRect();return f.left>=0&&f.right<=innerWidth&&f.bottom<=innerHeight&&[...document.querySelectorAll('#dlgActs button')].every(b=>{const r=b.getBoundingClientRect();return r.left>=f.left&&r.right<=f.right;});}),'Handy: Fenster und Knöpfe passen');
console.log('ERRS',errs);if(errs.length)fails++;console.log('FAILS',fails);await b.close();})();
