// Rendert die kurzen Filme der Website aus der 3D-Szene (werkstatt.html): Bild für Bild, dann mit ffmpeg zu MP4.
// Aufruf: npx vite build && node scripts/filme.mjs [name …]   Braucht ffmpeg.
import { createRequire } from 'node:module'; import { mkdirSync, writeFileSync, rmSync, statSync } from 'node:fs'; import { execFileSync } from 'node:child_process'; import { preview } from 'vite';
import { existsSync } from 'node:fs';
const { chromium } = createRequire(existsSync('/opt/node-tools/package.json') ? '/opt/node-tools/' : import.meta.url)('playwright');
const aus = new URL('../public/filme/', import.meta.url).pathname, tmp = '/tmp/unyo-filme/'; mkdirSync(aus, { recursive: true });
const FPS = 30, B = 960, H = 800;
const Z = (js) => `(()=>{const {w,setze}=ordo;${js}})()`;
const S = (k, v) => Z(`setze('${k}',${JSON.stringify(v)})`);
const haeng = (idx) => Z(`setze('zettel',w.zettel.map((q,i)=>(${JSON.stringify(idx)}).includes(i)?{...q,hang:true}:{...q,hang:false}))`);
/* name, Kapitel, Vorlauf (s), Länge (s), Ereignisse [Sekunde, JS] */
const FILME = [
  ['1-faden', 0, 4, 5.5, [[1.0, S('ordnung', true)]]],
  ['2-flaeche', 1, 3, 4.2, [[0.8, haeng([0])], [2.0, haeng([0, 2])]]],
  ['3-ki', 2, 3, 5, [[0.2, S('satz', { i: 0, n: 1 })], [2.0, S('netz', false)], [2.6, S('satz', { i: 1, n: 2 })]]],
  ['4-schleuse', 3, 2, 6.5, [[1.0, S('brief', 'vorschau')], [3.2, S('brief', 'durch')]]],
  ['5-tresor', 4, 2, 4.5, [[0.8, Z("setze('platte',btoa('kein echter Inhalt, nur ein Beispielbild'));setze('tresor','zu')")]]],
  ['6-einblick', 5, 2, 6, [[1.0, S('wer', 1)], [2.6, S('wer', 2)], [4.2, S('wer', 3)]]],
  ['7-tisch', 6, 3, 5, [[0.8, S('knoten', ['Entscheidung'])], [2.0, S('knoten', ['Entscheidung', 'Aufgabe'])], [3.2, S('knoten', ['Entscheidung', 'Aufgabe', 'Frage'])]]],
  ['9-post', 8, 2, 3.5, [[0.8, S('post', 'erfolg')]]],
];
const nur = process.argv.slice(2);
const srv = await preview({ preview: { port: 0 }, logLevel: 'silent' }), br = await chromium.launch();
for (const [name, k, vor, laenge, ereignisse] of FILME) {
  if (nur.length && !nur.includes(name)) continue;
  const p = await br.newPage({ viewport: { width: B, height: H } });
  await p.goto(srv.resolvedUrls.local[0] + 'werkstatt.html?pruef=1&stufe=1'); await p.waitForFunction('window.ordo', null, { timeout: 90000 });
  await p.evaluate(`(()=>{const b=ordo.b;b.anhalten=true;b.flach.value=1;b.frei=()=>({x:30,y:24,b:innerWidth-60,h:innerHeight-48});window.K=${k};b.lage=()=>K;b.c=K;window.bild=()=>{b.zeichne();return b.canvas.toDataURL('image/jpeg',.92).split(',')[1]}})()`);
  await p.evaluate(`ordo.lauf(${vor})`);
  rmSync(tmp, { recursive: true, force: true }); mkdirSync(tmp, { recursive: true });
  const n = Math.round(laenge * FPS); let e = 0;
  for (let i = 0; i < n; i++) {
    while (e < ereignisse.length && ereignisse[e][0] * FPS <= i) await p.evaluate(ereignisse[e++][1]);
    await p.evaluate(`ordo.lauf(${1 / FPS})`);
    writeFileSync(`${tmp}${String(i).padStart(4, '0')}.jpg`, Buffer.from(await p.evaluate('bild()'), 'base64'));
  }
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', `${tmp}%04d.jpg`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '27', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', `${aus}${name}.mp4`]);
  // Erstes und letztes Bild: Startbild des Films und Bild für „wenig Bewegung“
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${tmp}0000.jpg`, '-quality', '80', `${aus}${name}-start.webp`]);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${tmp}${String(n - 1).padStart(4, '0')}.jpg`, '-quality', '80', `${aus}${name}-ende.webp`]);
  console.log(name, Math.round(statSync(`${aus}${name}.mp4`).size / 1024), 'KB', n, 'Bilder');
  await p.close();
}
await br.close(); await srv.close?.(); process.exit(0);
