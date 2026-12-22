const {chromium}=require('playwright');const PORT=process.argv[2]||8771;let fails=0;
function ok(c,m){console.log((c?'PASS ':'FAIL ')+m);if(!c)fails++;}
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1440,height:900}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
// Feste Uhr (Montag, 4.1.2027, 7 Uhr): „morgen“ ist Dienstag, „Donnerstag“ nie morgen oder übermorgen
await p.clock.install({time:new Date(2027,0,4,7,0,0)});
p.on('console',m=>{if(m.type()==='error'&&!/TUNNEL|fonts|Failed to load/.test(m.text()))errs.push(m.text())});
await p.goto('http://127.0.0.1:'+PORT+'/');await p.evaluate(()=>localStorage.clear());await p.reload();await p.waitForTimeout(400);
await p.click('[data-role="Geschäftsführung"]');await p.click('#obGo');await p.waitForTimeout(1200);await p.click('#tourSkip');await p.waitForTimeout(700);
async function cmd(q){await p.evaluate(()=>{$('#toast').hidden=true});await p.fill('#cmd',q);await p.press('#cmd','Enter');await p.waitForTimeout(450);let t=(await p.isVisible('#toast'))?await p.textContent('#toastText'):'';
 if(await p.isVisible('#dlg')){t+=' [Dialog '+await p.textContent('#dlgTitle')+']';}
 if(await p.isVisible('#gate')){t+=' [Schleuse]';await p.click('#gateNo');}
 if(await p.isVisible('#call')){t+=' [Call]';await p.evaluate(()=>endCall());}
 if(await p.isVisible('#panel')){t+=' [Panel '+await p.textContent('#panelTitle')+']';await p.click('#panelClose');}
 return t;}
async function closeDlg(){if(await p.isVisible('#dlg'))await p.mouse.click(4,450);}
let r;
r=await cmd('Was soll ich als Nächstes tun?');ok(/^Als Nächstes: (Angebot Brandt|\d\d:\d\d .*vorbereiten)/.test(r),'Nächster Schritt: '+r);
r=await cmd('Neuer Termin morgen 15 Uhr Friseur');ok(/Friseur/.test(r),'Termin angelegt');
r=await cmd('Hab ich morgen Termine?');ok(/Morgen: 15:00 Friseur/.test(r),'Termine morgen: '+r);
r=await cmd('Verschiebe den Termin Friseur auf Donnerstag 16 Uhr');ok(/Verschoben: Friseur auf Donnerstag/.test(r),'Termin verschieben: '+r);
r=await cmd('Wann ist der Friseur?');ok(/Friseur: Donnerstag/.test(r),'Wann ist: '+r);
r=await cmd('Sag den Friseur ab');ok(/Dialog „Friseur“ löschen/.test(r),'Absagen fragt nach');await p.click('#dlgActs .btn-dark');await p.waitForTimeout(300);
ok(await p.evaluate(()=>!S.events.some(e=>e.t==='Friseur')),'Termin gelöscht');
r=await cmd('Wie viele Aufgaben sind offen?');ok(/2 offene Aufgaben/.test(r),'Offene Aufgaben: '+r);
r=await cmd('Erledige Angebot Brandt nachfassen');ok(/Erledigt: Angebot Brandt GmbH nachfassen/.test(r),'Aufgabe abhaken');
r=await cmd('Was habe ich heute erledigt?');ok(/Angebot Brandt/.test(r),'Heute erledigt');
r=await cmd('Notiz: Präsentation fertig');ok(/^Notiz erstellt/.test(r),'Notiz mit „fertig“ bleibt Notiz');
r=await cmd('Ich muss morgen Clara anrufen');ok(/Aufgabe angelegt/.test(r),'„ich muss … anrufen“ wird Aufgabe');
r=await cmd('Erinnere mich übermorgen früh an die Steuer');ok(/um 09:00 Uhr: die Steuer/.test(r)&&!/heute/.test(r),'Übermorgen erkannt: '+r);
r=await cmd('Mindmap aus der Messe');ok(/Mindmap aus „Messe Brüssel 2026“: Kontakte 2/.test(r),'Mindmap aus Bereich: '+r);
r=await cmd('Mindmap zu Clara Vogt');ok(/Mindmap zu Dr\. Clara Vogt: Notizen/.test(r),'Mindmap aus Kontakt: '+r);
r=await cmd('Mindmap aus meinen Aufgaben');ok(/Mindmap „Aufgaben“/.test(r),'Mindmap aus Aufgaben');
r=await cmd('Erstelle eine Mindmap');ok(/Dialog Mindmap worüber/.test(r),'Rückfrage bei Mindmap ohne Thema');await closeDlg();
r=await cmd('Fass Kunde Nordwerk zusammen');ok(/4 Zweige/.test(r),'Mindmap zusammenfassen: '+r.slice(0,60));
r=await cmd('Fasse meine Notizen zusammen');ok(/Notizen: Fläche/.test(r),'Notizen zusammenfassen');
await cmd('Notiz: Lieferant anrufen');r=await cmd('Lösche die Notiz Lieferant anrufen');ok(/Dialog „Lieferant anrufen“ löschen/.test(r),'„… anrufen“ in Löschbefehl startet keinen Call');await closeDlg();
r=await cmd('Lösche alles');ok(/Dialog Alles löschen/.test(r),'Massenlöschung fragt nach');await closeDlg();
r=await cmd('Neuer Kontakt Peter Lang von Lang GmbH, peter@lang.example');ok(/Kontakt angelegt: Peter Lang, Lang GmbH, peter@lang.example/.test(r),'Kontakt aus Satz: '+r);
r=await cmd('Exportiere meine Kontakte');ok(/Schleuse/.test(r),'Export nur über Schleuse');
r=await cmd('Bereite den Call mit Brandt vor');ok(/^Max Brandt, Geschäftsführer/.test(r),'Call-Vorbereitung');
r=await cmd('Wie lange noch bis Weihnachten');ok(/bis Weihnachten/.test(r)&&!(await p.evaluate(()=>S.settings.dark)),'Weihnachten ≠ Nachtmodus');
r=await cmd('Wie viele Tage bis 31.12.');ok(/Noch \d+ Tage bis 31\.12\./.test(r),'Tage bis Datum: '+r);
r=await cmd('Was kostet 3 mal 19,90');ok(/59,7/.test(r),'Was kostet');
r=await cmd('Zeig mir alle Bereiche');ok(/Bereiche/.test(r),'Alle Bereiche');
r=await cmd('Plane meinen Tag');ok(/Plan für heute/.test(r)||/nichts an/.test(r),'Tagesplan: '+r);
r=await cmd('Gute Nacht');ok(/Gute Nacht/.test(r),'Gute Nacht');
r=await cmd('Morgen 9 Uhr Zahnarzt');ok(/Termin eingetragen: Zahnarzt/.test(r),'Termin ohne Verb: '+r);
r=await cmd('Plane ein Meeting mit Sara am Freitag um 11');ok(/Meeting, .*11:00 Uhr mit Sara Kühn/.test(r),'Meeting planen: '+r);
r=await cmd('Notiz an Kunde Nordwerk: Rabatt anbieten');ok(/Angehängt an Kunde Nordwerk/.test(r),'Notiz an Mindmap hängen');
r=await cmd('Aufgaben für morgen');ok(!/Aufgabe angelegt/.test(r),'„Aufgaben für morgen“ fragt ab statt anzulegen');
r=await cmd('Was ist 15 % Rabatt auf 80');ok(/= 68/.test(r),'Rabatt rechnen');
r=await cmd('Wie viele Kontakte habe ich?');ok(/^\d+ Kontakte\./.test(r),'Kontakte zählen');
r=await cmd('Habe ich heute noch was?');ok(/^Heute/.test(r),'Heute noch was');
r=await cmd('Neue Idee: Kundenportal');r=await cmd('Klebe Wichtig auf das');ok(/Sticker „Wichtig“ auf Kundenportal/.test(r),'Sticker auf „das“');
r=await cmd('Mach daraus eine Aufgabe');ok(/Aufgabe angelegt: Kundenportal/.test(r),'Aufgabe aus Bezug');
r=await cmd('Färbe die Notiz blau');ok(/Farbe geändert/.test(r),'Notiz färben');
r=await cmd('Mindmap Reise: Flug, Hotel');r=await cmd('Füge der Mindmap Reise einen Zweig Budget hinzu');ok(/Zweig „Budget“ an Reise/.test(r)&&await p.evaluate(()=>S.items.find(i=>i.title==='Reise').kids.length===3),'Zweig hinzufügen');
r=await cmd('Termin');ok(/Wann und worum/.test(r),'Rückfrage bei „Termin“');
r=await cmd('präsentiere die Messe');ok(await p.evaluate(()=>document.body.classList.contains('presenting')&&!$('#pres').hidden),'Präsentation startet');
ok(/Messe Brüssel 2026/.test(await p.textContent('#pres')),'Präsentation beginnt beim genannten Bereich');
await p.keyboard.press('Escape');await p.waitForTimeout(400);ok(await p.evaluate(()=>!document.body.classList.contains('presenting')&&S.items.find(i=>i.title==='Messe Brüssel 2026').collapsed),'Esc beendet, Bereich wieder zu');
await p.evaluate(()=>{openCall(S.contacts.find(c=>c.name==='Max Brandt'));CS.notes.push({who:'Du',t:'Wir müssen das Angebot bis Freitag schicken'});CS.notes.push({who:'Du',t:'Nettes Gespräch'});});
await p.evaluate(()=>endCall());await p.waitForTimeout(1000);
ok(await p.isVisible('#dlg')&&/Aufgaben aus dem Call/.test(await p.textContent('#dlgTitle')),'Call-Ende schlägt Aufgaben vor');
ok(await p.locator('#dlgBody input[type=checkbox]').count()===1,'Nur passende Punkte vorgeschlagen');
await p.click('#dlgActs .btn-dark');await p.waitForTimeout(300);
ok(await p.evaluate(()=>allTasks().some(x=>/^Das Angebot schicken/i.test(x.t.t)&&x.t.due)),'Aufgabe mit Frist übernommen');
await p.evaluate(()=>openMesse());await p.waitForTimeout(300);await p.fill('#messe input[name="name"], #messe input[placeholder="Name"]','Paula Neumann');await p.click('#messe .btn-dark');await p.waitForTimeout(300);
await p.click('[data-mx]');await p.waitForTimeout(600);ok(/Morgen um 9 ans Nachfassen/.test(await p.textContent('#toastText')),'Nach der Messe: Nachfassen anbieten');
await p.click('#toastAct');await p.waitForTimeout(300);ok(await p.evaluate(()=>allTasks().some(x=>/Messe-Kontakte nachfassen: Paula Neumann/.test(x.t.t))),'Nachfass-Aufgabe angelegt');
await p.fill('#cmd','');await p.focus('#cmd');await p.waitForTimeout(200);
ok(await p.locator('#sugg .sg').count()>=4,'Vorschläge in leerer Befehlsleiste');
const ov=()=>p.evaluate(()=>{const els=[...document.querySelectorAll('#items > .it:not(.hidden-in-frame)')];const bs=els.map(e=>{const id=e.dataset.id,it=byId(id);return {id,b:boxOf(it),p:it.parent,t:it.type}}).filter(x=>x.b);let bad=[];for(let i=0;i<bs.length;i++)for(let j=i+1;j<bs.length;j++){const a=bs[i],c=bs[j];if(a.t==='frame'&&c.t==='frame'){}else if(a.t==='frame'||c.t==='frame'){const F=a.t==='frame'?a:c,O=a.t==='frame'?c:a;if(O.p===F.id)continue;}const A=a.b,B=c.b;if(A.x<B.x+B.w&&A.x+A.w>B.x&&A.y<B.y+B.h&&A.y+A.h>B.y)bad.push(headingOf(byId(a.id))+' x '+headingOf(byId(c.id)));}return bad;});
await p.evaluate(()=>{S.items.forEach(i=>{if(i.type==='frame')i.collapsed=true});render();});await p.waitForTimeout(300);
const o=await ov();ok(o.length===0,'Nach allen KI-Befehlen nichts überlappt '+JSON.stringify(o));
console.log('ERRS',errs);ok(errs.length===0,'keine Konsolenfehler');console.log('FAILS',fails);await b.close();})();
