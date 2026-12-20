// Aufruf: node test-audit2.js <port> <satzliste.txt>  (z. B. test-saetze.txt), gibt Antworten aus
const {chromium}=require('playwright');const fs=require('fs');
const PORT=process.argv[2]||8771, qs=fs.readFileSync(process.argv[3],'utf8').split('\n').map(s=>s.trim()).filter(Boolean);
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1440,height:900}});const errs=[];p.on('pageerror',e=>errs.push('PE '+e.message+' '+(e.stack||'').split('\n')[1]));
p.on('console',m=>{if(m.type()==='error'&&!/TUNNEL|fonts|Failed to load/.test(m.text()))errs.push(m.text())});
await p.goto('http://127.0.0.1:'+PORT+'/');await p.evaluate(()=>localStorage.clear());await p.reload();await p.waitForTimeout(400);
await p.click('[data-role="Geschäftsführung"]');await p.click('#obGo');await p.waitForTimeout(1200);await p.click('#tourSkip');await p.waitForTimeout(700);
async function cmd(q){await p.fill('#cmd',q);await p.press('#cmd','Enter');await p.waitForTimeout(450);let t=(await p.isVisible('#toast'))?await p.textContent('#toastText'):'';
if(await p.isVisible('#toastAct'))t+=' {'+await p.textContent('#toastAct')+'}';
if(await p.isVisible('#panel')){t+=' [Panel '+await p.textContent('#panelTitle')+']';await p.click('#panelClose');}if(await p.isVisible('#dlg')){t+=' [Dialog '+await p.textContent('#dlgTitle')+']';await p.mouse.click(4,450);}if(await p.isVisible('#gate')){t+=' [Schleuse]';await p.click('#gateNo');}if(await p.isVisible('#call')){t+=' [Call]';await p.evaluate(()=>endCall());}if(await p.isVisible('#messe')){t+=' [Messe]';await p.click('[data-mx]');}await p.evaluate(()=>{$('#toast').hidden=true});return t;}
for(const q of qs){const r=await cmd(q);console.log(('“'+q+'”').padEnd(58),'→',r.slice(0,170));}
console.log('ERRS',errs);await b.close();})();
