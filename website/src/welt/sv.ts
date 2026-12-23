/** Vertrauen zum Anfassen: der Tresor (was auf deinem Gerät liegt) und der Einblick (wer was sehen kann). */
import * as T from 'three';
import { absatz, blatt, drehRund, FARBE, fein, form, fuege, GROSS, HAND, kasten, klemm, kontur, kugel, misch, naeher, naht, niete, ring, rundRechteck, Schrift, schreib, teil, TEXT, V, weich, wolle, type Farbe } from './kit';
import { DICKE, Garn } from './faden';
import { kastenTreffer, type Griff, type Kontext, type Station } from './buehne';
import { kurve } from './s23';
import { EINBLICK, hoere, setze, w } from '../zustand';
const PI = Math.PI, MONO = 'ui-monospace, "DejaVu Sans Mono", Menlo';

export function stationTresor(c: Kontext): Station {
  const g = new T.Group(), b = c.bogen, Y = 1.92, BW = 2.66, BH = 2.46, VZ = 1.27;
  const rahm = (bb: number, h: number, r: number, lb: number, lh: number, lr: number, t: number, f: number) => { const s = rundRechteck(bb, h, r); s.holes.push(rundRechteck(lb, lh, lr, -lb / 2, -lh / 2, new T.Path()) as unknown as T.Path); return form(s, t, f, 12); };
  const blech = (x: number, y: number, z: number, f: Farbe = 'metall') => niete(0.055, f).rotateX(PI / 2).translate(x, y, z);
  // Gehäuse: Holz außen, blaues Papier innen, vorn ein genieteter Rahmen
  const k: T.BufferGeometry[] = [
    teil(rahm(3.5, 3.3, 0.24, 2.92, 2.72, 0.1, 2.16, 0.03), 'holz', { r: 0.55 }).translate(0, Y, -1.12),
    teil(rahm(3.6, 3.4, 0.28, 2.78, 2.58, 0.12, 0.1, 0.03), 'tiefblau', { r: 0.6 }).translate(0, Y, 1.08),
    teil(form(rundRechteck(3.3, 3.1, 0.2), 0.05, 0.02), 'himmel').translate(0, Y, -1.2),
    teil(kasten(2.88, 0.02, 2.05, 0.008), 'himmel').translate(0, Y - 1.335, -0.05), teil(kasten(2.88, 0.07, 1.8, 0.02), 'holzD').translate(0, Y + 0.42, -0.15),
    blatt(1.5, 1.1, { farbe: 'salbei', d: 0.05, r: 0.03, nx: 2, nz: 2 }).rotateY(0.1).translate(-0.4, Y + 0.49, -0.1), blatt(1.4, 1, { d: 0.05, r: 0.03, nx: 2, nz: 2 }).rotateY(-0.06).translate(-0.38, Y + 0.545, -0.1), blatt(1.45, 1.05, { farbe: 'butter', d: 0.05, r: 0.03, nx: 2, nz: 2 }).rotateY(0.03).translate(-0.4, Y + 0.6, -0.1),
    teil(drehRund([[0, 0], [0.24, 0], [0.26, 0.04], [0.26, 0.42], [0.24, 0.45], [0.27, 0.47], [0.27, 0.55], [0, 0.56]], 24, 26), 'rose').translate(0.85, Y + 0.46, -0.2),
    teil(kasten(1.3, 0.1, 0.16, 0.045), 'holzD').translate(0, Y + 1.86, 0), ...[-0.5, 0.5].map((x) => teil(new T.CylinderGeometry(0.06, 0.08, 0.16, 14), 'metall', { m: 0.9, r: 0.35 }).translate(x, Y + 1.74, 0)),
  ];
  for (const x of [-1, 1]) for (const z of [-0.8, 0.8]) k.push(teil(drehRund([[0, 0.002], [0.18, 0.002], [0.22, 0.06], [0.17, 0.22], [0, 0.24]], 12, 22), 'tinte', { r: 0.6 }).translate(x * 1.4, 0, z));
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { k.push(blech(s * 1.6, Y - 1.36 + i * 0.68, 1.21)); if (i < 4) k.push(blech(-1.02 + i * 0.68, Y + s * 1.5, 1.21)); }
  k.push(...[-0.75, 0.75].map((y) => teil(new T.CylinderGeometry(0.075, 0.075, 0.36, 16), 'metall', { m: 0.9, r: 0.35 }).translate(-1.42, Y + y, VZ + 0.05)));
  if (fein()) for (const s of [-1, 1]) k.push(...naht([V(s * 1.785, Y - 1.4, 0.85), V(s * 1.785, Y, 0.85), V(s * 1.785, Y + 1.4, 0.85)], 'pappeD', 0.15, 0.013));
  const haus = c.ding(fuege(k)); haus.name = 'tresor'; g.add(haus);

  // Tür mit Zahlenscheibe, Handrad und Riegeln; Drehpunkt ist die linke vordere Kante
  const tuer = new T.Group(), MX = BW / 2; tuer.position.set(-BW / 2, Y, VZ); g.add(tuer);
  const t: T.BufferGeometry[] = [teil(form(rundRechteck(BW - 0.06, BH - 0.06, 0.1), 0.2, 0.03), 'tiefblau', { r: 0.6 }).translate(MX, 0, -0.27), teil(rahm(BW - 0.3, BH - 0.3, 0.1, BW - 0.44, BH - 0.44, 0.07, 0.01, 0.01), '#4C6C86', { r: 0.6 }).translate(MX, 0, -0.035),
    teil(form(rundRechteck(BW - 0.36, BH - 0.36, 0.08), 0.02, 0.01), 'himmel').translate(MX, 0, -0.32),
    blatt(1.15, 0.36, { feld: b.feld(1.15, 0.36, (x) => schreib(x, 'Tresor', 0.2, 0.255, 0.27, GROSS, FARBE.tinte, 400)), farbe: 'butter', d: 0.02, r: 0.03, nx: 2, nz: 2 }).rotateX(PI / 2).translate(MX, 0.86, 0),
    ...[-0.5, 0.5].map((x) => niete(0.03).rotateX(PI / 2).translate(MX + x, 0.86, 0.012)),
    // Innenseite: verschraubte Platte, Führungen für die Riegel, ein Zettel für den, der zuschließt
    ...[-1, 1].flatMap((x) => [-1, 1].map((y) => niete(0.05, 'metall').rotateX(-PI / 2).translate(MX + x * 1.02, y * 0.92, -0.328))), ...[-0.75, 0, 0.75].map((y) => teil(kasten(0.3, 0.24, 0.05, 0.02), 'metall', { m: 0.85, r: 0.4 }).translate(BW - 0.42, y, -0.35)), teil(kasten(0.07, 1.72, 0.04, 0.015), 'metall', { m: 0.85, r: 0.4 }).translate(BW - 0.42, 0, -0.385),
    blatt(1.35, 0.72, { feld: b.feld(1.35, 0.72, (x) => { schreib(x, 'Passwort gemerkt?', 0.12, 0.3, 0.22, HAND, FARBE.tinte, 600, 1.12); schreib(x, 'Sonst kommt hier', 0.12, 0.47, 0.17); schreib(x, 'niemand mehr rein.', 0.12, 0.62, 0.17); }), farbe: 'butter', d: 0.014, r: 0.02, nx: 3, nz: 3 }).rotateX(PI / 2).rotateY(PI).rotateZ(0.03).translate(MX - 0.18, 0.12, -0.342)];
  const blatt1 = c.ding(fuege(t)); blatt1.name = 'tuer'; tuer.add(blatt1);
  const skala = b.feld(0.96, 0.96, (x) => { x.translate(0.48, 0.48); x.strokeStyle = FARBE.tinte; for (let i = 0; i < 50; i++) { x.save(); x.rotate((i / 50) * 2 * PI); x.lineWidth = i % 5 ? 0.008 : 0.016; x.beginPath(); x.moveTo(0, -0.45); x.lineTo(0, i % 5 ? -0.41 : -0.375); x.stroke(); if (i % 10 === 0) { const s = String(i); schreib(x, s, -s.length * 0.034, -0.25, 0.12, TEXT, FARBE.tinte, 600); } x.restore(); } }, 200);
  const scheibe = c.ding(fuege([teil(new T.CylinderGeometry(0.48, 0.5, 0.05, fein() ? 48 : 28), 'blatt', { r: 0.6, feld: skala }).rotateX(PI / 2).translate(0, 0, 0.03), teil(drehRund([[0, 0.05], [0.2, 0.05], [0.2, 0.12], [0.16, 0.24], [0.13, 0.27], [0, 0.28]], 20, 26), 'messing', { m: 0.9, r: 0.35 }).rotateX(PI / 2), ...Array.from({ length: 10 }, (_, i) => teil(kasten(0.03, 0.05, 0.12, 0.012, 1), 'messing', { m: 0.9, r: 0.4 }).translate(0, 0.19, 0.13).rotateZ((i / 10) * 2 * PI))]));
  scheibe.name = 'scheibe'; scheibe.position.set(MX - 0.5, 0.05, 0.012); const marke = c.ding(teil(new T.ConeGeometry(0.05, 0.1, 3), 'tinte').rotateX(PI).translate(MX - 0.5, 0.64, 0.025)); marke.name = 'marke';
  const rad = c.ding(fuege([teil(ring(0.36, 0.045, 10, 36), 'holzD', { r: 0.45 }).translate(0, 0, 0.2), teil(drehRund([[0, 0], [0.13, 0], [0.13, 0.05], [0.07, 0.08], [0.07, 0.2], [0.1, 0.22], [0.09, 0.27], [0, 0.29]], 18, 22), 'metall', { m: 0.9, r: 0.35 }).rotateX(PI / 2), ...[0, 1, 2, 3, 4].map((i) => teil(new T.CylinderGeometry(0.025, 0.032, 0.32, 10), 'metall', { m: 0.9, r: 0.35 }).translate(0, 0.19, 0.2).rotateZ((i / 5) * 2 * PI))]));
  rad.name = 'handrad'; rad.position.set(MX + 0.55, 0.05, 0.012);
  const riegel = c.ding(fuege([-0.75, 0, 0.75].map((y) => teil(new T.CylinderGeometry(0.075, 0.075, 0.3, 16), 'metall', { m: 0.9, r: 0.3 }).rotateZ(PI / 2).translate(BW - 0.2, y, -0.17)))); riegel.name = 'riegel'; tuer.add(scheibe, marke, rad, riegel);

  // Festplatte: hier landet nur Zeichensalat
  const PX = 3.35, PZ = 0.75, pl = c.ding(fuege([teil(kasten(1.8, 0.62, 2.5, 0.09, 4), 'blatt2', { r: 0.7 }).translate(0, 0.38, 0), teil(kasten(1.82, 0.03, 2.52, 0.01), 'tinte2').translate(0, 0.5, 0), teil(kasten(1.5, 0.09, 0.05, 0.02), 'tinte').translate(0, 0.2, 1.245), teil(drehRund([[0, 0], [0.055, 0], [0.05, 0.03], [0, 0.04]], 8, 16), 'salbei', { r: 0.4 }).rotateX(PI / 2).translate(0.66, 0.4, 1.25),
    blatt(1.45, 0.5, { feld: b.feld(1.45, 0.5, (x) => schreib(x, 'Festplatte', 0.14, 0.34, 0.27, GROSS, FARBE.tinte, 400, 1.2)), farbe: 'butter', d: 0.016, r: 0.03, nx: 2, nz: 2 }).translate(0, 0.702, 0.55), ...Array.from({ length: 7 }, (_, i) => teil(kasten(0.09, 0.02, 0.8, 0.009, 1), 'tinte2').translate(-0.6 + i * 0.2, 0.69, -0.6)), ...[-0.7, 0.7].flatMap((x) => [-1, 1].map((z) => teil(new T.CylinderGeometry(0.12, 0.1, 0.09, 16), 'tinte').translate(x, 0.047, z)))]));
  pl.name = 'festplatte'; pl.position.set(PX, 0, PZ); g.add(pl);
  const SB = 1.42, SH = 2, salat = new Schrift(SB, SH, 150), streifen = c.ding(blatt(SB, SH, { feld: salat.feld, d: 0.016, r: 0.01, nx: 2, nz: 26, biege: (x, z) => { const s = z + SH / 2; return V(x, 0.018 + 0.17 * (1 - weich(s / 0.55)) + 0.02 * weich((s - 1.6) / 0.4), s); } }), salat.stoff);
  streifen.name = 'streifen'; streifen.position.set(PX, 0, PZ + 1.285); streifen.visible = false; g.add(streifen); let neu = true;
  hoere('platte', (v) => { salat.male((x) => { const n = 12; for (let i = 0; i * n < v.length && i < 12; i++) schreib(x, v.slice(i * n, i * n + n), 0.1, 0.26 + i * 0.15, 0.145, MONO, FARBE.tinte, 500, SB - 0.2); }); neu = true; });

  // Der Zettel, der hineinkommt
  const NB = 2.25, NH = 1.35, ns = new Schrift(NB, NH, 200), zettel = c.ding(blatt(NB, NH, { feld: ns.feld, farbe: 'butter', d: 0.02, r: 0.02, nx: 12, nz: 10, biege: (x, z) => V(x, 0.05 * klemm((x + z - 0.6) / 1.2) ** 2, z) }), ns.stoff); zettel.name = 'zettel'; g.add(zettel);
  hoere('notiz', (n) => { ns.male((x) => { x.fillStyle = 'rgba(20,30,40,.05)'; x.fillRect(0, 0, NB, 0.2); absatz(x, n || ' ', 0.16, 0.52, 0.29, NB - 0.3, 1.02); }); neu = true; }, true);

  let soll = 0, rein = 0, zu = 0, rie = 0, druck = 0, dreh = 0, ruck = 0, ruhe = 0;
  hoere('tresor', (v) => { soll = v === 'offen' ? 0 : 1; ruhe = 0; }); hoere('falsch', () => { ruck = 1; ruhe = 0; });
  const EIN = V(-4.2, DICKE, -9.5), AUS = V(1.6, DICKE, 9);
  g.add(new Garn(280, c.faden).kurve(kurve([EIN, V(-4.6, DICKE, -6.5), V(-4.0, DICKE, -3.6), V(-3.1, DICKE, -1.2), V(-3.5, DICKE, 1.4), V(-3.7, DICKE, 3.8), V(-2.4, DICKE, 5.3), V(-0.2, DICKE, 5.5), V(1.5, DICKE, 6.4), AUS]), 280, 0).mesh);
  const zur = (a: number, b2: number, tempo: number, dt: number) => (a < b2 ? Math.min(b2, a + dt / tempo) : Math.max(b2, a - dt / tempo));
  return {
    gruppe: g, ziel: V(0.6, 1.4, 1), rahmen: [new T.Box3(V(-1.82, 0, -1.25), V(1.82, 3.85, 1.3)), new T.Box3(V(-2.35, 0.6, 1.3), V(1.3, 3.2, 3.95)), new T.Box3(V(PX - 0.95, 0, -0.5), V(PX + 0.95, 0.75, 4.1))], neig: 0.5, dreh: 0.3, ein: EIN, aus: AUS, einR: V(-0.6, 0, 2.6), ausR: V(0.2, 0, 2.6), griffe: [
      { trifft: (r) => { const o = r.clone(); return kastenTreffer(o, haus, new T.Box3(V(-1.8, 0, -1.2), V(1.8, 3.6, 1.3)), 0); }, start() {}, zug() {}, ende() { document.getElementById('losung')?.focus({ preventScroll: true }); } },
    ],
    flecken: [{ o: haus, b: new T.Box3(V(-1.8, 0, -1.2), V(1.8, 0.5, 1.2)) }, { o: pl, b: pl.geometry.boundingBox! }, { o: zettel, b: zettel.geometry.boundingBox!, k: 0.8 }],
    schritt(dt) {
      let an = neu; neu = false; const vor = rein + zu + rie + druck, rechnet = w.tresor === 'rechnet';
      // der Reihe nach: Zettel hinein, Tür zu, Riegel vor; zurück genau umgekehrt
      if (soll) { rein = zur(rein, 1, 0.9, dt); if (rein >= 1) zu = zur(zu, 1, 0.8, dt); if (zu >= 1 && !rechnet) { rie = zur(rie, 1, 0.45, dt); if (rie >= 1) druck = zur(druck, 1, 0.9, dt); } }
      else { rie = zur(rie, 0, 0.4, dt); druck = zur(druck, 0, 0.3, dt); if (rie <= 0) zu = zur(zu, 0, 0.9, dt); if (zu <= 0) rein = zur(rein, 0, 0.9, dt); }
      const lauf = rechnet && zu >= 1 ? 1 : 0; if (lauf) { dreh += dt * 5.5 * Math.sin(ruhe * 2.2 + 0.6); an = true; }
      ruck = ruck < 0.02 ? 0 : naeher(ruck, 0, 4, dt); if (ruck) an = true;
      const a = weich(klemm(rein / 0.3)), h = weich(klemm((rein - 0.25) / 0.55)), s = weich(klemm((rein - 0.8) / 0.2)); zettel.position.set(misch(0.35, 0, h), misch(misch(0.014, 1.15, a), 0.615, s), misch(3.05, -0.1, h)); zettel.rotation.y = misch(-0.09, 0, h);
      tuer.rotation.y = -misch(1.92, 0, weich(zu)) + Math.sin(ruck * 26) * ruck * 0.006; scheibe.rotation.z = dreh + Math.sin(ruck * 18) * ruck * 0.5; rad.rotation.z = -weich(rie) * 2.6 + Math.sin(ruck * 18) * ruck * 0.12; riegel.position.x = weich(rie) * 0.17;
      const d = weich(druck); streifen.visible = druck > 0; streifen.scale.z = Math.max(0.03, d);
      if (Math.abs(vor - rein - zu - rie - druck) > 1e-6) an = true;
      if (an) ruhe += dt; return an;
    },
  };
}

export function stationEinblick(c: Kontext): Station {
  const g = new T.Group(), b = c.bogen, KB = 1.72, KH = 2.3, FA: Farbe[] = ['butter', 'himmel', 'blatt', 'rose', 'salbei'];
  const kopf = (x: CanvasRenderingContext2D, s: string, u: string) => { schreib(x, s, 0.14, 0.38, 0.27, GROSS, FARBE.tinte, 400, KB - 0.28); schreib(x, u, 0.14, 0.59, 0.14, TEXT, FARBE.tinte2, 500, KB - 0.28); };
  const malt: ((x: CanvasRenderingContext2D) => void)[] = [
    (x) => { kopf(x, 'Notizen', 'und Termine'); absatz(x, 'Mo 10 Uhr Brandt anrufen, Regale Eiche', 0.14, 1.0, 0.27, KB - 0.25, 1.05); },
    (x) => { kopf(x, 'Mail', 'an Frau Brandt'); absatz(x, 'Das Angebot kommt am Freitag. Viele Grüße', 0.14, 1.0, 0.27, KB - 0.25, 1.05); },
    (x) => { kopf(x, 'KI', 'deine Frage'); absatz(x, 'Was steht heute noch an?', 0.14, 1.0, 0.31, KB - 0.25, 1.05); },
    (x) => { kopf(x, 'Anruf', 'Bild und Ton'); for (const [u, v, f] of [[0.55, 1.15, '#C99A6E'], [1.15, 1.3, '#E3B992']] as const) { x.fillStyle = f; x.beginPath(); x.arc(u, v, 0.19, 0, 7); x.fill(); x.fillStyle = FARBE.tiefblau; x.beginPath(); x.ellipse(u, v + 0.47, 0.3, 0.27, 0, PI, 0); x.fill(); } x.lineWidth = 0.03; for (let i = 0; i < 9; i++) { const q = 0.05 + 0.09 * Math.abs(Math.sin(i * 1.9)); x.beginPath(); x.moveTo(0.4 + i * 0.12, 2.02 - q); x.lineTo(0.4 + i * 0.12, 2.02 + q); x.stroke(); } },
    (x) => { kopf(x, 'Wann', 'online und im Anruf'); x.lineWidth = 0.035; x.beginPath(); x.arc(KB / 2, 1.38, 0.46, 0, 7); x.stroke(); x.beginPath(); x.moveTo(KB / 2, 1.08); x.lineTo(KB / 2, 1.38); x.lineTo(KB / 2 + 0.24, 1.5); x.stroke(); for (let i = 0; i < 12; i++) { const a = (i / 12) * 2 * PI; x.beginPath(); x.arc(KB / 2 + Math.cos(a) * 0.38, 1.38 + Math.sin(a) * 0.38, 0.014, 0, 7); x.fill(); } schreib(x, '14:02', 0.55, 2.14, 0.24); },
  ];
  // Rückseite: nur Zeichensalat und ein aufgedrucktes Schloss
  const Z = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghkmnpqrstuvwxyz0123456789+/', rueck = b.feld(KB, KH, (x) => {
    for (let i = 0; i < 12; i++) schreib(x, Array.from({ length: 13 }, (_, j) => Z[(i * 31 + j * 17 + i * j * 7) % Z.length]).join(''), 0.12, 0.28 + i * 0.17, 0.16, MONO, '#A3AEB6', 500, KB - 0.24);
    x.fillStyle = FARBE.blatt2; x.beginPath(); x.arc(KB / 2, KH / 2, 0.5, 0, 7); x.fill(); x.fillStyle = x.strokeStyle = FARBE.tiefblau; x.lineWidth = 0.07; x.beginPath(); x.arc(KB / 2, KH / 2 - 0.08, 0.16, PI, 0); x.stroke(); x.fillRect(KB / 2 - 0.24, KH / 2 - 0.07, 0.48, 0.36); x.fillStyle = FARBE.blatt2; x.beginPath(); x.arc(KB / 2, KH / 2 + 0.08, 0.05, 0, 7); x.fill(); x.fillRect(KB / 2 - 0.02, KH / 2 + 0.1, 0.04, 0.1);
  });
  const karten = malt.map((m, i) => {
    const o = new T.Group(), y = 0.34 + KH / 2, t = [
      blatt(KB, KH, { feld: b.feld(KB, KH, m), farbe: FA[i], d: 0.016, r: 0.06, nx: 3, nz: 3 }).rotateX(PI / 2).translate(0, y, 0.052), blatt(KB, KH, { feld: rueck, farbe: 'blatt2', d: 0.016, r: 0.06, nx: 3, nz: 3 }).rotateX(PI / 2).rotateY(PI).translate(0, y, -0.052), teil(kasten(KB - 0.03, KH - 0.03, 0.09, 0.012, 1), 'pappe').translate(0, y, 0),
      teil(drehRund([[0, 0.002], [0.5, 0.002], [0.54, 0.04], [0.52, 0.1], [0.3, 0.17], [0.16, 0.24], [0, 0.25]], 24, 34), 'holz', { r: 0.5 }), ...[-1, 1].map((s) => teil(kasten(0.86, 0.26, 0.075, 0.03), 'holzD', { r: 0.5 }).translate(0, 0.36, s * 0.1)), ...[-0.28, 0.28].flatMap((x) => [-1, 1].map((s) => niete(0.04).rotateX((s * PI) / 2).translate(x, 0.36, s * 0.136))),
      teil(ring(0.045, 0.014, 6, 16), 'messing', { m: 0.9, r: 0.35 }).translate(0, y + KH / 2 - 0.1, 0.064), teil(ring(0.045, 0.014, 6, 16), 'messing', { m: 0.9, r: 0.35 }).translate(0, y + KH / 2 - 0.1, -0.064)];
    if (fein()) t.push(...naht(kontur(KB - 0.13, KH - 0.13, 0).concat(V(-KB / 2 + 0.065, 0, -KH / 2 + 0.065)), '#ffffff', 0.13, 0.009).map((q) => q.rotateX(PI / 2).translate(0, y, 0.062)));
    const d = c.ding(fuege(t)); d.name = `karte${i}`; o.add(d); o.position.set(-4.4 + i * 2.2, 0, -1.1); g.add(o); return { o, a: EINBLICK[i][0] === 2 ? 0 : PI };
  });
  // vier gedrechselte Figuren zum Antippen
  const NAMEN = ['du', 'wir', 'Mailanbieter', 'WLAN'], KL: Farbe[] = ['tinte', 'butter', 'himmel', 'salbei'], HAUT = ['#D9A77C', '#C99A6E', '#E3B992', '#A9764C'];
  const fig = NAMEN.map((n, i) => {
    const o = new T.Group(), sb = [0.7, 0.75, 1.5, 0.95][i], koerper = drehRund([[0, 0.12], [0.44, 0.12], [0.47, 0.17], [0.36, 0.55], [0.22, 1.05], [0.13, 1.26], [0, 1.28]], 36, 34);
    const d = c.ding(fuege(([teil(kasten(1.62, 0.1, 1.36, 0.04), 'holz', { r: 0.5 }).translate(0, 0.055, 0.12), teil(koerper, KL[i]), teil(ring(0.165, 0.045, 8, 26), 'blatt').rotateX(PI / 2).translate(0, 1.19, 0), teil(kugel(0.27, 28, 20), HAUT[i], { r: 0.5 }).translate(0, 1.5, 0),
      [wolle(0.27, 1.4, '#5A4334', 0.026).map((q) => q.rotateX(-0.35).translate(0, 1.52, -0.015)), teil(drehRund([[0, 0], [0.32, 0], [0.33, 0.03], [0.24, 0.06], [0.21, 0.2], [0, 0.23]], 20, 26), 'pappeD').rotateX(-0.12).translate(0, 1.66, -0.02), teil(drehRund([[0, 0], [0.27, 0], [0.28, 0.05], [0.25, 0.17], [0, 0.2]], 18, 26), 'tiefblau').rotateX(-0.1).translate(0, 1.62, 0), [...wolle(0.265, 1.35, '#231D1C', 0.026).map((q) => q.rotateX(-0.45).translate(0, 1.515, -0.015)), teil(ring(0.315, 0.026, 8, 28, PI), 'tinte2').translate(0, 1.52, 0), ...[-1, 1].map((s) => teil(drehRund([[0, 0], [0.09, 0], [0.1, 0.03], [0.08, 0.07], [0, 0.07]], 10, 18), 'tinte2').rotateZ(-s * PI / 2).translate(s * 0.27, 1.5, 0))]][i],
      i === 2 ? teil(kasten(0.2, 0.025, 0.2, 0.01), 'tinte').rotateX(0.05).translate(0, 1.645, 0.31) : teil(ring(0.4, 0.014, 6, 30), i ? 'pappeD' : 'tinte2').rotateX(PI / 2).translate(0, 0.43, 0),
      blatt(sb, 0.36, { feld: b.feld(sb, 0.36, (x) => schreib(x, n, 0.12, 0.25, 0.27, HAND, FARBE.tinte, 600, sb - 0.2), 190), d: 0.018, r: 0.03, nx: 2, nz: 2 }).rotateX(0.42).translate(0, 0.215, 0.62)] as (T.BufferGeometry | T.BufferGeometry[])[]).flat()));
    d.name = `wer${i}`; o.add(d); o.position.set(-3.3 + i * 2.2, 0, 2.95); g.add(o); return { o, d, v: i === 0 ? 1 : 0 };
  });
  const griffe: Griff[] = fig.map((f, i) => ({ trifft: (r) => kastenTreffer(r, f.o, f.d.geometry.boundingBox!, 0.1), start() {}, zug() {}, ende() { setze('wer', i); } }));
  let ruhe = 1; hoere('wer', () => (ruhe = 0));
  const EIN = V(-4.9, DICKE, -9.5), AUS = V(4.6, DICKE, 8.4);
  g.add(new Garn(300, c.faden).kurve(kurve([EIN, V(-5.6, DICKE, -6), V(-6.1, DICKE, -2.5), V(-5.9, DICKE, 1.4), V(-5.2, DICKE, 4.0), V(-3.2, DICKE, 4.75), V(0, DICKE, 4.45), V(3.0, DICKE, 4.7), V(4.6, DICKE, 6.2), AUS]), 300, 0).mesh);
  return {
    gruppe: g, ziel: V(0, 1.1, 0.8), rahmen: [new T.Box3(V(-5.35, 0, -1.7), V(5.35, 2.68, -0.4)), new T.Box3(V(-4.15, 0, 1), V(4.15, 1.9, 3.6))], neig: 0.62, ein: EIN, aus: AUS, einR: V(-0.6, 0, 3), ausR: V(0.1, 0, 2.4), griffe,
    flecken: [...karten.map((k) => ({ o: k.o as T.Object3D, b: new T.Box3(V(-0.5, 0, -0.5), V(0.5, 0.3, 0.5)) })), ...fig.map((f) => ({ o: f.o as T.Object3D, b: new T.Box3(V(-0.8, 0, -0.55), V(0.8, 0.2, 0.8)) }))],
    schritt(dt) {
      let an = false; ruhe += dt;
      karten.forEach((k, i) => { const s = EINBLICK[i][w.wer], ziel = s === 2 ? 0 : s === 1 ? PI * 0.7 : PI, v = k.a; if (ruhe > i * 0.07) k.a = naeher(k.a, ziel, 7, dt); else an = true; k.o.rotation.y = k.a; if (Math.abs(v - k.a) > 1e-4) an = true; });
      fig.forEach((f, i) => { const v = f.v; f.v = naeher(v, w.wer === i ? 1 : 0, 9, dt); if (Math.abs(v - f.v) > 1e-4) an = true; f.o.position.z = misch(2.95, 1.75, f.v); f.o.position.y = Math.sin(klemm(f.v) * PI) * 0.35; });
      return an;
    },
  };
}
