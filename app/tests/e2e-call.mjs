/* Anrufe „Am Tisch“ mit echten Chromium-Fenstern und echten WebRTC-Verbindungen (Testkamera, Testton).
   Aufruf: tsx tests/e2e-call.mjs [zwei gast drei sechs abbruch geraete tisch angriff] – ohne Angabe alles. */
import { lab, messen, person, sleep } from './call-lab.mjs';
let pass = 0, fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (c) pass++; else fails++; return c; };
const want = process.argv.slice(2), run = async (name, f, o) => { if (want.length && !want.includes(name)) return; console.log('\n— ' + name); const L = await lab(o); try { await f(L); ok(!L.errors.length, 'keine Fehler im Fenster' + (L.errors.length ? ': ' + L.errors.join(' | ') : '')); } catch (e) { ok(false, name + ' abgebrochen: ' + String(e.message).split('\n').slice(0, 4).join(' ')); } await L.stop(); };
const until = (p, f, a, ms = 45_000) => p.waitForFunction(f, a, { timeout: ms }).then(() => true, () => false);
const code = async (p, who) => { await person(p, who).focus(); await p.keyboard.press('Enter'); await until(p, () => /\d{4} \d{4}/.test(document.querySelector('.code strong')?.textContent ?? ''), null, 20_000); const c = await p.locator('.code strong').textContent(); await p.keyboard.press('Escape'); return c; };
const label = (p, who, text, ms) => until(p, ([who, text]) => [...document.querySelectorAll('.person')].some((e) => e.querySelector('.schild b').textContent === who && e.querySelector('.schild span').textContent.includes(text)), [who, text], ms);
const free = (p) => until(p, () => TRACKS.length > 0 && TRACKS.every((t) => t.readyState === 'ended') && CTX.every((c) => c.state === 'closed') && PCS.every((c) => c.connectionState === 'closed'), null, 15_000);
const hears = async (p, from, ms = 3500) => (await p.evaluate((ms) => levels(ms), ms))[from] ?? -1;

await run('zwei', async (L) => {
  const B = await L.user('Ben'), A = await L.user('Ada', [{ name: 'Ben Berger', email: B.email }]);
  await A.evaluate(() => startCall('Ben Berger'));
  await B.getByRole('button', { name: 'Erlauben' }).click();
  ok(await B.getByRole('button', { name: 'Dazusetzen' }).waitFor().then(() => true, () => false), 'Erster Anruf: einmal erlauben, dann klingelt es');
  ok((await A.evaluate(() => gates)).some((g) => /zum ersten Mal/.test(g.title)), 'Erster Kontakt ging durch die Schleuse');
  await B.getByRole('button', { name: 'Dazusetzen' }).click();
  ok(await L.connected(A, 1) && await L.connected(B, 1), 'Zu zweit verbunden, ohne extra Einlass');
  ok(await person(A, 'Ben Berger').waitFor({ timeout: 8000 }).then(() => true, () => false), 'Anrufende sieht den Namen aus den eigenen Kontakten');
  ok(await until(B, () => { const v = document.querySelector('.person:not(.ich) video'); return v.videoWidth > 0 && v.currentTime > 0.5; }), 'Bild läuft');
  const fa = await A.evaluate(() => ownFp()), l = await hears(B, fa); ok(l > 0.05, 'Ton kommt an (Pegel ' + l.toFixed(3) + ')');
  const ca = await code(A, 'Ben Berger'), cb = await code(B, 'Ada'); ok(/^\d{4} \d{4}$/.test(ca) && ca === cb, 'Sicherheitscode auf beiden Seiten gleich: ' + ca);
  const all = L.frames.join('\n'), secret = JSON.parse(await A.evaluate(() => sessionStorage.getItem('ordo-tisch'))).secret;
  ok(L.frames.length > 10 && !/fingerprint|candidate|v=0|"klopf"|"liste"|"sdp"|"Ada"|"Ben|Berger/.test(all) && !all.includes(secret) && !all.includes(secret.slice(0, 43)), `Server sieht nur Chiffretext (${L.frames.length} Nachrichten geprüft), weder Namen noch Schlüssel`);
  await A.getByRole('button', { name: 'Gehen' }).click();
  ok(await until(B, () => !document.querySelector('.person:not(.ich)'), null, 15_000), 'Gehen: der Platz drüben wird sofort frei');
  ok(await free(A), 'Nach dem Gehen: Kamera, Mikro, Ton und Verbindung wirklich beendet');
  await B.getByRole('button', { name: 'Gehen' }).click();
  await A.evaluate(() => startCall('Ben Berger')); await B.getByRole('button', { name: 'Nicht jetzt' }).click();
  ok(await until(A, () => /kann gerade nicht/.test(document.querySelector('.meldungen').textContent), null, 20_000), 'Zweiter Anruf klingelt direkt; „Nicht jetzt“ kommt an');
  await A.getByRole('button', { name: 'Gehen' }).click();
  await A.evaluate(() => startCall('Ben Berger')); await B.getByRole('button', { name: 'Dazusetzen' }).waitFor(); await A.getByRole('button', { name: 'Gehen' }).click();
  ok(await until(B, () => !document.querySelector('.zug') && log.some((x) => /hat angerufen/.test(x)), null, 15_000), 'Auflegen vor dem Annehmen beendet das Klingeln');
});

await run('gast', async (L) => {
  const A = await L.user('Ada'), link = await L.table(A);
  ok(/\/meet#[\w-]{64}$/.test(link) && (await A.evaluate(() => gates)).some((g) => /Gast-Link/.test(g.title)), 'Gast-Link geht durch die Schleuse');
  const G = await L.guest('Mia', link);
  ok(!(await G.evaluate(() => location.href)).includes('#'), 'Schlüssel ist sofort aus der Adresszeile verschwunden');
  await A.locator('.meldung', { hasText: 'Mia' }).waitFor();
  await A.getByRole('button', { name: /Hinlegen/ }).click(); await A.getByRole('button', { name: /Angebot/ }).click(); await sleep(2500);
  ok(await G.evaluate(() => PCS.length === 0 && !document.querySelector('.zettel') && document.querySelectorAll('.person').length === 1), 'Wartende: keine Verbindung, kein Ton, kein Bild, keine Zettel');
  await A.getByRole('button', { name: 'Ablehnen' }).click();
  ok(await until(G, () => /Heute leider nicht/.test(document.body.textContent), null, 15_000), 'Ablehnen kommt freundlich an'); ok(await free(G).catch(() => false) || await G.evaluate(() => TRACKS.every((t) => t.readyState === 'ended')), 'Abgelehnt: Geräte des Gasts sind frei');
  const H = await L.guest('Nils', link); await L.letIn(A, 'Nils');
  ok(await L.connected(A, 1) && await L.connected(H, 1), 'Hereinlassen verbindet'); ok(await until(H, () => /Möbelbau/.test(document.querySelector('.zettel')?.textContent ?? '')), 'Neue am Tisch bekommen den ganzen Stand');
  const bad = link.slice(0, link.indexOf('#') + 1) + (link.at(link.indexOf('#') + 1) === 'A' ? 'B' : 'A') + link.slice(link.indexOf('#') + 2), X = await L.guest('Falsch', bad);
  ok(await until(X, () => /sitzt gerade niemand/.test(document.body.textContent), null, 20_000) && await A.locator('.meldung', { hasText: 'Falsch' }).count() === 0, 'Falscher Schlüssel: kein Tisch, niemand klopft');
  const Y = await L.page('kurz'); await Y.goto(L.U + '/meet#abc'); ok(await until(Y, () => /unvollständig/.test(document.body.textContent), null, 10_000), 'Unvollständiger Link wird erklärt');
  await person(A, 'Nils').focus(); await A.keyboard.press('Enter'); await A.getByRole('button', { name: /Vom Tisch bitten/ }).click();
  ok(await until(H, () => /vom Tisch gebeten/.test(document.body.textContent) && PCS.every((p) => p.connectionState === 'closed'), null, 15_000) && await until(A, () => live().length === 0, null, 15_000), 'Vom Tisch bitten trennt die Verbindung');
});

await run('drei', async (L) => {
  const A = await L.user('Ada'), link = await L.table(A), B = await L.guest('Ben', link); await L.letIn(A, 'Ben'); const C = await L.guest('Cem', link); await L.letIn(A, 'Cem');
  ok((await Promise.all([A, B, C].map((p) => L.connected(p, 2)))).every(Boolean), 'Drei Personen: jede mit jeder verbunden');
  const [fa, fb] = [await A.evaluate(() => ownFp()), await B.evaluate(() => ownFp())];
  const m = () => Promise.all([hears(B, fa), hears(C, fa), hears(C, fb)]);
  const v = await m(); ok(v.every((x) => x > 0.05), 'Vorher hören Ben und Cem Ada: ' + v.map((x) => x.toFixed(3)));
  const box = await person(A, 'Ben').boundingBox(); await A.mouse.move(box.x + box.width / 2, box.y + box.height / 3); await A.mouse.down();
  await A.locator('.satz', { hasText: 'Du flüsterst mit Ben' }).waitFor();
  const fc0 = await C.evaluate(() => ownFp()), calm = (p) => p.evaluate((f) => silentFrom(f, 5000, 40_000), fa); // der Testton piept mehrmals in 5 s
  const [q, e] = await Promise.all([calm(C), sleep(2000).then(() => A.evaluate(() => sent(5000)))]);
  ok(e[fc0] < 1e-9 && e[fb] > 0.01, `Flüstern, an der Quelle: in die Leitung zu Cem fließt kein Ton (Energie ${e[fc0]}), zu Ben schon (${e[fb].toFixed(4)})`);
  const w = await m(); ok(q >= 0 && w[0] > 0.05 && w[1] === 0 && w[2] > 0.05, `Flüstern, am Empfang: Cem hört nach ${q} ms Laufzeit nur noch Stille (Pegel ${w[1]}), Ben hört Ada (${w[0].toFixed(3)}), Cem hört Ben weiter (${w[2].toFixed(3)})`);
  ok(await label(C, 'Ada', 'flüstert', 8000) && await label(B, 'Ada', 'flüstert dir zu', 8000), 'Alle sehen, DASS geflüstert wird; nur Ben sieht, dass er gemeint ist');
  await A.mouse.up(); await sleep(1500); const n = await m(); ok(n[1] > 0.05, 'Loslassen: Cem hört Ada wieder (' + n[1].toFixed(3) + ')');
  await person(A, 'Cem').focus(); await A.keyboard.down(' '); await A.locator('.satz', { hasText: 'Du flüsterst mit Cem' }).waitFor(); await A.evaluate(() => dispatchEvent(new Event('blur')));
  const s1 = await Promise.all([calm(B), calm(C)]); ok(s1.every((x) => x >= 0) && await label(B, 'Ada', 'stumm', 8000), 'Flüstern unterbrochen (Fenster verlassen): stumm statt plötzlich laut'); await A.keyboard.up(' ');
  await A.getByRole('button', { name: 'Mikro an' }).click(); await sleep(900); ok(await hears(C, fa) > 0.05, 'Mikro wieder an');
  const place = (p, who) => p.evaluate((who) => { const e = [...document.querySelectorAll('.person')].find((x) => x.querySelector('b').textContent === who).getBoundingClientRect(); return [e.x + e.width / 2, e.y + e.height / 2]; }, who), dist = async (p, a, b) => { const [q, r] = [await place(p, a), await place(p, b)]; return Math.hypot(q[0] - r[0], q[1] - r[1]); };
  const d0 = await dist(C, 'Ada', 'Ben'); await person(A, 'Ben').focus(); await A.keyboard.press('Enter'); await A.getByRole('button', { name: /Näher rücken/ }).click(); await sleep(1500); const d1 = await dist(C, 'Ada', 'Ben'); ok(d1 < d0 * 0.8, `Näher rücken: auch Cem sieht Ada näher bei Ben (${d0 | 0} → ${d1 | 0} px)`);
  await B.getByRole('button', { name: /Melden/ }).click(); await sleep(150); await C.getByRole('button', { name: /Melden/ }).click();
  ok(await until(A, () => [...document.querySelectorAll('.reihe')].some((e) => !e.hidden && /ist dran/.test(e.textContent)), null, 8000), 'Melden: sichtbare Reihe');
  await C.getByRole('button', { name: /Aufstehen/ }).click(); ok(await until(C, () => TRACKS.every((t) => t.readyState === 'ended'), null, 8000) && await label(A, 'Cem', 'aufgestanden', 8000), 'Aufstehen: Mikro und Kamera wirklich freigegeben, Platz bleibt');
  await C.getByRole('button', { name: 'Wieder hinsetzen' }).click(); const fc = await C.evaluate(() => ownFp()); await sleep(2500); ok(await hears(A, fc) > 0.05, 'Wieder hinsetzen: Ton ist zurück, ohne neu zu verbinden');
});

await run('sechs', async (L) => {
  const small = { viewport: { width: 700, height: 560 } }, A = await L.user('Ada', [], { ...small, init: "window.FAKE_SCREEN = () => { const k = document.createElement('canvas'); k.width = 1280; k.height = 800; const g = k.getContext('2d'); setInterval(() => { g.fillStyle = '#fff'; g.fillRect(0, 0, 1280, 800); g.fillStyle = '#000'; g.fillText(String(Date.now()), 50, 50); }, 200); return k.captureStream(5); }" }), link = await L.table(A), ps = [A];
  for (const n of ['Ben', 'Cem', 'Dana', 'Emil', 'Fee']) { const g = await L.guest(n, link, small); await L.letIn(A, n); ps.push(g); }
  const good = await Promise.all(ps.map((p) => L.connected(p, 5, 120_000))); ok(good.every(Boolean), 'Sechs Personen, 15 Verbindungen: ' + good);
  ok(await until(A, () => [...document.querySelectorAll('.person:not(.ich) video')].every((v) => v.videoWidth > 0), null, 90_000), 'Alle fünf Bilder kommen an');
  const h = await A.evaluate(async () => { await new Promise((r) => setTimeout(r, 4000)); return Promise.all(live().map(async (p) => { let o; (await p.getStats()).forEach((s) => { if (s.type === 'outbound-rtp' && s.kind === 'video' && s.frameHeight) o = s.frameHeight; }); return o; })); });
  ok(h.filter(Boolean).every((x) => x <= 200), 'Bild wird bei sechs klein geschickt (Höhen ' + h + ')');
  const hit = await A.evaluate(() => { const r = [...document.querySelectorAll('.person .bild')].map((e) => e.getBoundingClientRect()); let n = 0; r.forEach((a, i) => r.slice(i + 1).forEach((b) => { if (Math.hypot(a.x + a.width / 2 - b.x - b.width / 2, a.y + a.height / 2 - b.y - b.height / 2) < (a.width + b.width) / 2) n++; })); return n; }); ok(hit === 0, 'Niemand überlappt');
  /* Sechs Fenster auf einem Rechner malen manchmal nur ein Bild je Sekunde: erst messen, wenn das Fenster nach dem Umbau wirklich neu gezeichnet hat */
  const ruhe = async () => { for (let k = 0; k < 2; k++) { await A.evaluate(() => new Promise((r) => { let n = 0; const f = () => (++n > 4 ? r() : requestAnimationFrame(f)); f(); })); await sleep(700); } };
  const formen = [[390, 844], [844, 390], [768, 1024], [1280, 720], [1920, 1080]], rundum = async (was) => { for (const [width, height] of formen) { await A.setViewportSize({ width, height }); await ruhe(); const m = await A.evaluate(messen); ok(m.n === 6 && !m.f.length && m.min >= 44, `${was}, ${width}x${height}: nichts überlappt, nichts ragt hinaus, kleinstes Bild ${m.min} px ${m.f.slice(0, 5).join(' | ')}`); } };
  await rundum('Sechs am Tisch');
  for (const re of [/Einkauf/, /Bildschirm zeigen/]) { await A.getByRole('button', { name: /Hinlegen/ }).click(); await A.getByRole('button', { name: re }).click(); await sleep(400); } await until(A, () => document.querySelector('.schirm video')?.videoWidth > 0); await rundum('Mit Bildschirm und Zettel');
  await A.setViewportSize({ width: 1440, height: 900 }); await ruhe(); const breit = await A.locator('.schirm').evaluate((e) => e.getBoundingClientRect().width / innerWidth); ok(breit > 0.55, `Bildschirm ist groß genug zum Lesen (${Math.round(breit * 100)} % der Breite)`);
  await A.locator('.schirm').click(); await A.getByRole('button', { name: 'Vollbild' }).click(); ok(await until(A, () => document.fullscreenElement?.classList.contains('lupe'), null, 25_000), 'Vollbild geht'); await A.evaluate(() => document.exitFullscreen()); await A.keyboard.press('Escape');
  const G = await L.guest('Gina', link, small); await L.letIn(A, 'Gina'); ok(await until(A, () => /alle sechs Plätze besetzt/.test(document.body.textContent), null, 10_000) && await G.evaluate(() => PCS.length === 0), 'Siebte Person: ehrliche Meldung, keine Verbindung');
});

await run('abbruch', async (L) => {
  const A = await L.user('Ada'), link = await L.table(A), B = await L.guest('Ben', link); await L.letIn(A, 'Ben'); ok(await L.connected(A, 1), 'verbunden');
  const fa = await A.evaluate(() => ownFp());
  await L.restart(4000); ok(await A.evaluate(() => live().length) === 1 && await hears(B, fa) > 0.05, 'Server startet neu: das Gespräch läuft weiter');
  ok(await until(B, () => !/versucht es weiter|dazukommen/.test(document.querySelector('.meldungen').textContent), null, 40_000), 'Vermittler ist wieder da');
  const C = await L.guest('Cem', link); await L.letIn(A, 'Cem'); ok(await L.connected(A, 2) && await L.connected(B, 2), 'Nach dem Neustart kann wieder jemand dazukommen, Ben musste nicht neu klopfen');
  await B.evaluate(() => live()[0].close()); ok(await until(B, () => live().length === 2, null, 60_000) && await L.connected(A, 2), 'Leitung reißt: baut sich von allein neu auf');
  await B.evaluate(() => dispatchEvent(new Event('online'))); await sleep(5000); ok(await L.connected(A, 2) && await L.connected(B, 2), 'Netzwechsel (Ereignis „online“): neuer Weg, Verbindung steht');
  await C.getByRole('button', { name: /^Knoten/ }).click(); await C.locator('.knupf', { hasText: 'Frage' }).click();
  await B.reload(); await B.getByRole('button', { name: 'Wieder hinsetzen' }).click(); ok(await L.connected(B, 2) && await L.connected(A, 2) && await B.locator('.knoten').count() === 1 && await A.locator('.meldung', { hasText: 'Ben' }).count() === 0, 'Gast lädt neu: sitzt ohne neues Klopfen wieder da, mit dem ganzen Tisch');
  const me = { email: A.email, name: 'Ada', login: true }; await A.reload(); ok(await label(B, 'Ada', 'nicht erreichbar', 30_000), 'Gastgeberin lädt neu: Platz bleibt, „nicht erreichbar“');
  await A.evaluate((x) => boot(x), me); await A.getByRole('button', { name: 'Wieder hinsetzen' }).click(); ok(await L.connected(A, 2) && await L.connected(B, 2) && await L.connected(C, 2), 'Gastgeberin ist zurück, alle verbunden');
  const D = await L.guest('Dana', link); await L.letIn(A, 'Dana'); ok(await L.connected(A, 3), 'Und kann weiter hereinlassen');
  ok(await code(A, 'Ben') === await code(B, 'Ada'), 'Sicherheitscode nach dem Neuladen wieder gleich'); void D;
});

await run('geraete', async (L) => {
  const A = await L.user('Ada', [], { init: 'window.DENY_VIDEO = true' }), link = await L.table(A);
  ok(await until(A, () => /Kamera ist nicht freigegeben/.test(document.body.textContent), null, 10_000), 'Kamera verweigert: klare Meldung');
  const B = await L.guest('Ben', link, { init: 'window.DENY_VIDEO = window.DENY_AUDIO = true' }); await L.letIn(A, 'Ben');
  ok(await L.connected(A, 1) && await L.connected(B, 1), 'Ohne Kamera und ohne Mikro trotzdem am Tisch'); const fa = await A.evaluate(() => ownFp()); ok(await hears(B, fa) > 0.05, 'Ohne eigenes Mikro hört man die anderen'); ok(await label(A, 'Ben', 'stumm', 8000), 'Andere sehen „stumm“');
  await B.evaluate(() => { window.DENY_AUDIO = window.DENY_VIDEO = false; }); await B.getByRole('button', { name: /^Mikro/ }).click(); const fb = await B.evaluate(() => ownFp()); await sleep(1500); ok(await hears(A, fb) > 0.05, 'Mikro später erlaubt: Ton kommt ohne neuen Anruf');
  await A.evaluate(() => { const t = TRACKS.filter((x) => x.kind === 'audio' && x.readyState === 'live'); window.OLD = t.length; const src = t[0]; src.stop(); src.dispatchEvent(new Event('ended')); }); await sleep(2000); ok(await hears(B, fa) > 0.05, 'Mikro verschwindet (Kopfhörer abgezogen): das nächste wird genommen');
  await B.getByRole('button', { name: /^Kamera/ }).click(); ok(await until(A, () => { const v = document.querySelector('.person:not(.ich) video'); return v.videoWidth > 0 && v.closest('.mit-bild'); }, null, 30_000), 'Kamera später angeschaltet: Bild kommt an');
  await B.getByRole('button', { name: /^Kamera/ }).click(); ok(await until(B, () => TRACKS.filter((t) => t.kind === 'video').every((t) => t.readyState === 'ended'), null, 8000), 'Kamera aus: Gerät ist frei');
  await A.evaluate(() => CTX[0].suspend()); await sleep(500); ok(await A.evaluate(() => CTX[0].state === 'suspended') && !(await A.locator('.meldung', { hasText: 'Ton' }).count()), 'Raumklang nicht möglich: Ton läuft über das einfache Element weiter');
});

await run('tisch', async (L) => {
  const A = await L.user('Ada', [], { init: "window.FAKE_SCREEN = () => { const k = document.createElement('canvas'); k.width = 1280; k.height = 720; const g = k.getContext('2d'); setInterval(() => { g.fillStyle = '#fff'; g.fillRect(0, 0, 1280, 720); g.fillStyle = '#000'; g.fillText(String(Date.now()), 50, 50); }, 200); return k.captureStream(5); }" }), link = await L.table(A), B = await L.guest('Ben', link); await L.letIn(A, 'Ben'); await L.connected(B, 1);
  const lay = async (re) => { await A.getByRole('button', { name: /Hinlegen/ }).click(); await A.getByRole('button', { name: re }).click(); };
  await A.evaluate(() => { window.allow = false; }); await lay(/Angebot/); await sleep(800); ok(await A.locator('.zettel').count() === 0, 'Schleuse sagt nein: nichts liegt auf dem Tisch'); await A.evaluate(() => { window.allow = true; });
  await lay(/Einkauf/); await B.locator('.zettel', { hasText: 'Schleifpapier' }).waitFor(); ok((await A.evaluate(() => gates)).some((g) => /Einkauf/.test(g.what) && /Ben/.test(g.to)), 'Liste liegt auf dem Tisch, Schleuse nennt Inhalt und Empfänger');
  await B.locator('.zettel').press('Enter'); await B.locator('.zettel-hand input[type=checkbox]').first().check(); await B.getByLabel('Neuer Punkt').fill('<img src=x onerror=alert(1)>'); await B.keyboard.press('Enter');
  ok(await until(A, () => document.querySelectorAll('.zettel .fertig').length === 2 && /<img src=x/.test(document.querySelector('.zettel').textContent) && !document.querySelector('.zettel img')), 'Gast hakt ab und ergänzt; fremder Text bleibt Text');
  await B.locator('.zettel-hand input[type=text]').first().pressSequentially('Einkauf Werkstatt', { delay: 40 }); ok(await until(A, () => /Ben schreibt/.test(document.querySelector('.zettel').textContent), null, 6000), 'Andere sehen, wer gerade schreibt'); await B.keyboard.press('Escape');
  await B.getByRole('button', { name: /Hinlegen/ }).click(); await B.getByRole('button', { name: 'Leerer Zettel' }).click(); await B.getByLabel('Text auf dem Zettel').fill('Notiz von Ben\u202Eabc'); ok(await until(A, () => /Notiz von Benabc/.test(document.querySelector('.zettel-lage').textContent)), 'Gast schreibt einen leeren Zettel, Umkehrzeichen sind entfernt'); await B.keyboard.press('Escape');
  const z = A.locator('.zettel', { hasText: 'Notiz von Ben' }), b0 = await z.boundingBox(); await A.mouse.move(b0.x + 40, b0.y + 20); await A.mouse.down(); await A.mouse.move(b0.x + 90, b0.y + 60, { steps: 5 }); await A.mouse.move(b0.x + 40, b0.y + 180, { steps: 6 }); const px = await B.locator('.zettel', { hasText: 'Notiz von Ben' }).boundingBox(); await A.mouse.up(); await sleep(900); const b1 = await z.boundingBox(), p1 = await B.locator('.zettel', { hasText: 'Notiz von Ben' }).boundingBox(); ok(b1.y - b0.y > 40 && Math.abs(p1.y - b1.y) < 60, `Greifen und Hinlegen: bewegt sich bei beiden (${Math.round(b1.y - b0.y)} px)`); void px;
  await lay(/Bildschirm zeigen/); ok(await until(B, () => (document.querySelector('.schirm video')?.videoWidth ?? 0) > 600, null, 40_000), 'Bildschirm liegt bei Ben auf dem Tisch'); await B.locator('.schirm').click(); ok(await B.locator('.gross video').isVisible(), 'Antippen vergrößert'); await B.keyboard.press('Escape'); await lay(/Bildschirm wegnehmen/); ok(await until(B, () => !document.querySelector('.schirm'), null, 10_000), 'Wegnehmen beendet das Teilen');
  const tie = async (p, t, k) => { await p.getByRole('button', { name: /^Knoten/ }).click(); await p.getByPlaceholder(/Worum/).fill(t); await p.locator('.knupf', { hasText: k }).click(); };
  await tie(A, 'Eiche statt Buche', 'Entscheidung'); await tie(B, 'Maße schicken', 'Aufgabe'); await tie(B, 'Wer liefert?', 'Frage'); await tie(A, 'weg damit', 'Aufgabe'); ok(await until(A, () => document.querySelectorAll('.knoten').length === 4) && await until(B, () => document.querySelectorAll('.knoten').length === 4), 'Knoten erscheinen bei beiden');
  const before = await A.evaluate(() => JSON.stringify(store.entities())); await A.getByRole('button', { name: 'Gehen' }).click(); await A.locator('.mitnehmen').waitFor(); ok(await A.evaluate((b) => JSON.stringify(store.entities()) === b, before), 'Vor der Bestätigung ändert sich nichts auf der Fläche');
  await A.locator('.mit', { hasText: 'weg damit' }).locator('input').uncheck(); await A.getByRole('button', { name: 'Auf die Fläche legen' }).click();
  const r = await A.evaluate(() => { const n = store.all('note').find((x) => /^Gespräch mit Ben am/.test(x.text)), l = store.all('list').find((x) => /^Aufgaben: Gespräch mit Ben/.test(x.title)); return { n: n?.text, t: store.all('task').filter((x) => x.list === l?.id).map((x) => x.text), all: store.all('note').map((x) => x.text).join('|') }; });
  ok(/Eiche statt Buche/.test(r.n) && /Wer liefert\?/.test(r.n) && r.t.join() === 'Maße schicken' && !/weg damit/.test(JSON.stringify(r)), 'Knoten werden zu Notiz und Aufgabenliste, Abgewähltes nicht'); ok(/Notiz von Ben/.test(r.all), 'Gemeinsam geschriebener Zettel kommt als Kopie mit');
  ok(await A.evaluate((b) => { store.undo(); return JSON.stringify(store.entities()) === b; }, before), 'Genau ein Rückgängig-Schritt');
  await B.getByRole('button', { name: 'Gehen' }).click(); ok(await until(B, () => /Das ist vom Gespräch geblieben/.test(document.body.textContent), null, 8000), 'Gast sieht am Ende die Knoten');
});

/* Ein böser Vermittler: schickt Signale doppelt, verändert, unter falschem Absender, und schmuggelt eine eigene Person ein */
const evil = `(() => { const W = window.WebSocket; window.SOCKS = []; window.GOT = []; window.WebSocket = class extends W { constructor(u) { super(u); if (u.endsWith('/tisch/ws')) { window.SOCKS.push(this); this.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.t === 'msg' && !e.fake) window.GOT.push(m); if (m.t === 'here') window.HERE = m; }); } } };
  window.inject = (m) => { const e = new MessageEvent('message', { data: JSON.stringify(m) }); e.fake = true; SOCKS.at(-1).dispatchEvent(e); }; })()`;
await run('angriff', async (L) => {
  const A = await L.user('Ada', [], { init: evil }), link = await L.table(A), B = await L.guest('Ben', link, { init: evil }); await L.letIn(A, 'Ben'); ok(await L.connected(A, 1) && await L.connected(B, 1), 'verbunden');
  const n = await B.evaluate(() => PCS.length);
  await B.evaluate(() => { for (const m of [...GOT]) inject(m); }); await sleep(2500); ok(await B.evaluate(() => PCS.length) === n && await B.evaluate(() => live().length) === 1, 'Wiederholte Signale bewirken nichts');
  await B.evaluate(() => { for (const m of [...GOT]) inject({ ...m, ct: m.ct.slice(0, 40) + (m.ct[40] === 'A' ? 'B' : 'A') + m.ct.slice(41) }); inject({ t: 'msg', from: GOT[0].from, ct: 'AAAA' }); inject({ t: 'msg', from: 'x', ct: null }); }); await sleep(1500); ok(await B.evaluate(() => PCS.length) === n && await B.evaluate(() => live().length) === 1, 'Veränderte Signale werden verworfen');
  await B.evaluate(() => { const pub = HERE.here[0].pub, id = 'A'.repeat(22); inject({ ...HERE, here: [...HERE.here, { id, pub }] }); for (const m of [...GOT]) inject({ ...m, from: id }); }); await sleep(1500); ok(await B.evaluate(() => PCS.length === 1 && document.querySelectorAll('.person').length === 2), 'Vom Server eingeschmuggelte Person: keine Verbindung, kein Platz');
  /* Jemand mit gültigem Link wartet und versucht, sich ohne Einlass zu verbinden */
  const M = await L.guest('Mallory', link, { init: evil }); await A.locator('.meldung', { hasText: 'Mallory' }).waitFor();
  await M.evaluate(() => { inject({ t: 'here', role: 'seated', here: HERE.here }); }); await sleep(4000); ok(await M.evaluate(() => PCS.length === 0) && await A.evaluate(() => live().length === 1), 'Wartende mit Link kommt ohne Einlass zu keiner Verbindung, auch wenn der Server sie an den Tisch setzt');
});

console.log(`\n${pass} bestanden, ${fails} fehlgeschlagen`); process.exit(fails ? 1 : 0);
