// Ausschnitt (Snipping), im Call teilen, Teamfläche mit Mitglied und Gast (Gast-Seite ohne Konto, live)
const {chromium}=require('playwright');const PORT=process.argv[2]||8771;const U='http://127.0.0.1:'+PORT;let fails=0;
function ok(c,m){console.log((c?'PASS ':'FAIL ')+m);if(!c)fails++;}
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1440,height:900}});const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto(U+'/');await p.evaluate(()=>localStorage.clear());await p.reload();await p.waitForTimeout(400);
await p.click('[data-role="Geschäftsführung"]');await p.click('#obGo');await p.waitForTimeout(1200);await p.click('#tourSkip');await p.waitForTimeout(600);
async function cmd(q){await p.fill('#cmd',q);await p.press('#cmd','Enter');await p.waitForTimeout(400);}
async function snip(){await cmd(':ausschneiden');const r=await p.locator('#board').boundingBox();await p.mouse.move(r.x+150,r.y+180);await p.mouse.down();await p.mouse.move(r.x+760,r.y+460,{steps:6});await p.mouse.up();await p.waitForTimeout(250);}
await snip();ok(await p.isVisible('#markBar [data-mk="team"]')&&await p.isVisible('#markBar [data-mk="callshare"]'),'Ausschnitt-Leiste: Teamfläche und Call-Teilen');
const n0=await p.evaluate(()=>sel.length);
await p.click('#markBar [data-mk="team"]');await p.fill('#dlgBody input','Projekt Nordwerk');await p.click('#dlgActs button.dark, #dlgActs button:last-child');await p.waitForTimeout(400);
const f=await p.evaluate(()=>{const f=S.items.find(i=>i.type==='frame'&&i.team);return f&&{id:f.id,code:f.team.code,kids:S.items.filter(i=>i.parent===f.id).length};});
ok(f&&/^[A-Z0-9]{3}-[A-Z0-9]{3}-[A-Z0-9]{3}$/.test(f.code)&&f.kids===n0,'Teamfläche aus Ausschnitt mit Code und '+(f&&f.kids)+' Objekten');
ok(await p.locator('.team-b').count()===1,'Teamfläche gekennzeichnet');
// Mitglied einladen
await p.click('[data-tminv="mitglied"]');await p.fill('#dlgBody input','Max Brandt');await p.click('#dlgActs button.dark, #dlgActs button:last-child');await p.waitForSelector('#gate:not([hidden])');await p.click('#gateYes');await p.waitForTimeout(2900);
ok(await p.evaluate(id=>byId(id).team.members.some(m=>m.name==='Max Brandt'&&m.state==='dabei'),f.id),'Mitglied eingeladen (Schleuse) und dabei');
// Gast-Seite
const g=await ctx.newPage();g.on('pageerror',e=>errs.push('G '+e.message));await g.goto(U+'/meet.html?code='+f.code);
ok(await g.inputValue('#code')===f.code,'Gast-Seite übernimmt Code aus Link');
ok(await g.evaluate(()=>typeof S==='undefined'),'Gast-Seite lädt keine ORDO-Daten');
await g.fill('#name','Lena Gast');await g.click('#joinForm button');await g.waitForTimeout(500);
ok(/Wartebereich/.test(await g.textContent('#msg')),'Gast im Wartebereich');
ok(/möchte als Gast/.test(await p.textContent('#toastText')),'Host bekommt Anfrage');
await p.click('#toast button:has-text("Reinlassen")');await g.waitForTimeout(400);
ok(await g.isVisible('#area')&&(await g.locator('.mt-it').count())===f.kids,'Gast sieht genau die Teamfläche ('+(await g.locator('.mt-it').count())+')');
await g.fill('#addIn','Idee vom Gast');await g.press('#addIn','Enter');await p.waitForTimeout(500);
ok(await p.evaluate(id=>S.items.some(i=>i.parent===id&&/Idee vom Gast/.test(i.text||'')),f.id),'Notiz vom Gast erscheint live beim Host');
await g.waitForTimeout(300);ok((await g.locator('.mt-it').count())===f.kids+1,'Gast sieht die neue Notiz');
await p.evaluate(id=>{const n=S.items.find(i=>i.parent===id&&/Idee vom Gast/.test(i.text||''));n.text='Vom Host geändert';renderOne(n);save();},f.id);await g.waitForTimeout(500);
ok(/Vom Host geändert/.test(await g.textContent('#board')),'Änderung vom Host erscheint live beim Gast');
const h0=await p.evaluate(id=>byId(id).h,f.id);await g.click('#growBtn');await p.waitForTimeout(300);ok(await p.evaluate(id=>byId(id).h,f.id)>h0,'Gast erweitert die Fläche');
const bad=await ctx.newPage();await bad.goto(U+'/meet.html');await bad.fill('#code','XXX-XXX-XXX');await bad.fill('#name','X');await bad.click('#joinForm button');await bad.waitForTimeout(400);ok(/gibt es nicht/.test(await bad.textContent('#msg')),'Falscher Code wird abgelehnt');
// Auflösen
await p.click('.team-b');await p.click('#dlgActs button:has-text("auflösen")');await p.waitForTimeout(150);await p.click('#dlgActs button:has-text("Auflösen")');await g.waitForTimeout(400);
ok(!(await g.isVisible('#area'))&&/beendet/.test(await g.textContent('#msg')),'Auflösen beendet den Gastzugang sofort');
// Ausschnitt im Call
await p.evaluate(()=>openCall());await p.waitForTimeout(200);await p.click('#callBar [data-c="snip"]');ok(!(await p.isVisible('#call')),'Call: Ausschnitt aufziehen');
const r=await p.locator('#board').boundingBox();await p.mouse.move(r.x+900,r.y+150);await p.mouse.down();await p.mouse.move(r.x+1300,r.y+500,{steps:5});await p.mouse.up();await p.waitForTimeout(200);
await p.click('#markBar [data-mk="callshare"]');await p.click('#gateYes');await p.waitForTimeout(300);
ok(await p.isVisible('#call')&&await p.evaluate(()=>CS.share&&/^Geteilt/.test(CS.frame.title)),'Ausschnitt wird im Call geteilt');
console.log('ERRS',errs);console.log('FAILS',fails);await b.close();})();
