const {chromium,devices}=require('playwright');const D=require('path').join(__dirname,'shots','v3')+'/';let fails=0;
function ok(c,m){console.log((c?'PASS ':'FAIL ')+m);if(!c)fails++;}
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({...devices['iPhone 13']});const p=await ctx.newPage();
const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto('http://127.0.0.1:'+(process.argv[2]||8771)+'/');await p.evaluate(()=>localStorage.clear());await p.reload();await p.waitForTimeout(500);
await p.tap('[data-role="Personal"]');await p.tap('#obGo');await p.waitForTimeout(1500);
await p.screenshot({path:D+'m-tour.png'});
for(let i=0;i<14;i++){if(await p.isVisible("#tour")){await p.tap("#tourNext");await p.waitForTimeout(900);}}
await p.waitForTimeout(700);await p.screenshot({path:D+'m-home.png'});
const cdp=await ctx.newCDPSession(p);
await p.evaluate(()=>{const n=S.items.find(i=>i.title==='Kunde Nordwerk');const b=boxOf(n);flyTo(b.x+b.w/2,b.y+b.h/2,0.7);});await p.waitForTimeout(800);
const nt=await p.locator('.it.k-node:has-text("Kunde Nordwerk") .node-t').boundingBox();
const x0=nt.x+nt.width/2,y0=nt.y+nt.height/2;
await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:x0,y:y0}]});await p.waitForTimeout(500);
const rk=await p.locator('.rk:has-text("Kontakte")').boundingBox();ok(!!rk,'Antippen öffnet Mindmap');
await p.screenshot({path:D+'m-radial.png'});
for(let i=1;i<=8;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x0+(rk.x+rk.width/2-x0)*i/8,y:y0+(rk.y+rk.height/2-y0)*i/8}]});await p.waitForTimeout(40);}
await p.waitForTimeout(500);
const vis=await p.$$eval('.rk:not(.gone):not(.bye)',a=>a.map(x=>x.textContent));ok(vis.includes('Dr. Clara Vogt'),'Wischen auf Zweig klappt Unterzweige auf: '+vis.join('|'));
const cv=await p.locator('.rk:has-text("Dr. Clara Vogt")').boundingBox();
for(let i=1;i<=6;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:rk.x+rk.width/2+(cv.x+cv.width/2-rk.x-rk.width/2)*i/6,y:rk.y+rk.height/2+(cv.y+cv.height/2-rk.y-rk.height/2)*i/6}]});await p.waitForTimeout(40);}
await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await p.waitForTimeout(600);
ok(await p.isVisible('#panel')&&/Clara Vogt/.test(await p.textContent('#panelBody')),'Loslassen auf Eintrag öffnet ihn');
await p.screenshot({path:D+'m-panel.png'});
await p.tap('#panelClose');
// pinch zoom
const z0=await p.evaluate(()=>S.view.z);
await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:150,y:400,id:1},{x:240,y:400,id:2}]});
for(let i=1;i<=6;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:150-i*12,y:400,id:1},{x:240+i*12,y:400,id:2}]});await p.waitForTimeout(30);}
await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await p.waitForTimeout(200);
const z1=await p.evaluate(()=>S.view.z);ok(z1>z0*1.3,'Zwei Finger zoomen ('+z0.toFixed(2)+'→'+z1.toFixed(2)+')');
// KI on mobile
await p.fill('#cmd','notiz: Vom Handy');await p.press('#cmd','Enter');await p.waitForTimeout(500);ok(/Notiz erstellt/.test(await p.textContent('#toastText')),'KI am Handy');
await p.tap('#meBtn');await p.tap('#meMenu [data-act="call"]');await p.waitForTimeout(700);await p.screenshot({path:D+'m-call.png'});
await p.tap('#callDot');await p.waitForTimeout(500);ok(await p.locator('#callSide.open').count()===1,'Call-Übersicht per Tippen');
await p.screenshot({path:D+'m-call2.png'});
console.log('overflow',await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),'errs',errs,'FAILS',fails);
await b.close();})();