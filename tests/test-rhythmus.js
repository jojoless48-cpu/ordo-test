// Terminserien mit Rhythmus: alle zwei Wochen, mehrere Wochentage, werktags, monatlich, vierteljährlich (Sätze, Fenster, Handy)
const {chromium}=require('playwright');const PORT=process.argv[2]||8771;const U='http://127.0.0.1:'+PORT;let fails=0;
function ok(c,m){console.log((c?'PASS ':'FAIL ')+m);if(!c)fails++;}
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1440,height:900}});const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
// Feste Uhr (Mittwoch, 6.1.2027, 7 Uhr)
await p.clock.install({time:new Date(2027,0,6,7,0,0)});
await p.goto(U+'/');await p.evaluate(()=>localStorage.clear());await p.reload();await p.waitForTimeout(400);await p.click('[data-role="Geschäftsführung"]');await p.click('#obGo');await p.waitForTimeout(1200);await p.click('#tourSkip');await p.waitForTimeout(400);
async function cmd(q){await p.evaluate(()=>{document.querySelector('#toastText').textContent='';});await p.fill('#cmd',q);await p.press('#cmd','Enter');await p.waitForTimeout(300);return p.textContent('#toastText');}
const on=(d,t)=>p.evaluate(([d,t])=>eventsOn(d).filter(e=>e.t===t).map(e=>e.time).join(','),[d,t]);
const days=async(t,list)=>(await Promise.all(list.map(d=>on(d,t)))).map(x=>x?1:0).join('');
const pick=async l=>{await p.locator('#dlgActs button',{hasText:l}).first().click();await p.waitForTimeout(250);};
let r;
// Sätze: neue Serien
r=await cmd('alle zwei Wochen Dienstag 10 Uhr Jour fixe');ok(/Jour fixe, alle zwei Wochen am Dienstag, 10:00 Uhr/.test(r)&&await days('Jour fixe',['2027-01-12','2027-01-19','2027-01-26','2027-02-02'])==='1010','Alle zwei Wochen: '+r);
r=await cmd('jeden Montag und Mittwoch 9 Uhr Sport');ok(/jeden Montag und Mittwoch, 09:00 Uhr/.test(r)&&await days('Sport',['2027-01-06','2027-01-07','2027-01-11','2027-01-12','2027-01-13'])==='10101','Mehrere Wochentage: '+r);
r=await cmd('werktags 8:30 Standup');ok(/Standup, werktags, 08:30 Uhr/.test(r)&&await days('Standup',['2027-01-08','2027-01-09','2027-01-10','2027-01-11'])==='1001','Werktags: '+r);
r=await cmd('monatlich am 31. 10 Uhr Abrechnung');ok(/monatlich am 31\., 10:00 Uhr/.test(r)&&await days('Abrechnung',['2027-01-31','2027-02-28','2027-03-01','2027-03-31','2027-04-30'])==='11011','Monatlich, kurzer Monat nimmt den letzten Tag: '+r);
r=await cmd('vierteljährlich am 15. Bericht');ok(/vierteljährlich am 15\., 09:00 Uhr/.test(r)&&await days('Bericht',['2027-01-15','2027-02-15','2027-03-15','2027-04-15'])==='1001','Vierteljährlich: '+r);
r=await cmd('jede zweite Woche freitags 14 Uhr Review bis 31.1.');ok(/bis 31\.01\.2027/.test(r)&&await days('Review',['2027-01-08','2027-01-15','2027-01-22','2027-02-05'])==='1010','Jede zweite Woche mit Ende: '+r);
const n0=await p.evaluate(()=>S.events.length);r=await cmd('montags habe ich frei');ok(await p.evaluate(n=>!S.events.slice(n).some(e=>e.rep),n0),'„montags habe ich frei“ legt keine Serie an: '+r);
r=await cmd('jeden Montag 9 Uhr Teamrunde');ok(await days('Teamrunde',['2027-01-11','2027-01-12'])==='10','Einfache Serie wie bisher');
r=await cmd('Welche Serien habe ich?');ok(/Jour fixe \(alle zwei Wochen am Dienstag/.test(r)&&/Abrechnung \(monatlich am 31\./.test(r),'Serien auflisten: '+r);
// Sätze: Rhythmus ändern, verschieben, ausfallen
r=await cmd('Stelle den Sport auf alle zwei Wochen um');ok(/Rhythmus geändert: Sport, alle zwei Wochen am Montag und Mittwoch/.test(r)&&await days('Sport',['2027-01-06','2027-01-11','2027-01-13','2027-01-18','2027-01-20'])==='10011','Rhythmus auf alle zwei Wochen, Tage bleiben: '+r);
r=await cmd('Mach den Sport montags und donnerstags');ok(/jeden Montag und Donnerstag/.test(r)&&await days('Sport',['2027-01-07','2027-01-11','2027-01-13','2027-01-14'])==='1101','Andere Wochentage per Satz: '+r);
r=await cmd('Verschiebe alle Termine Jour fixe auf Donnerstag');ok(await days('Jour fixe',['2027-01-12','2027-01-14','2027-01-21','2027-01-28'])==='0101','Zweiwöchentlich verschoben, Abstand bleibt: '+r);
r=await cmd('Jour fixe am 28.1. fällt aus');ok(/Fällt aus/.test(r)&&await days('Jour fixe',['2027-01-28','2027-02-11'])==='01','Einzelner Termin fällt aus: '+r);
r=await cmd('Verschiebe alle Termine Abrechnung auf den 30.1.');ok(await days('Abrechnung',['2027-01-30','2027-01-31','2027-02-28','2027-03-30'])==='1011','Monatsserie auf einen anderen Tag: '+r);
r=await cmd('Verschiebe den Standup am Freitag auf 10 Uhr');ok(await on('2027-01-08','Standup')==='10:00'&&await on('2027-01-11','Standup')==='08:30','Werktags: einzelner Tag verschoben: '+r);
// Fenster
await p.evaluate(()=>eventDialog({t:'Yoga',day:'2027-01-07',time:'18:00'}));await p.waitForTimeout(200);
ok(!(await p.isVisible('[data-evwds]')),'Wochentage nur bei wöchentlich');
await p.selectOption('#dlgBody [name="rep"]','w');ok(await p.isVisible('[data-evwds]')&&await p.isChecked('[name="wd4"]'),'Wöchentlich: Wochentag des Termins vorgewählt');
await p.click('label.ev-wd:has([name="wd2"])');ok(await p.isChecked('[name="wd2"]')&&await p.evaluate(()=>document.querySelector('[name="wd2"]').parentNode.classList.contains('is-on')),'Wochentag antippen');
await p.screenshot({path:__dirname+'/shots/v3/rhythmus-fenster.png'});
const noOv=await p.evaluate(()=>{const l=[...document.querySelectorAll('#dlgBody .ev-wd')].map(x=>x.getBoundingClientRect());const f=document.querySelector('#dlg .modal').getBoundingClientRect();return l.every((a,i)=>a.left>=f.left&&a.right<=f.right&&l.every((b,j)=>i===j||a.right<=b.left+0.5||b.right<=a.left+0.5||a.bottom<=b.top+0.5||b.bottom<=a.top+0.5));});ok(noOv,'Wochentage überlappen nicht und passen ins Fenster');
await pick('Eintragen');ok(await days('Yoga',['2027-01-07','2027-01-12','2027-01-13','2027-01-14'])==='1101','Fenster: Dienstag und Donnerstag');
await p.evaluate(()=>eventDialog(S.events.find(e=>e.t==='Yoga'),'2027-01-12'));await p.waitForTimeout(200);ok(/Jeden Dienstag und Donnerstag, 18:00 Uhr/.test(await p.textContent('#dlgBody')),'Fenster nennt den Rhythmus');
await p.selectOption('#dlgBody [name="scope"]','all');ok(await p.isVisible('[data-evwds]')&&await p.isChecked('[name="wd2"]')&&await p.isChecked('[name="wd4"]'),'Alle Termine: Wochentage sichtbar und gesetzt');
await p.selectOption('#dlgBody [name="rep"]','w2');await pick('Speichern');ok(await days('Yoga',['2027-01-12','2027-01-14','2027-01-19','2027-01-21','2027-01-26'])==='11001','Fenster: auf alle zwei Wochen umgestellt');
await p.evaluate(()=>eventDialog(S.events.find(e=>e.t==='Yoga'),'2027-01-12'));await p.waitForTimeout(200);ok(await p.inputValue('#dlgBody [name="rep"]')==='w2','Fenster zeigt „Alle zwei Wochen“');await p.mouse.click(4,450);await p.waitForTimeout(200);
await p.evaluate(()=>eventDialog({t:'Miete',day:'2027-01-20',time:'09:00'}));await p.selectOption('#dlgBody [name="rep"]','m');ok(!(await p.isVisible('[data-evwds]')),'Monatlich ohne Wochentage');await pick('Eintragen');ok(await days('Miete',['2027-01-20','2027-02-20','2027-02-21'])==='110','Fenster: monatlich');
ok(await p.evaluate(()=>{flushSave();const l=JSON.parse(localStorage.getItem(KEY)).events;return l.some(e=>e.t==='Yoga'&&e.iv===2&&e.wds.join()==='2,4')&&l.some(e=>e.t==='Miete'&&e.rep==='m'&&e.md===20);}),'Rhythmus ist gespeichert (iv, wds, md)');
// Kalender-Woche zeigt die Termine
await cmd('öffne kalender');await p.evaluate(()=>{AV.view='woche';AV.day='2027-01-11';rerenderApps();});await p.waitForTimeout(200);ok(await p.locator('#appview [data-evday="2027-01-11"]',{hasText:'Sport'}).count()===1&&await p.locator('#appview [data-evday="2027-01-12"]',{hasText:'Yoga'}).count()===1,'Kalender zeigt Rhythmus-Termine');
// Handy
const m=await b.newPage({viewport:{width:390,height:844}});m.on('pageerror',e=>errs.push(e.message));await m.goto(U+'/');await m.evaluate(()=>localStorage.clear());await m.reload();await m.waitForTimeout(400);await m.click('[data-role="Geschäftsführung"]');await m.click('#obGo');await m.waitForTimeout(1200);await m.click('#tourSkip');
await m.evaluate(()=>eventDialog({t:'Yoga',day:isoDay(),time:'18:00'}));await m.selectOption('#dlgBody [name="rep"]','w');await m.waitForTimeout(150);await m.screenshot({path:__dirname+'/shots/v3/rhythmus-handy.png'});
ok(await m.evaluate(()=>{const f=document.querySelector('#dlg .modal').getBoundingClientRect();const l=[...document.querySelectorAll('#dlgBody .ev-wd')].map(x=>x.getBoundingClientRect());return f.left>=0&&f.right<=innerWidth&&l.every((a,i)=>a.left>=f.left&&a.right<=f.right&&l.every((b,j)=>i===j||a.right<=b.left+0.5||b.right<=a.left+0.5||a.bottom<=b.top+0.5||b.bottom<=a.top+0.5));}),'Handy: Wochentage passen ohne Überlappung');
console.log('ERRS',errs);if(errs.length)fails++;console.log('FAILS',fails);await b.close();})();
