/* Bildschirmfotos der Anruf-Oberfläche: tsx tests/e2e-call-bilder.mjs <Ordner>. Jeder Zustand dreimal: a = 390x844, b = 844x390, c = 1440x900 */
import { lab, messen, person, sleep } from './call-lab.mjs';
const dir = process.argv[2]; if (!dir) throw new Error('Ordner angeben');
const L = await lab();
/* Statt des grünen Testbilds eine ruhige gemalte Person, damit man die Gestaltung beurteilen kann */
/* Statt des Dauertons Stille; REDE = true lässt genau diese Person sprechen */
const still = `if (c.audio) { const x = new AudioContext(), o = x.createOscillator(), v = x.createGain(), z = x.createMediaStreamDestination(); o.frequency.value = 180; v.gain.value = 0; o.connect(v).connect(z); o.start(); setInterval(() => { v.gain.value = window.REDE ? 0.25 : 0; }, 80); s.getAudioTracks().forEach((t) => { s.removeTrack(t); t.stop(); }); s.addTrack(z.stream.getAudioTracks()[0]); }`;
const look = (i) => `(() => { const C=[['#c9b8a4','#5b4636','#e3b793'],['#a9b8c4','#2f2a28','#b98563'],['#c7c3a7','#7a5a34','#f0c9a8'],['#b4a9b8','#1f1d22','#8a5c43'],['#a8bcae','#a4522e','#eec3a3'],['#c4b3ab','#cfc7bd','#e0b090']][${i}];
 const f = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); navigator.mediaDevices.getUserMedia = async (c) => { const s = await f(c); if (!c.video) return s; const k = document.createElement('canvas'); k.width=960; k.height=540; const g=k.getContext('2d');
 const d=()=>{ g.fillStyle=C[0]; g.fillRect(0,0,960,540); g.fillStyle='rgba(255,255,255,.35)'; g.fillRect(620,40,240,260); g.fillStyle=C[1]; g.beginPath(); g.ellipse(480,215,125,150,0,0,7); g.fill(); g.fillStyle=C[2]; g.fillRect(435,310,90,110); g.beginPath(); g.ellipse(480,245,98,124,0,0,7); g.fill(); g.fillStyle=C[1]; g.beginPath(); g.ellipse(480,150,104,52,0,3.1,6.3); g.fill(); g.beginPath(); g.ellipse(480,560,250,170,0,0,7); g.fillStyle='#3b4651'; g.fill(); g.fillStyle='#2a2320'; for (const x of [445,515]) { g.beginPath(); g.ellipse(x,240,7,9,0,0,7); g.fill(); } g.strokeStyle='#7c3f34'; g.lineWidth=5; g.beginPath(); g.arc(480,290,30,.35,2.8); g.stroke(); }; d(); setInterval(d,900);
 s.getVideoTracks().forEach((t)=>{ s.removeTrack(t); t.stop(); }); s.addTrack(k.captureStream(2).getVideoTracks()[0]); ${still} return s; }; })()`;
/* Jeder Zustand in drei Größen: hochkant, quer, Schreibtisch */
const shot = async (p, n) => { const alt = p.viewportSize(); for (const [k, width, height] of [['a', 390, 844], ['b', 844, 390], ['c', 1440, 900]]) { await p.setViewportSize({ width, height }); await sleep(900); await p.screenshot({ path: `${dir}/${n}-${k}.png`, timeout: 90_000 }); if (!/klopft|tuer|vorraum|ende|mitnehmen|anruf|ruft/.test(n)) { const m = await p.evaluate(messen); if (m.f.length) console.log('  ', n, width, m.f.slice(0, 4).join(' | ')); } } await p.setViewportSize(alt); await sleep(300); console.log(n); };
const size = { width: 1440, height: 900 }, phone = { width: 390, height: 844 }, P = { viewport: phone, touch: true };

const ada = await L.user('Ada', [{ name: 'Ben Berger', email: 'ben@ordo.test', firm: 'Holzwerk' }], { viewport: size, init: look(0) });
const link = await L.table(ada); await sleep(800); await shot(ada, '01-allein');
const ben = await L.guest('Ben', link, { ...P, init: look(1), stay: true }); await sleep(1500); await shot(ben, '02-gast-vorraum');
await ben.getByRole('button', { name: 'Anklopfen' }).click(); await ada.locator('.meldung').waitFor(); await sleep(700); await shot(ada, '03-klopft'); await shot(ben, '04-an-der-tuer');
await L.letIn(ada, 'Ben'); await L.connected(ada, 1); await ben.evaluate(() => { window.REDE = true; }); await sleep(2500); await shot(ada, '05-zu-zweit'); await shot(ben, '06-zu-zweit-handy');
const lay = async (p, re) => { await p.getByRole('button', { name: /Hinlegen/ }).click(); await p.getByRole('button', { name: re }).click(); await sleep(500); };
await lay(ada, /Angebot/); await lay(ada, /Einkauf/); await sleep(600); await shot(ada, '07-zu-zweit-karten'); await shot(ben, '08-zu-zweit-karten-handy');
const cem = await L.guest('Cem', link, { viewport: { width: 844, height: 390 }, touch: true, init: look(3) }); await L.letIn(ada, 'Cem');
const dana = await L.guest('Dana', link, { viewport: size, dark: true, init: look(4) }); await L.letIn(ada, 'Dana');
for (const p of [ada, ben, cem, dana]) await L.connected(p, 3);
await ben.evaluate(() => { window.REDE = false; }); await dana.evaluate(() => { window.REDE = true; }); await sleep(2500); await shot(ada, '09-vier'); await shot(ben, '10-vier-handy'); await shot(cem, '11-vier-quer'); await shot(dana, '12-vier-dunkel');
await dana.evaluate(() => { window.REDE = false; });
const knot = async (p, t, k) => { await p.getByRole('button', { name: /^Knoten/ }).click(); await p.getByPlaceholder(/Worum/).fill(t); await p.locator('.knupf', { hasText: k }).click(); await sleep(400); };
await knot(ada, 'Eiche statt Buche', 'Entscheidung'); await knot(dana, 'Maße an Holzwerk schicken', 'Aufgabe'); await knot(ben, 'Wer liefert?', 'Frage');
await cem.getByRole('button', { name: /Melden/ }).click(); await sleep(300); await dana.getByRole('button', { name: /Melden/ }).click();
await person(ada, 'Cem').focus(); await ada.keyboard.press('Enter'); await sleep(500); await shot(ada, '13-person');  await ada.getByRole('button', { name: /Näher rücken/ }).click(); await sleep(900);
await ada.locator('.knoten').first().hover({ force: true }); await sleep(300); await shot(ada, '14-knoten-naehe-melden');
await ben.getByRole('button', { name: /^Knoten/ }).click(); await sleep(400); await shot(ben, '15-knuepfen-handy'); await ben.keyboard.press('Escape');
await person(dana, 'Ben').focus(); await dana.keyboard.press('Enter'); await dana.getByRole('button', { name: /^Flüstern/ }).click(); await sleep(700); await shot(dana, '16-fluestern-dunkel'); await shot(ben, '17-angefluestert-handy'); await dana.keyboard.press('Escape');
await ada.evaluate(() => { window.FAKE_SCREEN = () => { const k = document.createElement('canvas'); k.width = 1280; k.height = 800; const g = k.getContext('2d'); const d = () => { g.fillStyle = '#f7f7f5'; g.fillRect(0, 0, 1280, 800); g.fillStyle = '#ddd'; g.fillRect(0, 0, 1280, 60); g.fillStyle = '#333'; g.font = '40px sans-serif'; g.fillText('Grundriss Werkstatt', 60, 140); g.strokeStyle = '#444'; g.lineWidth = 6; g.strokeRect(60, 190, 700, 520); g.strokeRect(300, 190, 460, 260); g.fillRect(830, 200, 360, 14); g.fillRect(830, 240, 300, 14); g.fillRect(830, 280, 330, 14); }; d(); setInterval(d, 200); return k.captureStream(5); }; });
await ada.evaluate(() => { window.REDE = true; }); await lay(ada, /Bildschirm zeigen/); await sleep(2500); await shot(ada, '18-bildschirm'); await shot(ben, '19-bildschirm-handy'); await shot(cem, '20-bildschirm-quer');
await ben.locator('.schirm').click(); await sleep(500); await shot(ben, '18a-gross-am-handy'); await ben.keyboard.press('Escape'); await ada.locator('.schirm').click(); await sleep(500); await shot(ada, '18b-gross'); await ada.keyboard.press('Escape'); await sleep(400); await ada.locator('.zettel').first().press('Enter'); await sleep(400); await shot(ada, '21-zettel-hand'); await ada.keyboard.press('Escape');
await ben.getByRole('button', { name: /Aufstehen/ }).click(); await sleep(600); await shot(ben, '22-aufgestanden-handy'); await sleep(200);
await cem.context().close(); await sleep(13_000); await shot(dana, '22b-weg'); await shot(ben, '22c-weg-handy');
const neu = L.restart(14_000); await sleep(4500); await shot(dana, '22d-ohne-netz'); await neu; await dana.waitForFunction(() => !document.querySelector('.meldung'), null, { timeout: 30_000 }).catch(() => {}); await shot(dana, '22e-wieder-da');
await ada.getByRole('button', { name: 'Gehen' }).click(); await sleep(500); await shot(ada, '23-mitnehmen'); await dana.getByRole('button', { name: 'Gehen' }).click(); await sleep(500); await shot(dana, '24-gast-ende');
await L.connected(ben, 0, 20_000).catch(() => {});
/* zu sechst, und angerufen werden */
const eva = await L.user('Eva', [], { viewport: size, init: look(2) }), l2 = await L.table(eva), all = [eva]; let k = 0; for (const n of ['Finn', 'Gül', 'Hana', 'Ivo', 'Jo']) { all.push(await L.guest(n, l2, { ...(n === 'Jo' ? P : { viewport: { width: 500, height: 400 } }), init: look(k++ % 6) })); await L.letIn(eva, n); if (n === 'Gül') { await L.connected(eva, 2); await sleep(1500); await shot(eva, '25-zu-dritt-tipp'); } }
await L.connected(eva, 5, 90_000); await L.connected(all[5], 5, 60_000); await all[3].evaluate(() => { window.REDE = true; }); await sleep(2000); await shot(eva, '26-sechs'); await shot(all[5], '27-sechs-handy');
for (const p of all.slice(1)) await p.context().close();
const kai = await L.user('Kai', [{ name: 'Eva Lang', email: eva.email }], P); await eva.getByRole('button', { name: 'Gehen' }).click(); await eva.evaluate(async (m) => { const s = await client.createTeamSpace('ORDO Anruf'); await client.invite(s.id, m, 'editor'); store.change('x', (t) => t.put({ id: 'kk', created: 1, k: 'contact', name: 'Kai', email: m })); }, kai.email);
await kai.getByRole('button', { name: 'Erlauben' }).waitFor(); await sleep(900); await shot(kai, '28-erster-anruf-handy'); await kai.getByRole('button', { name: 'Erlauben' }).click(); await sleep(800); await eva.evaluate(() => startCall('Kai')); await sleep(1200); await shot(eva, '29-ruft'); await kai.getByRole('button', { name: 'Dazusetzen' }).waitFor(); await sleep(1100); await shot(kai, '30-angerufen-handy');
console.log('Fehler', L.errors); await L.stop(); process.exit(0);
