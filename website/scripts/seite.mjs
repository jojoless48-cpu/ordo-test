// Aufnahmen der fertigen Seite: node scripts/seite.mjs <breite>x<höhe> <vorsilbe> [kapitel,...]
import { createRequire } from 'node:module'; import { mkdirSync } from 'node:fs'; import { preview } from 'vite';
const { chromium } = createRequire('/opt/node-tools/')('playwright');
const [, , gr, vor, liste = '0,0b,1,1b,2,2b,3,3b,3c,4,4b,5,5b,6,6b,7,7b,8,8b'] = process.argv, [b, h] = gr.split('x').map(Number);
const aus = process.env.AUS ?? new URL('../aufnahmen', import.meta.url).pathname; mkdirSync(aus, { recursive: true });
const srv = await preview({ preview: { port: 0 }, logLevel: 'silent' }), url = srv.resolvedUrls.local[0];
const br = await chromium.launch(), p = await br.newPage({ viewport: { width: b, height: h }, deviceScaleFactor: +(process.env.DSF ?? 1), hasTouch: b < 800, isMobile: b < 800 });
p.on('pageerror', (e) => console.log('FEHLER', e.stack?.slice(0, 600))); p.on('console', (m) => !/GL Driver/.test(m.text()) && console.log(m.text().slice(0, 300)));
await p.goto(url + 'werkstatt.html?pruef=1'); await p.waitForFunction('window.ordo', null, { timeout: 90000 }); await p.evaluate("ordo.b.anhalten=true;document.documentElement.style.scrollBehavior='auto'");
const lauf = (t) => p.evaluate(`(()=>{const r=ordo.lauf(${t});return [r.calls,r.dreiecke]})()`);
const zu = async (k) => { await p.evaluate(`(()=>{const z=ordo.ziel,i=Math.floor(${k});scrollTo(0,z(i)+(${k}%1?(z(i+1)-z(i))*(${k}%1):0))})()`); await p.waitForTimeout(120); };
const tat = {
  '0b': async () => { await p.click('#ziehen'); await lauf(5); }, '1b': async () => { await p.click('#zettel li:nth-child(1) button'); await p.click('#zettel li:nth-child(3) button'); await lauf(3); },
  '2b': async () => { await p.click('#saetze button:nth-child(1)'); await lauf(2); await p.click('#stecker'); await p.click('#saetze button:nth-child(2)'); await lauf(3); await p.waitForTimeout(800); },
  '3b': async () => { await p.click('#brief-knopf'); await lauf(2); }, '3c': async () => { await p.click('#brief-knopf'); await p.waitForTimeout(150); await lauf(5); },
  '4b': async () => { await p.fill('#losung', 'nur ein Versuch'); await p.click('#tresor-knopf'); await p.waitForTimeout(2500); await lauf(4); }, '5b': async () => { await p.evaluate("ordo.setze('wer',2)"); await lauf(2); },
  '6b': async () => { await p.evaluate("ordo.setze('knoten',['Entscheidung','Aufgabe'])"); await lauf(2); }, '7b': async () => { await p.evaluate("ordo.setze('plan',5)"); await lauf(3); },
  '8b': async () => { await p.evaluate("ordo.setze('mail','hallo@tischlerei-brandt.de');ordo.setze('post','erfolg')"); await lauf(2.7); },
};
for (const s of liste.split(',')) { await zu(parseFloat(s)); await lauf(s === '0' ? 4 : 1.5); if (tat[s]) { await tat[s](); await p.waitForTimeout(80); } const m = await lauf(0.02); await p.screenshot({ path: `${aus}/${vor}-${s}.jpg`, type: 'jpeg', quality: 88 }); console.log(s, ...m); }
await br.close(); srv.close?.(); process.exit(0);
