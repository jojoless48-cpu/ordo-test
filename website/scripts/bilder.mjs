// Rendert die Standbilder der ruhigen Fassung und das Vorschaubild aus der echten Szene. Danach noch einmal bauen.
import { createRequire } from 'node:module'; import { mkdirSync, writeFileSync } from 'node:fs'; import { preview } from 'vite';
const { chromium } = createRequire('/opt/node-tools/')('playwright');
const aus = new URL('../public/bilder/', import.meta.url).pathname; mkdirSync(aus, { recursive: true });
const srv = await preview({ preview: { port: 0 }, logLevel: 'silent' }), br = await chromium.launch(), p = await br.newPage({ viewport: { width: 1200, height: 1000 } });
await p.goto(srv.resolvedUrls.local[0] + 'werkstatt.html?pruef=1&stufe=1'); await p.waitForFunction('window.ordo', null, { timeout: 90000 }); await p.evaluate('ordo.b.anhalten=true');
await p.evaluate(`(()=>{const b=ordo.b;b.anhalten=true;b.flach.value=1;b.frei=()=>({x:50,y:40,b:innerWidth-100,h:innerHeight-80});b.c=0;window.K=0;b.lage=()=>K;window.an=(k)=>{K=k;b.c=k};window.foto=(t,q)=>{b.zeichne();return b.canvas.toDataURL(t,q).split(',')[1]}})()`);
const foto = async (name, js, t, typ = 'webp') => { await p.evaluate(js); await p.evaluate(`ordo.lauf(${t})`); const d = Buffer.from(await p.evaluate(`foto('image/${typ}',.84)`), 'base64'); writeFileSync(aus + name + (typ === 'webp' ? '.webp' : '.jpg'), d); console.log(name, Math.round(d.length / 1024), 'KB'); };
const Z = (js) => `(()=>{const {w,setze}=ordo;${js}})()`;
await foto('1-chaos', 'an(0)', 4); await foto('1-ordnung', Z("setze('ordnung',true)"), 6);
await foto('2-flaeche', 'an(1)', 3); await foto('2-faden', Z("setze('zettel',w.zettel.map((q,i)=>i==0||i==2?{...q,hang:true}:q))"), 3);
await foto('3-rechner', Z("an(2);setze('satz',{i:0,n:1})"), 3); await foto('3-ohne-netz', Z("setze('netz',false);setze('satz',{i:1,n:2})"), 4);
await foto('4-offen', 'an(3)', 2); await foto('4-vorschau', Z("setze('brief','vorschau')"), 2); await p.evaluate(Z("setze('brief','durch')")); await p.waitForTimeout(400); await foto('4-durch', '0', 5);
await foto('5-tresor', 'an(4)', 2); await foto('5-tresor-zu', Z("setze('platte',btoa('kein echter Inhalt, nur ein Beispielbild für die ruhige Ansicht'));setze('tresor','zu')"), 5);
await foto('6-einblick', 'an(5)', 2); for (const [i, n] of [[1, 'wir'], [2, 'anbieter'], [3, 'wlan']]) await foto(`6-${n}`, Z(`setze('wer',${i})`), 2);
await foto('7-tisch', Z("an(6);setze('knoten',['Entscheidung','Aufgabe'])"), 3); await foto('8-plan', 'an(7)', 3); await foto('9-post', 'an(8)', 2); await foto('9-zu', Z("setze('post','erfolg')"), 2.75);
await p.setViewportSize({ width: 1200, height: 630 }); await p.evaluate('ordo.b.frei=()=>({x:150,y:24,b:900,h:582})'); await p.waitForTimeout(200); await foto('og', 'an(0)', 2, 'jpeg');
await br.close(); process.exit(0);
